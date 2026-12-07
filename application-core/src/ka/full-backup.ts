import { hashFile } from '../csv-stream';
import { cubeBlockPattern } from './cube-blocks';
import { assignmentPattern } from './base-assignment';
import { checkpointPattern, inputReceiptPattern, runPattern } from './weekly';
import { slicePattern } from '../lw/sliced-history';
import { basePartPattern, multipartReceipts } from './base-parts';
import { digest, fail, hasKeys, isHash, isRecord, type FileReader, type FileWriter } from '../contracts';
import { roleFile, roleText } from '../files';
import { metricPattern } from '../io-metrics';
import { KaLedger, seal, txPattern, txPreparedPattern, unseal } from './ledger';
import { quarantinePattern, releaseIndex } from './publication';

type Role = 'workspace' | 'results';
type Member = { role: Role; file: string; sha256: string; preservedDraftBytes?: number };
const manifestFile = 'ewd-ka-vollsicherung.json';
const roleFilePatterns: Record<Role, RegExp> = {
  workspace: /^ka-(?:performance-[a-f0-9]{32}-(?:start|end)|domain-047|profile|archive-[0-9]{13}-[a-f0-9]{32}-(?:prepared|removed)|(?:platform|map|finance|freeze|week-(?:policy|run|backup|review))-[0-9]{13}-[a-f0-9]{32}|index-[0-9]{7}-[a-f0-9]{32}|part-[a-f0-9]{64}|policy-[0-9]{7}-[a-f0-9]{32}|log-[a-f0-9]{32}|draft-[0-9]{13}-[a-f0-9]{32}|batch-[a-f0-9]{32}(?:-[a-z0-9-]+)?|design-[0-9]{13}-[a-f0-9]{32}|model-[0-9]{13}-[a-f0-9]{32})\.json$/,
  results: /^ka-(?:profile|view-(?:[a-f0-9]{32}|[0-9]{7}-[a-f0-9]{32}\.ok))\.json$/,
};
const segment = (role: Role, name: string) => role + '--' + name;
const memberLimit = 200_000;
const archiveReceipt = /^ka-archive-[0-9]{13}-[a-f0-9]{32}-(?:prepared|removed)\.json$/;
const emptyAttemptPatterns = [archiveReceipt, txPreparedPattern, txPattern, checkpointPattern, runPattern, metricPattern];
const knownFile = (role: Role, name: string) => roleFilePatterns[role].test(name) ||
  role === 'workspace' && (assignmentPattern.test(name)||basePartPattern.test(name) || inputReceiptPattern.test(name) || checkpointPattern.test(name) || txPreparedPattern.test(name)) ||
  role === 'results' && (cubeBlockPattern.test(name)||slicePattern.test(name) || quarantinePattern.test(name));
const managed = (role: Role, files: string[]) => files.filter(name => knownFile(role, name)).sort();
type Progress = (done: number, total: number) => void;

const oldDraft = /^ka-draft-[0-9]{13}-[a-f0-9]{32}\.json$/;
const draftReadLimit = 192 * 1024 * 1024;
const backupBlock = 4 * 1024 * 1024;
const backupPiece = (file: string, index: number) => segment('workspace',file) + '.block-' + index;

// Oversized legacy drafts are private evidence. Preserve their original bytes.
// They are never decoded, trusted as releases or used to resume a calculation.
async function draftBackupBlob(source: FileReader, member: Member) {
  if (!source.blob) return fail('Für diesen alten Entwurf wird ein lokaler Sicherungsordner benötigt.');
  const size = member.preservedDraftBytes!;
  const pieces: Blob[] = [];
  for (let offset=0; offset<size; offset+=backupBlock) {
    const part = await source.blob(backupPiece(member.file,pieces.length));
    if (part.size !== Math.min(backupBlock,size-offset)) fail('Ein Sicherungsabschnitt des alten Entwurfs ist unvollständig.');
    pieces.push(part);
  }
  const blob = new Blob(pieces);
  if (await hashFile(blob) !== member.sha256) fail('Die Prüfsumme des gesicherten alten Entwurfs stimmt nicht.');
  return blob;
}

function verifyMembers(value: unknown): { members: Member[]; version: string } {
  if (!isRecord(value) || !hasKeys(value, ['schema', 'version', 'members']) || !['ewd-ka-system-backup-1','ewd-ka-system-backup-2'].includes(String(value.schema)) ||
      typeof value.version !== 'string' || !/^0\.\d+\.\d+(?:-alpha\.\d+)?$/.test(value.version) ||
      !Array.isArray(value.members) || !value.members.length || value.members.length > memberLimit) {
    return fail('Es fehlt ein gültiges Inhaltsverzeichnis der vollständigen Sicherung.');
  }
  const seen = new Set<string>();
  for (const member of value.members) {
    if (!isRecord(member) || !hasKeys(member, ['role', 'file', 'sha256', ...(Object.hasOwn(member,'preservedDraftBytes')?['preservedDraftBytes']:[])]) ||
        Object.hasOwn(member,'preservedDraftBytes') && (value.schema !== 'ewd-ka-system-backup-2' || member.role !== 'workspace' ||
          !oldDraft.test(String(member.file)) || !Number.isSafeInteger(member.preservedDraftBytes) ||
          Number(member.preservedDraftBytes) <= draftReadLimit || Math.ceil(Number(member.preservedDraftBytes)/backupBlock) > memberLimit) ||
        (member.role !== 'workspace' && member.role !== 'results') || typeof member.file !== 'string' ||
        !knownFile(member.role, member.file) || !isHash(member.sha256) || seen.has(segment(member.role, member.file))) {
      fail('Das Inhaltsverzeichnis enthält eine ungültige oder doppelte Datei.');
    }
    seen.add(segment(member.role, member.file));
  }
  return value as { members: Member[]; version: string };
}

async function verifiedHistory(folder: FileWriter) {
  const ledger = await new KaLedger(folder).open();
  ledger.assertReadableHistory();
  const entries = [...ledger.entries, ...(await multipartReceipts(folder)).map(receipt => receipt.entry)];
  if (!entries.length) fail('Die vollständige Sicherung benötigt mindestens einen gespeicherten Import.');
  const checked = new Set<string>(), reachable = new Set<string>();
  for (const entry of entries) {
    if (checked.has(entry.payloadHash)) continue;
    reachable.add('ka-part-' + entry.payloadHash + '.json');
    for await (const part of ledger.parts(entry)) reachable.add('ka-part-' + part.entry.payloadHash + '.json');
    checked.add(entry.payloadHash);
  }
  return reachable;
}
async function verifiedResults(folder: FileReader) {
  const scan = await releaseIndex(folder, undefined, true);
  if (scan.rejected || scan.conflict) fail('Prüfen Sie die beschädigten oder widersprüchlichen Freigaben vor der vollständigen Sicherung.');
}

export async function fullBackup(workspace: FileWriter, results: FileReader | undefined, target: FileWriter,
  version: string, progress: Progress = () => {}) {
  if ((await target.names()).length) fail('Wählen Sie für die vollständige Sicherung einen neuen leeren Ordner.');
  const sources = [{ role: 'workspace' as const, folder: workspace }, ...(results ? [{ role: 'results' as const, folder: results }] : [])];
  const manifest: Member[] = [];
  const reachable = await verifiedHistory(workspace);

  const members = await Promise.all(sources.map(async ({ role, folder }) => ({ role, folder, allFiles:managed(role,await folder.names()),files: managed(role, await folder.names()).filter(n=>role!=='workspace'||!n.startsWith('ka-part-')||reachable.has(n)) })));
  const total = members.reduce((count, item) => count + item.files.length, 0);
  if (total > memberLimit) fail('Der Sicherungsordner würde zu viele Dateien enthalten.');
  let count = 0;
  for (const { role, folder, files } of members) {
    for (const file of files) {
      progress(count++, total);
      const legacy = role === 'workspace' && oldDraft.test(file) ? await folder.blob?.(file) : undefined;
      if (legacy && legacy.size > draftReadLimit) {
        if (!target.createBlob || !target.blob || Math.ceil(legacy.size/backupBlock)>memberLimit) fail('Der alte Entwurf kann hier nicht vollständig abschnittsweise gesichert werden.');
        const member: Member = {role,file,sha256:await hashFile(legacy),preservedDraftBytes:legacy.size};
        for (let offset=0;offset<legacy.size;offset+=backupBlock) {
          await target.createBlob(backupPiece(file,offset/backupBlock),legacy.slice(offset,offset+backupBlock));
        }
        await draftBackupBlob(target,member);
        manifest.push(member);
        continue;
      }
      const text = await folder.read(file);
      // verifiedHistory already checks that each empty register entry has an intact prepared record.
      const emptyAttempt = text === '' && emptyAttemptPatterns.some(pattern=>pattern.test(file));
      if (role === 'workspace' && !file.startsWith('ka-part-') && !emptyAttempt) await unseal(text);
      const sha256 = await digest(text), name = segment(role, file);
      if (file.startsWith('ka-part-') && !file.endsWith(sha256 + '.json')) fail('Eine gespeicherte Partition ist beschädigt.');
      await target.create(name, text);
      if (await digest(await target.read(name)) !== sha256) fail('Ein Sicherungsteil konnte nicht bestätigt werden.');
      manifest.push({ role, file, sha256 });
    }
  }
  const view = (role: Role): FileWriter => ({
    async names() { return manifest.filter(item => item.role === role).map(item => item.file); },
    read(name) { return target.read(segment(role, name)); },
    async create() { fail('Die Sicherung kann hier nur geprüft werden.'); },
  });
  await verifiedHistory(view('workspace'));
  if (results) await verifiedResults(view('results'));
  for (const { role, folder, allFiles } of members) {
    if (JSON.stringify(managed(role, await folder.names())) !== JSON.stringify(allFiles)) {
      fail('Der Arbeitsstand hat sich während der Sicherung geändert. Wiederholen Sie die Sicherung in einem neuen Ordner.');
    }
  }
  const content = await seal({ schema: manifest.some(member=>member.preservedDraftBytes) ? 'ewd-ka-system-backup-2' : 'ewd-ka-system-backup-1', members: manifest, version });
  await target.create(manifestFile, content);
  if (await target.read(manifestFile) !== content) fail('Das Inhaltsverzeichnis konnte nicht bestätigt werden.');
  progress(total, total);
  return manifest.length;
}

export async function fullRestore(source: FileReader, workspace: FileWriter, results?: FileWriter, progress: Progress = () => {}) {
  const { members, version } = verifyMembers(await unseal(await source.read(manifestFile)));
  if ((await workspace.names()).length || (await results?.names())?.length) {
    fail('Wählen Sie für die Wiederherstellung getrennte und vollständig leere Ordner.');
  }
  if (members.some(({ role }) => role === 'results') && !results) fail('Diese Sicherung enthält Freigaben. Wählen Sie auch einen leeren Ergebnisordner.');
  const read = async (item: Member) => {
    const text = await source.read(segment(item.role, item.file));
    if (await digest(text) !== item.sha256) fail('Ein Sicherungsteil fehlt oder ist verändert. Öffnen Sie eine intakte Sicherung.');
    return text;
  };
  for (const [index, item] of members.entries()) {
    progress(index, 2 * members.length);
    if (item.preservedDraftBytes) await draftBackupBlob(source,item);
    else await read(item);
  }
  for (const [index, item] of members.entries()) {
    progress(index + members.length, 2 * members.length);
    const folder = item.role === 'workspace' ? workspace : results!;
    if (item.preservedDraftBytes) {
      if (!folder.createBlob || !folder.blob) fail('Ein lokaler Zielordner für den alten Entwurf ist erforderlich.');
      await folder.createBlob(item.file,await draftBackupBlob(source,item));
      if (await hashFile(await folder.blob(item.file))!==item.sha256) fail('Der alte Entwurf konnte nach Wiederherstellung nicht bestätigt werden.');
      continue;
    }
    await folder.create(item.file, await read(item));
    if (await digest(await folder.read(item.file)) !== item.sha256) fail('Eine wiederhergestellte Datei konnte nicht bestätigt werden.');
  }
  await verifiedHistory(workspace);
  if (results) {
    await verifiedResults(results);
    await results.create(roleFile, roleText('results'));
  }
  await workspace.create(roleFile, roleText('workspace'));
  progress(2 * members.length, 2 * members.length);
  return { files: members.length, version };
}

export async function backupIncludesResults(source: FileReader) {
  return verifyMembers(await unseal(await source.read(manifestFile))).members.some(member => member.role === 'results');
}
