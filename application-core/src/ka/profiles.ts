import { fail, hasKeys, isId, isRecord, json, newId, type FileReader, type FileWriter } from '../contracts';
import { roleFile } from '../files';
import { seal, unseal } from './ledger';

export type Profile = 'synthetic' | 'pilot';
export type Scope = { profile: 'pilot'; id: string };
export const profileFile = 'ka-profile.json';
export const profileLabel = (profile: Profile) => profile === 'pilot' ? 'Lokaler Echtdatenpilot' : 'Synthetischer Test';

export async function readScope(folder: FileReader) {
  if (!(await folder.names()).includes(profileFile)) return null;
  const value = await unseal(await folder.read(profileFile));
  if (!isRecord(value) || !hasKeys(value, ['profile', 'id']) || value.profile !== 'pilot' || !isId(value.id)) {
    return fail('Die Kennzeichnung des lokalen Pilotordners ist ungültig.');
  }
  return value as Scope;
}

export async function initPilot(folder: FileWriter, id = newId(), programs: readonly string[] = []) {
  const names = await folder.names();
  const existing = await readScope(folder);
  if (existing) return existing;
  if (names.some(name => name !== roleFile && !programs.includes(name))) return fail('Der lokale Echtdatenpilot benötigt neue, getrennte Ordner.');
  const scope: Scope = { profile: 'pilot', id };
  await folder.create(profileFile, await seal(scope));
  if (json(await readScope(folder)) !== json(scope)) fail('Die Pilotkennung konnte nicht bestätigt werden.');
  return scope;
}

export async function checkScope(folder: FileReader, scope: Scope | null) {
  if (json(await readScope(folder)) !== json(scope)) fail('Der Ordner gehört zu einem anderen Betriebsprofil oder Pilotstand.');
}
