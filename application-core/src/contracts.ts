export const appVersion = '0.2.0';
export const companies = ['TEST-NORD', 'TEST-SÜD'] as const;
export const sectors = ['STROM', 'GAS'] as const;
export type Company = typeof companies[number];
export type Sector = typeof sectors[number];
export type ViewRow = {
  company: Company;
  sector: Sector;
  stock: number;
  arrivals: number | null;
  departures: number | null;
};
export type Partition = { date: string; previous: string | null; groups: ViewRow[] };
export type Filter = { from: string; to: string; company: string; sector: string };
export type WidgetDefinition = {
  id: 'stock' | 'series' | 'bars' | 'movement' | 'table';
  title: string;
};
export type BoardDefinition = { id: string; title: string; widgets: readonly WidgetDefinition['id'][] };
export type BoardLayout = 'compact' | 'wide';
export type ReleaseManifest = {
  schema: 'ewd-release-1';
  appVersion: typeof appVersion;
  id: string;
  generation: number;
  created: string;
  rollbackOf: string | null;
  layout: BoardLayout;
  parts: { date: string; sha256: string }[];
};
export type VerifiedRelease = { manifest: ReleaseManifest; partitions: Partition[] };
export type FileReader = {
  blob?(name: string): Promise<Blob>;
  names(): Promise<string[]>;
  read(name: string, limitBytes?: number): Promise<string>;
};
export type FileWriter = FileReader & {
  createBlob?(name: string, value: Blob): Promise<void>;
  create(name: string, value: string): Promise<void>;
  completeEmpty?(name: string, value: string): Promise<void>;
};
export function fail(message: string): never { throw new Error(message); }
export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
export function isLayout(value: unknown): value is BoardLayout { return value === 'compact' || value === 'wide'; }
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));
export const hasKeys = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
export const has = <T>(values: readonly T[], value: unknown): value is T => values.includes(value as T);
export const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
export const isHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const newId = () => crypto.randomUUID().replaceAll('-', '');
export const json = (value: unknown) => JSON.stringify(value);
export const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000;
export async function digest(data: string | ArrayBuffer): Promise<string> {
  const input = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', input)),
    byte => byte.toString(16).padStart(2, '0')).join('');
}
