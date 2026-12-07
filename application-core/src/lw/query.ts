import { summaryMetric } from './public-contract';
import { lwKpis } from './registry';
import { fail } from '../contracts';
import { mean, quantile, ratio } from '../kpi-operators';
import { completedPeriod, periodEnd } from '../ka/operational';
import { plusDays, shiftMonth } from '../ka/planning';
import { week } from '../ka/analysis';
import type { LwKind } from './headers';
import { type Source, type State, type RoleFacet, dimensionRole, compatibleDimensions, unknown } from './model';
export type Query={asOf?:string;before?:string;from?:string;to?:string;filters?:Record<string,string[]>;compareMode?:'pair'|'delta'};
const caches=new WeakMap<Source,Map<string,unknown>>();
function cached<T>(source:Source,key:string,calculate:()=>T):T{let cache=caches.get(source);if(!cache)caches.set(source,cache=new Map());if(cache.has(key))return cache.get(key) as T;const value=calculate();if(cache.size>=64)cache.delete(cache.keys().next().value!);cache.set(key,value);return value;}
const queryKey=(kind:LwKind,q:Query)=>JSON.stringify([kind,q.asOf??null,q.from??null,q.to??null,Object.entries(q.filters??{}).filter(([,v])=>v.length).sort(([a],[b])=>a.localeCompare(b)).map(([d,v])=>[d,[...v].sort()])]);
export const age=(state:State,day:string)=>state.created?(Date.parse(day)-Date.parse(state.created))/86400000:null;
export function ageBand(value:number|null,compact=false){return value===null?'Datum fehlt':value<0?'Negatives Alter':compact?value<=30?'0–30':value<=90?'31–90':'>90':value<=7?'0–7':value<=14?'8–14':value<=30?'15–30':value<=60?'31–60':value<=90?'61–90':'>90';}
export const weekdayNames=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
export const unsupportedDimensions=(kind:LwKind,q:Query)=>Object.entries(q.filters??{}).filter(([d,v])=>v.length&&!compatibleDimensions(kind).includes(d)).map(([d])=>d);
export function dimensionValues(state:State,dimension:string){return dimension==='incomingType'?[state.facts?.inputType??'Ungeklärt']:dimension==='replyDuty'?[state.facts?.replyDuty===true?'Ja':state.facts?.replyDuty===false?'Nein':'Unbekannt']:dimension==='reportedBeginMonth'?[state.facts?.reportedBegin?.slice(0,7)??'Datum fehlt']:dimension==='reportedEndMonth'?[state.facts?.endEligible?state.facts.reportedEnd!.slice(0,7):'Nicht auswertbar']:dimension==='day'?[state.event??'Datum fehlt']:dimension==='week'?[state.event?week(state.event):'Datum fehlt']:dimension==='month'?[state.event?.slice(0,7)??'Datum fehlt']:dimension==='weekday'?[state.event?weekdayNames[(new Date(state.event).getUTCDay()+6)%7]:'Datum fehlt']:dimension==='age'||dimension==='ageCompact'?[ageBand(age(state,state.observed),dimension==='ageCompact')]:state.dims[dimension]??['Nicht zugeordnet'];}
export function unsupportedCorrelatedFilters(source:Source,kind:LwKind,q:Query){const roles=new Map<string,number>();for(const [d,values]of Object.entries(q.filters??{})){const role=dimensionRole(kind,d);if(role&&values.length)roles.set(role,(roles.get(role)??0)+1);}return roles.size>0&&source.states.some(s=>!s.facets);}
function facetMatches(facet:RoleFacet,kind:LwKind,q:Query){return Object.entries(q.filters??{}).every(([d,v])=>!v.length||dimensionRole(kind,d)!==facet.role||v.some(x=>facet.dims[d]?.includes(x)));}
function childQuantity(state:State,kind:LwKind,q:Query,suffix:string,fallback:number){if(!state.facets&&Object.entries(q.filters??{}).some(([d,v])=>v.length&&dimensionRole(kind,d)?.endsWith(suffix)))return null;return state.facets?state.facets.filter(f=>f.role.endsWith(suffix)&&facetMatches(f,kind,q)).reduce((n,f)=>n+f.count,0):fallback;}
export function matches(state:State,q:Query,kind:LwKind){
 if((q.from&&(!state.event||state.event<q.from))||(q.to&&(!state.event||state.event>q.to)))return false;
 const roleFilters=new Map<string,[string,string[]][]>();
 for(const [dimension,values]of Object.entries(q.filters??{}))if(values.length){if(!values.some(v=>dimensionValues(state,dimension).includes(v)))return false;const role=dimensionRole(kind,dimension);if(role){const fields=roleFilters.get(role)??[];fields.push([dimension,values]);roleFilters.set(role,fields);}}
 for(const [role,fields]of roleFilters){if(!state.facets){if(fields.length>1)fail('Die historische Freigabe unterstützt diese kombinierten Kindfilter nicht. Bitte im Admin aus der Historie neu berechnen.');continue;}if(!state.facets.some(f=>f.role===role&&fields.every(([dimension,values])=>values.some(v=>f.dims[dimension]?.includes(v)))))return false;}
 return true;
}
export function stateAt(source:Source,states:number[],day:string,snapshot:boolean){const index=snapshot?states.find(i=>source.states[i].observed===day):states.findLast(i=>source.states[i].observed<=day);return index===undefined?undefined:source.states[index];}
export function comparisonDay(source:Source,asOf:string,mode:'previous'|'week'|'month'='previous'){
  const floor=mode==='week'?week(asOf):mode==='month'?asOf.slice(0,7)+'-01':asOf;
  return source.observed.findLast(d=>d<floor);
}
export function population(source:Source,kind:LwKind,q:Query={}){if(source.publicSummary)fail('Detailpopulation ist aus Datenschutzgründen nicht veröffentlicht.');if(unsupportedDimensions(kind,q).length)fail('Diese Quelle unterstützt einen ausgewählten Fachfilter nicht. Bitte die kompatible Auswahl prüfen.');return cached(source,'population:'+queryKey(kind,q),()=>{
  const day=q.asOf??source.observed.at(-1)!;
  const filtered=Boolean(q.from||q.to||Object.values(q.filters??{}).some(values=>values.length));
  return source.cohorts.flatMap(c=>{const state=stateAt(source,c.states,day,kind==='LW_002');return state&&(!filtered||matches(state,q,kind))?[{state,count:c.count}]:[];});
});}
export function query(source:Source,kind:LwKind,q:Query={},form:'full'|'sums'='full'){return cached(source,'query:'+form+':'+queryKey(kind,q),()=>{
  if(source.publicSummary)return Object.fromEntries(lwKpis.filter(k=>k.source===kind&&!k.method.startsWith('group:')).map(k=>[k.method,summaryMetric(source.publicSummary!,kind,k.id,source.observed.at(-1)!,q)]));
  const p=population(source,kind,q),count=p.reduce((n,x)=>n+x.count,0),day=q.asOf??source.observed.at(-1)!;
  const countIf=(fn:(s:State)=>boolean)=>p.reduce((n,x)=>n+(fn(x.state)?x.count:0),0);
  const quantity=(suffix:string,field:'processes'|'answers')=>{let total=0;for(const x of p){const n=childQuantity(x.state,kind,q,suffix,x.state[field]);if(n===null)return null;total+=n*x.count;}return total;};
  const older=countIf(s=>(age(s,day)??-1)>90);
  const values:Record<string,number|null>={count,operational:countIf(s=>s.dims.workGroup?.includes('Operativ')),technical:countIf(s=>s.dims.workGroup?.includes('Technisch')),
    unassigned:countIf(s=>s.dims.workGroup?.includes(unknown)),
    older,missingDate:countIf(s=>s.dateQuality==='EMPTY'),invalidDate:countIf(s=>s.dateQuality==='INVALID'),missingAge:kind==='LW_002'?countIf(s=>s.dateQuality==='EMPTY'):null,invalidAge:kind==='LW_002'?countIf(s=>s.dateQuality==='INVALID'):null,negativeAge:countIf(s=>(age(s,day)??0)<0),
    processes:quantity('prozess','processes'),answers:quantity('antwort','answers'),
    withRegistration:countIf(s=>s.hasRegistration),withoutRegistration:countIf(s=>!s.hasRegistration),conflicts:countIf(s=>s.conflicts>0),
    technicalUnclear:countIf(s=>s.dims.outcome?.some(v=>v==='technisch'||v==='ungeklärt')),technicalOutcome:countIf(s=>s.dims.outcome?.includes('technisch')),confirmed:countIf(s=>s.dims.outcome?.includes('bestätigt')),rejected:countIf(s=>s.dims.outcome?.includes('abgelehnt')),open:countIf(s=>s.dims.outcome?.includes('offen')),unclear:countIf(s=>s.dims.outcome?.includes('ungeklärt'))};
  const actualFacts=p.some(x=>x.state.facts), hasFacts=actualFacts||(source.provenance?.structureRevision??0)>=2;
  const factCount=(fn:(f:NonNullable<State['facts']>)=>boolean)=>hasFacts?p.reduce((n,x)=>n+(x.state.facts&&fn(x.state.facts)?x.count:0),0):null;
  Object.assign(values,{cancellations:factCount(f=>f.cancellation===true),nonCancellations:factCount(f=>f.cancellation===false),cancellationUnknown:factCount(f=>f.cancellation===null),requests:factCount(f=>f.inputType==='Abmeldungsanfrage'),information:factCount(f=>f.inputType==='Information'),otherInputs:factCount(f=>f.inputType==='Stornierung'||f.inputType==='Sonstige'),replyMissing:actualFacts?p.reduce((n,x)=>n+(x.state.facts?.replyDuty===true&&x.state.answers===0?x.count:0),0):null,beginReached:factCount(f=>f.beginConfirmed&&!!f.reportedBegin&&f.reportedBegin<=day),beginFuture:factCount(f=>f.beginConfirmed&&!!f.reportedBegin&&f.reportedBegin>day),beginMissing:factCount(f=>f.beginConfirmed&&!f.reportedBegin),endEligible:factCount(f=>f.endEligible),endUnknown:factCount(f=>f.cancellation===true&&!f.endEligible),referenceMissing:factCount(f=>f.referenceMissing>0),flagConflicts:factCount(f=>f.flagConflicts>0),multipleReferences:factCount(f=>f.multipleReferences),deadlineExceeded:factCount(f=>f.deadlineExceeded===true)});
  if(kind!=='LW_002'&&kind!=='LW_003'){values.operational=null;values.technical=null;values.unassigned=null;}
  values.decided=values.confirmed!+values.rejected!;
  if(form==='full'){
    const hist=p.flatMap(({state,count})=>{const a=age(state,day);return a!==null&&a>=0?[[a,count] as [number,number]]:[];});
    const factMean=(field:'orderToAnswerHours'|'shippingHours')=>{const h=p.flatMap(x=>x.state.facts?.[field]===null||x.state.facts?.[field]===undefined?[]:[[x.state.facts[field]!,x.count] as [number,number]]);return mean(h);};
    const eventAges=(select:(s:State)=>boolean)=>p.flatMap(x=>{const value=x.state.event?(Date.parse(day)-Date.parse(x.state.event))/86400000:null;return value!==null&&value>=0&&select(x.state)?[[value,x.count] as [number,number]]:[];});
    Object.assign(values,{mean:mean(hist),median:quantile(hist,.5),p90:quantile(hist,.9),max:hist.length?hist.reduce((n,x)=>Math.max(n,x[0]),-Infinity):null,
      olderShare:ratio(older,count),confirmationAll:ratio(values.confirmed!,count),confirmationDecided:ratio(values.confirmed!,values.decided),
      orderToAnswerHours:factMean('orderToAnswerHours'),shippingHours:factMean('shippingHours'),knownAgeMean:mean(eventAges(()=>true)),
      openAgeMean:mean(eventAges(s=>s.dims.outcome?.includes('offen'))),waitingAgeMean:mean(eventAges(s=>Object.entries(s.facts?.system??{}).some(([key,value])=>/:(?:wartet_auf_extern|wartet_auf_intern)$/.test(key)&&value===true)))});
  }
  return values;
});}
export function group(source:Source,kind:LwKind,q:Query,dimension:string,second?:string){
 const result=new Map<string,number>();
 for(const {state,count}of population(source,kind,q)){
  if(dimension==='reportedBeginMonth'&&!state.facts?.beginConfirmed)continue;
  if(dimension==='requestOutcome'&&state.facts?.inputType!=='Abmeldungsanfrage'||dimension==='cancellationSupplier'&&!(state.facts?.cancellation&&state.facts?.partnerRole==='Neuer Lieferant')||dimension==='requestOperator'&&!(state.facts?.inputType==='Abmeldungsanfrage'&&state.facts?.partnerRole==='Netzbetreiber')||dimension==='operatorRole'&&state.facts?.partnerRole!=='Netzbetreiber')continue;
  const baseLabels=(d:string)=>d==='requestOutcome'?state.dims.outcome??[unknown]:['cancellationSupplier','requestOperator','operatorRole'].includes(d)?[state.facts?.partnerLabel??unknown]:dimensionValues(state,d);
  const role=dimensionRole(kind,dimension),other=second?dimensionRole(kind,second):null;
  if(!state.facets&&role&&((second&&other===role&&second!==dimension)||Object.entries(q.filters??{}).some(([d,v])=>v.length&&dimensionRole(kind,d)===role&&d!==dimension)))fail('Die historische Freigabe unterstützt diese korrelierte Gruppierung nicht. Bitte im Admin neu berechnen.');
  const projected=(d:string,r:string|null)=>r&&state.facets?[...new Set(state.facets.filter(f=>f.role===r&&facetMatches(f,kind,q)).flatMap(f=>f.dims[d]??[unknown]))]:baseLabels(d).filter(v=>!q.filters?.[d]?.length||q.filters[d].includes(v));
  const pairs=new Set<string>();
  if(second&&role&&other===role&&state.facets){for(const facet of state.facets.filter(f=>f.role===role&&facetMatches(f,kind,q)))for(const a of facet.dims[dimension]??[unknown])for(const b of facet.dims[second]??[unknown])pairs.add(JSON.stringify([a,b]));}
  else for(const a of projected(dimension,role))for(const b of second?projected(second,other):[''])pairs.add(JSON.stringify([a,b]));
  for(const key of pairs)result.set(key,(result.get(key)??0)+count);
 }
 const ages=['0–7','8–14','15–30','31–60','61–90','0–30','31–90','>90','Datum fehlt','Negatives Alter'];return [...result].map(([key,count])=>({labels:JSON.parse(key) as string[],count})).sort((a,b)=>dimension==='weekday'?(weekdayNames.indexOf(a.labels[0])<0?99:weekdayNames.indexOf(a.labels[0]))-(weekdayNames.indexOf(b.labels[0])<0?99:weekdayNames.indexOf(b.labels[0])):dimension==='age'||dimension==='ageCompact'?ages.indexOf(a.labels[0])-ages.indexOf(b.labels[0]):a.labels.join().localeCompare(b.labels.join(),'de',{numeric:true}));
}
export function movements(source:Source,kind:LwKind,q:Query){return cached(source,'movements:'+queryKey(kind,q)+':'+q.before,()=>{
  const day=q.asOf??source.observed.at(-1)!,before=q.before??comparisonDay(source,day);
  if(source.provenance?.unconfirmedSnapshots.includes(day)||before&&source.provenance?.unconfirmedSnapshots.includes(before))return null;
  if(!before||!source.observed.includes(before)||before>=day)return null;
  const r={before:0,current:0,incoming:0,outgoing:0,retained:0,reentry:0,first:0,status:0,process:0,group:0,sourceIncoming:0,sourceOutgoing:0,filterIn:0,filterOut:0,net:0,percent:null as number|null};
  for(const c of source.cohorts){const a=stateAt(source,c.states,before,kind==='LW_002'),b=stateAt(source,c.states,day,kind==='LW_002');const old=!!a&&matches(a,q,kind),cur=!!b&&matches(b,q,kind),n=c.count;
    if(old)r.before+=n;if(cur)r.current+=n;if(!a&&b&&cur)r.sourceIncoming+=n;if(a&&!b&&old)r.sourceOutgoing+=n;
    if(cur&&!old){r.incoming+=n;if(a)r.filterIn+=n;else{const previous=c.states.filter(i=>source.states[i].observed<before);if(previous.length&&kind==='LW_002')r.reentry+=n;else r.first+=n;}}
    if(old&&!cur){r.outgoing+=n;if(b)r.filterOut+=n;}if(old&&cur){r.retained+=n;if(a!.statusSignature!==b!.statusSignature)r.status+=n;
      if(a!.processSignature!==b!.processSignature)r.process+=n;if(a!.groupSignature!==b!.groupSignature)r.group+=n;}
  }
  r.net=r.current-r.before;r.percent=ratio(r.net,r.before);return r;
});}

export function registerPeriods(source:Source,kind:LwKind,q:Query,grain:'week'|'month',selected='',comparison='',partial=false){
 const cutoff=q.asOf??source.observed.at(-1)!,from=selected||completedPeriod(cutoff,grain),end=periodEnd(from,grain),to=partial&&end>cutoff?cutoff:end;
 const beforeFrom=comparison||(grain==='week'?plusDays(from,-7):shiftMonth(from.slice(0,7),-1)+'-01'),beforeTo=partial?[plusDays(beforeFrom,Math.round((Date.parse(to)-Date.parse(from))/86400000)),periodEnd(beforeFrom,grain)].sort()[0]:periodEnd(beforeFrom,grain);
 if(kind==='LW_002'||end>cutoff&&!partial||to<from||beforeTo>=from)return null;
 const count=(start:string,end:string)=>population(source,kind,{...q,from:start,to:end}).reduce((total,cohort)=>total+cohort.count,0);
 const now=count(from,to),before=count(beforeFrom,beforeTo);
 return {from,to,beforeFrom,beforeTo,cutoff,current:now,before,net:now-before,percent:ratio(now-before,before),partial:to<end,coverage:'Bekanntes Register; vollständige Abdeckung nicht bestätigt.'};
}

export function compareGroups(source:Source,kind:LwKind,q:Query,dimension:string){
 const day=q.asOf??source.observed.at(-1)!,before=q.before??comparisonDay(source,day),a=before?group(source,kind,{...q,asOf:before},dimension):[],b=group(source,kind,q,dimension);
 const old=new Map(a.map(r=>[r.labels[0],r.count])),now=new Map(b.map(r=>[r.labels[0],r.count]));return [...new Set([...old.keys(),...now.keys()])].sort((a,b)=>a.localeCompare(b,'de',{numeric:true})).map(label=>{const left=before?old.get(label)??0:null,right=now.get(label)??0;return {label,before:left,current:right,net:left===null?null:right-left,percent:left===null?null:ratio(right-left,left)};});
}
const trendCaches=new WeakMap<Source,Map<string,{date:string;count:number;operational:number;technical:number;unassigned:number}[]>>();
export function observedTrend(source:Source,q:Query){
 const key=queryKey('LW_002',{filters:q.filters,from:q.from,to:q.to});let cache=trendCaches.get(source);if(!cache)trendCaches.set(source,cache=new Map());const known=cache.get(key);if(known)return known;
 const points=new Map(source.observed.filter(date=>!source.provenance?.unconfirmedSnapshots.includes(date)).map(date=>[date,{date,count:0,operational:0,technical:0,unassigned:0}]));
 // One pass over counted snapshot memberships; no per-date full cohort scan or age calculation.
 for(const c of source.cohorts)for(const index of c.states){const state=source.states[index];if(!matches(state,q,'LW_002'))continue;const point=points.get(state.observed);if(!point)continue;point.count+=c.count;if(state.dims.workGroup?.includes('Operativ'))point.operational+=c.count;if(state.dims.workGroup?.includes('Technisch'))point.technical+=c.count;if(state.dims.workGroup?.includes('Nicht zugeordnet'))point.unassigned+=c.count;}
 const result=[...points.values()];if(cache.size>=8)cache.delete(cache.keys().next().value!);cache.set(key,result);return result;
}
export function transitionGroups(source:Source,kind:LwKind,q:Query,dimension:'status'|'process'|'workGroup'){
 const day=q.asOf??source.observed.at(-1)!,before=q.before??comparisonDay(source,day);if(!before||before>=day)return [];
 const values=new Map<string,number>(),signature=dimension==='status'?'statusSignature':dimension==='process'?'processSignature':'groupSignature';
 for(const c of source.cohorts){const a=stateAt(source,c.states,before,kind==='LW_002'),b=stateAt(source,c.states,day,kind==='LW_002');if(!a||!b||!matches(a,q,kind)||!matches(b,q,kind)||a[signature]===b[signature])continue;
  for(const left of a.dims[dimension]??[unknown])for(const right of b.dims[dimension]??[unknown]){const key=JSON.stringify([left,right]);values.set(key,(values.get(key)??0)+c.count);}
 }return [...values].map(([key,count])=>({labels:JSON.parse(key) as [string,string],count}));
}

export function systemFlagCounts(source:Source,kind:LwKind,q:Query){const p=population(source,kind,q),keys=[...new Set(p.flatMap(x=>Object.keys(x.state.facts?.system??{})))].sort();return keys.map(key=>{let yes=0,no=0,unknown=0;for(const x of p){const value=x.state.facts?.system[key];if(value===true)yes+=x.count;else if(value===false)no+=x.count;else unknown+=x.count;}return {key,yes,no,unknown};});}

export function lastObservationGroups(source:Source,kind:LwKind,q:Query){const counts=new Map<string,number>();for(const x of population(source,kind,q))counts.set(x.state.observed,(counts.get(x.state.observed)??0)+x.count);return [...counts].sort(([a],[b])=>a.localeCompare(b)).map(([day,count])=>({day,count}));}
