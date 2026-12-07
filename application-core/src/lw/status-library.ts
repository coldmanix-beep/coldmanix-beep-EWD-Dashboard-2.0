import { referenceTimestamp } from '../export-contract';
import type { Entry } from '../ka/ledger';
import { fail, digest, type FileWriter } from '../contracts';
import { cell, type Partition, type Row } from '../ka/schema';
import { seal, unseal } from '../ka/ledger';
export const flagFields=['Anfangsstatus','freigegeben','wartet_auf_extern','wartet_auf_intern','kritisch','Klärfall','verworfen','beendet_positiv','beendet_negativ','beendet'] as const;
export type StatusFlag=typeof flagFields[number];
export type StatusDefinition={id:string;name:string;process:string|null;processName:string|null;group:string|null;groupName:string|null;table:string|null;flags:Record<StatusFlag,boolean|null>;rank:string|null};
export type StatusLibrary={revision:string;importedAt:string;definitions:StatusDefinition[]};
export function threeState(text:string|null):boolean|null{if(text===null||text.trim()==='')return null;const t=text.trim().toLowerCase();if(['1','-1','true','wahr'].includes(t))return true;if(['0','false','falsch'].includes(t))return false;return fail('Ein Systemflag muss leer, True/False, -1/0 oder 1/0 enthalten.');}
export function statusDefinitions(rows:Row[]):StatusDefinition[]{const result:StatusDefinition[]=[],seen=new Set<string>(),confirm=trackReferenceRelations();for(const row of rows){const at=(field:string)=>cell('REF_001',row,field),id=at('ProzessStatus_ID');if(!id||seen.has(id))fail('Die Systemreferenz benötigt eindeutige ProzessStatus_ID.');seen.add(id);for(const [field,fk]of [['Prozess_ID','FX_ProzessDef:FXProzessID'],['ProzessGruppen_ID','FX_ProzessDef:FXProzessGruppenID'],['Tabellen-ID','FX_ProzessDef:TabellenID'],['Rechtebereich_ID','BenutzerBereichedef:BereichsID'],['Farbe_ID','ADFarbenDef:FarbID'],['Workflow-Aktions_ID','FX_WfAktionsDef:WfAktionsID'],['Benutzer_Rolle_ID','BenutzerDef_Rolle:DSID'],['Dokumentvorlage_ID','FX_DokuVorlagenDef:DokuID'],['Toolmanager-Konfiguration_ID','FX_TMKonfigDef:TMKonfigID']])if(at(field)&&at(fk)&&at(field)!==at(fk))fail('Redundanter Fremdschlüssel widerspricht dem Systemreferenzfeld '+field+'.');result.push({id,name:at('Prozess-Status_FS')??'',process:at('Prozess_ID'),processName:at('Prozess'),group:at('ProzessGruppen_ID'),groupName:at('Prozess-Gruppe'),table:at('Tabellen-ID'),rank:at('Reihenfolge'),flags:Object.fromEntries(flagFields.map(f=>[f,threeState(at(f))])) as StatusDefinition['flags']});confirm(result.at(-1)!);}return result;}
export function trackReferenceRelations() {
  const values = new Map<string, string>();
  function confirm(role: string, id: string | null, attribute: string | null) {
    if (!id || !attribute) return;
    const key = role + '/' + id, previous = values.get(key);
    if (previous !== undefined && previous !== attribute) {
      fail('Widersprüchliche Prozess-, Gruppen- oder Tabellenzuordnung in der Systemreferenz. Original bleibt erhalten.');
    }
    if (!values.has(key) && values.size >= 300_000) fail('Die Systemreferenz überschreitet das begrenzte Fremdschlüsselbudget.');
    values.set(key, attribute);
  }
  return (status: StatusDefinition) => {
    confirm('process-name', status.process, status.processName);
    confirm('process-group', status.process, status.group);
    confirm('process-table', status.process, status.table);
    confirm('group-name', status.group, status.groupName);
  };
}
type StatusIndex = {
  ids: Map<string, StatusDefinition | null>;
  labels: Map<string, StatusDefinition | null>;
};
const indexes = new WeakMap<StatusLibrary, StatusIndex>();

function statusIndex(library: StatusLibrary): StatusIndex {
  const existing = indexes.get(library);
  if (existing) return existing;
  const ids = new Map<string, StatusDefinition | null>();
  const labels = new Map<string, StatusDefinition | null>();
  for (const status of library.definitions) {
    ids.set(status.id, ids.has(status.id) ? null : status);
    if (!status.name) continue;
    for (const context of new Set([status.process, status.processName])) {
      if (!context) continue;
      const key = JSON.stringify([status.name, context]);
      labels.set(key, labels.has(key) ? null : status);
    }
  }
  const index = { ids, labels };
  indexes.set(library, index);
  return index;
}

export function lookupStatus(library: StatusLibrary | undefined, id: string, originalName = '', process = '') {
  if (!library) return null;
  const index = statusIndex(library);
  if (id) {
    const status = index.ids.get(id);
    return status && (!process || status.process === process || status.processName === process) ? status : null;
  }
  if (!originalName || !process) return null;
  return index.labels.get(JSON.stringify([originalName, process])) ?? null;
}

export function referenceFrom(parts:Partition[]):StatusLibrary|undefined{const refs=parts.filter(p=>p.kind==='REF_001').sort((a,b)=>a.execution.localeCompare(b.execution)||(referenceTimestamp(a.source?.originalName)??'').localeCompare(referenceTimestamp(b.source?.originalName)??'')||(a.knownAt??a.execution).localeCompare(b.knownAt??b.execution));if(!refs.length)return;const p=refs.at(-1)!;return {revision:p.provenanceHash??p.execution,importedAt:p.knownAt??p.execution,definitions:statusDefinitions(refs.filter(r=>r.execution===p.execution&&(r.knownAt??r.execution)===(p.knownAt??p.execution)&&r.provenanceHash===p.provenanceHash).flatMap(r=>r.rows))};}

export function activeReference(entries: readonly Entry[], pin?: { entry: string; hash: string } | null) {
  const available = entries.filter(entry => entry.kind === 'REF_001');
  if (pin) {
    const found = available.find(entry => entry.id === pin.entry && entry.hash === pin.hash);
    if (!found) fail('Die ausgewählte Systemreferenz ist im Datenbestand nicht mehr vorhanden.');
    return found;
  }
  return available.sort((a, b) => a.execution.localeCompare(b.execution) ||
    (referenceTimestamp(a.source?.originalName) ?? '').localeCompare(referenceTimestamp(b.source?.originalName) ?? '') ||
    a.importedAt.localeCompare(b.importedAt)).at(-1);
}
