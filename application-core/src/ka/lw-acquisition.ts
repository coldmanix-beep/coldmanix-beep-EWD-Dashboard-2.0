import {isoWeek} from '../locale';
/** Private acquisition cohort: one order, distinct attempts and latest known
 * answer observation per answer ID. Missing later rows never delete an edge. */
import {readLwSettings,lwCompanyResolver,lwAliasIndex} from './lw-settings';
import { calendarDate, lwProfiles } from '../export-contract';
import { fail, type FileWriter } from '../contracts';
import { lwBaseRegistry, lwBaseRows } from './lw-base';
import { inKeyScratch, KeyBuckets } from './lw-key-buckets';
import type { LwMetricValue } from './lw-kpis';
import type { Progress } from './schema';

export type AcquisitionScope={snapshotPair?:string;infoPairs?:string;company?:string;companyCode?:string;tariff?:string;knowledge?:string;from?:string;to?:string;sector?:'Strom'|'Gas'|''};
export function checkedAcquisitionScope(scope:AcquisitionScope):AcquisitionScope{
 if(!scope||typeof scope!=='object'||Object.keys(scope).some(k=>!['knowledge','from','to','sector','company','companyCode','tariff','snapshotPair','infoPairs'].includes(k)))return fail('Ungültiger LW-Kohortenfilter.');
 for(const d of [scope.knowledge,scope.from,scope.to])if(d!==undefined&&d!==''&&(typeof d!=='string'||!calendarDate(d)))return fail('Ungültiges Kohorten- oder Wissensdatum.');
 if(scope.from&&scope.to&&scope.from>scope.to)return fail('Kohortenbeginn liegt nach dem Ende.');
 if(scope.sector!==undefined&&!['','Strom','Gas'].includes(scope.sector))return fail('Unbekannter Spartenfilter.');
 for(const v of [scope.company,scope.companyCode,scope.tariff])if(v!==undefined&&(typeof v!=='string'||v.length>512))fail('Ungültiger Dimensionsfilter.');
 if(scope.snapshotPair&&(typeof scope.snapshotPair!=='string'||scope.snapshotPair.split('/').length!==2||!scope.snapshotPair.split('/').every(calendarDate)||scope.snapshotPair.split('/')[0]>=scope.snapshotPair.split('/')[1]))fail('Snapshotpaar im Format JJJJ-MM-TT/JJJJ-MM-TT erforderlich.');
 if(scope.infoPairs&&(typeof scope.infoPairs!=='string'||scope.infoPairs.length>4096||!/^[A-Za-z0-9_-]+:[A-Za-z0-9_-]+(,[A-Za-z0-9_-]+:[A-Za-z0-9_-]+)*$/.test(scope.infoPairs)))fail('Informationsregel als PI:Grund angeben.');
 return scope;
}
type Traits={companyCode:string|null;company:string|null;tariff:string|null;region:string|null;partner:string|null};
type OrderObservation=Traits&{negative:boolean;kind:'order';day:string;created:string|null;sector:string|null;attempt:string|null;answer:string|null;status:string|null;start:string|null;cancel:boolean;flag:string|null;category:string|null};
type IdentityObservation={kind:'identity';owner:string};
type Observation=OrderObservation|IdentityObservation;
type Answer={attempt:string|null;negative:boolean;day:string;status:string|null;start:string|null;conflict:boolean};
type OrderState=Traits&{kind:'order';day:string;created:string|null;creationConflict:boolean;sector:string|null;sectorConflict:boolean;attempts:Record<string,true>;answers:Record<string,Answer>;cancel:boolean;flag:string|null;flagConflict:boolean;category:string|null;categoryConflict:boolean};
type State=OrderState|IdentityObservation;
const group=()=>Object.create(null) as Record<string,number>;
const plus=(o:Record<string,number>,k:string)=>{o[k]=(o[k]??0)+1;};
const isPositive=(status:string|null)=>status==='11003237'||status==='11000480';
function merge(old:State|undefined,v:Observation):State{
 if(v.kind==='identity'){
  if(old&&(old.kind!=='identity'||old.owner!==v.owner))return fail('LW005: widersprüchliche Zuordnung einer Anmelde- oder Antwort-ID.');
  return v;
 }
 if(old&&old.kind!=='order')return fail('LW005: Schlüsselart stimmt nicht.');
 const s:OrderState=old??{companyCode:v.companyCode,company:v.company,tariff:v.tariff,partner:v.partner,region:v.region,kind:'order',day:v.day,created:v.created,creationConflict:false,sector:v.sector,sectorConflict:false,attempts:Object.create(null),answers:Object.create(null),cancel:false,flag:v.flag,flagConflict:false,category:v.category,categoryConflict:false};
 if(v.day<s.day)return fail('LW005: falsche Beobachtungsreihenfolge.');
 if(s.created&&v.created&&s.created!==v.created)s.creationConflict=true;
 if(!s.created&&v.created)s.created=v.created;
 for(const key of ['companyCode','company','tariff','region','partner'] as const){
  if(v.day>s.day)s[key]=v[key];else if(s[key]!==v[key])s[key]=null;
 }
 if(v.day>s.day){s.day=v.day;s.sector=v.sector;s.sectorConflict=false;s.flag=v.flag;s.flagConflict=false;s.category=v.category;s.categoryConflict=false;}
 else{if(s.sector!==v.sector)s.sectorConflict=true;if(s.flag!==v.flag)s.flagConflict=true;if(s.category!==v.category)s.categoryConflict=true;}
 if(v.attempt)s.attempts[v.attempt]=true;
 if(v.answer){
  const a=s.answers[v.answer];
  if(!a||v.day>a.day)s.answers[v.answer]={attempt:v.attempt,negative:v.negative,day:v.day,status:v.status,start:v.start,conflict:false};
  else if(v.day===a.day&&(a.status!==v.status||a.start!==v.start||a.negative!==v.negative))a.conflict=true;
 }
 s.cancel=s.cancel||v.cancel;
 return s;
}
export const acquisitionIds=['LW-M015','LW-M016','LW-M017','LW-M018','LW-M019','LW-M020','LW-M021','LW-M027','LW-M041','LW-M042','LW-M047','LW-M051','LW-M052'] as const;
export async function acquisitionMetrics(folder:FileWriter,scope:AcquisitionScope={},signal?:AbortSignal,progress:Progress=()=>{},reg?:Awaited<ReturnType<typeof lwBaseRegistry>>):Promise<LwMetricValue[]>{
 checkedAcquisitionScope(scope);
 const registry=reg??await lwBaseRegistry(folder);
 const entries=registry.entries.filter(e=>e.manifest.source==='LW_005'&&(!scope.knowledge||e.manifest.asOf<=scope.knowledge)).sort((a,b)=>a.manifest.asOf.localeCompare(b.manifest.asOf));
 const last=entries.at(-1)?.manifest.asOf??null,day=scope.knowledge||last;
 const refs=[...new Set(entries.map(e=>e.manifest.referenceVersion).filter((x):x is string=>Boolean(x)))].sort();
 const label='Kohorte '+(scope.from||'offen')+' bis '+(scope.to||'offen')+'; Sparte '+(scope.sector||'alle')+'; letzter gelesener Quelltag '+(last||'keiner')+'. Abdeckung nicht nachgewiesen. ';
 const value=(id:typeof acquisitionIds[number],n:number|null,detail:string,groups?:Record<string,number>):LwMetricValue=>({id,source:'LW_005',asOf:day,sourceAsOf:last,value:n,state:n===null?'not-available':'observed-incomplete',coverage:'NOT_PROVEN',detail:label+detail,referenceVersions:refs,...(groups?{groups}:{})});
 if(!entries.length||!day)return acquisitionIds.map(id=>value(id,null,'Kein bestätigter Lieferstand zum Wissensstichtag.'));
 const settings=(await readLwSettings(folder)).settings;
 const company=lwCompanyResolver(settings,'LW_005');
 const alias=lwAliasIndex(settings,'LW_005');
 const products=group(),generations=group(),mappedSuppliers=group();
 const rules=settings.status.filter(r=>r.source==='LW_005'&&r.field==='AA_STATUS_ID'&&r.errorClass==='Anmeldung abgelehnt'&&!isPositive(r.id));
 const negativeRules=new Set(rules.map(r=>r.reference+'|'+r.id));
 const durations=group();
 let timedOrders=0;
 let rejected=0;
 const p=lwProfiles.find(p=>p.id==='LW_005')!;
 let count=0,withAttempt=0,attempts=0,positive=0,confirmed=0,future=0,cancelled=0,withheld=0,excluded=0,uncertain=0,done=0;
 const productMonths=group(),weeks=group(),starts=group(),regions=group(),tariffs=group(),partners=group(),maturity=group(),months=group(),confirmedMonths=group(),confirmedCohorts=group(),futureMonths=group(),cancelGroups=group();
 const total=entries.reduce((n,e)=>n+e.manifest.rows,0);
 await inKeyScratch(folder,async scratch=>{
  const keys=new KeyBuckets<Observation>(scratch,signal);
  for(const {manifest:m}of entries){
   const rev=p.revisions.find(r=>r.revision===m.sourceRevision);if(!rev)return fail('LW005: unbekannte Profilrevision.');
   const pos=new Map(rev.columns.map((c,i)=>[c,i]));
   for await(const r of lwBaseRows(folder,m,signal)){
    const at=(f:string)=>r.raw[pos.get(f)??-1]?.trim()||null;
    const a=r.relations.registration,ans=r.relations.registration_response;
    const attempt=a?.state==='valid'?a.id:null;
    const answer=attempt&&ans?.state==='valid'&&ans.outgoing===attempt?ans.id:null;
    const created=r.dates.created?.state==='valid'?r.dates.created.value?.slice(0,10)??null:null;
    const start=r.dates.reportedStart?.state==='valid'?r.dates.reportedStart.value?.slice(0,10)??null:null;
    const v:OrderObservation={negative:r.statuses.AA_STATUS_ID?.state==='zugeordnet'&&negativeRules.has(m.referenceVersion+'|'+r.statuses.AA_STATUS_ID.id),companyCode:company(at),company:at('LIEFERANTCODENR'),tariff:at('TARIF'),region:r.geo.plz?JSON.stringify([r.geo.plz,r.geo.ort]):'Unbekannt',partner:at('ALTLIEFCODE'),kind:'order',day:m.asOf,created,sector:at('SPARTE'),attempt,answer,status:r.statuses.AA_STATUS_ID?.id??null,start,cancel:r.relations.cancellation?.state==='valid',flag:r.flags.ALTLIEFKUENDIGUNG?.state==='valid'?r.flags.ALTLIEFKUENDIGUNG.value:null,category:at('KATEGORIE_CODE')};
    let pending=keys.add(JSON.stringify(['parent',r.parent]),v);if(pending)await pending;
    if(attempt){pending=keys.add(JSON.stringify(['attempt',attempt]),{kind:'identity',owner:r.parent});if(pending)await pending;}
    if(answer){pending=keys.add(JSON.stringify(['answer',answer]),{kind:'identity',owner:JSON.stringify([r.parent,attempt])});if(pending)await pending;}
    if(++done%512===0)progress('LW005: Kohorten und Anmeldebeziehungen lesen',done,total);
   }
  }
  await keys.reduce(merge,(_,s)=>{
   if(s.kind!=='order')return;
   const c=s.creationConflict?null:s.created,sector=s.sectorConflict?null:s.sector;
   if((scope.companyCode&&!s.companyCode)||(scope.company&&!s.company)||(scope.tariff&&!s.tariff)){uncertain++;return;}
   if((scope.companyCode&&s.companyCode!==scope.companyCode)||(scope.company&&s.company!==scope.company)||(scope.tariff&&s.tariff!==scope.tariff)){excluded++;return;}
   if((scope.from||scope.to)&&!c||scope.sector&&!sector){uncertain++;return;}
   if((scope.from&&c&&c<scope.from)||(scope.to&&c&&c>scope.to)||(scope.sector&&sector&&sector.toLocaleLowerCase('de-DE')!==scope.sector.toLocaleLowerCase('de-DE'))){excluded++;return;}
   count++;
   plus(weeks,c?isoWeek(c):'Unbekannt');
   plus(productMonths,(c?.slice(0,7)??'Unbekannt')+' · '+(alias('TARIF','product',s.tariff)?.code??'Nicht zugeordnet'));
   plus(regions,s.region||'Konflikt');plus(tariffs,s.tariff||'Unbekannt');
   for(const [key,output] of [['product',products],['generation',generations]] as const){
    const rule=alias('TARIF',key,s.tariff);
    plus(output,rule?rule.code+' · '+rule.label:'Nicht zugeordnet');
   }
   if(!s.categoryConflict&&s.category==='E03'){
    plus(partners,s.partner||'Unbekannt');
    const rule=alias('ALTLIEFCODE','partner',s.partner);
    plus(mappedSuppliers,rule?rule.code+' · '+rule.label:'Nicht zugeordnet');
   }
   plus(maturity,c&&c<=day?String(Math.floor((Date.parse(day)-Date.parse(c))/86400000)):c?'Nach Wissensstichtag':'Unbekannt');
   const month=c?.slice(0,7)??'Unbekannt';plus(months,month);
   const n=Object.keys(s.attempts).length;attempts+=n;if(n)withAttempt++;
   const flag=s.flagConflict?null:s.flag;
   plus(cancelGroups,(s.categoryConflict?'Mehrdeutig':s.category||'Unbekannt')+' / '+(flag==='1'?'Flag 1':flag==='0'?'Flag 0':'Flag unbekannt')+' / '+(s.cancel?'ID beobachtet':'keine ID beobachtet'));
   if(flag==='1'&&s.cancel)cancelled++;
   const decisions=new Map<string,Set<string>>();
   for(const a of Object.values(s.answers))if(a.attempt){
    const choices=decisions.get(a.attempt)??new Set<string>();
    choices.add(a.negative&&!a.conflict?'negative':'other');decisions.set(a.attempt,choices);
   }
   for(const choices of decisions.values())if(choices.size===1&&choices.has('negative'))rejected++;
   const answers=Object.values(s.answers).filter(a=>!a.conflict&&isPositive(a.status));
   if(!answers.length)return;positive++;
   const dates=new Set(answers.map(a=>a.start));
   if(dates.size!==1||dates.has(null)||Object.values(s.answers).some(a=>a.conflict)){withheld++;return;}
   const d=answers[0].start!;
   // Compare calendar dates only. Future commitments are reported separately by M042.
   if(c && c<=d && d<=day){
    const days=(Date.parse(d)-Date.parse(c))/86400000;
    plus(durations,String(days));
    timedOrders++;
   }
   if(d<=day){confirmed++;plus(starts,s.region||'Konflikt');plus(confirmedMonths,d.slice(0,7));plus(confirmedCohorts,month);}else{future++;plus(futureMonths,d.slice(0,7));}
  },(n,t)=>progress('LW005: eindeutige Schlüssel reduzieren',n,t));
 },total>=10000);
 if(uncertain&&!count)return acquisitionIds.map(id=>value(id,null,'Keine eindeutige Filterzuordnung.'));
 const basis='Ausgeschlossen durch Filter: '+excluded+'; nicht zuordenbar zum Filter: '+uncertain+'. ';
 const dateNote=' Eindeutiger gültiger gemeldeter Termin aus positiver Antwort; '+withheld+' positive Aufträge ohne eindeutig belegten Termin. Kein unabhängiger Ist-Nachweis.';
 return [
  {...value('LW-M015',uncertain&&!count?null:count,basis+'Eindeutige Aufträge nach Anlage.',months),dimensions:{weeks,productMonths,regions,tariffs,partners,maturity,products,generations,mappedSuppliers},uncertain},
  value('LW-M047',entries.every(e=>rules.some(r=>r.reference===e.manifest.referenceVersion))&&rejected?rejected:null,basis+'Eindeutige Anmeldeversuche mit ausschließlich bestätigten Ablehnungen. Nur REF-gebundene Fehlerklasse „Anmeldung abgelehnt“. Ohne Nachweis offen.'),
  value('LW-M052',timedOrders||null,basis+'Kalendertage von Anlage bis zum eindeutig gemeldeten Beginn aus positiver Antwort bis zum Wissensstichtag. Je Auftrag einmal. Ohne verwertbares Zeitpaar: '+(count-timedOrders)+'. Kein Ist-Nachweis und keine Versand-SLA.',durations),
  value('LW-M051',count,basis+'Aufträge nach Alter in Kalendertagen zum Wissensstand.',maturity),
  value('LW-M016',withAttempt,basis+'Aufträge mit mindestens einer beobachteten gültigen Anmelde-ID.'),
  value('LW-M017',attempts,basis+'Eindeutige beobachtete Anmelde-IDs; keine vollständige Versuchshistorie.'),
  value('LW-M018',positive,basis+'Aufträge mit AA_STATUS_ID 11003237/11000480 in der letzten bekannten widerspruchsfreien Beobachtung einer Antwort.'),
  value('LW-M019',count?100*positive/count:null,basis+'Prozent; Zähler '+positive+', Nenner '+count+'; gleiche Kohorte und Wissensstand. Unreife Aufträge bleiben enthalten.',{'Zähler':positive,'Nenner':count}),
  value('LW-M020',count-withAttempt,basis+'Ohne beobachtete Anmelde-ID, nicht automatisch Fehler.'),
  value('LW-M021',cancelled,basis+'Flag gesetzt und Kündigungs-ID beobachtet. Keine pauschale Pflicht- oder Fehlerannahme.',cancelGroups),
  {...value('LW-M027',confirmed,basis+dateNote,confirmedMonths),dimensions:{regions:starts}},
  value('LW-M041',confirmed,basis+'Bestätigte Lieferbeginne bis Wissensstichtag, gruppiert nach Auftragskohorte.'+dateNote,confirmedCohorts),
  value('LW-M042',future,basis+'Gemeldeter bestätigter Termin nach Wissensstichtag.'+dateNote,futureMonths),
 ];
}

