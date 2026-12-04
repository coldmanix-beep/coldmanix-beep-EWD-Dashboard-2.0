import { isoWeek } from '../locale';
import { week } from './analysis';
import { plusDays, shiftMonth } from './planning';

export function calendarRange(start: string, end: string, year: string, month: string, iso: string) {
  const starts = start ? [start] : [];
  const ends = end ? [end] : [];
  if (year) {
    if (!/^[1-9][0-9]{3}$/.test(year)) return null;
    starts.push(year + '-01-01');
    ends.push(year + '-12-31');
  }
  if (month) {
    if (!/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(month)) return null;
    starts.push(month + '-01');
    ends.push(plusDays(shiftMonth(month, 1) + '-01', -1));
  }
  if (iso) {
    const match = /^([1-9][0-9]{3})-W(0[1-9]|[1-4][0-9]|5[0-3])$/.exec(iso);
    if (!match) return null;
    const monday = plusDays(week(match[1] + '-01-04'), (Number(match[2]) - 1) * 7);
    if (isoWeek(monday) !== 'KW ' + match[2] + ' / ' + match[1]) return null;
    starts.push(monday);
    ends.push(plusDays(monday, 6));
  }
  return { start: starts.sort().at(-1) ?? '', end: ends.sort()[0] ?? '' };
}
