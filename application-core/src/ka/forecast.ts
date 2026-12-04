import { cell, isoDate, localDate, type Row } from './schema';

export type Fristart = 'Standard' | 'FIX' | 'SA';
export type Deadline = { original: string | null; art: Fristart; mode: 'date' | 'annual' | 'month-end' | 'invalid' | 'open'; date?: string };

export function deadline(original: string | null): Deadline {
  const clean = original?.trim() ?? '';
  const flavor = /^(FIX|SA)\s+zum\s+/i.exec(clean);
  const art = (flavor?.[1].toUpperCase() ?? 'Standard') as Fristart;
  const text = flavor ? clean.slice(flavor[0].length) : clean.replace(/^zum\s+/i, '');
  const value = { original, art };
  if (/^unendlich$/i.test(text)) return { ...value, mode: 'invalid' };
  if (/^monatsende$/i.test(text)) return { ...value, mode: 'month-end' };
  const full = localDate(text);
  if (full?.length === 10 && full !== '4999-12-31') return { ...value, mode: 'date', date: full };
  if (/^\d{2}\.\d{2}\.$/.test(text) && text !== '29.02.') {
    const candidate = localDate(text + '2000');
    if (candidate) return { ...value, mode: 'annual', date: candidate.slice(5) };
  }
  return { ...value, mode: 'open' };
}

export function forecast(rows: Row[], month: string, filter: Fristart | '' = '', openEnd = false) {
  const start = month + '-01';
  if (!isoDate(start) || !/^\d{4}-\d{2}$/.test(month)) throw new Error('Wählen Sie einen gültigen Prognosemonat.');
  const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
  let weight = 0n, regular = 0n, infinite = 0n, open = 0n, monthEnd = 0n;
  let infiniteRows = 0, openRows = 0;
  for (const row of rows) {
    const rule = deadline(cell('KA_005', row, 'FRIST'));
    if (filter && rule.art !== filter) continue;
    const count = BigInt(row[0]!);
    weight += count;
    if (rule.mode === 'invalid') {
      infiniteRows++;
      infinite += count;
      continue;
    }
    const from = cell('KA_005', row, 'VERTRAGSBEGINN')?.slice(0, 10);
    const until = cell('KA_005', row, 'VERTRAGSENDE')?.slice(0, 10);
    const usable = from && until && (openEnd || until !== '4999-12-31') && from <= until;
    const target = rule.mode === 'date' ? rule.date : rule.mode === 'annual' ? month.slice(0, 4) + '-' + rule.date : null;
    if (target && !target.startsWith(month + '-')) continue;
    if (rule.mode === 'open' || !usable) { openRows++; open += count; continue; }
    if (rule.mode === 'month-end') {
      if (from > end || until < start) continue;
      if (from <= start && until > end) { regular += count; monthEnd += count; }
      else { openRows++; open += count; }
    } else if (target && target >= from && target < until) {
      regular += count;
    } else if (target === until) {
      openRows++; open += count;
    }
  }
  return { weight: String(weight), regular: String(regular), infinite: String(infinite), infiniteRows,
    open: String(open), openRows, monthEnd: String(monthEnd) };
}
