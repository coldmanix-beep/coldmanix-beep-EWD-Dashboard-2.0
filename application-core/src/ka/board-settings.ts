import { fail, hasKeys, isRecord, newId, type FileWriter } from '../contracts';
import { seal, unseal } from './ledger';
import { checkedStaff, type StaffPlan } from './planning';
import { checkedLayout, sections, type Placement, type Section } from './widget-config';

export type Design = { revision: number; boards: Partial<Record<Section, Placement[]>> };
export const defaultDesign: Design = { revision: 0, boards: {} };
const designPattern = /^ka-design-\d{13}-[a-f0-9]{32}\.json$/;
const modelPattern = /^ka-model-\d{13}-[a-f0-9]{32}\.json$/;

export function checkedDesign(value: unknown): Design {
  if (!isRecord(value) || !hasKeys(value, ['revision', 'boards']) || typeof value.revision !== 'number' ||
      !Number.isSafeInteger(value.revision) || value.revision < 0 || !isRecord(value.boards)) return fail('Das Board-Layout ist ungültig.');
  for (const [section, items] of Object.entries(value.boards)) {
    if (!Object.hasOwn(sections, section)) fail('Das Layout enthält ein unbekanntes Board.');
    checkedLayout(items);
  }
  return value as Design;
}

async function versions(folder: FileWriter, pattern: RegExp) {
  return (await folder.names()).filter(name => pattern.test(name)).sort();
}
async function save(folder: FileWriter, kind: 'design' | 'model', value: unknown, files: string[]) {
  const pattern = kind === 'design' ? designPattern : modelPattern;
  const known = await versions(folder, pattern);
  if (known.join() !== files.join()) fail('Der gespeicherte Stand hat sich geändert. Öffnen Sie den Datenordner erneut.');
  const latest = Number(files.at(-1)?.slice(kind.length + 4, kind.length + 17) ?? 0);
  const name = 'ka-' + kind + '-' + Math.max(Date.now(), latest + 1) + '-' + newId() + '.json';
  const content = await seal(value);
  await folder.create(name, content);
  if (await folder.read(name) !== content) fail('Die gespeicherte Version konnte nicht bestätigt werden.');
  return [...known, name];
}

export async function readBoardSettings(folder: FileWriter) {
  const designs = await versions(folder, designPattern), models = await versions(folder, modelPattern);
  const last = designs.at(-1);
  const result = new Map<string, StaffPlan>();
  for (const file of models) {
    const model = checkedStaff(await unseal(await folder.read(file)));
    result.set(model.month, model);
  }
  return { design: last ? checkedDesign(await unseal(await folder.read(last))) : defaultDesign,
    staffPlans: [...result.values()], designs, models };
}
export function storeDesign(folder: FileWriter, design: Design, files: string[]) {
  return save(folder, 'design', checkedDesign(design), files);
}
export function storeStaff(folder: FileWriter, plan: StaffPlan, files: string[]) {
  return save(folder, 'model', checkedStaff(plan), files);
}
