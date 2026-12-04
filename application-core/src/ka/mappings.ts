import { fail, hasKeys, isRecord, json, newId, type FileWriter } from '../contracts';
import { seal, unseal } from './ledger';
import { cell, type Row } from './schema';

export const dimensionLabels = { sector: 'Sparte', company: 'Gesellschaft', version: 'Vertragsversion',
  invoice: 'Rechnungsart', meter: 'Ableseart', error: 'Fehlerklasse' } as const;
export type Dimension = keyof typeof dimensionLabels;
export type Mappable = 'KA_001' | 'KA_003' | 'KA_005' | 'KA_006';
export const targets: Record<Dimension, Record<string, string>> = {
  sector: { strom: 'Strom', gas: 'Gas' },
  company: { a: 'Gesellschaft A', b: 'Gesellschaft B', c: 'Gesellschaft C', d: 'Gesellschaft D' },
  version: { a: 'Vertragsversion A', b: 'Vertragsversion B', c: 'Vertragsversion C', d: 'Vertragsversion D' },
  invoice: { jva: 'JVA', sr: 'SR', turnus: 'Turnusrechnung', schluss: 'Schlussrechnung' },
  meter: { a: 'Ablesegruppe A', b: 'Ablesegruppe B', c: 'Ablesegruppe C', d: 'Ablesegruppe D' },
  error: { a: 'Fehlerklasse A', b: 'Fehlerklasse B', c: 'Fehlerklasse C', d: 'Fehlerklasse D' },
};
export const mappingColumns: Record<Mappable, Partial<Record<Dimension, string>>> = {
  KA_001: { sector: 'VERTRAGSART', company: 'LIEFERANT', version: 'VERTRAGSVERSION', invoice: 'RECHNUNGSART' },
  KA_003: { sector: 'Sparte', company: 'Gesellschaft', version: 'VertragVersion', invoice: 'Rechnungsart', error: 'Fehlergrund' },
  KA_005: { sector: 'VERTRAGSART', version: 'VERTRAGSVERSION', meter: 'ABLESEART' },
  KA_006: { sector: 'VERTRAGSART', company: 'LIEFERANT', version: 'VERTRAGSVERSION', invoice: 'RECHNUNGSART', error: 'FEHLERGRUND' },
};
export type Mapping = { kind: Mappable; dimension: Dimension; raw: string; code: string; label?: string };
export const mappingFields = (metrics: readonly string[]) => Object.entries(targets).flatMap(([dimension, codes]) =>
  Object.keys(codes).flatMap(code => metrics.map(metric => facetField(dimension, code, metric))));
const direct = (kind: Mappable, dim: Dimension, raw: string) => {
  if (dim === 'sector' && kind === 'KA_003') return raw === 'Strom' ? 'strom' : raw === 'Gas' ? 'gas' : null;
  if (dim === 'invoice') return Object.entries(targets.invoice).find(([, label]) => label === raw)?.[0] ?? null;
  return null;
};
export const facetField = (dim: string, code: string, metric: string) => 'm_' + dim + '_' + code + '_' + metric;

export function approvedMap(value: unknown): Mapping {
  if (!isRecord(value) || !hasKeys(value, ['kind', 'dimension', 'raw', 'code', ...(Object.hasOwn(value, 'label') ? ['label'] : [])]) || typeof value.kind !== 'string' ||
      typeof value.dimension !== 'string' || !Object.hasOwn(mappingColumns, value.kind) ||
      !Object.hasOwn(dimensionLabels, value.dimension) || !mappingColumns[value.kind as Mappable][value.dimension as Dimension] ||
      typeof value.raw !== 'string' || !value.raw.trim() || value.raw.length > 512 || typeof value.code !== 'string' ||
      (value.code !== '' && !Object.hasOwn(targets[value.dimension as Dimension], value.code) && !(value.code === 'approved' && typeof value.label === 'string' && value.label.length > 0 && value.label.length <= 128 && !/[\x00-\x1f<>@]|https?:|\b\d{8,}\b/i.test(value.label)))) {
    return fail('Wählen Sie einen unterstützten Quellwert und eine erlaubte Gruppe.');
  }
  return value as Mapping;
}
const ruleKey = (rule: Pick<Mapping, 'kind' | 'dimension' | 'raw'>) => json([rule.kind, rule.dimension, rule.raw]);
const mapPattern = /^ka-map-[0-9]{13}-[a-f0-9]{32}\.json$/;

export async function readMappings(folder: FileWriter) {
  const names = (await folder.names()).filter(name => mapPattern.test(name)).sort();
  const rules = new Map<string, Mapping>();
  for (const name of names) {
    const rule = approvedMap(await unseal(await folder.read(name)));
    rules.set(ruleKey(rule), rule);
  }
  return { names, rules: [...rules.values()] };
}
export async function saveMapping(folder: FileWriter, value: unknown, known: string[]) {
  const rule = approvedMap(value);
  const current = (await folder.names()).filter(name => mapPattern.test(name)).sort();
  if (json(current) !== json(known)) fail('Die Zuordnung wurde in einer anderen Sitzung geändert. Öffnen Sie den Datenordner erneut.');
  const latest = Number(current.at(-1)?.slice(7, 20) ?? 0);
  const name = 'ka-map-' + Math.max(Date.now(), latest + 1) + '-' + newId() + '.json';
  const content = await seal(rule);
  await folder.create(name, content);
  if (await folder.read(name) !== content) fail('Die Zuordnung konnte nicht geprüft werden.');
  return readMappings(folder);
}
export function lookupMappings(rules: readonly Mapping[]) {
  const approved = new Map(rules.map(rule => [ruleKey(rule), rule.code]));
  return (kind: Mappable, row: Row) => Object.entries(mappingColumns[kind]).flatMap(([dim, column]) => {
    const raw = cell(kind, row, column)?.trim();
    if (!raw) return [];
    const key = ruleKey({ kind, dimension: dim as Dimension, raw });
    const code = approved.get(key) ?? direct(kind, dim as Dimension, raw);
    return code ? [[dim, code] as const] : [];
  });
}
