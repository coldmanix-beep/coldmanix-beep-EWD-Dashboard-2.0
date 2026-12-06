const numberFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const berlin = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'short',
});
export const missing = 'Keine Daten';
export const integer = (value: bigint) => new Intl.NumberFormat('de-DE').format(value);
export const number = (value: number | null | undefined) => value == null ? missing : numberFormat.format(value);
export function bytes(value: number | null | undefined) {
  if (value == null) return missing;
  if (value >= 1_000_000) return number(value / 1_000_000) + ' MB';
  if (value >= 1_000) return number(value / 1_000) + ' KB';
  return number(value) + ' B';
}
export const duration = (ms: number | null) => ms == null ? missing :
  ms >= 1000 ? number(ms / 1000) + ' s' : number(ms) + ' ms';

export function date(value: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  return match ? match[3] + '.' + match[2] + '.' + match[1] : missing;
}
export function time(value: string | null | undefined) {
  if (!value) return missing;
  const zoneless = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/.exec(value);
  if (zoneless) return date(zoneless[1]) + ' ' + zoneless[2] + ' (ohne Zeitzone)';
  if (!/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) return missing;
  const parts = Object.fromEntries(berlin.formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return parts.day + '.' + parts.month + '.' + parts.year + ' ' + parts.hour + ':' + parts.minute + ':' + parts.second +
    ' ' + parts.timeZoneName + ' (Europe/Berlin)';
}
export function month(value: string | null | undefined, long = false) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value ?? '');
  if (!match) return missing;
  return long ? monthFormat.format(new Date(value + '-01T00:00:00Z')) : match[2] + '.' + match[1];
}
export function isoWeek(value: string) {
  const pivot = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(pivot.getTime())) return missing;
  pivot.setUTCDate(pivot.getUTCDate() + 3 - (pivot.getUTCDay() + 6) % 7);
  const year = pivot.getUTCFullYear();
  const first = new Date(year + '-01-01T00:00:00Z');
  const week = Math.ceil(((pivot.getTime() - first.getTime()) / 86400000 + 1) / 7);
  return 'KW ' + String(week).padStart(2, '0') + ' / ' + year;
}
export function parseDate(value: string) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!match || match[3] === '0000') return null;
  const key = match[3] + '-' + match[2] + '-' + match[1];
  const stamp = Date.parse(key + 'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === key ? key : null;
}
export function parseMonth(value: string) {
  const match = /^(0[1-9]|1[0-2])\.(\d{4})$/.exec(value);
  return match && match[2] !== '0000' ? match[2] + '-' + match[1] : null;
}
export function money(value: string | null) {
  const match = /^(-?)(\d+)(?:[,.](\d+))?$/.exec(value ?? '');
  return match ? match[1] + integer(BigInt(match[2])) + ',' + (match[3] ?? '').padEnd(2, '0') + ' €' : missing;
}
export function exactCount(value: string | null | undefined) {
  return value != null && /^\d+$/.test(value) ? integer(BigInt(value)) : missing;
}
export function message(text: string) {
  return text.replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?\b|\b\d{4}-\d{2}-\d{2}\b/g,
    value => value.includes('T') ? time(value) : date(value));
}

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export function euroCents(value: number | null | undefined) {
  if (value == null) return missing;
  const rounded = Math.round(Math.abs(value));
  const digits = BigInt(rounded).toString().padStart(3, '0');
  // Keep the cents exact when the integer part approaches the safe-number limit.
  const formatted = euro.formatToParts(BigInt(digits.slice(0, -2)));
  return (value < 0 ? '−' : '') + formatted.map(part => part.type === 'fraction' ? digits.slice(-2) : part.value).join('');
}

export function dayInBerlin(value:string){const parts=Object.fromEntries(new Intl.DateTimeFormat('de-DE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value)).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;}
