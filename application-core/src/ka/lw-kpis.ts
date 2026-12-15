/** Private Beta.1 working foundation. Observed populations are not completeness claims.
 * All calculations use existing verified manifests/rows; no duplicate ingestion or viewer export. */
import { calendarDate, lwProfiles } from '../export-contract';
import { fail, type FileWriter } from '../contracts';
import { lwBaseRegistry, lwBaseRows } from './lw-base';
import { readLwHistory } from './lw-history';
import { inKeyScratch, KeyBuckets } from './lw-key-buckets';
import { lwMetricDefinitions, type LwMetricId } from './lw-kpi-catalog';
import {readLwSettings,resolveLwClass} from './lw-settings';
import type { Progress } from './schema';
import { acquisitionMetrics, type AcquisitionScope } from './lw-acquisition';
export type LwMetricValue={id:LwMetricId;value:number|null;source:string;asOf:string|null;state:'observed-incomplete'|'not-available';coverage:'NOT_PROVEN';detail:string;ruleVersion?:string;referenceVersions?:string[];groups?:Record<string,number>};
const result=(id:LwMetricId,source:string,asOf:string|null,value:number|null,detail:string,groups?:Record<string,number>):LwMetricValue=>({id,source,asOf,value,state:value===null?'not-available':'observed-incomplete',coverage:'NOT_PROVEN',detail,...(groups?{groups}:{})});
export function ageGroup(created:string|null,day:string):string{if(!created||!calendarDate(created.slice(0,10))||!calendarDate(day))return 'Unbekannt';const n=(Date.parse(day+'T00:00:00Z')-Date.parse(created.slice(0,10)+'T00:00:00Z'))/86400000;return n<0?'Nach Quelltag':n<=7?'0–7':n<=30?'8–30':n<=90?'31–90':n<=365?'91–365':'>365';}
export function classifyLwStatus(id:string|null,approved:ReadonlyMap<string,'operative'|'technical'>=new Map()):'technical'|'operative'|'unclassified'{return id==='11002361'?'technical':id?(approved.get(id)??'unclassified'):'unclassified';}
const add=(o:Record<string,number>,k:string)=>{o[k]=(o[k]??0)+1;};
type Parent={day:string;scope:string|null;status:string|null;statusState:string;reference:string|null;created:string|null;conflict:boolean};
function merge(old:Parent|undefined,v:Parent):Parent{if(!old)return v;if(v.day<old.day)fail('LW-KPI: falsche Beobachtungsreihenfolge.');if(v.day===old.day){if(v.scope!==old.scope||v.status!==old.status||v.created!==old.created)fail('LW-KPI: widersprüchlicher Kopf.');return old;}return {...v,conflict:old.conflict||Boolean(old.created&&v.created&&old.created!==v.created)};}
/** Compute only explicitly implemented measures. Per-source latest observed register,
 * no cross-source additions. The data folder is private and scratch bounded. */
export async function observedLwMetrics(folder:FileWriter,signal?:AbortSignal,progress:Progress=()=>{},acquisitionScope:AcquisitionScope={}):Promise<LwMetricValue[]>{
 const reg=await lwBaseRegistry(folder),hist=await readLwHistory(folder,reg),settings=await readLwSettings(folder),out:LwMetricValue[]=[];
 for(const source of ['LW_002','LW_003','LW_005','LW_006','LW_007']){
  const h=hist.summaries.get(source);if(!h)continue;const day=h.lastObservation;
  if(source==='LW_005'){out.push(...await acquisitionMetrics(folder,acquisitionScope,signal,progress,reg));continue;}
  if(source==='LW_003'){out.push(result('LW-M011',source,day,h.currentParents,'Bekannte eindeutige Vorgänge; keine Aussage über Vollständigkeit des Lieferzeitraums.',h.createdMonths));continue;}
  const entries=reg.entries.filter(e=>e.manifest.source===source&&(source!=='LW_002'||e.manifest.asOf===day)).sort((a,b)=>a.manifest.asOf.localeCompare(b.manifest.asOf));
  const total=entries.reduce((n,e)=>n+e.manifest.rows,0);let done=0;
  const groups:Record<string,number>=Object.create(null),ages:Record<string,number>=Object.create(null);let count=0,mass=0,operative=0;const classes:Record<string,number>=Object.create(null);
  await inKeyScratch(folder,async scratch=>{const keys=new KeyBuckets<Parent>(scratch,signal);for(const {manifest:m}of entries)for await(const r of lwBaseRows(folder,m,signal)){
    const pending=keys.add(r.parent,{day:m.asOf,scope:r.scope,status:r.statuses.FXPROZESSSTATUSID?.id??null,statusState:r.statuses.FXPROZESSSTATUSID?.state??'fehlt',reference:m.referenceVersion,created:r.dates.created?.state==='valid'?r.dates.created.value:null,conflict:false});if(pending)await pending;
    if(++done%512===0)progress('LW-Kennzahlen: bestätigte Lieferstände lesen',done,total);
  }await keys.reduce(merge,(_,v)=>{count++;if(source==='LW_002'){const kind=resolveLwClass(settings.settings,source,'FXPROZESSSTATUSID',v.status,v.reference,v.statusState);if(kind==='technical')mass++;if(kind==='operative')operative++;add(classes,kind==='technical'?'Technisch':kind==='operative'?'Operativ':'Unklassifiziert');add(ages,ageGroup(v.created,day));}else if(source==='LW_006')add(groups,v.scope==='E02'?'E02':v.scope?'Andere':'Unbekannt');else add(groups,v.scope==='1'?'Kündigung':v.scope==='0'?'Sonstige':'Unbekannt');});},total>=10000);
  if(count!==h.currentParents)fail('LW-KPI: Kontrollmenge der Historie stimmt nicht.');
  if(source==='LW_002'){out.push(result('LW-M001',source,day,count,'Letzter beobachteter Klärfallbestand, Vollständigkeit nicht belegt.'),result('LW-M002',source,day,mass,'Rohstatus-ID 11002361 und ausdrücklich freigegebene technische Statusregeln.'),result('LW-M003',source,day,count-mass,'Übriger Bestand, nicht automatisch operativ.'),result('LW-M004',source,day,settings.settings.status.some(r=>r.source===source&&r.field==='FXPROZESSSTATUSID'&&r.class==='operative')?operative:null,'Nur REF-gebundene freigegebene operative Klasse. Unklassifizierte Fälle getrennt.',classes),result('LW-M006',source,day,count,'Verteilung des Anlagealters, keine Statusverweildauer.',ages));}
  if(source==='LW_006')out.push(result('LW-M022',source,day,groups.E02??0,'E02-CRM-Aufträge; kein tatsächlicher Kundenverlust.',groups));
  if(source==='LW_007')out.push(result('LW-M024',source,day,count,'Eingänge getrennt nach IST_KUENDIGUNG; keine Addition mit CRM-Abmeldungen.',groups));
 }
 const coverage=Object.fromEntries(lwProfiles.map(p=>[p.id,hist.summaries.has(p.id)?1:0]));out.push(result('LW-M040','alle LW-Quellen',null,null,'Vorhandene Historienbelege je Quelle; Lieferzeitraum nicht als vollständig nachgewiesen.',coverage));
 const seen=new Set(out.map(x=>x.id));for(const d of lwMetricDefinitions){if(d.implementation==='observed'&&!seen.has(d.id))out.push(result(d.id,d.sources.join(', '),null,null,'Kein bestätigter Historienbeleg vorhanden.'));}
 return out.map(v=>({...v,ruleVersion:settings.active||'builtin-1',referenceVersions:v.referenceVersions??[...new Set(reg.entries.filter(e=>v.source===e.manifest.source||v.source==='alle LW-Quellen').map(e=>e.manifest.referenceVersion).filter((r):r is string=>Boolean(r)))].sort()})).sort((a,b)=>a.id.localeCompare(b.id));
}
export type LwScenario={fte:number;days:number;productiveShare:number;hoursPerDay:number;casesPerProductiveDay:number;minutesPerCase:number;stock:number;inflow:number;months:3|6|12};
export function lwScenario(v:LwScenario){const numbers=[v.fte,v.days,v.hoursPerDay,v.casesPerProductiveDay,v.minutesPerCase,v.stock,v.inflow];if(numbers.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0)||!Number.isFinite(v.productiveShare)||v.productiveShare<0||v.productiveShare>1||v.hoursPerDay>24||![3,6,12].includes(v.months)||!Number.isSafeInteger(v.stock)||!Number.isSafeInteger(v.inflow))return fail('Ungültige Szenarioannahmen.');
 const productiveHours=v.fte*v.days*v.hoursPerDay*v.productiveShare,capacity=Math.floor(v.fte*v.days*v.productiveShare*v.casesPerProductiveDay);let stock=v.stock;const periods=[];for(let i=1;i<=v.months;i++){const available=stock+v.inflow,completed=Math.min(available,capacity);stock=available-completed;const requiredHours=available*v.minutesPerCase/60;const perFte=v.days*v.hoursPerDay*v.productiveShare;periods.push({month:i,available,completed,stock,requiredHours,requiredFte:perFte?requiredHours/perFte:null});}return {kind:'SCENARIO' as const,productiveHours,capacity,periods};}
