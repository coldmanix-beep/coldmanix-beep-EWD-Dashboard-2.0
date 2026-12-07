import { temporalFields, storageColumns, permittedHeaders, toStorage, structureRevision } from '../lw/structures';
import { normalizeRelations } from '../lw/relations';
import type { LwKind } from '../lw/headers';
import { headerRevisions, filenameDiagnostic, contactAssignmentContract, backlogHeader, backlogStorage, sameHeader, exportContracts, identifyExport, calendarDate, describeDelivery, type Delivery } from '../export-contract';
import { fail, digest } from '../contracts';

export const kaTypes = ['KA_001', 'KA_003', 'KA_005', 'KA_006'] as const;
export type KaKind = typeof kaTypes[number];
export const types = kaTypes;
export const sourceTypes = [...kaTypes, 'LW_002', 'LW_003', 'LW_005', 'LW_006', 'LW_007', 'REF_001'] as const;
export type Kind = typeof sourceTypes[number];
export type Cell = string | null;
export type Row = Cell[];
export type Partition = { kind: Kind; execution: string; rows: Row[]; source?: Delivery;knowledgePolicy?:'IMPORT_TIME'; knownAt?:string; provenanceHash?:string;provenanceId?:string };
export type Encoding = 'UTF-8' | 'UTF-8 mit BOM' | 'Windows-1252';
export type Parsed = { encoding: Encoding; partition: Partition; hash: string; bytes: number; readRows: number; duplicates: number;knowledgePolicy?:'IMPORT_TIME';originalModified?:number; storedRows?:number;segments?:import('./ledger').Segment[];baseGroup?:import('./base-parts').BaseGroup };
const mib = 1024 * 1024;
export const csvLimit = (kind:Kind|null):number=>kind?(exportContracts[kind].maxBytes??Number.POSITIVE_INFINITY):64*mib;
// Disk-backed KA_001 BASE imports validate EXPORT_TYP in every CSV chunk.
export const streamInputLimit = (kind: Kind | null) =>
  kind === 'KA_001' ? Number.POSITIVE_INFINITY : csvLimit(kind);
export function limitMessage(phase: string, actual: number, limit: number, unit: string) {
  const format = (n: number) => n.toLocaleString('de-DE');
  return phase+' · Gemessen: '+format(actual)+' '+unit+'. Grenze: '+format(limit)+' '+unit+'. Original erhalten und den Export im Import Center prüfen.';
}
export type Progress = (phase: string, done: number, total: number) => void;

export const adapters = exportContracts;

const dateColumns = new Set(['RECHNUNGSDATUM', 'VON', 'BIS', 'VERTRAGSBEGINN', 'VERTRAGSENDE',
  'VertragBeginn', 'VertragEnde', 'Abrechnungsdatum', 'Überfällig Am', 'ANGELEGTAM']);
const integers = new Set(['JAHR', 'KALENDERWOCHE', 'ANGELEGT_JAHR', 'ANGELEGT_KW',
  'LATENZ_RECHNUNG_TAGE', 'LATENZ_NACH_ANLAGE_TAGE', 'ANZAHL_VERTRAEGE']);
const decimalColumns = new Set(['GESAMTSUMME', 'GESAMTSTEUERN', 'GESAMTRECHNUNG', 'RESTBETRAG',
  'Überfällig IN Wochen', 'Überfälligkeit IN Tagen']);

export const isoDate = calendarDate;
export function localDate(value: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})(?: ([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?)?$/.exec(value);
  if (!match) return null;
  const date = match[3] + '-' + match[2] + '-' + match[1];
  const clock = match[4] ? 'T' + match.slice(4).filter(part => part !== undefined).join(':') : '';
  return isoDate(date) ? date + clock : null;
}
export function identity(name: string): { kind: Kind; execution: string; base?: true } | null {
  const found = identifyExport(name);
  return found ? { kind: found.id as Kind, execution: found.asOf, ...(found.filenameRole === 'BASE' ? { base: true as const } : {}) } : null;
}
export const columnsFor = (kind:Kind):readonly string[] => kind.startsWith('LW_')?storageColumns(kind as LwKind):kind==='KA_003'?backlogStorage:adapters[kind].columns;
export const cell = (kind: Kind, row: Row, name: string) => row[columnsFor(kind).indexOf(name)] ?? null;
const keyPositions = new Map<Kind, number[]>();
export function rowKey(kind: Kind, row: Row): string {
  const key = adapters[kind].key;
  if (!key) return JSON.stringify(row.slice(1));
  if (!kind.startsWith('LW_')) return cell(kind,row,key)!;
  let positions = keyPositions.get(kind);
  if (!positions) {
    const columns = columnsFor(kind);
    positions = [columns.indexOf(key), ...columns.flatMap((column,index) =>
      column.endsWith('_ID') && /^(KUENDIGUNG|ANMELDUNG|ANTWORT)/.test(column) ? [index] : [])];
    keyPositions.set(kind, positions);
  }
  return JSON.stringify(positions.map(index => row[index] ?? null));
}

function decimal(text: string) {
  if (!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,12})?$/.test(text)) return null;
  return text.replaceAll('.', '').replace(',', '.').replace(/^\+/, '');
}
export function addAmounts(values: Cell[]): string | null {
  const amounts = values.filter((value): value is string => value !== null);
  if (!amounts.length) return null;
  const scale = amounts.reduce((max, value) => Math.max(max, value.split('.')[1]?.length ?? 0), 0);
  let sum = 0n;
  for (const amount of amounts) {
    const [whole, fraction = ''] = amount.replace(/^-/, '').split('.');
    sum += (amount.startsWith('-') ? -1n : 1n) * BigInt(whole + fraction.padEnd(scale, '0'));
  }
  if (!scale) return String(sum);
  const number = (sum < 0n ? -sum : sum).toString().padStart(scale + 1, '0');
  return (sum < 0n ? '-' : '') + number.slice(0, -scale) + ',' + number.slice(-scale);
}

function* records(text: string, columns: number, skippedLines: number) {
  const lineNumber = (line: number) => line === 1 ? line : line + skippedLines;
  // Slice whole spans instead of retaining a chain of character concatenations
  // for every CSV field. Quoted escapes add only actual string segments.
  let fields: string[] = [], parts: string[] = [], segment = 0, length = 0;
  let mode: 'plain' | 'quoted' | 'closed' = 'plain';
  let physicalLine = 1, rowLine = 1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (mode === 'quoted') {
      if (char === '"' && text[i + 1] === '"') {
        parts.push(text.slice(segment, i), '"'); segment = i + 2; i++; length++;
      } else if (char === '"') {
        parts.push(text.slice(segment, i)); segment = i + 1; mode = 'closed';
      } else {
        length++;
        if (char === '\n' || char === '\r' && text[i + 1] !== '\n') physicalLine++;
      }
    } else if (char === ';' || char === '\r' || char === '\n') {
      fields.push(mode === 'closed' ? parts.join('') : text.slice(segment, i));
      parts = []; length = 0; mode = 'plain';
      if (char !== ';') {
        if (char === '\r' && text[i + 1] === '\n') i++;
        yield { fields, line: lineNumber(rowLine), offset: i + 1 };
        fields = []; rowLine = ++physicalLine;
      }
      segment = i + 1;
    } else if (char === '"' && length === 0 && mode === 'plain') {
      mode = 'quoted'; segment = i + 1;
    } else if (char === '"' || mode === 'closed') {
      fail('Zeile ' + lineNumber(rowLine) + ': Prüfen Sie die Anführungszeichen in Spalte ' + (fields.length + 1) + '.');
    } else length++;
    if (length > 65536) fail(limitMessage('CSV-Feld in Zeile '+lineNumber(rowLine)+' zu lang',length,65536,'UTF-16-Codeeinheiten'));
    if (fields.length >= columns) fail(limitMessage('CSV-Felder in Zeile '+lineNumber(rowLine)+' lesen',fields.length+1,columns,'Felder'));
  }
  if (mode === 'quoted') fail('Zeile ' + lineNumber(rowLine) + ': Schließen Sie die Anführungszeichen in Spalte ' + (fields.length + 1) + '.');
  if (fields.length || length || mode === 'closed') yield { fields: [...fields, mode === 'closed' ? parts.join('') : text.slice(segment)], line: lineNumber(rowLine), offset: text.length };
}

// Parser contract for EWD_001 only. The P6 board and import registration
// remain outside the approved scope.
export function* contactAssignments(text: string) {
  const csv = records(text, 6, 0);
  const fields = csv.next().value?.fields;
  const header = fields && contactAssignmentContract.headers.find(candidate => sameHeader(fields, candidate));
  if (!header) return fail('EWD_001: Die Kopfzeile entspricht keiner bestätigten Revision.');
  for (const { fields: row, line } of csv) {
    if (row.length === 1 && row[0] === '') continue;
    if (row.length !== header.length || !row[row.length - 1].trim()) {
      fail('EWD_001: Feldanzahl oder KONTAKTID in Zeile ' + line + ' prüfen.');
    }
    yield Object.fromEntries(header.map((name, i) => [name, row[i] || null]));
  }
}

function normalize(name: string, text: string, line: number): Cell {
  if (!text.length) return null;
  let normalized: Cell = text;
  if (dateColumns.has(name)) normalized = localDate(text);
  else if (decimalColumns.has(name)) normalized = decimal(text);
  else if (integers.has(name)) normalized = /^[+-]?\d{1,32}$/.test(text) ? BigInt(text).toString() : null;
  if (normalized !== null) return normalized;
  const format = dateColumns.has(name) ? 'ein Datum wie 03.12.2026 oder einen Zeitstempel im deutschen Format' :
    decimalColumns.has(name) ? 'eine Zahl mit Dezimalkomma' : 'eine ganze Zahl';
  return fail('Zeile ' + line + ', Spalte ' + name + ': Verwenden Sie ' + format + '.');
}

export function planMonth(value: Cell) {
  const match = /^(20\d{2})[.-](0[1-9]|1[0-2])$/.exec(value?.trim() ?? '');
  return match ? match[1] + '-' + match[2] : null;
}

export function resemblesUtf8(bytes: Uint8Array) {
  const continuation = (value: number) => value >= 0x80 && value <= 0xbf;
  for (let i = 0; i + 1 < bytes.length; i++) {
    const a = bytes[i], b = bytes[i + 1];
    if (!continuation(b)) continue;
    if (a >= 0xc2 && a <= 0xdf) return true;
    if (!continuation(bytes[i + 2])) continue;
    if (a >= 0xe0 && a <= 0xef && (a !== 0xe0 || b >= 0xa0) && (a !== 0xed || b <= 0x9f)) return true;
    if (a >= 0xf0 && a <= 0xf4 && (a !== 0xf0 || b >= 0x90) && (a !== 0xf4 || b <= 0x8f) &&
        continuation(bytes[i + 3])) return true;
  }
  return false;
}

function decodeCsv(input: ArrayBuffer): { text: string; encoding: Encoding } {
  const bytes = new Uint8Array(input);
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  let encoding: Encoding = bom ? 'UTF-8 mit BOM' : 'UTF-8';
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(input); }
  catch {
    if (bom || resemblesUtf8(bytes)) fail('Die Zeichencodierung ist beschädigt oder gemischt. Lassen Sie den Export erneut erstellen.');
    encoding = 'Windows-1252';
    text = new TextDecoder('windows-1252', { fatal: true }).decode(input);
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\uFEFF\uFFFD]/.test(text)) {
    fail('Die Datei enthält unzulässige Steuer- oder Ersatzzeichen. Lassen Sie den Export erneut erstellen.');
  }
  return { text, encoding };
}

export async function parseCSV(name: string, input: ArrayBuffer, progress: Progress = () => {}, skippedLines = 0): Promise<Parsed> {
  const id = identity(name);
  if (!id) return fail(filenameDiagnostic(name));
  if (!input.byteLength) return fail('Datei prüfen · 0 Byte. Eine gefüllte CSV-Datei wählen.');
  if (input.byteLength > csvLimit(id.kind)) return fail(limitMessage('Datei im Speicher einlesen',input.byteLength,csvLimit(id.kind),'Byte'));
  progress('Original prüfen', 0, input.byteLength);
  const hash = await digest(input);
  progress('Original prüfen', input.byteLength, input.byteLength);
  const { text, encoding } = decodeCsv(input);
  progress('Kodierung · ' + encoding, 0, input.byteLength);
  const definition = adapters[id.kind];
  if (!['DELTA_UPSERT', 'SNAPSHOT', 'WEIGHTED_SNAPSHOT'].includes(definition.mode)) fail('Dieser Exportvertrag benötigt eine ausdrücklich geprüfte Ereignis- oder Mehrstichtags-Erweiterung der bestehenden Engine.');
  const lw=id.kind.startsWith('LW_');
  const csv = records(text, 512, skippedLines);
  const header = csv.next().value?.fields ?? [];
  const revisions = headerRevisions(id.kind);
  const names = new Set(header);
  const selected = revisions.find(fields => lw
    ? fields.length === header.length && names.size === header.length && fields.every(field => names.has(field))
    : sameHeader(header, fields));
  const extendedBacklog = selected === backlogHeader;
  if (!selected) {
    const score = (fields: readonly string[]) => fields.filter(field=>names.has(field)).length * 2 - fields.length;
    const closest = revisions.reduce((best, fields)=>score(fields)>score(best)?fields:best);
    const missing = closest.filter(field=>!names.has(field));
    const extra = [...names].filter(field=>!closest.includes(field));
    const repeated = [...names].filter(field=>header.indexOf(field)!==header.lastIndexOf(field));
    const list = (fields: readonly string[]) => fields.map(field=>field.slice(0,100)||'(leer)').join(', ');
    const position = closest.findIndex((field,index)=>field!==header[index]);
    const counts = Array.from(new Set(revisions.map(fields=>fields.length))).sort((a,b)=>a-b);
    return fail('Zeile 1: '+id.kind+' · Kopfzeile ungültig. Erwartet: '+counts.join(' oder ')+' Felder; erkannt: '+header.length+'. '+
      (header.some(field=>field.includes(';'))?'Mehrere Spalten stehen zusammen in einem Feld. Semikolons und äußere Anführungszeichen prüfen. ':'')+
      (missing.length?'Fehlend: '+list(missing)+'. ':'')+(extra.length?'Zusätzlich: '+list(extra)+'. ':'')+
      (repeated.length?'Doppelt: '+list(repeated)+'. ':'')+
      (!lw&&position>=0?'Erwartete Spalte '+(position+1)+': '+closest[position]+'. ':'')+'Originaldatei erhalten.');
  }
  const rows: Row[] = [];
  const seen = new Map<string, number>();
  let duplicates = 0, readRows = 0;
  progress('CSV-Zeilen prüfen', 0, text.length);
  try {
    for (const { fields, line, offset } of csv) {
      if (fields.length === 1 && fields[0] === '') continue;
      if (++readRows > definition.maxRows) fail(limitMessage('CSV lesen',readRows,definition.maxRows,'Datensätze'));
      if (fields.length !== header.length) {
        const hint = id.kind === 'LW_003' ? ' Bei Teilung nur an CSV-Datensatzgrenzen trennen und die Originalfelder und Anführungszeichen unverändert lassen.' : '';
        fail('Zeile ' + line + ': Prüfen Sie die Zahl der Felder. Erwartet: ' + header.length + '; erkannt: ' + fields.length + '.' + hint);
      }
      const normalized=fields.map((value,i)=>lw?normalizeLw(header[i],value,line):id.kind==='REF_001'?(value.trim()||null):normalize(header[i],value,line));
      const row=lw?toStorage(id.kind as LwKind,header,normalized):extendedBacklog?[...normalized.slice(0,4),...normalized.slice(5),normalized[4]]:normalized;
      if (id.kind === 'KA_001' && input.byteLength > 64 * mib && cell(id.kind, row, 'EXPORT_TYP')?.trim() !== 'BASE') {
        fail(limitMessage('KA_001 ohne bestätigten BASE-Inhalt prüfen',input.byteLength,64*mib,'Byte'));
      }
      const key = rowKey(id.kind, row);
      if (definition.key && !cell(id.kind,row,definition.key)?.trim()) fail('Zeile ' + line + ', Spalte ' + definition.key + ': Der Schlüssel fehlt.');
      if (id.kind === 'KA_005' && (row[0] === null || BigInt(row[0]) < 0n || BigInt(row[0]) > BigInt(Number.MAX_SAFE_INTEGER))) {
        fail('Zeile ' + line + ', Spalte ANZAHL_VERTRAEGE: Verwenden Sie eine nichtnegative ganze Anzahl im unterstützten Bereich.');
      }
      const previous = seen.get(key);
      if (previous !== undefined) {
        if (id.kind === 'REF_001') fail('Zeile ' + line + ': Die Systemreferenz benötigt eindeutige ProzessStatus_ID.');
        if (JSON.stringify(rows[previous]) !== JSON.stringify(row)) {if(id.kind==='LW_007'){const core=(r:Row)=>r.map((v,i)=>/^(CRM|MAKO|LIEFERSTELLE)_(PLZ|ORT)$/.test(columnsFor(id.kind)[i])?null:v);if(JSON.stringify(core(rows[previous]))===JSON.stringify(core(row))){rows.push(row);continue;}}fail('Zeile ' + line + ': Widersprüchliche Zeilen für denselben ' + (definition.key ?? 'Forecast-Gruppenschlüssel') + '.');}
        duplicates++;
      } else {
        seen.set(key, rows.length);
        rows.push(row);
      }
      if (readRows % 2048 === 0) progress('CSV-Zeilen prüfen', offset, text.length);
    }
  } catch (error) {
    progress('CSV-Zeilen gezählt', readRows, 0);
    throw error;
  }
  if (id.kind === 'KA_001' && input.byteLength > 64 * mib && !rows.length) fail('Ein großer KA_001 BASE benötigt gültige Datenzeilen.');
  progress('CSV-Zeilen prüfen', text.length, text.length);
  if (lw) {
    progress('CSV-Zeilen gezählt',readRows,0);
    if (id.kind !== 'LW_002' && id.kind !== 'LW_003') {
      progress('Typisierte Beziehungen prüfen',0,rows.length);
      normalizeRelations({kind:id.kind as LwKind,execution:id.execution,rows},(done,total)=>progress('Typisierte Beziehungen prüfen',done,total));
    }
  }
  if(id.kind==='REF_001'){const {statusDefinitions}=await import('../lw/status-library');statusDefinitions(rows);}
  const source = describeDelivery(definition, id.execution, rows, name);
  if(extendedBacklog)source.structure={revision:2,header:[...backlogHeader]};
  if(lw&&structureRevision(id.kind as LwKind,header)>1)source.structure={revision:structureRevision(id.kind as LwKind,header),header:header.map(h=>selected!.find(c=>c===h)!)};
  return { encoding, partition: { kind: id.kind, execution: id.execution, rows, source }, hash, bytes: input.byteLength, readRows, duplicates };
}

function normalizeLw(name:string, value:string, line:number):Cell {
  const text=value.trim(); if(!text)return null;
  if(temporalFields.includes(name as typeof temporalFields[number])&&!['DATUM','ANGELEGTAM','TAG'].includes(name)){const normalized=/^\d{4}-\d{2}-\d{2}(?:[ T].*)?$/.test(text)&&isoDate(text.slice(0,10))?text.replace(' ','T'):localDate(text);return normalized??text;}
  if(/_(?:STD|STUNDEN|TAGE)$/.test(name)){return decimal(text)??text;}
  if(['DATUM','ANGELEGTAM'].includes(name) || name==='TAG' && !/^\d{1,2}$/.test(text)) {
    const date=/^\d{4}-\d{2}-\d{2}(?:[ T].*)?$/.test(text)&&isoDate(text.slice(0,10))?text.replace(' ','T'):localDate(text); if(!date)fail('Zeile '+line+', Spalte '+name+': Ungültiges deutsches Datum.'); return date;
  }
  return text;
}

export function availability(partition:Partition,row:Row,field:string,valid:(s:string)=>boolean=()=>true){const declared=partition.source?.structure?.header??adapters[partition.kind].columns;if(!declared.includes(field))return 'NOT_COLLECTED' as const;const value=cell(partition.kind,row,field);return !value?'EMPTY' as const:valid(value)?'VALID' as const:'INVALID' as const;}
