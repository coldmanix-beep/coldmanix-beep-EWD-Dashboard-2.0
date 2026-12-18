/** Private Beta.1 working foundation. Observed populations are not completeness claims.
 * All calculations use existing verified manifests/rows; no duplicate ingestion or viewer export. */
import { confirmLwQuery } from './lw-confirmation';
import { calendarDate, lwProfiles } from '../export-contract';
import { fail, type FileWriter } from '../contracts';
import { lwBaseRegistry, lwBaseRows } from './lw-base';
import { readLwHistory } from './lw-history';
import { inKeyScratch, KeyBuckets } from './lw-key-buckets';
import { lwMetricDefinitions, type LwMetricId } from './lw-kpi-catalog';
import {readLwSettings,resolveLwClass,lwCompanyResolver,lwAliasIndex} from './lw-settings';
import type { Progress } from './schema';
import { checkedAcquisitionScope, acquisitionMetrics, type AcquisitionScope } from './lw-acquisition';
export type LwMetricValue={confirmation?:string;dimensions?:Record<string,Record<string,number>>;uncertain?:number;sourceAsOf?:string|null;id:LwMetricId;value:number|null;source:string;asOf:string|null;state:'observed-incomplete'|'not-available';coverage:'NOT_PROVEN';detail:string;ruleVersion?:string;referenceVersions?:string[];groups?:Record<string,number>};
const result=(id:LwMetricId,source:string,asOf:string|null,value:number|null,detail:string,groups?:Record<string,number>):LwMetricValue=>({id,source,asOf,value,state:value===null?'not-available':'observed-incomplete',coverage:'NOT_PROVEN',detail,...(groups?{groups}:{})});
export function ageGroup(created:string|null,day:string):string{if(!created||!calendarDate(created.slice(0,10))||!calendarDate(day))return 'Unbekannt';const n=(Date.parse(day+'T00:00:00Z')-Date.parse(created.slice(0,10)+'T00:00:00Z'))/86400000;return n<0?'Nach Quelltag':n<=7?'0–7':n<=30?'8–30':n<=90?'31–90':n<=365?'91–365':'>365';}
export function classifyLwStatus(id:string|null,approved:ReadonlyMap<string,'operative'|'technical'>=new Map()):'technical'|'operative'|'unclassified'{return id==='11002361'?'technical':id?(approved.get(id)??'unclassified'):'unclassified';}
const add=(o:Record<string,number>,k:string)=>{o[k]=(o[k]??0)+1;};
type Parent={companyCode:string|null;sender:string|null;tariff:string|null;region:string|null;pi:string|null;sector:string|null;reason:string|null;partners:[string,string|null,string|null][];day:string;scope:string|null;status:string|null;statusState:string;reference:string|null;created:string|null;conflict:boolean};
function merge(old:Parent|undefined,v:Parent):Parent{if(!old)return v;if(v.day<old.day)fail('LW-KPI: falsche Beobachtungsreihenfolge.');if(v.day===old.day){if(v.scope!==old.scope||v.status!==old.status||v.created!==old.created)fail('LW-KPI: widersprüchlicher Kopf.');for(const k of ['companyCode','sender','tariff','region','pi'] as const)if(v[k]!==old[k])old[k]=null;if(v.reason!==old.reason)old.reason=null;if(v.sector!==old.sector)old.sector=null;if(JSON.stringify(v.partners)!==JSON.stringify(old.partners))old.partners=[];return old;}return {...v,conflict:old.conflict||Boolean(old.created&&v.created&&old.created!==v.created)};}
/** Compute only explicitly implemented measures. Per-source latest observed register,
 * no cross-source additions. The data folder is private and scratch bounded. */
export async function observedLwMetrics(folder:FileWriter,signal?:AbortSignal,progress:Progress=()=>{},acquisitionScope:AcquisitionScope={}):Promise<LwMetricValue[]>{
 const reg=await lwBaseRegistry(folder),hist=await readLwHistory(folder,reg),settings=await readLwSettings(folder),out:LwMetricValue[]=[];
 const scope=checkedAcquisitionScope(acquisitionScope);
 const infoPairs=new Set(scope.infoPairs?scope.infoPairs.toUpperCase().split(','):[]);
 const eligible=reg.entries.filter(e=>!scope.knowledge||e.manifest.asOf<=scope.knowledge);
 const coverage:Record<string,number>={};
 const deliveries:Record<string,number>={},latestRows:Record<string,number>={},latestParents:Record<string,number>={};
 const evidence:string[]=[];
 for(const profile of lwProfiles){
  const source=profile.id;
  const h=hist.summaries.get(source);
  const known=eligible.filter(e=>e.manifest.source===source).sort((a,b)=>a.manifest.asOf.localeCompare(b.manifest.asOf));
  const day=known.at(-1)?.manifest.asOf;
  coverage[source]=h&&day?1:0;
  if(!h||!day){evidence.push(source+' fehlt');continue;}
  const latest=known.at(-1)!.manifest;
  deliveries[source]=known.length;
  latestRows[source]=latest.rows;
  latestParents[source]=latest.parents;
  evidence.push(source+' bis '+day.split('-').reverse().join('.')+(latest.rows===0?' (leere Lieferung, Bestand offen)':' (beobachtet)'));
  if(source==='LW_005'){out.push(...await acquisitionMetrics(folder,scope,signal,progress,reg));continue;}
  if(scope.company||scope.tariff&&source!=='LW_006'){
   for(const def of lwMetricDefinitions.filter(d=>d.implementation==='observed'&&d.sources.length===1&&d.sources[0]===source))
    out.push(result(def.id,source,day,null,'Gewählter Filter für diese Quelle nicht eindeutig verfügbar.'));
   continue;
  }
  const alias=lwAliasIndex(settings.settings,source);
  const company=lwCompanyResolver(settings.settings,source);
  const entries=source==='LW_002'?known.filter(e=>e.manifest.asOf===day):known;
  const refs=[...new Set(entries.map(e=>e.manifest.referenceVersion).filter((v):v is string=>!!v))];
  const total=entries.reduce((n,e)=>n+e.manifest.rows,0);
  let infos=0,incompleteInfo=0,done=0,all=0,count=0,mass=0,operative=0,unknown=0,errors=0;
  const dict=():Record<string,number>=>Object.create(null);
  const byNetwork=dict(),bySupplier=dict(),unmappedRoles=dict(),mappedPartners=dict();
  const regions=dict(),byStatus=dict(),byDay=dict(),byPi=dict(),byReason=dict(),queues=dict(),groups=dict(),ages=dict(),classes=dict(),months=dict(),partners=dict(),faults=dict(),reasons=dict(),senders=dict();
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
      companyCode:company(at),sender:source==='LW_007'?at('ABSENDER'):null,reference:m.referenceVersion,created:r.dates.created?.state==='valid'?r.dates.created.value:null,conflict:false,
      tariff:at('TARIF'),region:r.geo.state==='candidate'?JSON.stringify([r.geo.plz,r.geo.ort]):null,pi:(source==='LW_007'?at('PRUEFIDENT_EINGANG'):at('PRUEFIDENT'))?.toUpperCase()??null,
      sector:at('SPARTE'),reason:at(source==='LW_007'?'NATRANSAKTIONSGRUND':'CRM_GRUND')?.toUpperCase()??null,
      partners:source==='LW_003'?['SENDER','EMPFAENGER'].map(k=>[k,at(k+'_ROLLE'),at(k)] as [string,string|null,string|null]):[]});
     if(pending)await pending;
     if(++done%512===0)progress('LW-Kennzahlen: bestätigte Lieferstände lesen',done,total);
    }
   }
   await keys.reduce(merge,(_,v)=>{
    all++;
    const created=v.conflict?null:v.created?.slice(0,10);
    if(((scope.from||scope.to)&&!created)||(scope.sector&&!v.sector)||(scope.companyCode&&!v.companyCode)){unknown++;return;}
    if((scope.companyCode&&scope.companyCode!==v.companyCode)||(scope.from&&created&&created<scope.from)||(scope.to&&created&&created>scope.to)||(scope.sector&&v.sector?.toLowerCase()!==scope.sector.toLowerCase()))return;
    if(scope.tariff&&source==='LW_006'&&v.scope!=='E02')return;
    if(scope.tariff&&!v.tariff){unknown++;return;}
    if(scope.tariff&&scope.tariff!==v.tariff)return;
    count++;
    if(source==='LW_002'){
     add(byStatus,v.status||'Unbekannt');
     const rule=v.statusState==='zugeordnet'?rules.find(r=>r.id===v.status&&r.reference===v.reference):undefined;
     add(queues,rule?.queue||'Ohne Arbeitskorb');
     const kind=resolveLwClass(settings.settings,source,'FXPROZESSSTATUSID',v.status,v.reference,v.statusState);
     if(kind==='technical')mass++;
     if(kind==='operative')operative++;
     add(classes,kind==='technical'?'Technisch':kind==='operative'?'Operativ':'Unklassifiziert');
     add(ages,ageGroup(created??null,day));
    }else if(source==='LW_003'){
     add(byDay,created?['So','Mo','Di','Mi','Do','Fr','Sa'][new Date(created).getUTCDay()]:'Unbekannt');
     add(months,created?.slice(0,7)||'Unbekannt');
     add(groups,v.status||'Unbekannt');
     const rule=v.statusState==='zugeordnet'&&v.reference?rules.find(r=>r.reference===v.reference&&r.id===v.status):undefined;
     if(rule?.errorClass.trim()){errors++;add(byPi,v.pi||"Unbekannt");add(faults,rule.errorClass);}
     if(!v.partners.length)add(partners,'Mehrdeutig');
     for(const [direction,role,raw] of v.partners){
      add(partners,[direction,role||'Unbekannt',raw||'Unbekannt'].join(' · '));
      const party=alias(direction,'partner',raw);
      const kind=alias(direction+'_ROLLE','role',role)?.code;
      if(party)add(mappedPartners,[direction,role||'Unbekannt',party.code,party.label].join(' · '));
      if(!rule?.errorClass.trim())continue;
      if(!kind){add(unmappedRoles,direction);continue;}
      const label=direction+' · '+(party?party.code+' · '+party.label:'Rohwert · '+(raw||'Unbekannt'));
      add(kind==='NB'?byNetwork:bySupplier,label);
     }
    }else if(source==='LW_006'){
     add(groups,v.scope==='E02'?'E02':v.scope?'Andere':'Unbekannt');
     if(v.scope==='E02'){add(reasons,v.reason||'Unbekannt / mehrdeutig');add(regions,v.region||'Unbekannt');add(months,created?.slice(0,7)||'Unbekannt');}
    }else {add(groups,v.scope==='1'?'Kündigung':v.scope==='0'?'Sonstige':'Unbekannt');add(byReason,v.reason||'Unbekannt');
     if(v.scope==='1')add(senders,v.sender||'Unbekannt / mehrdeutig');
     if(infoPairs.size){if(!v.pi||!v.reason)incompleteInfo++;else if(infoPairs.has(v.pi+':'+v.reason))infos++;}
    }
   });
  },total>=10000);
  if(day===h.lastObservation&&all!==h.currentParents)fail('LW-KPI: Kontrollmenge der Historie stimmt nicht.');
  const emit=(id:LwMetricId,n:number|null,detail:string,g?:Record<string,number>)=>{
   const value=unknown&&count===0?null:n;
   out.push({...result(id,source,day,value,detail+' Filter nicht zuordenbar: '+unknown+'. Abdeckung nicht nachgewiesen.',g),referenceVersions:refs,uncertain:unknown,dimensions:source==='LW_002'?{byStatus,queues}:source==='LW_003'?(id==='LW-M013'?{byPi,byNetwork,bySupplier,unmappedRoles}:id==='LW-M014'?{mappedPartners}:{byDay}):source==='LW_006'?{regions,months}:{byReason,senders}});
  };
  if(source==='LW_002'){
   const prior=known.filter(e=>e.manifest.asOf<day).at(-1)?.manifest.asOf;
   const pair=prior?prior+'/'+day:'';
   const diff=[0,0,0];
   let comparable=!!pair&&scope.snapshotPair===pair&&!unknown;
   if(comparable){
    await inKeyScratch(folder,async scratch=>{
     const buckets=new KeyBuckets<number>(scratch,signal);
     for(const {manifest:m} of known.filter(e=>e.manifest.asOf===prior||e.manifest.asOf===day)){
      const pos=new Map(profile.revisions.find(r=>r.revision===m.sourceRevision)!.columns.map((c,i)=>[c,i]));
      for await(const row of lwBaseRows(folder,m,signal)){
       const date=row.dates.created?.state==='valid'?row.dates.created.value?.slice(0,10):null;
       const at=(field:string)=>row.raw[pos.get(field)??-1]?.trim()||null;
       const sector=at('SPARTE'),companyCode=company(at);
       if(((scope.from||scope.to)&&!date)||(scope.sector&&!sector)||(scope.companyCode&&!companyCode)){comparable=false;continue;}
       const included=!((scope.companyCode&&companyCode!==scope.companyCode)||(scope.from&&date&&date<scope.from)||(scope.to&&date&&date>scope.to)||(scope.sector&&sector?.toLowerCase()!==scope.sector.toLowerCase()));
       const pending=buckets.add(row.parent,(m.asOf===day?1:2)*(included?1:4));if(pending)await pending;
      }
     }
     await buckets.reduce<number>((old,v)=>(old??0)|v,(_,mask)=>{if((mask&1)&&(mask&4)||(mask&2)&&(mask&8)){comparable=false;return;}const selected=mask&3;if(selected)diff[selected-1]++;});
    },true);
    if(diff[0]+diff[2]!==count)comparable=false;
   }
   for(const [i,id] of (['LW-M008','LW-M009','LW-M010'] as const).entries())
    emit(id,comparable?diff[i]:null,comparable?'Verglichene Stände '+pair+'. Entfallen ist kein Erledigungsnachweis.':pair?'Vollständigkeit und gleichen Umfang für '+pair+' bestätigen.':'Zweiter vergleichbarer Snapshot fehlt.');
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
  if(source==='LW_007')emit('LW-M025',infoPairs.size&&!incompleteInfo&&!unknown?infos:null,'Nur ausdrücklich bestätigte Kombinationen aus PRUEFIDENT_EINGANG und NATRANSAKTIONSGRUND. Nicht klassifizierbare IDs: '+incompleteInfo+'. Fehlende Zuordnung sperrt die Berechnung.');
  if(source==='LW_007')emit('LW-M024',count,'Eingänge getrennt nach IST_KUENDIGUNG.',groups);
 }
 out.push({...result('LW-M040','alle LW-Quellen',scope.knowledge||null,null,'Bestätigte Belege unabhängig von Anlage und Sparte. '+evidence.join(' · ')+'. Zeilen und eindeutige IDs beziehen sich auf die letzte Lieferung je Quelle. Zeitraumvollständigkeit und fachliche Null sind nicht nachgewiesen.',coverage),state:Object.keys(deliveries).length?'observed-incomplete':'not-available',dimensions:{Lieferungen:deliveries,'Letzte Zeilenzahl':latestRows,'Letzte eindeutige IDs':latestParents}});
 const orders=out.find(x=>x.id==='LW-M015'),ends=out.find(x=>x.id==='LW-M022');
 const same=orders&&ends&&orders.value!==null&&ends.value!==null&&!orders.uncertain&&!ends.uncertain&&scope.from&&scope.to&&(orders.sourceAsOf??orders.asOf)===ends.asOf&&!!ends.asOf&&scope.to<=ends.asOf;
 if(orders||ends)out.push(result('LW-M048','LW_005 / LW_006',same?ends!.asOf:null,same?orders!.value!-ends!.value!:null,
 same?'Beobachtete Aufträge minus E02 im selben Zeitraum. Kein Kundenbestand.':'Gleichen Quellstand und abgeschlossene Anlageperiode mit eindeutigen Filterwerten wählen.'));
 const incoming=out.find(x=>x.id==='LW-M024');
 const competition:Record<string,number>=Object.create(null),competitionDims:Record<string,Record<string,number>>=Object.create(null);
 if(orders?.value!==null&&orders?.dimensions?.partners){competition['E03-Aufträge nach Altlieferant']=Object.values(orders.dimensions.partners).reduce((a,b)=>a+b,0);competitionDims.Altlieferant=orders.dimensions.partners;}
 if(incoming?.value!==null&&incoming?.dimensions?.senders){competition['LW007-Kündigungseingänge']=Object.values(incoming.dimensions.senders).reduce((a,b)=>a+b,0);competitionDims.Absender=incoming.dimensions.senders;}
 if(Object.keys(competition).length)out.push({...result('LW-M050','LW_005 / LW_007',null,null,'Getrennte beobachtete Mengen: E03-Aufträge mit Altlieferanten-Rohcode und eingehende Kündigungen mit Absender-Rohbezeichnung. Keine Identitätsverknüpfung, kein Gesamtwert, keine tatsächliche Abwanderung. Quellstände: LW005 '+(orders?.sourceAsOf??orders?.asOf??'fehlt')+'; LW007 '+(incoming?.asOf??'fehlt')+'. Nicht verfügbare Teilmengen werden nicht als 0 ausgegeben.',competition),state:'observed-incomplete',dimensions:competitionDims});
 signal?.throwIfAborted();
 for(const source of ['LW_002','LW_007'] as const){
  const ids=source==='LW_002'?['LW-M008','LW-M009','LW-M010']:['LW-M025'];
  const metrics=out.filter(m=>ids.includes(m.id)&&m.value!==null);
  if(!metrics.length)continue;
  const name=await confirmLwQuery(folder,scope,settings.active||'builtin-1',eligible,source);
  for(const metric of metrics)metric.confirmation=name;
 }
 const seen=new Set(out.map(x=>x.id));for(const d of lwMetricDefinitions){if(d.implementation==='observed'&&!seen.has(d.id))out.push(result(d.id,d.sources.join(', '),null,null,'Kein bestätigter Historienbeleg vorhanden.'));}
 return out.map(v=>({...v,ruleVersion:settings.active||'builtin-1',referenceVersions:v.referenceVersions??[...new Set(eligible.filter(e=>lwMetricDefinitions.find(d=>d.id===v.id)?.sources.includes(e.manifest.source)||v.source==='alle LW-Quellen').map(e=>e.manifest.referenceVersion).filter((r):r is string=>Boolean(r)))].sort()})).sort((a,b)=>a.id.localeCompare(b.id));
}
export type LwScenario={fte:number;days:number;productiveShare:number;hoursPerDay:number;casesPerProductiveDay:number;minutesPerCase:number;stock:number;inflow:number;months:3|6|12};
export function lwScenario(v:LwScenario){const numbers=[v.fte,v.days,v.hoursPerDay,v.casesPerProductiveDay,v.minutesPerCase,v.stock,v.inflow];if(numbers.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0)||!Number.isFinite(v.productiveShare)||v.productiveShare<0||v.productiveShare>1||v.hoursPerDay>24||![3,6,12].includes(v.months)||!Number.isSafeInteger(v.stock)||!Number.isSafeInteger(v.inflow))return fail('Ungültige Szenarioannahmen.');
 const productiveHours=v.fte*v.days*v.hoursPerDay*v.productiveShare,capacity=Math.floor(v.fte*v.days*v.productiveShare*v.casesPerProductiveDay);let stock=v.stock;const periods=[];for(let i=1;i<=v.months;i++){const available=stock+v.inflow,completed=Math.min(available,capacity);stock=available-completed;const requiredHours=available*v.minutesPerCase/60;const perFte=v.days*v.hoursPerDay*v.productiveShare;periods.push({month:i,available,completed,stock,requiredHours,requiredFte:perFte?requiredHours/perFte:null});}return {kind:'SCENARIO' as const,productiveHours,capacity,periods};}

