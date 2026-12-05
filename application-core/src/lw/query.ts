import { mean, quantile, ratio } from '../kpi-operators';
import { completedPeriod, periodEnd } from '../ka/operational';
import { plusDays, shiftMonth } from '../ka/planning';
import { week } from '../ka/analysis';
import type { LwKind } from './headers';
import { type Source, type State, unknown } from './model';
export type Query={asOf?:string;before?:string;from?:string;to?:string;filters?:Record<string,string[]>;compareMode?:'pair'|'delta'};
const caches=new WeakMap<Source,Map<string,unknown>>();
function cached<T>(source:Source,key:string,calculate:()=>T):T{let cache=caches.get(source);if(!cache)caches.set(source,cache=new Map());if(cache.has(key))return cache.get(key) as T;const value=calculate();if(cache.size>=64)cache.delete(cache.keys().next().value!);cache.set(key,value);return value;}
const queryKey=(kind:LwKind,q:Query)=>JSON.stringify([kind,q.asOf??null,q.from??null,q.to??null,Object.entries(q.filters??{}).filter(([,v])=>v.length).sort(([a],[b])=>a.localeCompare(b)).map(([d,v])=>[d,[...v].sort()])]);
export const age=(state:State,day:string)=>state.created?(Date.parse(day)-Date.parse(state.created))/86400000:null;
export function ageBand(value:number|null,compact=false){return value===null?'Datum fehlt':value<0?'Negatives Alter':compact?value<=30?'0–30':value<=90?'31–90':'>90':value<=7?'0–7':value<=14?'8–14':value<=30?'15–30':value<=60?'31–60':value<=90?'61–90':'>90';}
export function matches(state:State,q:Query){return (!q.from||!!state.event&&state.event>=q.from)&&(!q.to||!!state.event&&state.event<=q.to)&&Object.entries(q.filters??{}).every(([d,v])=>!v.length||v.some(x=>state.dims[d]?.includes(x)));}
export function stateAt(source:Source,states:number[],day:string,snapshot:boolean){const index=snapshot?states.find(i=>source.states[i].observed===day):states.findLast(i=>source.states[i].observed<=day);return index===undefined?undefined:source.states[index];}
export function comparisonDay(source:Source,asOf:string,mode:'previous'|'week'|'month'='previous'){
  const floor=mode==='week'?week(asOf):mode==='month'?asOf.slice(0,7)+'-01':asOf;
  return source.observed.findLast(d=>d<floor);
}
export function population(source:Source,kind:LwKind,q:Query={}){return cached(source,'population:'+queryKey(kind,q),()=>{
  const day=q.asOf??source.observed.at(-1)!;
  return source.cohorts.flatMap(c=>{const state=stateAt(source,c.states,day,kind==='LW_002');return state&&matches(state,q)?[{state,count:c.count}]:[];});
});}
export function query(source:Source,kind:LwKind,q:Query={}){return cached(source,'query:'+queryKey(kind,q),()=>{
  const p=population(source,kind,q),count=p.reduce((n,x)=>n+x.count,0),day=q.asOf??source.observed.at(-1)!;
  const hist=p.flatMap(({state,count})=>{const a=age(state,day);return a!==null&&a>=0?[[a,count] as [number,number]]:[];});
  const countIf=(fn:(s:State)=>boolean)=>p.reduce((n,x)=>n+(fn(x.state)?x.count:0),0);
  const older=countIf(s=>(age(s,day)??-1)>90);
  const values:Record<string,number|null>={count,operational:countIf(s=>s.dims.workGroup?.includes('Operativ')),technical:countIf(s=>s.dims.workGroup?.includes('Technisch')),
    unassigned:countIf(s=>s.dims.workGroup?.includes(unknown)),mean:mean(hist),median:quantile(hist,.5),p90:quantile(hist,.9),max:hist.length?hist.reduce((n,x)=>Math.max(n,x[0]),-Infinity):null,
    older,olderShare:ratio(older,count),missingAge:countIf(s=>s.dateQuality==='EMPTY'),invalidAge:countIf(s=>s.dateQuality==='INVALID'),negativeAge:countIf(s=>(age(s,day)??0)<0),
    processes:p.reduce((n,x)=>n+x.state.processes*x.count,0),answers:p.reduce((n,x)=>n+x.state.answers*x.count,0),
    withRegistration:countIf(s=>s.hasRegistration),withoutRegistration:countIf(s=>!s.hasRegistration),conflicts:countIf(s=>s.conflicts>0),
    technicalUnclear:countIf(s=>s.dims.outcome?.some(v=>v==='technisch'||v==='ungeklärt')),technicalOutcome:countIf(s=>s.dims.outcome?.includes('technisch')),confirmed:countIf(s=>s.dims.outcome?.includes('bestätigt')),rejected:countIf(s=>s.dims.outcome?.includes('abgelehnt')),open:countIf(s=>s.dims.outcome?.includes('offen')),unclear:countIf(s=>s.dims.outcome?.includes('ungeklärt'))};
  values.decided=values.confirmed!+values.rejected!;values.confirmationAll=ratio(values.confirmed!,count);values.confirmationDecided=ratio(values.confirmed!,values.decided);
  return values;
});}
export function group(source:Source,kind:LwKind,q:Query,dimension:string,second?:string){
  const result=new Map<string,number>();
  for(const {state,count} of population(source,kind,q)){
    const labels=dimension==='age'||dimension==='ageCompact'?[ageBand(age(state,q.asOf??source.observed.at(-1)!),dimension==='ageCompact')]:dimension==='day'?[state.event??'Datum fehlt']:dimension==='week'?[state.event?week(state.event):'Datum fehlt']:dimension==='month'?[state.event?.slice(0,7)??'Datum fehlt']:dimension==='weekday'?[state.event?String((new Date(state.event).getUTCDay()+6)%7):'Datum fehlt']:state.dims[dimension]??[unknown];
    for(const a of labels)for(const b of second?state.dims[second]??[unknown]:['']){const k=JSON.stringify([a,b]);result.set(k,(result.get(k)??0)+count);}
  }
  return [...result].map(([key,count])=>({labels:JSON.parse(key) as string[],count})).sort((a,b)=>dimension==='age'||dimension==='ageCompact'?['0–7','8–14','15–30','31–60','61–90','0–30','31–90','>90','Datum fehlt','Negatives Alter'].indexOf(a.labels[0])-['0–7','8–14','15–30','31–60','61–90','0–30','31–90','>90','Datum fehlt','Negatives Alter'].indexOf(b.labels[0]):a.labels.join().localeCompare(b.labels.join(),'de',{numeric:true}));
}
export function movements(source:Source,kind:LwKind,q:Query){return cached(source,'movements:'+queryKey(kind,q)+':'+q.before,()=>{
  const day=q.asOf??source.observed.at(-1)!,before=q.before??comparisonDay(source,day);
  if(!before||!source.observed.includes(before)||before>=day)return null;
  const r={before:0,current:0,incoming:0,outgoing:0,retained:0,reentry:0,first:0,status:0,process:0,group:0,sourceIncoming:0,sourceOutgoing:0,filterIn:0,filterOut:0,net:0,percent:null as number|null};
  for(const c of source.cohorts){const a=stateAt(source,c.states,before,kind==='LW_002'),b=stateAt(source,c.states,day,kind==='LW_002');const old=!!a&&matches(a,q),cur=!!b&&matches(b,q),n=c.count;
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
 const now=query(source,kind,{...q,from,to}).count!,before=query(source,kind,{...q,from:beforeFrom,to:beforeTo}).count!;
 return {from,to,beforeFrom,beforeTo,cutoff,current:now,before,net:now-before,percent:ratio(now-before,before),partial:to<end,coverage:'Bekanntes Register; vollständige Abdeckung nicht bestätigt.'};
}

export function compareGroups(source:Source,kind:LwKind,q:Query,dimension:string){
 const day=q.asOf??source.observed.at(-1)!,before=q.before??comparisonDay(source,day),a=before?group(source,kind,{...q,asOf:before},dimension):[],b=group(source,kind,q,dimension);
 const old=new Map(a.map(r=>[r.labels[0],r.count])),now=new Map(b.map(r=>[r.labels[0],r.count]));return [...new Set([...old.keys(),...now.keys()])].sort((a,b)=>a.localeCompare(b,'de',{numeric:true})).map(label=>{const left=before?old.get(label)??0:null,right=now.get(label)??0;return {label,before:left,current:right,net:left===null?null:right-left,percent:left===null?null:ratio(right-left,left)};});
}
