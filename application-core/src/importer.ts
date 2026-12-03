import { companies, sectors, type Company, type Sector, digest, fail, has, isDate } from './contracts';

export type Order = { date: string; key: string; company: Company; sector: Sector };
export type ImportResult = { hash: string; rows: Order[]; bytes: number; dates: string[] };
export type ImportPhase = 'lesen' | 'struktur' | 'pruefen' | 'aufbereiten' | 'speichern';
export type ImportDefinition = {
  id: string;
  columns: readonly string[];
  parse(input: ArrayBuffer, progress: (phase: ImportPhase, done: number, total: number) => void): Promise<ImportResult>;
};
export const maxImportBytes = 64 * 1024 * 1024;
const columns = ['STICHTAG', 'AUFTRAG', 'GESELLSCHAFT', 'SPARTE'];

function* csvRecords(text: string): Generator<{ fields: string[]; offset: number }> {
  let fields: string[] = [];
  let field = '';
  let mode: 'plain' | 'quoted' | 'closed' = 'plain';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (mode === 'quoted') {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') mode = 'closed';
      else field += char;
    } else if (char === ';' || char === '\n' || char === '\r') {
      fields.push(field);
      field = '';
      mode = 'plain';
      if (char !== ';') {
        if (char === '\r' && text[i + 1] === '\n') i++;
        yield { fields, offset: i + 1 };
        fields = [];
      }
    } else if (char === '"' && field === '' && mode === 'plain') {
      mode = 'quoted';
    } else if (char === '"' || mode === 'closed') {
      fail('Ungültige Anführungszeichen in der CSV-Datei.');
    } else {
      field += char;
    }
    if (field.length > 128 || fields.length >= columns.length) fail('Eine CSV-Zeile hat zu viele Felder oder ein Feld ist zu lang.');
  }
  if (mode === 'quoted') fail('Ein Anführungszeichen wurde nicht geschlossen.');
  if (fields.length || field || mode === 'closed') yield { fields: [...fields, field], offset: text.length };
}

export function validOrder(value: Order): boolean {
  return isDate(value.date) && typeof value.key === 'string' && /^SYN-[A-Z0-9]{1,14}$/.test(value.key) &&
    has(companies, value.company) && has(sectors, value.sector);
}

export const syntheticOrders: ImportDefinition = {
  id: 'synthetic-ka003-v1',
  columns,
  async parse(input, progress) {
    if (!input.byteLength || input.byteLength > maxImportBytes) fail('Wählen Sie eine gefüllte Testdatei bis 64 MiB.');
    const hash = await digest(input);
    let text: string;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(input); }
    catch { return fail('Die Datei muss UTF-8 verwenden. Nutzen Sie eine Beispieldatei aus dem Paket.'); }
    const records = csvRecords(text);
    const header = records.next().value?.fields;
    if (!header || header.length !== columns.length || !columns.every((name, i) => header[i] === name)) {
      fail('Die Spalten müssen STICHTAG, AUFTRAG, GESELLSCHAFT und SPARTE heißen und mit Semikolon getrennt sein.');
    }
    progress('struktur', 1, 1);
    progress('pruefen', 0, text.length);
    const rows: Order[] = [];
    const seen = new Set<string>();
    const dates = new Set<string>();
    for (const { fields, offset } of records) {
      const row = { date: fields[0], key: fields[1], company: fields[2], sector: fields[3] } as Order;
      if (fields.length !== 4 || !validOrder(row)) fail('Zeile ' + (rows.length + 2) + ': Datum oder synthetische Testwerte sind ungültig.');
      const key = row.date + '/' + row.key;
      if (seen.has(key)) fail('Zeile ' + (rows.length + 2) + ': Der Testauftrag kommt am selben Stichtag doppelt vor.');
      seen.add(key);
      dates.add(row.date);
      rows.push(row);
      if (dates.size > 1000) fail('Die Testdatei darf höchstens 1.000 Stichtage umfassen.');
      if (rows.length > 1_000_000) fail('Der Testimport ist auf eine Million Zeilen begrenzt.');
      if (rows.length % 2048 === 0) progress('pruefen', offset, text.length);
    }
    if (!rows.length) fail('In der Datei stehen keine Testaufträge.');
    progress('pruefen', text.length, text.length);
    return { hash, rows, bytes: input.byteLength, dates: [...dates].sort() };
  },
};
