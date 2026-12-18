import {previewLw} from '../src/ka/lw-preview';
import {stageLw} from '../src/ka/lw-stage';
import {activateLwBase} from '../src/ka/lw-base';
import {refreshLwHistory} from '../src/ka/lw-history';
import {observedLwMetrics} from '../src/ka/lw-kpis';
import {lwMetricDefinitions} from '../src/ka/lw-kpi-catalog';
import {parseRef,saveRef,versions} from '../src/ka/ref001';
const el=id=>document.getElementById(id);
function memory(){
 const files=new Map();
 return {async names(){return [...files.keys()]},async read(n){if(!files.has(n))throw Error('Teil fehlt');return files.get(n).text()},async create(n,v){if(files.has(n))throw Error('Doppelter Teil');files.set(n,new Blob([v]))},async withScratch(run){return run(memory())}};
}
let folder;
const fmt=n=>n==null?'—':n.toLocaleString('de-DE',{maximumFractionDigits:2});
function add(parent,tag,value){let node=document.createElement(tag);node.textContent=value;parent.append(node);return node}
function progress(label,n,t){el('msg').textContent=label+' · '+fmt(n)+' / '+fmt(t)}
async function run(reload){
 const start=performance.now();
 el('out').replaceChildren();el('cards').replaceChildren();
 for(const x of document.querySelectorAll('input,select,button.run'))x.disabled=true;
 try{
 if(reload){
 folder=null;el('audit').replaceChildren();
 const files=[...el('files').files].map(f=>{
 if(!/_BASE( ?[(][0-9]+[)])?[.]csv$/i.test(f.name))return f;
 const day=el('baseDate').value;
 if(!day)throw Error('Quelltag für undatierte BASE-Datei fehlt.');
 return new File([f],f.name.replace(/_BASE( ?[(][0-9]+[)])?[.]csv$/i,'_BASE_'+day+'$1.csv'),{lastModified:f.lastModified});
 }).sort((a,b)=>a.name.localeCompare(b.name));
 if(!files.length)throw Error('Bitte LW-Dateien auswählen.');
 const tmp=memory();let ref;
 if(el('ref').files.length){
 const {rows}=parseRef(await el('ref').files[0].arrayBuffer());await saveRef(tmp,rows,'');ref={rows,version:(await versions(tmp))[0]};
 }
 for(const file of files){
 el('msg').textContent='Prüfe '+file.name;
 const p=await tmp.withScratch(scratch=>previewLw(file,ref,progress,{scratch}));
 const {receipt}=await stageLw(tmp,file,p,undefined,progress);
 await activateLwBase(tmp,receipt,undefined,progress);
 add(el('audit'),'p',p.source+' · '+p.asOf+' · '+fmt(p.readRows)+' Zeilen · '+fmt(p.distinctParents)+' Haupt-IDs · '+fmt(p.repeatedParentRows)+' Folgezeilen · '+fmt(p.status.reduce((n,r)=>n+r.conflict+r.unknown,0))+' unbekannte oder widersprüchliche Statusangaben'+(ref?'':' · ohne REF'));
 }
 await refreshLwHistory(tmp,undefined,progress);folder=tmp;
 }
 const list=await observedLwMetrics(folder,undefined,progress,{from:el('from').value,to:el('to').value,sector:el('sector').value,knowledge:el('know').value});
 for(const v of list){
 const def=lwMetricDefinitions.find(d=>d.id===v.id);
 const val=fmt(v.value)+(v.id==='LW-M019'&&v.value!=null?' %':'');
 if(['LW-M001','LW-M011','LW-M015','LW-M022','LW-M024'].includes(v.id)){
 const a=add(el('cards'),'article','');add(a,'small',v.source);add(a,'strong',val);add(a,'span',def.title);
 }
 const row=add(el('out'),'tr','');const name=add(row,'td',def.title);add(name,'small',v.id+' · '+v.source);
 add(row,'td',v.asOf||'—');add(row,'th',val);const cell=add(row,'td',v.detail);
 const items=Object.entries(v.groups||{}).sort((a,b)=>b[1]-a[1]);
 if(items.length){const d=add(cell,'details','');add(d,'summary','Verteilung ('+items.length+')');d.ontoggle=()=>{if(!d.open||d.children.length>1)return;const area=add(d,'div','');let i=0;const more=add(d,'button','Weitere anzeigen');function page(){for(const [k,n] of items.slice(i,i+50))add(area,'p',k+' · '+fmt(n));i+=50;more.hidden=i>=items.length}more.onclick=page;page()}}
 }
 el('msg').textContent='Prüfung abgeschlossen · '+fmt((performance.now()-start)/1000)+' s · '+list.filter(v=>v.value!==null).length+' Zahlenwerte. Abdeckung nicht nachgewiesen.';
 }catch(e){el('msg').textContent='Prüfung gestoppt · '+e.message+' Bitte Dateinamen, Kopfzeilen und Zeitraum prüfen. Bei Teilimport Auswahl neu einlesen.'}
 finally{for(const x of document.querySelectorAll('input,select,button.run'))x.disabled=false;el('filter').disabled=!folder}
}
el('start').onclick=()=>run(true);el('filter').onclick=()=>run(false);el('reset').onclick=()=>location.reload();
for(const x of document.querySelectorAll('input,select'))x.onchange=()=>{if(x.type==='file'||x.id==='baseDate'){folder=null;el('audit').replaceChildren();el('filter').disabled=true}el('cards').replaceChildren();el('out').replaceChildren();el('msg').textContent=folder?'Filter anwenden.':'Auswahl einlesen.'};
