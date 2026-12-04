import { lookupMappings, targets } from './mappings';
import { cell, type Row } from './schema';
import type { SnapshotKind, Measures } from './snapshots';

export const groups = [
  ['none', 'Ohne Fehlergrund'], ['unknown', 'Fehlergrund ohne bestätigte Klasse'], ...Object.entries(targets.error),
] as const;
const movementFields = ['before', 'incoming', 'shiftIn', 'outgoing', 'shiftOut'] as const;
export const groupFields = [...movementFields, 'after', 'contracts', 'share', 'ageMean', 'ageSample'] as const;
type Counts = { before: number; incoming: number; shiftIn: number; outgoing: number; shiftOut: number; after: number;
  ageSum: number; ageSample: number; cases: Set<string> };
const counter = (): Counts => ({ before: 0, incoming: 0, shiftIn: 0, outgoing: 0, shiftOut: 0, after: 0,
  ageSum: 0, ageSample: 0, cases: new Set<string>() });

export function errorBreakdown(kind: SnapshotKind, execution: string, before: Map<string, Row>, after: Map<string, Row>,
  comparable: boolean, map: ReturnType<typeof lookupMappings>): Measures {
  const count = new Map(groups.map(([key]) => [key, counter()]));
  const error = kind === 'KA_003' ? 'Fehlergrund' : 'FEHLERGRUND';
  const date = kind === 'KA_003' ? 'Abrechnungsdatum' : 'ANGELEGTAM';
  const idField = kind === 'KA_003' ? 'VertragID' : 'VERTRAGSID';
  const classified = (row: Row) => {
    if (!cell(kind, row, error)?.trim()) return 'none';
    return map(kind, row).find(([dimension]) => dimension === 'error')?.[1] ?? 'unknown';
  };
  const oldClasses = new Map<string, string>();
  for (const [id, row] of before) {
    const key = classified(row);
    oldClasses.set(id, key);
    const previous = count.get(key)!;
    previous.before++;
    if (!after.has(id)) previous.outgoing++;
  }
  for (const [id, row] of after) {
    const key = classified(row);
    const group = count.get(key)!;
    group.after++;
    const known = cell(kind, row, idField)?.trim();
    if (known) group.cases.add(known);
    const created = cell(kind, row, date)?.slice(0, 10);
    if (created) {
      const age = (Date.parse(execution) - Date.parse(created)) / 86400000;
      if (age >= 0) { group.ageSum += age; group.ageSample++; }
    }
    const earlier = oldClasses.get(id);
    if (!earlier) group.incoming++;
    else if (earlier !== key) {
      count.get(earlier)!.shiftOut++;
      group.shiftIn++;
    }
  }
  const metrics: Measures = {};
  for (const [code, group] of count) {
    if (comparable && group.before + group.incoming + group.shiftIn - group.outgoing - group.shiftOut !== group.after) {
      throw new Error('Die Bilanz der bestätigten Fehlerklassen ist widersprüchlich.');
    }
    const prefix = 'errorClass_' + code + '_';
    for (const field of movementFields) metrics[prefix + field] = comparable ? group[field] : null;
    metrics[prefix + 'after'] = group.after;
    metrics[prefix + 'contracts'] = group.cases.size;
    metrics[prefix + 'share'] = after.size ? group.after / after.size * 100 : null;
    metrics[prefix + 'ageMean'] = group.ageSample ? group.ageSum / group.ageSample : null;
    metrics[prefix + 'ageSample'] = group.ageSample;
  }
  return metrics;
}
