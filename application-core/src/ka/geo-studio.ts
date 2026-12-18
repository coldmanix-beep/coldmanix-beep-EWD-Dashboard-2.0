import {fail,type FileWriter} from '../contracts';
import {geoSlots,geoFormats} from '../export-contract';
import {byId,element,options,table} from '../ui';
import {number,time,date} from '../locale';
import {geoHistory,inspectGeo,commitGeo,type GeoMeta} from './geo';
import {geoMap,quality} from './geo-map';
import {geoLayers,protectGeo} from './geo-results';
import type {LwMetricValue} from './lw-kpis';

const input=(k:string)=>byId<HTMLInputElement>('geo-'+k);
const select=(k:string)=>byId<HTMLSelectElement>('geo-'+k);
type History=Awaited<ReturnType<typeof geoHistory>>;
type Register=(id:string,label:string,fn:()=>Promise<string>,event:string,log:boolean)=>void;
export function geoStudio(action:Register,folder:()=>FileWriter,reset:()=>void){
 let state:History|undefined,owner:FileWriter|undefined;
 let pending:{data:Uint8Array;meta:GeoMeta;sha:string}|undefined;
 const preview=byId('geo-preview'),log=byId('geo-log'),result=byId('geo-result');
 options(select('slot'),geoSlots.slice(0,4).map(s=>[s,s]));
 options(select('format'),geoFormats.map(s=>[s,s]));
 function clear(){
  input('confirm').checked=false;pending=undefined;preview.replaceChildren();
 }
 function invalidate(){
  input('allow').checked=false;input('return').checked=false;result.replaceChildren();
 }
 function show(h:History){
  clear();reset();invalidate();state=h;owner=folder();
  options(select('base'),[['','Ohne Karte'],...Array.from(h.active.values()).filter(e=>e.source.points.length).map(e=>[e.name,e.source.meta.slot+' · '+e.source.meta.format+' · '+date(e.source.meta.day)] as [string,string])],'');
  options(select('target'),[['','Stand wählen'],...h.entries.map((e,i)=>[e.name,e.source.meta.slot+' · '+number(i+1)+' · '+time(e.at)] as [string,string])],'');
  table(log,['Version','Quelle','Status','Zeit','Stand','Format','CRS','Punkte','Lizenz','Vermerk','Mapping','SHA-256'],h.entries.map(({source:s,name,at,target},i)=>[number(i+1),s.meta.slot,(target?'Rückfall · ':'')+(h.active.get(s.meta.slot)?.name===name?'aktiv':'Archiv'),time(at),date(s.meta.day),s.meta.format,s.meta.crs,number(s.points.length),s.meta.license,s.meta.credit,s.meta.fields,s.sha]),'Noch keine archivierten Quellen.');
  const layers=Array.from(h.active.values()).filter(e=>e.source.points.length).map(({source:s})=>[s.meta.slot,s.points.map(point=>({point,n:1}))] as [string,{point:typeof s.points[number];n:number}[]]);
  if(layers.length)geoMap(log,layers);
 }
 for(const k of ['slot','format','credit','license','fields','day','crs','file'])input(k).oninput=clear;
 for(const k of ['base','policy','min'])input(k).oninput=invalidate;
 select('target').onchange=()=>{input('return').checked=false;};
 action('geo-load','Quellenregister lesen',async()=>{
  show(await geoHistory(folder()));return 'Quellenregister geprüft.';
 },'click',false);
 action('geo-check','Referenz prüfen',async()=>{
  clear();
  const file=input('file').files?.[0];
  if(!file||file.size>32*1024*1024)fail('Eine Datei bis 32 MiB auswählen.');
  show(await geoHistory(folder()));
  const meta:GeoMeta={slot:select('slot').value,format:select('format').value,credit:input('credit').value.trim(),day:input('day').value,
   license:input('license').value.trim(),crs:select('crs').value,fields:input('fields').value.trim()};
  const data=new Uint8Array(await file.arrayBuffer()),source=await inspectGeo(meta,data);
  preview.append(element('p',number(source.points.length)+' DE-Punkte · '+number(source.excluded)+' ausgeschlossen · SHA-256 '+source.sha));
  if(source.points.length)geoMap(preview,[[meta.slot,source.points.map(point=>({point,n:1}))]]);
  pending={meta,data,sha:source.sha};return 'Referenz geprüft. Noch nicht aktiv.';
 },'click',false);
 for(const save of [true,false]){
  action(save?'geo-save':'geo-restore','GEO-Version schreiben',async()=>{
   const change=save?pending:select('target').value;
   if(!change||!state||owner!==folder()||!input(save?'confirm':'return').checked)fail('Auswahl erneut prüfen und bestätigen.');
   show(await commitGeo(owner,state.latest,change));return 'GEO-Version aktiviert und Archiv geprüft.';
  },'click',false);
 }
 return {
  disconnect(){state=owner=undefined;clear();invalidate();log.replaceChildren();options(select('base'),[['','Ohne Karte']]);select('target').replaceChildren();for(const k of ['file','day','credit','license','fields','policy','min'])input(k).value='';},
  async calculate(values:LwMetricValue[]){
   result.replaceChildren();
   const name=select('base').value;
   if(!name)return;
   const h=await geoHistory(folder()),entry=Array.from(h.active.values()).find(e=>e.name===name);
   if(!entry||owner!==folder())fail('Referenz geändert. Quellenregister erneut lesen.');
   const layers=geoLayers(values,entry.source);
   result.append(element('h3','Private Zuordnungsprüfung'));quality(result,layers);
   if(!input('allow').checked)return;
   const filtered=protectGeo(layers,entry.source,h.entries.indexOf(entry)+1,input('min').valueAsNumber,input('policy').value.trim());
   result.append(element('h3','Nach Zellschutz'));quality(result,filtered);
   return filtered;
  }
 };
}
