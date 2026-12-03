import {
  appVersion, companies, sectors, digest, fail, has, hasKeys, isCount, isDate, isHash, isId, isLayout, isRecord,
  type FileReader, type Partition, type ReleaseManifest, type VerifiedRelease,
} from './contracts';

export const commitName = (id: string, generation: number) =>
  'commit-' + String(generation).padStart(7, '0') + '-' + id + '.json';
export const partName = (id: string, date: string) => 'release-' + id + '-' + date + '.json';

function parseManifest(text: string): ReleaseManifest {
  const value: unknown = JSON.parse(text);
  if (!isRecord(value) || !hasKeys(value, ['schema', 'appVersion', 'id', 'generation', 'created', 'rollbackOf', 'layout', 'parts']) ||
      value.schema !== 'ewd-release-1' || value.appVersion !== appVersion || !isId(value.id) ||
      !isCount(value.generation) || !value.generation || !isLayout(value.layout) ||
      typeof value.created !== 'string' || !/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.created) ||
      !Number.isFinite(Date.parse(value.created)) ||
      !(value.rollbackOf === null || isId(value.rollbackOf)) ||
      !Array.isArray(value.parts) || !value.parts.length || value.parts.length > 1000) fail('Die Versionsbeschreibung ist ungültig.');
  let date = '';
  for (const part of value.parts) {
    if (!isRecord(part) || !hasKeys(part, ['date', 'sha256']) || !isDate(part.date) || part.date <= date || !isHash(part.sha256)) {
      fail('Die Liste der Ergebnisdateien ist ungültig.');
    }
    date = part.date;
  }
  return value as ReleaseManifest;
}

function readPartition(text: string, date: string, previous: string | null): Partition {
  const value: unknown = JSON.parse(text);
  if (!isRecord(value) || !hasKeys(value, ['date', 'previous', 'groups']) || value.date !== date || value.previous !== previous ||
      !Array.isArray(value.groups) || value.groups.length < 1 || value.groups.length > companies.length * sectors.length) {
    fail('Eine Ergebnisdatei hat ein ungültiges Format.');
  }
  const seen = new Set<string>();
  for (const row of value.groups) {
    if (!isRecord(row) || !hasKeys(row, ['company', 'sector', 'stock', 'arrivals', 'departures']) ||
        !has(companies, row.company) || !has(sectors, row.sector) || !isCount(row.stock) ||
        !(row.arrivals === null || isCount(row.arrivals) && row.arrivals <= row.stock) ||
        !(row.departures === null || isCount(row.departures)) ||
        (row.arrivals === null) !== (row.departures === null) ||
        (!previous && row.arrivals !== null)) fail('Die Ergebnisdatei enthält unzulässige Felder oder Werte.');
    const key = row.company + '/' + row.sector;
    if (seen.has(key)) fail('Eine Ergebnisgruppe ist doppelt.');
    seen.add(key);
  }
  return value as Partition;
}

export type Marker = { manifest: string; sha256: string };
export async function verifyRelease(marker: unknown, load: (date: string) => Promise<string>): Promise<VerifiedRelease> {
  if (!isRecord(marker) || !hasKeys(marker, ['manifest', 'sha256']) ||
      typeof marker.manifest !== 'string' || marker.manifest.length > 100_000 || !isHash(marker.sha256) ||
      await digest(marker.manifest) !== marker.sha256) fail('Die Prüfsumme der Version stimmt nicht.');
  const manifest = parseManifest(marker.manifest);
  const partitions: Partition[] = [];
  for (const part of manifest.parts) {
    const text = await load(part.date);
    if (text.length > 4096 || await digest(text) !== part.sha256) fail('Eine Ergebnisdatei ist unvollständig oder verändert.');
    const previous = partitions.at(-1)?.date ?? null;
    partitions.push(readPartition(text, part.date, previous));
  }
  return { manifest, partitions };
}

export async function scanReleases(folder: FileReader) {
  const valid: VerifiedRelease[] = [];
  let rejected = 0;
  let highestMarker = 0;
  const names = await folder.names();
  const markers = new Set<string>();
  for (const name of names) {
    const match = /^commit-(\d{7})-([a-f0-9]{32})\.json$/.exec(name);
    if (!match) continue;
    const [, sequence, id] = match;
    markers.add(id);
    highestMarker = Math.max(highestMarker, Number(sequence));
    try {
      const current = await verifyRelease(JSON.parse(await folder.read(name)), date => folder.read(partName(id, date)));
      if (current.manifest.id !== id || current.manifest.generation !== Number(sequence)) fail('Die Versionsnummer stimmt nicht.');
      valid.push(current);
    } catch { rejected++; }
  }
  const drafts = new Set<string>();
  for (const name of names) {
    const match = /^release-([a-f0-9]{32})-20\d\d-\d\d-\d\d\.json$/.exec(name);
    if (match && !markers.has(match[1])) drafts.add(match[1]);
  }
  valid.sort((a, b) => b.manifest.generation - a.manifest.generation || a.manifest.id.localeCompare(b.manifest.id));
  const counts = new Map<number, number>();
  for (const { manifest } of valid) counts.set(manifest.generation, (counts.get(manifest.generation) ?? 0) + 1);
  const conflicted = valid.some(({ manifest }) => counts.get(manifest.generation)! > 1);
  return { valid, rejected, staged: drafts.size, conflicted, highestMarker };
}

export async function openPackage(text: string): Promise<VerifiedRelease> {
  const pkg: unknown = JSON.parse(text);
  if (!isRecord(pkg) || !hasKeys(pkg, ['format', 'marker', 'partitions']) ||
      pkg.format !== 'ewd-viewer-package-1' || !isRecord(pkg.partitions)) fail('Wählen Sie ein veröffentlichtes Dashboard-Paket.');
  const parts = pkg.partitions;
  const release = await verifyRelease(pkg.marker, async date => {
    const payload = parts[date];
    if (typeof payload !== 'string') return fail('Eine Ergebnisdatei fehlt.');
    return payload;
  });
  if (Object.keys(parts).length !== release.partitions.length) fail('Das Paket enthält zusätzliche Daten.');
  return release;
}
