import { companies, sectors, type Partition, type ViewRow, type Filter } from './contracts';
import type { Order } from './importer';

export type KPIProvider = { compute(rows: readonly Order[], progress?: (done: number, total: number) => void): Partition[] };

export const stockProvider: KPIProvider = {
  compute(rows, progress = () => {}) {
    const dates = new Map<string, Map<string, { row: Order; keys: Set<string> }>>();
    for (const row of rows) {
      let groups = dates.get(row.date);
      if (!groups) dates.set(row.date, groups = new Map());
      const key = row.company + '/' + row.sector;
      let group = groups.get(key);
      if (!group) groups.set(key, group = { row, keys: new Set() });
      group.keys.add(row.key);
    }
    const sorted = [...dates.keys()].sort();
    return sorted.map((date, index) => {
      const previous = sorted[index - 1] ?? null;
      const before = previous ? dates.get(previous) : undefined;
      const groups: ViewRow[] = [...dates.get(date)!].sort(([a], [b]) => a.localeCompare(b))
        .map(([key, { row, keys }]) => {
          const earlier = before?.get(key)?.keys;
          let arrivals = null;
          let departures = null;
          if (earlier) {
            arrivals = 0;
            departures = 0;
            for (const id of keys) if (!earlier.has(id)) arrivals++;
            for (const id of earlier) if (!keys.has(id)) departures++;
          }
          return { company: row.company, sector: row.sector, stock: keys.size, arrivals, departures };
        });
      progress(index + 1, sorted.length);
      return { date, previous, groups };
    });
  },
};

export function filteredSeries(data: readonly Partition[], filter: Filter) {
  return data.filter(({ date }) => (!filter.from || date >= filter.from) && (!filter.to || date <= filter.to))
    .map(part => {
      const groups = part.groups.filter(row => (!filter.company || row.company === filter.company) &&
        (!filter.sector || row.sector === filter.sector));
      const expected = (filter.company ? 1 : companies.length) * (filter.sector ? 1 : sectors.length);
      const total = (key: 'stock' | 'arrivals' | 'departures') => groups.length === expected && groups.every(row => row[key] !== null)
        ? groups.reduce((sum, row) => sum + (row[key] ?? 0), 0) : null;
      return { date: part.date, previous: part.previous, stock: total('stock'),
        arrivals: total('arrivals'), departures: total('departures') };
    });
}
export type Series = ReturnType<typeof filteredSeries>;
