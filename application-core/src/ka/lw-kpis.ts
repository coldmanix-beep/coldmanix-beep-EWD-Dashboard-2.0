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
import { checkedAcquisitionScope, acquisitionMetrics, type AcquisitionScope } from './lw-acquisition';
export type LwMetricValue={id:LwMetricId;value:number|null;source:string;asOf:string|null;state:'observed-incomplete'|'not-available';coverage:'NOT_PROVEN';detail:string;ruleVersion?:string;referenceVersions?:string[];groups?:Record<string,number>};
const result=(id:LwMetricId,source:string,asOf:string|null,value:number|null,detail:string,groups?:Record<string,number>):LwMetricValue=>({id,source,asOf,value,state:value===null?'not-available':'observed-incomplete',coverage:'NOT_PROVEN',detail,...(groups?{groups}:{})});
export function ageGroup(created:string|null,day:string):string{if(!created||!calendarDate(created.slice(0,10))||!calendarDate(day))return 'Unbekannt';const n=(Date.parse(day+'T00:00:00Z')-Date.parse(created.slice(0,10)+'T00:00:00Z'))/86400000;return n<0?'Nach Quelltag':n<=7?'0–7':n<=30?'8–30':n<=90?'31–90':n<=365?'91–365':'>365';}
export function classifyLwStatus(id:string|null,approved:ReadonlyMap<string,'operative'|'technical'>=new Map()):'technical'|'operative'|'unclassified'{return id==='11002361'?'technical':id?(approved.get(id)??'unclassified'):'unclassified';}
const add=(o:Record<string,number>,k:string)=>{o[k]=(o[k]??0)+1;};
type Parent={sector:string|null;reason:string|null;partners:string[];day:string;scope:string|null;status:string|null;statusState:string;reference:string|null;created:string|null;conflict:boolean};
function merge(old:Parent|undefined,v:Parent):Parent{if(!old)return v;if(v.day<old.day)fail('LW-KPI: falsche Beobachtungsreihenfolge.');if(v.day===old.day){if(v.scope!==old.scope||v.status!==old.status||v.created!==old.created)fail('LW-KPI: widersprüchlicher Kopf.');if(v.reason!==old.reason)old.reason=null;if(v.sector!==old.sector)old.sector=null;if(JSON.stringify(v.partners)!==JSON.stringify(old.partners))old.partners=[];return old;}return {...v,conflict:old.conflict||Boolean(old.created&&v.created&&old.created!==v.created)};}
/** Compute only explicitly implemented measures. Per-source latest observed register,
 * no cross-source additions. The data folder is private and scratch bounded. */
export async function observedLwMetrics(folder:FileWriter,signal?:AbortSignal,progress:Progress=()=>{},acquisitionScope:AcquisitionScope={}):Promise<LwMetricValue[]>{
 const reg=await lwBaseRegistry(folder),hist=await readLwHistory(folder,reg),settings=await readLwSettings(folder),out:LwMetricValue[]=[];
 const scope=checkedAcquisitionScope(acquisitionScope);
 const eligible=reg.entries.filter(e=>!scope.knowledge||e.manifest.asOf<=scope.knowledge);
 const coverage:Record<string,number>={};
 for(const profile of lwProfiles){
  const source=profile.id;
  const h=hist.summaries.get(source);
  const known=eligible.filter(e=>e.manifest.source===source).sort((a,b)=>a.manifest.asOf.localeCompare(b.manifest.asOf));
  const day=known.at(-1)?.manifest.asOf;
  coverage[source]=h&&day?1:0;
  if(!h||!day)continue;
  if(source==='LW_005'){out.push(...await acquisitionMetrics(folder,scope,signal,progress,reg));continue;}
  const entries=source==='LW_002'?known.filter(e=>e.manifest.asOf===day):known;
  const refs=[...new Set(entries.map(e=>e.manifest.referenceVersion).filter((v):v is string=>!!v))];
  const total=entries.reduce((n,e)=>n+e.manifest.rows,0);
  let done=0,all=0,count=0,mass=0,operative=0,unknown=0,errors=0;
  const dict=():Record<string,number>=>Object.create(null);
  const groups=dict(),ages=dict(),classes=dict(),months=dict(),partners=dict(),faults=dict(),reasons=dict();
  const rules=settings.settings.status.filter(r=>r.source===source&&r.field==='FXPROZESSSTATUSID');
  const bound=entries.every(e=>!!e.manifest.referenceVersion&&rules.some(r=>r.reference===e.manifest.referenceVersion&&r.class==='operative'));
  const errorBound=entries.every(e=>!!e.manifest.referenceVersion&&rules.some(r=>r.reference===e.manifest.referenceVersion&&r.errorClass.trim()));
  await inKeyScratch(folder,async scratch=>{
   const keys=new KeyBuckets<Parent>(scratch,signal);
   for(const {manifest:m} of entries){
    const columns=profile.revisions.find(r=>r.revision===m.sourceRevision)?.columns;
    if(!columns)fail('Unbekannte LW-Profilrevision.');
    const pos=new Map(columns!.map((c,i)=>[c,i]));
    for await(const r of lwBaseRows(folder,m,signal)){
     const at=(k:string)=>r.raw[pos.get(k)??-1]?.trim()||null;
     const status=r.statuses.FXPROZESSSTATUSID;
     const pending=keys.add(r.parent,{day:m.asOf,scope:r.scope,status:status?.id??null,statusState:status?.state??'fehlt',
      reference:m.referenceVersion,created:r.dates.created?.state==='valid'?r.dates.created.value:null,conflict:false,
      sector:at('SPARTE'),reason:at('CRM_GRUND')?.toUpperCase()??null,
      partners:source==='LW_003'?['SENDER','EMPFAENGER'].map(k=>[k,at(k+'_ROLLE')||'Unbekannt',at(k)||'Unbekannt'].join(' · ')):[]});
     if(pending)await pending;
     if(++done%512===0)progress('LW-Kennzahlen: bestätigte Lieferstände lesen',done,total);
    }
   }
   await keys.reduce(merge,(_,v)=>{
    all++;
    const created=v.conflict?null:v.created?.slice(0,10);
    if(((scope.from||scope.to)&&!created)||(scope.sector&&!v.sector)){unknown++;return;}
    if((scope.from&&created&&created<scope.from)||(scope.to&&created&&created>scope.to)||(scope.sector&&v.sector?.toLowerCase()!==scope.sector.toLowerCase()))return;
    count++;
    if(source==='LW_002'){
     const kind=resolveLwClass(settings.settings,source,'FXPROZESSSTATUSID',v.status,v.reference,v.statusState);
     if(kind==='technical')mass++;
     if(kind==='operative')operative++;
     add(classes,kind==='technical'?'Technisch':kind==='operative'?'Operativ':'Unklassifiziert');
     add(ages,ageGroup(created??null,day));
    }else if(source==='LW_003'){
     add(months,created?.slice(0,7)||'Unbekannt');
     add(groups,v.status||'Unbekannt');
     const rule=v.statusState==='zugeordnet'&&v.reference?rules.find(r=>r.reference===v.reference&&r.id===v.status):undefined;
     if(rule?.errorClass.trim()){errors++;add(faults,rule.errorClass);}
     if(!v.partners.length)add(partners,'Mehrdeutig');
     for(const label of v.partners)add(partners,label);
    }else if(source==='LW_006'){
     add(groups,v.scope==='E02'?'E02':v.scope?'Andere':'Unbekannt');
     if(v.scope==='E02')add(reasons,v.reason||'Unbekannt / mehrdeutig');
    }else add(groups,v.scope==='1'?'Kündigung':v.scope==='0'?'Sonstige':'Unbekannt');
   });
  },total>=10000);
  if(day===h.lastObservation&&all!==h.currentParents)fail('LW-KPI: Kontrollmenge der Historie stimmt nicht.');
  const emit=(id:LwMetricId,n:number|null,detail:string,g?:Record<string,number>)=>{
   const value=unknown&&count===0?null:n;
   out.push({...result(id,source,day,value,detail+' Filter nicht zuordenbar: '+unknown+'. Abdeckung nicht nachgewiesen.',g),referenceVersions:refs});
  };
  if(source==='LW_002'){
   emit('LW-M001',count,'Letzter beobachteter Klärfallbestand.');
   emit('LW-M002',mass,'Technischer Bestand einschließlich 11002361.');
   emit('LW-M003',count-mass,'Übriger Bestand einschließlich unklassifizierter Fälle.');
   emit('LW-M004',bound&&(!classes.Unklassifiziert||operative>0)?operative:null,'Nur klassifizierte operative Fälle. Fehlende Referenz oder unbestimmte Null bleibt offen.',classes);
   emit('LW-M006',count,'Alter seit Anlage am Quelltag.',ages);
  }
  if(source==='LW_003'){
   emit('LW-M011',count,'Eindeutige Prozessvorgänge nach Anlagemonat.',months);
   emit('LW-M012',count,'Letzter beobachteter Rohstatus je Vorgang.',groups);
   emit('LW-M013',errorBound&&errors?errors:null,'Nur zugeordnete Fehlerklassen. Ohne belegte Treffer bleibt der Wert offen.',faults);
   emit('LW-M014',count,'Vorgänge insgesamt. Sender und Empfänger separat nach Rolle und Rohbezeichnung. Rollen nicht addieren.',partners);
  }
  if(source==='LW_006'){
   emit('LW-M022',groups.E02??0,'E02-CRM-Aufträge.',groups);
   emit('LW-M023',groups.E02??0,'E02 nach CRM_GRUND, Rohcode.',reasons);
  }
  if(source==='LW_007')emit('LW-M024',count,'Eingänge getrennt nach IST_KUENDIGUNG.',groups);
 }
 out.push({...result('LW-M040','alle LW-Quellen',scope.knowledge||null,null,'Historienbeleg bis Wissensstichtag je Quelle. Unabhängig von Anlage und Sparte. Keine Vollständigkeitsquote.',coverage),referenceVersions:[]});
 const seen=new Set(out.map(x=>x.id));for(const d of lwMetricDefinitions){if(d.implementation==='observed'&&!seen.has(d.id))out.push(result(d.id,d.sources.join(', '),null,null,'Kein bestätigter Historienbeleg vorhanden.'));}
 return out.map(v=>({...v,ruleVersion:settings.active||'builtin-1',referenceVersions:v.referenceVersions??[...new Set(eligible.filter(e=>v.source===e.manifest.source||v.source==='alle LW-Quellen').map(e=>e.manifest.referenceVersion).filter((r):r is string=>Boolean(r)))].sort()})).sort((a,b)=>a.id.localeCompare(b.id));
}
export type LwScenario={fte:number;days:number;productiveShare:number;hoursPerDay:number;casesPerProductiveDay:number;minutesPerCase:number;stock:number;inflow:number;months:3|6|12};
export function lwScenario(v:LwScenario){const numbers=[v.fte,v.days,v.hoursPerDay,v.casesPerProductiveDay,v.minutesPerCase,v.stock,v.inflow];if(numbers.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0)||!Number.isFinite(v.productiveShare)||v.productiveShare<0||v.productiveShare>1||v.hoursPerDay>24||![3,6,12].includes(v.months)||!Number.isSafeInteger(v.stock)||!Number.isSafeInteger(v.inflow))return fail('Ungültige Szenarioannahmen.');
 const productiveHours=v.fte*v.days*v.hoursPerDay*v.productiveShare,capacity=Math.floor(v.fte*v.days*v.productiveShare*v.casesPerProductiveDay);let stock=v.stock;const periods=[];for(let i=1;i<=v.months;i++){const available=stock+v.inflow,completed=Math.min(available,capacity);stock=available-completed;const requiredHours=available*v.minutesPerCase/60;const perFte=v.days*v.hoursPerDay*v.productiveShare;periods.push({month:i,available,completed,stock,requiredHours,requiredFte:perFte?requiredHours/perFte:null});}return {kind:'SCENARIO' as const,productiveHours,capacity,periods};}

