/** Shared CSV record scanner for the existing import worker (candidate, P5A #43).
 * It retains only the current field, current logical record and one pending CR.
 * Consumers must exhaust each feed() iterator before feeding the next chunk.
 * Offsets are decoded UTF-16 code units, as in 0.4.12 records(), not byte counts.
 */
export type CsvRecord = { fields: string[]; line: number; offset: number };
const FIELD_LIMIT = 65536;
export class CsvRecordScanner {
  private mode: 'plain' | 'quoted' | 'closed' = 'plain';
  private fields: string[] = [];
  private parts: string[] = [];
  private length = 0;
  private physicalLine = 1;
  private rowLine = 1;
  private offset = 0;
  private previousCR = false;
  private pending: CsvRecord | null = null;
  private finished = false;
  private active = false;
  private poisoned = false;
  constructor(private readonly maxSeparators = 30) {
    if (!Number.isSafeInteger(maxSeparators) || maxSeparators < 0) throw new Error('Ungültige CSV-Spaltengrenze.');
  }
  private quoteError(open = false): never {
    throw new Error('Zeile ' + this.rowLine + ': ' + (open ? 'Schließen Sie die Anführungszeichen in Spalte ' : 'Prüfen Sie die Anführungszeichen in Spalte ') + (this.fields.length + 1) + '.');
  }
  private limit() {
    if (this.length > FIELD_LIMIT || this.fields.length > this.maxSeparators) throw new Error('Zeile ' + this.rowLine + ': Ein Feld ist zu lang oder die Spaltenanzahl stimmt nicht.');
  }
  private append(s: string) { if (s.length) this.parts.push(s); }
  private endField() {
    this.fields.push(this.parts.join(''));
    this.parts = []; this.length = 0; this.mode = 'plain';
  }
  private endRow(offset: number): CsvRecord {
    const result = { fields: this.fields, line: this.rowLine, offset };
    this.fields = []; this.rowLine = ++this.physicalLine;
    return result;
  }
  *feed(chunk: string): Generator<CsvRecord, void, unknown> {
    if (this.finished || this.active || this.poisoned) throw new Error('CSV-Scanner: ungültige Aufrufreihenfolge.');
    this.active = true;
    let span = 0;
    let complete = false;
    try {
      for (let i = 0; i < chunk.length; i++) {
        const ch = chunk[i];
        if (this.pending) {
          const row = this.pending; this.pending = null;
          if (ch === '\n') {
            row.offset = this.offset + i + 1;
            span = i + 1; this.previousCR = false;
            yield row;
            continue;
          }
          this.previousCR = false;
          yield row;
        }
        if (this.mode === 'quoted') {
          if (ch === '"') {
            this.append(chunk.slice(span, i)); span = i + 1; this.mode = 'closed';
          } else {
            this.length++;
            if (ch === '\r' || ch === '\n' && !this.previousCR) this.physicalLine++;
          }
        } else if (ch === ';' || ch === '\r' || ch === '\n') {
          if (this.mode === 'plain') this.append(chunk.slice(span, i));
          this.endField(); span = i + 1;
          if (ch === ';') this.limit();
          else {
            const row = this.endRow(this.offset + i + 1);
            if (ch === '\r') this.pending = row;
            else yield row;
          }
        } else if (this.mode === 'closed' && ch === '"') {
          this.append('"'); this.length++; this.mode = 'quoted'; span = i + 1;
        } else if (this.mode === 'plain' && ch === '"' && this.length === 0) {
          this.mode = 'quoted'; span = i + 1;
        } else if (ch === '"' || this.mode === 'closed') this.quoteError();
        else this.length++;
        this.previousCR = ch === '\r';
        this.limit();
      }
      if (this.mode !== 'closed') this.append(chunk.slice(span));
      this.offset += chunk.length;
      complete = true;
    } finally { this.active = false; if (!complete) this.poisoned = true; }
  }
  *finish(): Generator<CsvRecord, void, unknown> {
    if (this.finished || this.active || this.poisoned) throw new Error('CSV-Scanner: ungültige Aufrufreihenfolge.');
    this.finished = true;
    if (this.pending) { yield this.pending; this.pending = null; }
    if (this.mode === 'quoted') this.quoteError(true);
    if (this.fields.length || this.length || this.mode === 'closed') {
      this.endField();
      yield { fields: this.fields, line: this.rowLine, offset: this.offset };
      this.fields = [];
    }
  }
}
/** Compatibility wrapper for KA and REF_001, to be activated only after G0. */
export function* records(text: string, maxSeparators = 30): Generator<CsvRecord, void, unknown> {
  const scanner = new CsvRecordScanner(maxSeparators);
  yield* scanner.feed(text);
  yield* scanner.finish();
}
