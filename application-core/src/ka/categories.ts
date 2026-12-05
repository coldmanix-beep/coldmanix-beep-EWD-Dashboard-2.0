import { errorCatalog } from './error-catalog';
import { date, isoWeek, month } from '../locale';
export const invoiceColor = (label: string) => label === 'Turnusrechnung' || label === 'JVA' ? '#548826' : label === 'Schlussrechnung' || label === 'SR' ? '#f39325' : '#80756f';
export function categoryCompare(dimension: string, a: string, b: string) {
  const knownDate = (s: string) => /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(s);
  if (['plan', 'planYear', 'date', 'month', 'week', 'year'].includes(dimension)) {
    if (knownDate(a) !== knownDate(b)) return knownDate(a) ? -1 : 1;
    return a.localeCompare(b);
  }
  if (dimension === 'age' || dimension === 'overdue') {
    const rank = (s: string) => /^\d/.test(s) ? Number(s.match(/^\d+/)![0]) : /^Über/.test(s) ? 91 : s === 'Negativ' ? 1000001 : 1000000;
    return rank(a) - rank(b) || a.localeCompare(b, 'de');
  }
  if (dimension === 'invoice') {
    const rank = (s: string) => s === 'Turnusrechnung' || s === 'JVA' ? 0 : s === 'Schlussrechnung' || s === 'SR' ? 1 : 2;
    return rank(a) - rank(b) || a.localeCompare(b, 'de');
  }
  const semantic = (value: string) => {
    const day = /^(\d{2})\.(\d{2})\.(\d{4})(.*)$/.exec(value);
    if (day) return day[3] + '-' + day[2] + '-' + day[1] + day[4];
    const kw = /^KW (\d{1,2}) \/ (\d{4})(.*)$/.exec(value);
    if (kw) return kw[2] + '-W' + kw[1].padStart(2, '0') + kw[3];
    const months = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
    const month = /^(\S+) (\d{4})(.*)$/.exec(value);
    if (month && months.includes(month[1])) return month[2] + '-' + String(months.indexOf(month[1]) + 1).padStart(2,'0') + month[3];
    return value;
  };
  return semantic(a).localeCompare(semantic(b), 'de', { numeric: true });
}
export function categoryLabel(dimension: string, key: string) {
  if (dimension === 'error') { const codes = errorCatalog.filter(rule => rule.label === key).map(rule => rule.code); return codes.length ? key + ' · ' + codes.join(' / ') : key; }
  return dimension === 'plan' && /^\d{4}-\d{2}$/.test(key) ? month(key, true) : dimension === 'week' ? isoWeek(key) : dimension === 'date' ? date(key) : key;
}
export function wrapLabel(label: string, width = 25) {
  return label.split(/\s+/).flatMap(word => word.match(new RegExp('.{1,' + width + '}', 'gu')) ?? []).reduce((lines, word) => {
    const last = lines.at(-1)!;
    if (last.length && last.length + word.length + 1 > width) lines.push(word); else lines[lines.length - 1] = [last, word].filter(Boolean).join(' ');
    return lines;
  }, ['']).join('\n');
}
