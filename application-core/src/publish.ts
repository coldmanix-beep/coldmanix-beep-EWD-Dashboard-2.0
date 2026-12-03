import {
  appVersion, digest, fail, json, newId, type BoardLayout, type FileWriter, type Partition, type ReleaseManifest,
} from './contracts';
import { commitName, partName, scanReleases, verifyRelease, type Marker } from './release';

export type Prepared = { marker: Marker; partitions: Record<string, string>; manifest: ReleaseManifest };

export async function prepareRelease(partitions: Partition[], layout: BoardLayout, generation: number,
  rollbackOf: string | null = null): Promise<Prepared> {
  const payloads: Record<string, string> = {};
  const parts = [];
  for (const part of partitions) {
    const text = json(part);
    payloads[part.date] = text;
    parts.push({ date: part.date, sha256: await digest(text) });
  }
  const manifest: ReleaseManifest = {
    schema: 'ewd-release-1', appVersion, id: newId(), generation, created: new Date().toISOString(), rollbackOf, layout, parts,
  };
  const manifestText = json(manifest);
  const marker = { manifest: manifestText, sha256: await digest(manifestText) };
  await verifyRelease(marker, async date => payloads[date]);
  return { marker, partitions: payloads, manifest };
}

export const viewerPackage = ({ marker, partitions }: Prepared) => json({ format: 'ewd-viewer-package-1', marker, partitions });

export async function publish(folder: FileWriter, prepared: Prepared, beforeCommit: () => Promise<void> = async () => {}) {
  const { manifest, marker, partitions } = prepared;
  for (const [date, text] of Object.entries(partitions)) await folder.create(partName(manifest.id, date), text);
  await verifyRelease(marker, date => folder.read(partName(manifest.id, date)));
  await beforeCommit();
  const current = await scanReleases(folder);
  if (current.conflicted || current.highestMarker >= manifest.generation) {
    fail('Der Ergebnisordner wurde inzwischen verändert. Aktualisieren Sie die Liste und stimmen Sie sich mit dem anderen Schreiber ab.');
  }
  const commit = commitName(manifest.id, manifest.generation);
  await folder.create(commit, json(marker));
  return verifyRelease(JSON.parse(await folder.read(commit)), date => folder.read(partName(manifest.id, date)));
}
