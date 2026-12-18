import {fail,hasKeys,isRecord,json,digest,type FileReader,type FileWriter} from '../contracts';
import {calendarDate,geoSlots,geoFormats} from '../export-contract';
import {CsvSha256} from '../csv-sha256';
import {records} from '../csv-records';
import {seal,unseal} from './ledger';
import {geoText} from './geo-input';

export type GeoMeta={slot:string;format:string;day:string;license:string;credit:string;crs:string;fields:string};
export type Point={zip:string;town:string;x:number;y:number};
export const geoPattern=/^ka-lw-geo-[a-f0-9]{64}\.json$/;
const valid=(s:unknown)=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=160&&!/[\x00-\x1f<>]/.test(s);
export function checkedPoint(p:Point){
 if(!isRecord(p)||!hasKeys(p,['zip','town','x','y'])||typeof p.zip!=='string'||!/^\d{5}$/.test(p.zip)||
  typeof p.town!=='string'||!/^[\p{L}\p{M} .,'’()/–-]{1,100}$/u.test(p.town)||!p.town.trim()||
  !Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<5||p.x>16||p.y<47||p.y>56)fail('PLZ, Ortsname oder WGS84-Koordinaten außerhalb des DE-Prüfbereichs.');
 return p;
}
export async function inspectGeo(meta:GeoMeta,bytes:Uint8Array){
 if(!isRecord(meta)||!hasKeys(meta,['slot','format','day','license','credit','crs','fields'])||
   !geoSlots.slice(0,4).some(s=>s===meta.slot)||!geoFormats.some(f=>f===meta.format)||
   !valid(meta.license)||!valid(meta.credit)||typeof meta.day!=='string'||!calendarDate(meta.day)||
   typeof meta.fields!=='string'||meta.fields.length>256||meta.crs!==(meta.format==='JSON-LD'?'—':'EPSG:4326'))
   fail('GEO-Quelle, Lizenz, Urheber, Stand oder CRS prüfen. GEO_005/006 ohne geprüfte Flächen gesperrt.');
 const text=await geoText(bytes),points:Point[]=[];
 const fields=meta.fields.split(';').map(k=>k.trim());
 const mapping=(n:number)=>{
  if(fields.length!==n||fields.some(k=>!valid(k))||new Set(fields).size!==n)fail('Feldzuordnung prüfen.');
 };
 let excluded=0;
 function add(country:unknown,zip:unknown,town:unknown,x:unknown,y:unknown){
  if(typeof country!=='string'||!/^[A-Z]{2}$/.test(country))fail('Ländercode fehlt.');
  if(country!=='DE'){excluded++;return;}
  if(points.length>=200000)fail('Mehr als 200.000 Punkte.');
  if(typeof zip!=='string'||typeof town!=='string')fail('PLZ und Ort als Text erforderlich.');
  const coordinate=(n:unknown)=>typeof n==='number'?n:typeof n==='string'&&/^\d+([.,]\d+)?$/.test(n)?Number(n.replace(',','.')):NaN;
  points.push(checkedPoint({zip,town:town.trim().normalize('NFC'),x:coordinate(x),y:coordinate(y)}));
 }
 if(meta.format==='GeoNames DE'){
  for(const line of text.split(/\r?\n/)){
   if(!line)continue;
   const a=line.split('\t');if(a.length!==12)fail('GeoNames erfordert zwölf Tabulatorfelder.');
   add(a[0],a[1],a[2],a[10],a[9]);
  }
 }else if(meta.format==='BKG CSV'){
  mapping(5);let cols:number[]|undefined,width=0;
  for(const {fields:a} of records(text,256)){
   if(!cols){
    width=a.length;cols=fields.map(k=>a.indexOf(k));
    if(new Set(a).size!==width||cols.includes(-1))fail('BKG-Kopf passt nicht zur Zuordnung.');
   }else{
    if(a.length!==width)fail('BKG-Zeilenbreite falsch.');
    const [country,zip,town,x,y]=cols.map(i=>a[i]);add(country,zip,town,x,y);
   }
  }
 }else{
  const data=JSON.parse(text);
  if(!isRecord(data))fail('GEO-JSON prüfen.');
  if(meta.format==='JSON-LD'){
   if(!data['@context']||(!data['@type']&&!Array.isArray(data['@graph'])))fail('JSON-LD-Metadaten fehlen.');
  }else{
   mapping(3);
   if(data.type!=='FeatureCollection'||!Array.isArray(data.features)||data.crs&&!/^(urn:ogc:def:crs:OGC:1.3:CRS84|EPSG:4326|urn:ogc:def:crs:EPSG::4326)$/.test((data.crs as {properties?:{name:string}}).properties?.name??''))fail('GISCO GeoJSON oder CRS prüfen.');
   for(const f of data.features){
    const p=f?.properties,c=f?.geometry?.coordinates;
    if(f?.type!=='Feature'||!isRecord(p)||f.geometry?.type!=='Point'||!Array.isArray(c)||c.length!==2)fail('GISCO-Punkt erwartet.');
    add(p[fields[0]],p[fields[1]],p[fields[2]],c[0],c[1]);
   }
  }
 }
 if(!points.length&&meta.format!=='JSON-LD')fail('Keine DE-Punkte.');
 return {meta,points,excluded,sha:new CsvSha256().update(bytes).digestHex()};
}
type Source=Awaited<ReturnType<typeof inspectGeo>>;
type Entry={name:string;source:Source;at:string;target:string};
export async function geoHistory(folder:FileReader){
 const active=new Map<string,Entry>(),entries:Entry[]=[];
 const pending=new Map<string,{name:string;event:Record<string,unknown>}>();
 for(const name of (await folder.names()).filter(n=>geoPattern.test(n))){
  const text=await folder.read(name),event=await unseal(text);
  if(name!=='ka-lw-geo-'+await digest(text)+'.json'||!isRecord(event)||typeof event.prev!=='string'||pending.has(event.prev))
   fail('GEO-Archiv beschädigt oder konkurrierender Stand.');
  pending.set(event.prev,{name,event});
 }
 let latest='';
 while(pending.size){
  const next=pending.get(latest);if(!next)fail('GEO-Vorgänger fehlt.');
  pending.delete(latest);
  const {name,event:e}=next;
  if(typeof e.at!=='string'||new Date(e.at).toISOString()!==e.at||typeof e.target!=='string')fail('GEO-Protokoll ungültig.');
  let source:Source;
  if(e.target){
   const old=entries.find(x=>x.name===e.target);
   if(!old||!hasKeys(e,['prev','at','target']))fail('GEO-Rückfallziel fehlt.');
   source=old.source;
  }else{
   if(!hasKeys(e,['prev','at','target','meta','bytes','sha'])||typeof e.bytes!=='string'||e.bytes.length>45000000)fail('GEO-Beleg unvollständig.');
   source=await inspectGeo(e.meta as GeoMeta,Uint8Array.from(atob(e.bytes),c=>c.charCodeAt(0)));
   if(source.sha!==e.sha)fail('GEO-Hash stimmt nicht.');
  }
  const entry={name,source,at:e.at,target:e.target};
  entries.push(entry);active.set(source.meta.slot,entry);latest=name;
 }
 return {active,entries,latest};
}
export async function commitGeo(folder:FileWriter,prev:string,change:string|{meta:GeoMeta;data:Uint8Array;sha:string}){
 const history=await geoHistory(folder);
 if(history.latest!==prev)fail('GEO-Stand geändert. Erneut prüfen.');
 const at=new Date().toISOString();
 let event;
 if(typeof change==='string'){
  if(!history.entries.some(e=>e.name===change))fail('Unbekannter GEO-Stand.');
  event={at,prev,target:change};
 }else{
  const {meta,data,sha}=change;
  const source=await inspectGeo(meta,data);
  if(source.sha!==sha)fail('Quelle seit Vorschau geändert.');
  const current=history.active.get(meta.slot)?.source;
  if(current?.sha===sha&&json(current.meta)===json(meta))fail('GEO-Quelle bereits aktiv.');
  let raw='';
  for(let i=0;i<data.length;i+=16384)raw+=String.fromCharCode(...data.subarray(i,i+16384));
  event={at,prev,target:'',meta,sha,bytes:btoa(raw)};
 }
 const text=await seal(event),name='ka-lw-geo-'+await digest(text)+'.json';
 await folder.create(name,text);
 if(await folder.read(name)!==text)fail('GEO-Archiv nicht bestätigt.');
 return geoHistory(folder);
}
