/** P5A #43: private, disposable import validation. No ledger/write/release. */
import { calendarDate, identifyExport, lwProfiles, lwStagingCatalog, matchLwHeader, nativeLwContract, validateExportContract } from '../export-contract';
import { CsvRecordScanner, type CsvRecord } from '../csv-records';
import { readVerifiedCsv, type CsvReadOptions, type VerifiedCsvRead } from '../csv-encoding';
import { localDate, type Progress } from './schema';
import { resolveStatus, type StatusRow } from './ref001';
import { KeyBuckets, exactParents } from './lw-key-buckets';
import type { FileWriter } from '../contracts';
import type { LwProfile, LwRevision } from '../lw-import-profiles';

export type LwReference = { version: string; rows: StatusRow[] };
type DateAudit = { first: string | null; last: string | null; valid: number; missing: number; invalid: number; future: number };
type StatusAudit = { field: string; notCollected: number; missing: number; noReference: number; unknown: number; conflict: number; matched: number };
type RelationAudit = { role: string; field: string; links: number; missingParentRows: number; invalidIdRows: number };
export type LwPreview = {
  source: string; revision: number; columns: number; role: 'BASE' | 'REGULAR'; asOf: string;
  strategy: string; completeness: 'NOT_PROVEN'; encoding: string; bytes: number; sha256: string;
  readRows: number; distinctParents: number; repeatedParentRows: number; conflictingParents: number;
  dateRoles: Record<string, DateAudit>; status: StatusAudit[]; referenceVersion: string | null;
  relations: RelationAudit[]; geo: { collected: boolean; unique: number | null; conflicting: number | null; withoutValidPair: number | null; invalidPairRows: number | null };
  scope: { field:string; eligible:number; other:number; unknown:number; conflicting:number } | null;
  warnings: string[];
};
const idPattern = /^\d{1,64}$/;
const emptyDate = (): DateAudit => ({first:null,last:null,valid:0,missing:0,invalid:0,future:0});
function dateValue(value: string) {
  if (calendarDate(value)) return value;
  return localDate(value)?.slice(0,10) ?? null;
}
function addDate(a: DateAudit, value: string, asOf: string) {
  if (!value) {a.missing++;return;}
  const day=dateValue(value);
  if (!day) {a.invalid++;return;}
  a.valid++;
  if (!a.first || day<a.first) a.first=day;
  if (!a.last || day>a.last) a.last=day;
  if (day>asOf) a.future++;
}
const parentField: Record<string,string> = {cancellation_response:'KUENDIGUNG_ID',registration_response:'ANMELDUNG_ID'};
const additionalParentFields = ['SPARTE','KATEGORIE_CODE','CRM_KATEGORIE','NAKATEGORIE','NATRANSAKTIONSGRUND'];

/** The active KA catalog stays unchanged. LW uses the same filename contract,
 * shared scanner and existing worker; only a verified aggregate is returned.
 * LW003 parent keys are reduced in bounded private scratch partitions; other
 * per-file audit sets retain their original profile limits. */
export async function previewLw(file: File, reference?: LwReference, progress: Progress=()=>{}, options: Pick<CsvReadOptions,'chunkBytes'|'signal'|'expectedSha256'>&{scratch?:FileWriter}={}): Promise<LwPreview> {
  return auditLwStream(file.name,file.size,reference,consume=>readVerifiedCsv(file,consume,{...options,progress:(phase,n,total)=>progress(phase==='inspect'?'Original und Zeichensatz prüfen':'CSV-Struktur und Originalhash prüfen',n,total)}),undefined,options.scratch,options.signal,(done,total)=>progress('LW-Schluesselpartitionen abgleichen',done,total));
}

/** Shared schema/audit path for the original file and verified Alpha.1 parts.
 * Consumers may create uncommitted private parts only; the verified result and
 * final scanner completion must both succeed before any activation. */
export async function auditLwStream(name:string,size:number,reference:LwReference|undefined,
  read:(consume:(chunk:string)=>Promise<void>)=>Promise<VerifiedCsvRead>,
  accept?:(profile:LwProfile,revision:LwRevision,fields:string[],line:number)=>void|Promise<void>,scratch?:FileWriter,signal?:AbortSignal,keyProgress?:(done:number,total:number)=>void):Promise<LwPreview>{
  const identity=identifyExport(name,lwStagingCatalog);
  const profile=identity && lwProfiles.find(p=>p.id===identity.id);
  if(!identity || !profile) throw new Error('LW-Dateiname nicht erkannt. Verwenden Sie den registrierten Langnamen mit gültigem ISO-Quellstichtag.');
  if(!size || size>profile.maxBytes) throw new Error('LW-Datei leer oder größer als die Profilgrenze von '+profile.maxBytes/1048576+' MiB.');
  const scanner=new CsvRecordScanner(Math.max(...profile.revisions.map(r=>r.columns.length))-1);
  const refIndex=reference ? new Map(reference.rows.map(r=>[r.id,r])) : undefined;
  let revision:LwRevision|undefined, indices:Map<string,number>|undefined;
  let readRows=0,invalidPairRows=0;
  let dates:Record<string,DateAudit>={},dateFields:Record<string,string>={};
  let status:StatusAudit[]=[],relationStates:{audit:RelationAudit;keys:Set<string>;parentColumn:string|null}[]=[];
  let geoCollected=false;
  // LW003 uses the exact external reduction even for unsorted and repeated IDs.
  const external=profile.id==='LW_003'?new KeyBuckets<string>(scratch,signal):undefined;
  if(external&&!scratch&&size>8*1024*1024)throw new Error('LW_003 benoetigt den geschuetzten Schluesselarbeitsordner.');
  const parentSignatures=new Map<string,string>(),conflicts=new Set<string>();
  const geo=new Map<string,string>(),geoConflict=new Set<string>();
  let parentColumns:string[]=[];
  const scopeField=profile.id==='LW_006'?'CRM_KATEGORIE':profile.id==='LW_007'?'IST_KUENDIGUNG':null;
  const scopeStates=new Map<string,number>();
  const consumeRecord=async({fields,line}:CsvRecord)=>{
    if(!revision){
      const matched=matchLwHeader(profile,fields);
      if(!matched)throw new Error('Zeile 1: LW-Kopfzeile entspricht keiner registrierten Revision. Original unverändert lassen.');
      revision=matched;indices=new Map(matched.columns.map((c,i)=>[c,i]));
      const contract=validateExportContract(nativeLwContract(profile,matched));dateFields=contract.dateRoles;
      dates=Object.fromEntries(Object.keys(dateFields).map(k=>[k,emptyDate()]));
      status=profile.statusFields.map(field=>({field,notCollected:0,missing:0,noReference:0,unknown:0,conflict:0,matched:0}));
      relationStates=Object.entries(profile.relations).map(([role,field])=>({audit:{role,field,links:0,missingParentRows:0,invalidIdRows:0},keys:new Set<string>(),parentColumn:parentField[role]??(profile.id==='LW_006'&&role==='response'?'KUENDIGUNG_ID':null)}));
      geoCollected=indices.has('LIEFERSTELLE_PLZ')&&indices.has('LIEFERSTELLE_ORT');
      parentColumns=[profile.creationField,...additionalParentFields,...(profile.id==='LW_002'||profile.id==='LW_003'?['FXPROZESSSTATUSID','FXPROZESSID','FXPROZESSGRUPPENID']:profile.id==='LW_005'?['CRM_STATUS_ID']:profile.id==='LW_006'?['CRM_STATUSID']:['EINGANG_PROZESSSTATUSID'])].filter(f=>indices!.has(f));
      return;
    }
    if(fields.length===1 && fields[0]==='')return;
    if(++readRows>profile.maxRows)throw new Error('LW-Datei überschreitet die registrierte Anzahl logischer Datensätze.');
    if(fields.length!==revision.columns.length)throw new Error('Zeile '+line+': Spaltenzahl entspricht nicht der registrierten LW-Revision.');
    const at=(name:string)=>{const index=indices!.get(name);return index===undefined?'':fields[index].trim();};
    const key=at(profile.key);
    if(!idPattern.test(key))throw new Error('Zeile '+line+', Spalte '+profile.key+': Pflichtschlüssel fehlt oder ist keine numerische Text-ID (max. 64 Stellen).');
    if(scopeField){
      const raw=at(scopeField).toUpperCase();
      const state=profile.id==='LW_006'?raw==='E02'?1:raw?2:4:raw==='1'?1:raw==='0'?2:4;
      scopeStates.set(key,(scopeStates.get(key)??0)|state);
    }
    const signature=JSON.stringify(parentColumns.map(at));
    if(external){const pending=external.add(key,signature);if(pending)await pending;}
    else if(!parentSignatures.has(key))parentSignatures.set(key,signature);
    else if(parentSignatures.get(key)!==signature)conflicts.add(key);
    for(const [role,field] of Object.entries(dateFields))addDate(dates[role],at(field),identity.asOf);
    for(const item of status){
      if(!indices!.has(item.field)){item.notCollected++;continue;}
      const value=at(item.field);
      if(!value){item.missing++;continue;}
      if(!refIndex){item.noReference++;continue;}
      const result=resolveStatus(refIndex,value,item.field==='FXPROZESSSTATUSID'?at('FXPROZESSID'):'',item.field==='FXPROZESSSTATUSID'?at('FXPROZESSGRUPPENID'):'');
      if(result.state==='zugeordnet')item.matched++;
      else if(result.state==='Konflikt')item.conflict++;
      else if(result.state==='unbekannt')item.unknown++;
      else item.missing++;
    }
    for(const state of relationStates){
      const value=at(state.audit.field);
      if(!value)continue;
      if(!idPattern.test(value)){state.audit.invalidIdRows++;continue;}
      const parent=state.parentColumn?at(state.parentColumn):null;
      if(state.parentColumn&&(!parent||!idPattern.test(parent))){state.audit.missingParentRows++;continue;}
      // A reference response is tied to its outgoing process where supplied.
      // The same IDs in different parents do not collapse into one relation.
      state.keys.add(JSON.stringify([key,parent,value]));
    }
    if(geoCollected){
      const plz=at('LIEFERSTELLE_PLZ'),place=at('LIEFERSTELLE_ORT');
      if(/^\d{5}$/.test(plz)&&place){
        const pair=JSON.stringify([plz,place.normalize('NFC').replace(/\s+/g,' ').toLocaleLowerCase('de-DE')]);
        if(!geo.has(key))geo.set(key,pair);
        else if(geo.get(key)!==pair)geoConflict.add(key);
      }else if(plz||place)invalidPairRows++;
    }
    if(accept)await accept(profile,revision,fields,line);
  };
  const verified=await read(async chunk=>{for(const r of scanner.feed(chunk))await consumeRecord(r);});
  if(verified.bytes!==size)throw new Error('LW-Lesemenge stimmt nicht mit Original überein.');
  for(const record of scanner.finish())await consumeRecord(record);
  if(!revision)throw new Error('Zeile 1: Kopfzeile fehlt.');
  const finalRevision:LwRevision=revision;
  const scope=scopeField?{field:scopeField,eligible:0,other:0,unknown:0,conflicting:0}:null;
  if(scope)for(const state of scopeStates.values()){
    if((state&3)===3)scope.conflicting++;
    else if(state&4)scope.unknown++;
    else if(state===1)scope.eligible++;
    else scope.other++;
  }
  const totals=external?await exactParents(external,keyProgress):{count:parentSignatures.size,conflicts:conflicts.size};
  const warnings:string[]=[];
  if(scope&&(scope.unknown||scope.conflicting))warnings.push('Fachlicher Geltungsbereich nicht für alle Haupt-IDs eindeutig belegt.');
  if(!readRows)warnings.push('Nur Kopfzeile: keine Geschäftsdatensätze; keine Aussage über Bestand oder Vollständigkeit.');
  if(totals.conflicts)warnings.push('Widersprüchliche Kopffelder innerhalb gleicher Haupt-ID: vor späterer Übernahme fachlich prüfen.');
  if((profile.id==='LW_002'||profile.id==='LW_003')&&totals.count!==readRows)warnings.push('Mehrfachzeilen bei erwarteten Einzelvorgängen: keine automatische Bereinigung.');
  if(dates.created.missing||dates.created.invalid||dates.created.future)warnings.push('Fehlende, ungültige oder nach Quellstichtag angelegte Vorgänge: Zeitbezug prüfen.');
  if(Object.values(dates).some(a=>a.invalid))warnings.push('Mindestens ein geprüftes Zeitfeld enthält ungültige Datumsangaben.');
  if(!reference)warnings.push('Keine aktive REF_001-Version: Statuszuordnung nicht prüfbar.');
  if(status.some(s=>s.unknown||s.conflict))warnings.push('Unbekannte oder widersprüchliche Statuszuordnungen: REF_001 prüfen.');
  if(status.some(s=>s.notCollected))warnings.push('Registrierte Altrevision: mindestens ein Statusfeld wurde noch nicht geliefert.');
  if(geoConflict.size||invalidPairRows)warnings.push('Geografische Zuordnungskandidaten unvollständig oder widersprüchlich; keine automatische Ortswahl.');
  if(relationStates.some(x=>x.audit.missingParentRows||x.audit.invalidIdRows))warnings.push('Antwortbeziehungen ohne gültigen Ausgang oder ungültige Beziehungs-ID: fachlich prüfen.');
  return {source:profile.id,revision:finalRevision.revision,columns:finalRevision.columns.length,role:identity.filenameRole,asOf:identity.asOf,strategy:profile.mode,completeness:'NOT_PROVEN',...verified,readRows,distinctParents:totals.count,repeatedParentRows:readRows-totals.count,conflictingParents:totals.conflicts,dateRoles:dates,status,referenceVersion:reference?.version??null,relations:relationStates.map(s=>({...s.audit,links:s.keys.size})),geo:{collected:geoCollected,unique:geoCollected?geo.size-geoConflict.size:null,conflicting:geoCollected?geoConflict.size:null,withoutValidPair:geoCollected?totals.count-geo.size:null,invalidPairRows:geoCollected?invalidPairRows:null},scope,warnings};
}


/** Comparison of successful previews in this selection only, not ledger history.
 * Identical original bytes on different source dates are different observations. */
export function previewDeliveryGroups(results:readonly LwPreview[]) {
  const groups=new Map<string,{source:string;asOf:string;count:number;hashes:Set<string>;roles:Set<string>}>();
  for(const r of results){
    const key=JSON.stringify([r.source,r.asOf]);
    let g=groups.get(key);
    if(!g){g={source:r.source,asOf:r.asOf,count:0,hashes:new Set(),roles:new Set()};groups.set(key,g);}
    g.count++;g.hashes.add(r.sha256);g.roles.add(r.role);
  }
  return [...groups.values()].filter(g=>g.count>1).map(g=>({source:g.source,asOf:g.asOf,count:g.count,distinctHashes:g.hashes.size,state:g.hashes.size===1&&g.roles.size===1?'identisch':'Konflikt'}));
}
