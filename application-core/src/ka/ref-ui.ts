import {byId,options,table} from '../ui';
import {number,time} from '../locale';
import {fail,type FileWriter} from '../contracts';
import {flags,parseRef,readRef,saveRef,versions,type StatusRow} from './ref001';
const select=(key:string)=>byId<HTMLSelectElement>('psref-'+key);
const file=byId<HTMLInputElement>('psref-file'),search=byId<HTMLInputElement>('psref-search');
let folder:FileWriter|undefined,latest='',rows:StatusRow[]=[],pending:StatusRow[]|undefined;
const stamp=(name:string)=>time(new Date(Number(name.split('-')[2])).toISOString());
function draw(){
 const q=search.value.trim().toLowerCase(),flag=select('flag').value,group=select('group').value;
 const subset=rows.filter(r=>(!group||r.groupId===group)&&(!flag||r.flags.includes(flag))&&(!q||[r.id,r.name,r.short,r.processId,r.process,r.group,r.groupId,r.tableId,r.table,r.key].join(' ').toLowerCase().includes(q)));
 byId('psref-count').textContent=number(subset.length)+' von '+number(rows.length)+' Status · '+number(new Set(subset.map(r=>r.processId)).size)+' Prozesse · '+number(new Set(subset.map(r=>r.groupId)).size)+' Gruppen';
 table(byId('psref-grid'),['Status-ID','FirstSale-Status','Kurzbezeichnung','Prozess-ID','Prozess','Gruppe','Tabelle','Kennzeichen'],subset.map(r=>[r.id,r.name,r.short,r.processId,r.process,r.groupId+' · '+r.group,r.tableId+' · '+r.table,r.flags.join(' · ')||'–']),'Keine Status in der Auswahl.');
}
function show(list:StatusRow[],label:string){
 rows=list;search.value='';select('flag').value='';
 options(select('group'),[['','Alle Gruppen'],...[...new Map(rows.map(r=>[r.groupId,r.group])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'de'))],'');
 byId('psref-info').textContent=label;draw();
}
options(select('flag'),[['','Alle Kennzeichen'],...flags.map(f=>[f,f.replaceAll('_',' ')] as [string,string])]);
search.oninput=draw;select('group').onchange=select('flag').onchange=draw;
export async function connectRef(data:FileWriter){
 folder=data;pending=undefined;file.value='';latest='';options(select('version'),[]);show([],'Lade Referenz …');
 try{
 const list=await versions(data);latest=list[0]??'';
 options(select('version'),list.map((f,i)=>[f,stamp(f)+(i?'':' · aktiv')]),latest);
 if(latest)show((await readRef(data,latest)).rows,'Aktiver Referenzstand · '+stamp(latest));
 else show([],'Noch keine Referenz importiert.');
 }catch{show([],'Referenz nicht lesbar. Sicherung prüfen.');}
}
export async function previewRef(){
 pending=undefined;
 const f=file.files?.[0];if(!folder)return fail('Zuerst den Stammordner verbinden.');
 if(!f||!/^REF_001(?:_\d{4}-\d{2}-\d{2})?\.csv$/i.test(f.name)||f.size>32*1024*1024)return fail('REF_001.csv auswählen. Maximal 32 MiB.');
 const parsed=parseRef(await f.arrayBuffer());pending=parsed.rows;
 show(pending,'Vorschau · '+parsed.encoding+' · noch nicht gespeichert. Übernahme ersetzt die aktive Zuordnung vollständig. Frühere Versionen bleiben erhalten.');
 return 'Referenz geprüft. Vorschau kontrollieren und übernehmen.';
}
file.onchange=()=>{pending=undefined;show([],'Neue Datei gewählt. Bitte Vorschau prüfen.');};
export async function activateRef(data?:FileWriter){
 if(!data||folder!==data||!pending)return fail('Zuerst eine gültige Vorschau erstellen.');
 const changed=await saveRef(data,pending,latest);await connectRef(data);
 return changed?'Prozessstatus gespeichert und geprüft.':'Identischer Referenzstand bereits aktiv.';
}
export async function historicRef(){
 if(!folder||!select('version').value)return fail('Kein Referenzstand vorhanden.');
 const name=select('version').value;pending=undefined;
 show((await readRef(folder,name)).rows,(name===latest?'Aktiv':'Historische Ansicht')+' · '+stamp(name));
 return 'Referenzstand angezeigt.';
}
