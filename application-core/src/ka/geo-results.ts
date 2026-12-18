import {fail,isRecord,hasKeys} from '../contracts';
import {calendarDate,geoSlots,geoFormats} from '../export-contract';
import {checkedPoint,type Point, type inspectGeo} from './geo';
import type {LwMetricValue} from './lw-kpis';

type Reference=Awaited<ReturnType<typeof inspectGeo>>;
const keys=['exact','postal','ambiguous','missing','invalid','conflict'] as const;
type Quality=Record<typeof keys[number],number>;
type Layer={total:number;quality:Quality|null;cells:{point:Point;n:number}[]};
export type Layers={orders:Layer|null;ends:Layer|null;starts:Layer|null};
export type GeoResult=Layers&{minimum:number;policy:string;slot:string;revision:number;day:string;license:string;credit:string;format:string};
const normalize=(s:string)=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('de');
export function geoLayers(values:LwMetricValue[],ref:Reference):Layers{
 if(!ref.points.length)fail('Punktreferenz fehlt.');
 const index=new Map<string,Map<string,Point>>();
 for(const p of ref.points){
  for(const key of [p.zip,p.zip+' '+normalize(p.town)]){
   const list=index.get(key)??new Map<string,Point>();
   list.set(JSON.stringify([normalize(p.town),p.x,p.y]),p);index.set(key,list);
  }
 }
 function layer(id:string):Layer|null{
  const v=values.find(m=>m.id===id);
  if(v?.value==null||!v.dimensions?.regions)return null;
  const quality:Quality={exact:0,postal:0,ambiguous:0,missing:0,invalid:0,conflict:0};
  const counts=new Map<Point,number>();
  for(const [region,n] of Object.entries(v.dimensions.regions)){
   if(region==='Konflikt'){quality.conflict+=n;continue;}
   if(region==='Unbekannt'){quality.invalid+=n;continue;}
   const [zip,town]=JSON.parse(region);
   if(!/^\d{5}$/.test(zip)){quality.invalid+=n;continue;}
   const options=index.get(zip+(town?' '+normalize(town):''));
   if(!options){quality.missing+=n;continue;}
   if(options.size!==1){quality.ambiguous+=n;continue;}
   quality[town?'exact':'postal']+=n;
   const point=options.values().next().value!;
   counts.set(point,(counts.get(point)??0)+n);
  }
  if(Object.values(quality).reduce((a,b)=>a+b,0)!==v.value)fail('GEO-Nenner weicht von der Kennzahl ab.');
  return {total:v.value,quality,cells:Array.from(counts,([point,n])=>({point,n}))};
 }
 return {orders:layer('LW-M015'),ends:layer('LW-M022'),starts:layer('LW-M027')};
}
// Starts form a subset of orders. Never disclose a small complement through subtraction.
function safeSubset(orders:Layer|null,starts:Layer|null,minimum:number){
 if(!starts)return true;
 if(!orders||orders.total<starts.total)return false;
 const enough=(n:number)=>n===0||n>=minimum;
 if(!enough(orders.total-starts.total))return false;
 const counts=new Map(orders.cells.map(c=>[JSON.stringify(c.point),c.n]));
 for(const {point,n} of starts.cells){
  const total=counts.get(JSON.stringify(point));
  if(total===undefined||!enough(total-n))return false;
 }
 return true;
}
export function protectGeo(raw:Layers,ref:Reference,revision:number,minimum:number,policy:string):GeoResult{
 const {slot,day,license,credit,format}=ref.meta;
 const protect=(layer:Layer|null)=>{
  if(!layer||layer.total<minimum)return null;
  const cells=layer.cells.filter(c=>c.n>=minimum).sort((a,b)=>a.n-b.n);
  const rest=layer.total-cells.reduce((a,b)=>a+b.n,0);
  if(rest>0&&rest<minimum)cells.shift();
  const quality=layer.quality&&Object.values(layer.quality).every(n=>!n||n>=minimum)&&cells.length===layer.cells.length?layer.quality:null;
  return {total:layer.total,cells,quality};
 };
 const orders=protect(raw.orders),starts=protect(raw.starts);
 return checkedGeo({slot,day,license,credit,format,revision,minimum,policy,orders,ends:protect(raw.ends),
  starts:safeSubset(orders,starts,minimum)?starts:null});
}
const count=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0;
export function checkedGeo(g:GeoResult){
 if(!isRecord(g)||!hasKeys(g,['slot','format','day','license','credit','revision','minimum','policy','orders','ends','starts'])||
  !geoSlots.slice(0,4).some(s=>s===g.slot)||!geoFormats.slice(0,3).some(s=>s===g.format)||
  !count(g.revision)||!g.revision||!count(g.minimum)||g.minimum<2||typeof g.policy!=='string'||!/^[A-Z][A-Z0-9._-]{0,31}$/.test(g.policy)||
  typeof g.day!=='string'||!calendarDate(g.day)||[g.license,g.credit].some(s=>typeof s!=='string'||!s.trim()||s.length>160||/[\x00-\x1f<>]/.test(s)))fail('GEO-Quelle oder Schutzregel ungültig.');
 for(const l of [g.orders,g.ends,g.starts]){
  if(l===null)continue;
  if(!isRecord(l)||!hasKeys(l,['total','quality','cells'])||!count(l.total)||l.total<g.minimum||!Array.isArray(l.cells))fail('GEO-Grundgesamtheit prüfen.');
  let sum=0;
  const seen=new Set<string>();
  for(const c of l.cells){
   if(!isRecord(c)||!hasKeys(c,['point','n'])||!count(c.n)||c.n<g.minimum)fail('Ungeschützte GEO-Zelle.');
   const p=checkedPoint(c.point as Point),key=JSON.stringify([p.zip,normalize(p.town),p.x,p.y]);
   if(seen.has(key))fail('Doppelte GEO-Zelle.');seen.add(key);sum+=c.n;
  }
  if(sum>l.total||sum<l.total&&l.total-sum<g.minimum)fail('Ungeschützter GEO-Rest.');
  const q=l.quality;
  if(q!==null&&(!isRecord(q)||!hasKeys(q,[...keys])||keys.some(k=>!count(q[k])||!!q[k]&&q[k]<g.minimum)||
   keys.reduce((a,k)=>a+Number(q[k]),0)!==l.total||Number(q.exact)+Number(q.postal)!==sum))fail('GEO-Quote prüfen.');
 }
 if(!safeSubset(g.orders,g.starts,g.minimum))fail('Ungeschützte Differenz zwischen Aufträgen und Lieferbeginnen.');
 return g;
}
