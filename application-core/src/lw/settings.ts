import { calendarDate } from '../export-contract';
import { fail, isRecord, hasKeys, newId, isHash, isId, type FileWriter } from '../contracts';
import { seal, unseal } from '../ka/ledger';
import { checkedMappings, type Mapping } from './model';
import { checkedGeo, type GeoReference } from './geo';
export const topics=[
 ['TS-001','Forecast & Kapazität',['team','workType','processId','timeRole','manualVolume','automatedVolume','timeAssumptions','capacityAssumptions','priority','scenario','workTimeModelA','workTimeModelB'],['DATA-08']],
 ['TS-002','Alert Center',['kpiId','freshness','comparison','direction','threshold','validity','ruleVersion','quality'],[]],
 ['TS-003','Report Center',['kpiId','asOf','filters','comparison','releaseVersion','mappingVersion','templateId','source','coverage'],[]],
 ['TS-004','Ereigniskalender',['eventId','eventType','from','to','team','process','source','description','version'],[]],
 ['TS-005','Automatisierung / Wirtschaftlichkeit',['volume','manualVolume','workType','time','cost','baseline','scenario','assumptionVersion'],['DATA-08']],
 ['TS-006','Maßnahmen / Wirkung',['measureId','population','kpiId','baseline','target','period','comparison','version'],[]],
 ['TS-007','Fachteamübergreifende Abhängigkeiten',['teamId','processId','typedRelations','sources','timeCompatibility','evidence'],[]],
 ['TS-008','Zielwerte / Qualitätsmanagement',['kpiId','target','unit','denominator','direction','validity','team','ruleVersion','quality'],[]],
] as const;
export type Topic={id:string;label:string;objective:string;benefit:string;owner:string;priority:'niedrig'|'normal'|'hoch';status:'Vertragsgrundlage'|'Klärung'|'Freigabe ausstehend';sources:string[];fields:string[];kpis:string[];definitions:string;requirements:string;dependencies:string[];decisions:string[];approval:'nicht zur Vollfunktion freigegeben';phase:'P5A-Grundlage';version:number;history:{at:string;note:string}[]};
export const initialTopics:Topic[]=topics.map(([id,label,fields,dependencies])=>({id,label,objective:label+' fachlich vorbereiten',benefit:'Gemeinsame versionierte Quellen und KPI-Verträge wiederverwenden.',owner:'Produktverantwortlicher – lokal zu konkretisieren',priority:'normal',status:'Vertragsgrundlage',sources:['KA','LW'],fields:[...fields],kpis:[],definitions:'Keine unbekannten Formeln, Zeitmodelle oder Automatisierungsquoten aktivieren.',requirements:'Freigegebene Fachdefinition, Datenabdeckung und getrenntes Entwicklungs-GO.',dependencies:[...dependencies],decisions:[],approval:'nicht zur Vollfunktion freigegeben',phase:'P5A-Grundlage',version:1,history:[]}));
export type Observation={entry?:string;sourceAsOf?:string;hash:string;date:string;reason:string;at:string};
export type ReferencePin={entry:string;hash:string;at:string};
export type Settings={referencePin?:ReferencePin|null;observations?:Observation[];schema:'ewd-platform-settings-1';revision:number;mappingRevision?:number;mappings:Mapping[];geo:GeoReference|null;topics:Topic[]};
export const defaultSettings:Settings={schema:'ewd-platform-settings-1',revision:0,mappingRevision:0,mappings:[],geo:null,topics:initialTopics};
export function productCatalog(settings:Settings){
 return settings.mappings.filter(m=>m.domain==='product').map(m=>{let original:unknown=[];try{original=JSON.parse(m.raw);}catch{fail('Ungültiger Produktkombinationsschlüssel.');}
  if(m.field!=='$product'||!Array.isArray(original)||original.length!==4||original.some(v=>v!==null&&typeof v!=='string'))fail('Produkt benötigt Tarif, Vertragsversion, Gesellschaft und Sparte.');
  const family=settings.mappings.find(f=>f.approved&&f.domain==='productFamily'&&f.source===m.source&&f.raw===m.raw&&f.validFrom<=m.validFrom&&(!f.validTo||f.validTo>=m.validFrom));
  return {id:m.id,label:m.label,family:family?.label??null,features:null,featuresAvailability:'NOT_COLLECTED',tariff:original[0],contractVersion:original[1],company:original[2],sector:original[3],validFrom:m.validFrom,validTo:m.validTo,revision:m.revision,approved:m.approved};
 });
}
export function checkedSettings(v:unknown):Settings{
 if(!isRecord(v)||!hasKeys(v,['schema','revision','mappings','geo','topics',...(Object.hasOwn(v,'referencePin')?['referencePin']:[]),...(Object.hasOwn(v,'observations')?['observations']:[]),...(Object.hasOwn(v,'mappingRevision')?['mappingRevision']:[])])||v.schema!=='ewd-platform-settings-1'||!Number.isSafeInteger(v.revision)||Number(v.revision)<0||Object.hasOwn(v,'mappingRevision')&&(!Number.isSafeInteger(v.mappingRevision)||Number(v.mappingRevision)<0)||!Array.isArray(v.topics)||v.topics.length!==8)fail('Ungültige Plattformkonfiguration.');checkedMappings(v.mappings);if(v.geo!==null)checkedGeo(v.geo);
 if(v.observations!==undefined&&(!Array.isArray(v.observations)||v.observations.length>10000||v.observations.some(o=>!isRecord(o)||!hasKeys(o,['hash','date','reason','at',...(Object.hasOwn(o,'entry')?['entry']:[]),...(Object.hasOwn(o,'sourceAsOf')?['sourceAsOf']:[])])||Object.hasOwn(o,'entry')&&!/^[a-f0-9]{32}$/.test(String(o.entry))||Object.hasOwn(o,'sourceAsOf')&&!calendarDate(String(o.sourceAsOf))||!isHash(o.hash)||!calendarDate(String(o.date))||typeof o.reason!=='string'||!o.reason.trim()||o.reason.length>1000||typeof o.at!=='string'||!Number.isFinite(Date.parse(o.at)))))fail('Ungültiger lokaler Beobachtungsnachweis.');
  if (Object.hasOwn(v, 'referencePin') && v.referencePin !== null &&
      (!isRecord(v.referencePin) || !hasKeys(v.referencePin, ['entry','hash','at']) ||
        !isId(v.referencePin.entry) || !isHash(v.referencePin.hash) || typeof v.referencePin.at !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v.referencePin.at))) {
    fail('Ungültiger Beleg zur aktiven Statusreferenz.');
  }
 const seen=new Set<string>();for(const t of v.topics){if(!isRecord(t)||!hasKeys(t,['id','label','objective','benefit','owner','priority','status','sources','fields','kpis','definitions','requirements','dependencies','decisions','approval','phase','version','history'])||!topics.some(x=>x[0]===t.id)||seen.has(String(t.id))||t.approval!=='nicht zur Vollfunktion freigegeben'||t.phase!=='P5A-Grundlage'||!Number.isSafeInteger(t.version)||Number(t.version)<1||['label','objective','benefit','owner','definitions','requirements'].some(k=>typeof t[k]!=='string'||String(t[k]).length>2000)||['sources','fields','kpis','dependencies','decisions','history'].some(k=>!Array.isArray(t[k])))fail('Ungültiger Themenspeicher.');seen.add(String(t.id));}return v as Settings;
}
const pattern=/^ka-platform-[0-9]{13}-[a-f0-9]{32}\.json$/;
export async function readSettings(folder:FileWriter){const names=(await folder.names()).filter(n=>pattern.test(n)).sort();const value=names.length?checkedSettings(await unseal(await folder.read(names.at(-1)!))):structuredClone(defaultSettings);return {names,value};}
export async function saveSettings(folder:FileWriter,value:Settings,expected:string[]){const current=await readSettings(folder);if(JSON.stringify(current.names)!==JSON.stringify(expected))fail('Die Konfiguration wurde geändert. Bitte neu öffnen.');const previousMappingRevision=current.value.mappingRevision??(current.value.mappings.length?current.value.revision:0);const next=checkedSettings({...value,revision:current.value.revision+1,mappingRevision:previousMappingRevision+(JSON.stringify(value.mappings)!==JSON.stringify(current.value.mappings)?1:0)}),name='ka-platform-'+Math.max(Date.now(),Number(current.names.at(-1)?.split('-')[2]??0)+1)+'-'+newId()+'.json',text=await seal(next);await folder.create(name,text);if(await folder.read(name)!==text)fail('Konfiguration konnte nicht rückgelesen werden.');return next;}
