import {checkedGeo,type GeoResult} from './geo-results';
import { digest, fail, hasKeys, isRecord, json, newId, type FileReader, type FileWriter } from '../contracts';
import { calendarDate } from '../export-contract';
import { seal, unseal } from './ledger';
import { lwMetricDefinitions, type LwMetricId } from './lw-kpi-catalog';
import { checkedLwLayout, lwBoards, type LwPlacement, type LwSettings } from './lw-settings';
import type { LwMetricValue } from './lw-kpis';
import type { AcquisitionScope } from './lw-acquisition';
import { readScope } from './profiles';

// No order, status, partner, location, tariff text, rule filenames or arbitrary dimension keys.
type Aggregate={id:LwMetricId;value:number|null;day:string|null;unknown:number;dimensions:Record<string,Record<string,number>>;groups:Record<string,number>};
export type LwRelease={
 schema:'ewd-lw-public-1';pilot:boolean;at:string;rule:number;
 filters:{from:string;to:string;knowledge:string;sector:string;company:string;tariff:boolean};
 geo?:GeoResult;metrics:Aggregate[];boards:LwSettings['boards'];
};
const observed=lwMetricDefinitions.filter(d=>d.implementation==='observed');
const months=new Set(['LW-M011','LW-M015','LW-M022','LW-M027','LW-M041','LW-M042']);
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
function allowedGroup(id:string,k:string){
 if(months.has(id))return /^\d{4}-(0[1-9]|1[012])$/.test(k)||k==='Unbekannt';
 if(id==='LW-M012')return /^\d{1,8}$/.test(k)||k==='Unbekannt';
 if(id==='LW-M023')return /^[A-Z][0-9]{2}$/.test(k)||k==='Unbekannt / mehrdeutig';
 if(id==='LW-M021')return /^(E[0-9]{2}|Unbekannt|Mehrdeutig) \/ Flag (1|0|unbekannt) \/ (keine ID beobachtet|ID beobachtet)$/.test(k);
 if(id==='LW-M050')return ['E03-Aufträge nach Altlieferant','LW007-Kündigungseingänge'].includes(k);
 if(id==='LW-M006')return ['Nach Quelltag','0–7','8–30','31–90','91–365','>365','Unbekannt'].includes(k);
 if(id==='LW-M019')return ['Zähler','Nenner'].includes(k);
 if(id==='LW-M024')return ['Kündigung','Sonstige','Unbekannt'].includes(k);
 if(id==='LW-M040')return /^LW_00[23567]$/.test(k);
 if(id==='LW-M051'||id==='LW-M052')return /^\d{1,7}$/.test(k)||['Unbekannt','Nach Wissensstichtag'].includes(k);
 return false;
}
const weeks=/^(KW (0[1-9]|[1-4]\d|5[0-3]) \/ \d{4}|Unbekannt)$/;
const permitted:Record<string,Record<string,RegExp>>={
 'LW-M001':{byStatus:/^(?:[0-9]{1,8}|Unbekannt)$/},
 'LW-M011':{weeks,byDay:/^(?:Mo|Di|Mi|Do|Fr|Sa|So|Unbekannt)$/},
 'LW-M013':{byPi:/^(?:[0-9]{5}|Unbekannt)$/,byNetwork:/^(SENDER|EMPFAENGER) · (?:[A-Z][A-Z0-9_-]{0,15}|Nicht zugeordnet)$/,bySupplier:/^(SENDER|EMPFAENGER) · (?:[A-Z][A-Z0-9_-]{0,15}|Nicht zugeordnet)$/},
 'LW-M014':{roles:/^(SENDER|EMPFAENGER) · (?:NB|LF|Unbekannt)$/},
 'LW-M015':{weeks,productMonths:/^(?:\d{4}-(?:0[1-9]|1[012])|Unbekannt) · (?:[A-Z][A-Z0-9_-]{0,15}|Nicht zugeordnet)$/,products:/^(?:[A-Z][A-Z0-9_-]{0,15}|Nicht zugeordnet)$/,mappedSuppliers:/^(?:[A-Z][A-Z0-9_-]{0,15}|Nicht zugeordnet)$/},
 'LW-M022':{weeks},
 'LW-M024':{weeks,months:/^(?:\d{4}-(?:0[1-9]|1[012])|Unbekannt)$/,byReason:/^(?:[A-Z][0-9]{2}|Unbekannt)$/},
 'LW-M040':{Lieferungen:/^LW_00[23567]$/,'Letzte Zeilenzahl':/^LW_00[23567]$/,'Letzte eindeutige IDs':/^LW_00[23567]$/}
};
function dimensions(m:LwMetricValue){
 const out:Record<string,Record<string,number>>={};
 for(const [key,pattern] of Object.entries(permitted[m.id]??{})){
  const series:Record<string,number>=Object.create(null);
  for(const [raw,n] of Object.entries(m.dimensions?.[key]??{})){
   let k=raw;
   if(key==='products'||key==='mappedSuppliers')k=raw.split(' · ')[0];
   if(key==='byNetwork'||key==='bySupplier'){
    const [direction,code]=raw.split(' · ');
    k=direction+' · '+(code==='Rohwert'?'Nicht zugeordnet':code);
   }
   if(!pattern.test(k))continue;
   series[k]=(series[k]??0)+n;
  }
  out[key]=series;
 }
 return out;
}
export function checkedLwRelease(input:unknown):LwRelease{
 if(!isRecord(input)||!hasKeys(input,['schema','pilot','at','rule','filters','metrics','boards',...('geo' in input?['geo']:[])])||
   input.schema!=='ewd-lw-public-1'||typeof input.pilot!=='boolean'||typeof input.at!=='string'||
   !Number.isFinite(Date.parse(input.at))||new Date(input.at).toISOString()!==input.at||!count(input.rule)||
   !isRecord(input.filters)||!Array.isArray(input.metrics)||input.metrics.length!==observed.length||!isRecord(input.boards))
   return fail('Ungültige LW-Freigabe.');
 const f=input.filters;
 if(!hasKeys(f,['from','to','knowledge','sector','company','tariff'])||
  ![f.from,f.to,f.knowledge].every(s=>typeof s==='string'&&(!s||calendarDate(s)))||
  (f.from&&f.to&&String(f.from)>String(f.to))||typeof f.sector!=='string'||!['','Strom','Gas'].includes(f.sector)||
  typeof f.company!=='string'||!/^([A-Z][A-Z0-9_-]{0,15})?$/.test(f.company)||typeof f.tariff!=='boolean')
  return fail('Ungültige LW-Filter. Nur freigegebene kurze Gesellschaftscodes verwenden.');
 const ids=new Set<string>();
 for(const m of input.metrics){
  if(!isRecord(m)||!hasKeys(m,['id','value','day','unknown','groups','dimensions'])||typeof m.id!=='string'||
   !observed.some(d=>d.id===m.id)||ids.has(m.id)||!count(m.unknown)||!isRecord(m.groups)||
   !(m.day===null||typeof m.day==='string'&&calendarDate(m.day)))return fail('Ungültige LW-Kennzahl.');
  ids.add(m.id);
  if(!isRecord(m.dimensions))return fail('Ungültige Dimension.');
  for(const [key,series] of Object.entries(m.dimensions)){
   const rule=permitted[m.id]?.[key];
   if(!(rule instanceof RegExp)||!isRecord(series)||Object.entries(series).some(([k,n])=>!rule.test(k)||!count(n)))fail('Private LW-Dimension.');
  }
  if(m.id==='LW-M019'&&m.value!==null&&Number(m.value)>100)fail('Quote über 100 Prozent.');
  if(m.value!==null&&!count(m.value)&&!(m.id==='LW-M048'&&Number.isSafeInteger(m.value))&&
    !(m.id==='LW-M019'&&typeof m.value==='number'&&m.value>=0&&m.value<=100))return fail('Ungültiger LW-Wert.');
  for(const [key,n] of Object.entries(m.groups))if(!allowedGroup(m.id,key)||!count(n))fail('Nicht freigegebene Gruppierung.');
  if(m.id==='LW-M019'&&m.value!==null){
   const {Zähler,Nenner}=m.groups;
   if(!count(Zähler)||!count(Nenner)||!Nenner||Zähler>Nenner||100*Zähler/Nenner!==m.value)fail('Ungültige LW-Quote.');
  }
 }
 for(const [board,items] of Object.entries(input.boards)){
  if(!lwBoards.some(b=>b===board))fail('Ungültiges LW-Board.');
  for(const [i,p] of checkedLwLayout(items).entries())if(p.instanceId!=='slot'+i)fail('Private Instanzkennung im Layout.');
 }
 if('geo' in input){
  const g=checkedGeo(input.geo as GeoResult);
  for(const [layer,id] of [[g.orders,'LW-M015'],[g.ends,'LW-M022'],[g.starts,'LW-M027']] as const)
   if(layer&&layer.total!==input.metrics.find(m=>m.id===id)?.value)fail('GEO-Bezug falsch.');
 }
 return input as LwRelease;
}
export function publicLwMetrics(values:LwMetricValue[],scope:AcquisitionScope,settings:LwSettings,rule:number,pilot:boolean,at=new Date().toISOString()){
 const boards:LwSettings['boards']={};
 for(const board of lwBoards){
  const layout=settings.boards[board];
  if(layout)boards[board]=layout.map(({x,y,w,h,widgetId,renderer},i):LwPlacement=>({x,y,w,h,widgetId,renderer,instanceId:'slot'+i}));
 }
 const metrics=values.map(m=>{
  const groups=m.id==='LW-M022'?m.dimensions?.months:m.groups;
  return {dimensions:dimensions(m),id:m.id,value:m.value,day:m.sourceAsOf??m.asOf,unknown:m.uncertain??0,
   groups:Object.fromEntries(Object.entries(groups??{}).filter(([k])=>allowedGroup(m.id,k)))};
 });
 const {from='',to='',knowledge='',sector='',companyCode:company=''}=scope;
 if(company&&!settings.aliases.some(a=>a.dimension==='company'&&a.code===company))fail('Gesellschaft nicht freigegeben.');
 if(scope.company||!metrics.some(m=>m.day&&m.value!==null))fail('Kein freigabefähiger LW-Stand.');
 return checkedLwRelease({schema:'ewd-lw-public-1',pilot,at,rule,filters:{from,to,knowledge,sector,company,tariff:!!scope.tariff},boards,metrics});
}
export const lwPublicPattern=/^ka-lw-view-([a-f0-9]{32})(\.ok)?\.json$/;
export async function lwReleases(folder:FileReader){
 const pilot=!!await readScope(folder);
 const versions:LwRelease[]=[];
 for(const name of (await folder.names()).filter(n=>lwPublicPattern.exec(n)?.[2])){
  const marker=await unseal(await folder.read(name));
  const text=await folder.read(name.replace('.ok.json','.json'));
  if(!isRecord(marker)||!hasKeys(marker,['sha256'])||marker.sha256!==await digest(text))fail('LW-Freigabe beschädigt.');
  const value=checkedLwRelease(await unseal(text));
  if(value.pilot!==pilot)fail('LW-Freigabe gehört zu einem anderen Betriebsprofil.');
  versions.push(value);
 }
 return versions.sort((a,b)=>b.at.localeCompare(a.at));
}
export async function publishLw(folder:FileWriter,release:LwRelease){
 const value=checkedLwRelease(release);
 if(value.pilot!==!!await readScope(folder))fail('LW-Profil stimmt nicht.');
 const versions=await lwReleases(folder);
 if(versions.some(v=>json({...v,at:value.at})===json(value)))return false;
 const prefix='ka-lw-view-'+newId(),text=await seal(value);
 await folder.create(prefix+'.json',text);
 if(await folder.read(prefix+'.json')!==text)fail('LW-Ausgabe nicht bestätigt.');
 const marker=await seal({sha256:await digest(text)});
 await folder.create(prefix+'.ok.json',marker);
 if(await folder.read(prefix+'.ok.json')!==marker)fail('LW-Abschluss nicht bestätigt.');
 return true;
}
