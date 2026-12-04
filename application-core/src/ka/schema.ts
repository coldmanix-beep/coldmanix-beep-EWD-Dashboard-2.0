import { fail, digest } from '../contracts';

export const types = ['KA_001', 'KA_003', 'KA_005', 'KA_006'] as const;
export type Kind = typeof types[number];
export type Cell = string | null;
export type Row = Cell[];
export type Partition = { kind: Kind; execution: string; rows: Row[] };
export type Parsed = { partition: Partition; hash: string; bytes: number; readRows: number; duplicates: number };
const mib = 1024 * 1024;
export const csvLimit = (kind: Kind | null) => (kind === 'KA_001' ? 96 : 64) * mib;
export type Progress = (phase: string, done: number, total: number) => void;

const invoiceTail = 'GESAMTSUMME;GESAMTSTEUERN;GESAMTRECHNUNG;RESTBETRAG;VERTRAGSID;VERTRAG;VERTRAGSVERSION;VERTRAGSART;VERTRAGSBEGINN;VERTRAGSENDE;LIEFERANT;Gutschrift/Forderung;RECHNUNGSART;EXPORT_GRUND;LATENZ_RECHNUNG_TAGE;LATENZ_NACH_ANLAGE_TAGE;EXPORT_TYP';
const invoice = 'RECHNUNGSID;ABRAUFTRAGID;RECHNUNG;RECHNUNGSDATUM;RECHNUNGSSTATUS;VON;BIS';
export const adapters = {
  KA_001: { prefix: 'RECHNUNGSOUTPUT', mode: 'DELTA_UPSERT', key: 'RECHNUNGSID',
    columns: ('ANGELEGTAM;JAHR;KALENDERWOCHE;' + invoice + ';' + invoiceTail).split(';') },
  KA_003: { prefix: 'UEBERFAELLIGE_ABRECHNUNGSAUFTRAEGE', mode: 'SNAPSHOT', key: 'AbrechnungID',
    columns: 'VertragFS;VertragID;VertragBeginn;VertragEnde;VertragVersion;Gesellschaft;Sparte;AbrechnungID;Rechnungsart;Abrechnungsmonat;Abrechnungsdatum;Überfällig Am;Überfällig IN Wochen;Abrechnungssperre;Fehlergrund;Überfälligkeit IN Tagen;Überfällig in Monaten'.split(';') },
  KA_005: { prefix: 'ABRECHNUNGSFORECAST', mode: 'WEIGHTED_SNAPSHOT', key: null,
    columns: 'ANZAHL_VERTRAEGE;VERTRAGSBEGINN;VERTRAGSENDE;VERTRAGSART;VERTRAGSVERSION;FRIST;ABLESEART'.split(';') },
  KA_006: { prefix: 'RECHNUNGSOUTPUT_NICHT_GEBUCHT', mode: 'SNAPSHOT', key: 'RECHNUNGSID',
    columns: ('ANGELEGTAM;ANGELEGT_JAHR;ANGELEGT_KW;' + invoice + ';FEHLERGRUND;' + invoiceTail).split(';') },
} as const;

const dateColumns = new Set(['RECHNUNGSDATUM', 'VON', 'BIS', 'VERTRAGSBEGINN', 'VERTRAGSENDE',
  'VertragBeginn', 'VertragEnde', 'Abrechnungsdatum', 'Überfällig Am', 'ANGELEGTAM']);
const integers = new Set(['JAHR', 'KALENDERWOCHE', 'ANGELEGT_JAHR', 'ANGELEGT_KW',
  'LATENZ_RECHNUNG_TAGE', 'LATENZ_NACH_ANLAGE_TAGE', 'ANZAHL_VERTRAEGE']);
const decimalColumns = new Set(['GESAMTSUMME', 'GESAMTSTEUERN', 'GESAMTRECHNUNG', 'RESTBETRAG',
  'Überfällig IN Wochen', 'Überfälligkeit IN Tagen', 'Überfällig in Monaten']);

export function isoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
export function localDate(value: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})(?: ([01]\d|2[0-3]):([0-5]\d):([0-5]\d))?$/.exec(value);
  if (!match) return null;
  const date = match[3] + '-' + match[2] + '-' + match[1];
  return isoDate(date) ? date + (match[4] ? 'T' + match.slice(4).join(':') : '') : null;
}
export function identity(name: string): { kind: Kind; execution: string } | null {
  for (const kind of types) {
    const pattern = new RegExp('^' + kind + '_' + adapters[kind].prefix + '_(\\d{4}-\\d{2}-\\d{2})(?: ?\\(\\d+\\))?\\.csv$', 'i');
    const match = pattern.exec(name);
    if (match && isoDate(match[1])) return { kind, execution: match[1] };
  }
  return null;
}
export const cell = (kind: Kind, row: Row, name: string) => row[adapters[kind].columns.indexOf(name)] ?? null;
export function rowKey(kind: Kind, row: Row): string {
  const key = adapters[kind].key;
  return key ? cell(kind, row, key)! : JSON.stringify(row.slice(1));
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

function* records(text: string) {
  let fields: string[] = [], field = '', mode: 'plain' | 'quoted' | 'closed' = 'plain';
  let physicalLine = 1, rowLine = 1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (mode === 'quoted') {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') mode = 'closed';
      else {
        field += char;
        if (char === '\n' || char === '\r' && text[i + 1] !== '\n') physicalLine++;
      }
    } else if (char === ';' || char === '\r' || char === '\n') {
      fields.push(field);
      field = '';
      mode = 'plain';
      if (char !== ';') {
        if (char === '\r' && text[i + 1] === '\n') i++;
        yield { fields, line: rowLine, offset: i + 1 };
        fields = [];
        rowLine = ++physicalLine;
      }
    } else if (char === '"' && !field && mode === 'plain') mode = 'quoted';
    else if (char === '"' || mode === 'closed') fail('Zeile ' + rowLine + ': Prüfen Sie die Anführungszeichen in Spalte ' + (fields.length + 1) + '.');
    else field += char;
    if (field.length > 65536 || fields.length > 30) fail('Zeile ' + rowLine + ': Ein Feld ist zu lang oder die Spaltenanzahl stimmt nicht.');
  }
  if (mode === 'quoted') fail('Zeile ' + rowLine + ': Schließen Sie die Anführungszeichen in Spalte ' + (fields.length + 1) + '.');
  if (fields.length || field || mode === 'closed') yield { fields: [...fields, field], line: rowLine, offset: text.length };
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

export async function parseCSV(name: string, input: ArrayBuffer, progress: Progress = () => {}): Promise<Parsed> {
  const id = identity(name);
  if (!id) return fail('Dateiname nicht erkannt. Verwenden Sie den Exportnamen mit KA-Typ und Ausführungsdatum.');
  if (!input.byteLength || input.byteLength > csvLimit(id.kind)) return fail('Die CSV muss gefüllt und höchstens ' + csvLimit(id.kind) / mib + ' MiB groß sein.');
  progress('Original prüfen', 0, input.byteLength);
  const hash = await digest(input);
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(input); }
  catch { return fail('Speichern Sie die Datei als UTF-8.'); }
  const definition = adapters[id.kind];
  const csv = records(text);
  const header = csv.next().value?.fields;
  if (!header || header.length !== definition.columns.length || definition.columns.some((column, i) => column !== header[i])) {
    const index = definition.columns.findIndex((column, i) => column !== header?.[i]);
    return fail('Zeile 1: Prüfen Sie die Kopfzeile und Semikolons' + (index >= 0 ? '. Erwartete Spalte ' + (index + 1) + ': ' + definition.columns[index] : '') + '.');
  }
  const rows: Row[] = [];
  const seen = new Map<string, number>();
  let duplicates = 0, readRows = 0;
  progress('CSV-Zeilen prüfen', 0, text.length);
  try {
    for (const { fields, line, offset } of csv) {
      if (fields.length === 1 && fields[0] === '') continue;
      if (++readRows > 1_000_000) fail('Höchstens eine Million CSV-Zeilen pro Import.');
      if (fields.length !== definition.columns.length) fail('Zeile ' + line + ': Prüfen Sie die Zahl der Felder.');
      const row = fields.map((value, i) => normalize(definition.columns[i], value, line));
      if (input.byteLength > 64 * mib && cell(id.kind, row, 'EXPORT_TYP')?.trim() !== 'BASE') {
        fail('Dateien über 64 MiB sind ausschließlich als KA_001 BASE zulässig. Prüfen Sie EXPORT_TYP.');
      }
      const key = rowKey(id.kind, row);
      if (definition.key && !key?.trim()) fail('Zeile ' + line + ', Spalte ' + definition.key + ': Der Schlüssel fehlt.');
      if (id.kind === 'KA_005' && (row[0] === null || BigInt(row[0]) < 0n || BigInt(row[0]) > BigInt(Number.MAX_SAFE_INTEGER))) {
        fail('Zeile ' + line + ', Spalte ANZAHL_VERTRAEGE: Verwenden Sie eine nichtnegative ganze Anzahl im unterstützten Bereich.');
      }
      const previous = seen.get(key);
      if (previous !== undefined) {
        if (JSON.stringify(rows[previous]) !== JSON.stringify(row)) fail('Zeile ' + line + ': Widersprüchliche Zeilen für denselben ' + (definition.key ?? 'Forecast-Gruppenschlüssel') + '.');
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
  if (input.byteLength > 64 * mib && !rows.length) fail('Ein großer KA_001 BASE benötigt gültige Datenzeilen.');
  progress('CSV-Zeilen prüfen', text.length, text.length);
  return { partition: { ...id, rows }, hash, bytes: input.byteLength, readRows, duplicates };
}
