import {geoPattern,geoHistory} from './geo';
import {lwPublicPattern,lwReleases} from './lw-release';
import { confirmationPattern } from './lw-confirmation';
import {lwSettingsPattern,readLwSettings} from './lw-settings';
import { digest, fail, hasKeys, isHash, isRecord, type FileReader, type FileWriter } from '../contracts';
import { roleFile, roleText } from '../files';
import { KaLedger, seal, unseal } from './ledger';
import { releases } from './publication';
import { verifyLwStage, stagePartPattern, stageReceiptPattern } from './lw-stage';
import { lwBaseRegistry, verifyLwBase, lwBaseManifestPattern, lwBasePartPattern } from './lw-base';
import { readLwHistory, historySummaryPattern } from './lw-history';
import type { ScratchHost } from './lw-key-buckets';
import { lwArchiveStates } from './lw-archive';
import { archiveEvidencePattern } from './intake-archive';

type Role = 'workspace' | 'results';
type Member = { role: Role; file: string; sha256: string };
const backupVersion=/^0\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/;
const manifestFile = 'ewd-ka-vollsicherung.json';
const roleFilePatterns: Record<Role, RegExp> = {
  workspace: /^ka-(?:performance-[a-f0-9]{32}-(?:start|end)|domain-047|profile|archive-[0-9]{13}-[a-f0-9]{32}-(?:prepared|removed)|(?:ref001|map|finance|freeze|week-(?:policy|run|backup|review))-[0-9]{13}-[a-f0-9]{32}|index-[0-9]{7}-[a-f0-9]{32}|part-[a-f0-9]{64}|policy-[0-9]{7}-[a-f0-9]{32}|log-[a-f0-9]{32}|draft-[0-9]{13}-[a-f0-9]{32}|batch-[a-f0-9]{32}(?:-[a-z0-9-]+)?|design-[0-9]{13}-[a-f0-9]{32}|model-[0-9]{13}-[a-f0-9]{32})\.json$/,
  results: /^ka-(?:profile|view-(?:[a-f0-9]{32}|[0-9]{7}-[a-f0-9]{32}\.ok))\.json$/,
};
const segment = (role: Role, name: string) => role + '--' + name;
const memberLimit = 200_000;
const allowed = (role: Role, name:string) => roleFilePatterns[role].test(name) || role==='results'&&lwPublicPattern.test(name) || role==='workspace' && (stageReceiptPattern.test(name)||stagePartPattern.test(name)||lwBaseManifestPattern.test(name)||lwBasePartPattern.test(name)||archiveEvidencePattern.test(name)||historySummaryPattern.test(name)||lwSettingsPattern.test(name)||geoPattern.test(name)||confirmationPattern.test(name));
async function managed(role:Role, folder:FileReader){
 const files=(await folder.names()).filter(name=>roleFilePatterns[role].test(name)||role==='results'&&lwPublicPattern.test(name)||role==='workspace'&&(archiveEvidencePattern.test(name)||lwSettingsPattern.test(name)||geoPattern.test(name)||confirmationPattern.test(name)));
 if(role==='workspace'){const lw=await lwBaseRegistry(folder);files.push(...lw.staged.files,...lw.files,...(await readLwHistory(folder,lw)).files);}
 return files.sort();
}
type Progress = (done: number, total: number) => void;

function verifyMembers(value: unknown): { members: Member[]; version: string } {
  if (!isRecord(value) || !hasKeys(value, ['schema', 'version', 'members']) || value.schema !== 'ewd-ka-system-backup-1' ||
      typeof value.version !== 'string' || !backupVersion.test(value.version) ||
      !Array.isArray(value.members) || !value.members.length || value.members.length > memberLimit) {
    return fail('Es fehlt ein gültiges Inhaltsverzeichnis der vollständigen Sicherung.');
  }
  const seen = new Set<string>();
  for (const member of value.members) {
    if (!isRecord(member) || !hasKeys(member, ['role', 'file', 'sha256']) ||
        (member.role !== 'workspace' && member.role !== 'results') || typeof member.file !== 'string' ||
        !allowed(member.role,member.file) || !isHash(member.sha256) || seen.has(segment(member.role, member.file))) {
      fail('Das Inhaltsverzeichnis enthält eine ungültige oder doppelte Datei.');
    }
    seen.add(segment(member.role, member.file));
  }
  return value as { members: Member[]; version: string };
}

async function verifiedHistory(folder: FileWriter,scratchOwner:ScratchHost=folder) {
  const ledger = await new KaLedger(folder).open();
  ledger.assertReadableHistory();
  const lw=await lwBaseRegistry(folder),staged=lw.staged;
  const geo=await geoHistory(folder);
  if (!ledger.entries.length && !staged.receipts.length && !geo.entries.length) fail('Die vollständige Sicherung benötigt mindestens einen gespeicherten Import.');
  const activeIds=new Set(lw.entries.map(e=>e.receipt.id));
  for(const receipt of staged.receipts)if(!activeIds.has(receipt.id))await verifyLwStage(folder,receipt);
  for(const {receipt,manifest} of lw.entries)await verifyLwBase(folder,receipt,manifest,undefined,scratchOwner);
  await lwArchiveStates(folder,lw.entries);
  await readLwHistory(folder,lw);
  await readLwSettings(folder);
  for(const name of (await folder.names()).filter(n=>confirmationPattern.test(n))){
    const text=await folder.read(name);
    if(name!=='ka-lw-confirmation-'+await digest(text)+'.json')fail('LW-Bestätigungsbeleg stimmt nicht mit seinem Namen überein.');
    await unseal(text);
  }
  const checked = new Set<string>();
  for (const entry of ledger.entries) {
    if (!checked.has(entry.payloadHash)) await ledger.load(entry);
    checked.add(entry.payloadHash);
  }
  return ledger;
}
async function verifiedResults(folder: FileReader) {
  await lwReleases(folder);
  const scan = await releases(folder);
  if (scan.rejected || scan.conflict) fail('Prüfen Sie die beschädigten oder widersprüchlichen Freigaben vor der vollständigen Sicherung.');
}

export async function fullBackup(workspace: FileWriter, results: FileReader | undefined, target: FileWriter,
  version: string, progress: Progress = () => {}) {
  if (!backupVersion.test(version)) fail('Unbekannte Programmversion für die Sicherung.');
  if ((await target.names()).length) fail('Wählen Sie für die vollständige Sicherung einen neuen leeren Ordner.');
  const sources = [{ role: 'workspace' as const, folder: workspace }, ...(results ? [{ role: 'results' as const, folder: results }] : [])];
  const manifest: Member[] = [];
  const members = await Promise.all(sources.map(async ({ role, folder }) => ({ role, folder, files: await managed(role,folder) })));
  const total = members.reduce((count, item) => count + item.files.length, 0);
  if (total > memberLimit) fail('Der Sicherungsordner würde zu viele Dateien enthalten.');
  let count = 0;
  for (const { role, folder, files } of members) {
    for (const file of files) {
      progress(count++, total);
      const text = await folder.read(file);
      if (role === 'workspace' && !file.startsWith('ka-part-')) await unseal(text);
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
  await verifiedHistory(view('workspace'),workspace);
  if (results) await verifiedResults(view('results'));
  for (const { role, folder, files } of members) {
    if (JSON.stringify(await managed(role,folder)) !== JSON.stringify(files)) {
      fail('Der Arbeitsstand hat sich während der Sicherung geändert. Wiederholen Sie die Sicherung in einem neuen Ordner.');
    }
  }
  const content = await seal({ schema: 'ewd-ka-system-backup-1', members: manifest, version });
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
    await read(item);
  }
  for (const [index, item] of members.entries()) {
    progress(index + members.length, 2 * members.length);
    const folder = item.role === 'workspace' ? workspace : results!;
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
