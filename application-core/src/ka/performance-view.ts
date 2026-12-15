import { activeTrace, type RunMetric } from '../io-metrics';
import type { FileWriter } from '../contracts';
import type {WeekRun} from './weekly';
import { seal, unseal } from './ledger';
import { element, options, table } from '../ui';
import { number, time, bytes } from '../locale';
let history: RunMetric[] = [];
export async function persistMetric(folder: FileWriter, value: RunMetric, end: boolean) { const text=await seal(value), name='ka-performance-'+value.id+(end?'-end':'-start')+'.json';await folder.create(name,text);if(await folder.read(name)!==text)throw Error('Die Laufmessung konnte nicht bestätigt werden.');if(end)history=[value,...history.filter(row=>row.id!==value.id)]; }
export async function readMetrics(folder: FileWriter) { const found=new Map<string,RunMetric>();for(const name of (await folder.names()).filter(n=>/^ka-performance-[a-f0-9]{32}-(start|end)\.json$/.test(n)).sort().reverse()){const v=await unseal(await folder.read(name)) as RunMetric;if(v.version!==1||!Array.isArray(v.phases)||v.phases.length>50000||!Number.isFinite(v.ms)||!v.id||!name.includes(v.id))throw Error('Ein Laufmessbeleg ist ungültig.');if(!found.has(v.id)||v.ended)found.set(v.id,v.ended?v:{...v,status:'Unterbrochen',note:'Kein Abschlussbeleg. Browser/Verbindung wurde unterbrochen; letzte gültige Freigabe und Importbelege vor Wiederanlauf prüfen.'});}
 for(const name of (await folder.names()).filter(n=>/^ka-week-run-[0-9]{13}-[a-f0-9]{32}\.json$/.test(n))){const old=await unseal(await folder.read(name)) as WeekRun;if(old.performanceId&&found.has(old.performanceId))continue;if(old.version!==1||!Array.isArray(old.steps)||!Number.isFinite(old.ms))throw Error('Alter Laufbeleg ungültig.');const id='legacy-'+name;found.set(id,{version:1,id,at:old.at,ended:null,status:old.status,ms:old.ms,files:old.batch?.info.files.length??null,processed:old.batch?.results.filter(r=>!['Offen','Läuft','Abgebrochen','Nicht verarbeitet'].includes(r.state)).length??null,currentFile:'',note:'Historischer Lauf: nur damals gemessene Zeiten und Ledger-Bytes; nicht erfasste I/O-/CPU-Werte und separater Endzeitpunkt bleiben unbekannt.',heartbeatMaxMs:null,phases:old.steps.map(p=>({phase:p.phase,ms:p.ms,readBytes:p.read,writtenBytes:p.written,rows:null,state:'beendet'}))});}
 history=[...found.values()].sort((a,b)=>b.at.localeCompare(a.at)); }
export function renderMetrics(target: HTMLElement) {
 if(activeTrace&&target.querySelector('select:focus'))return;
 const live=activeTrace?.snapshot(), runs=live?[live,...history.filter(r=>r.id!==live.id)]:history;
 const saved=[...target.querySelectorAll<HTMLElement>('[data-run]')].map(e=>[e.scrollLeft,e.scrollTop]);
 const old=[...target.querySelectorAll('select')].map(n=>n.value);target.replaceChildren();
 target.append(element('h2','Importläufe · dauerhaft gespeicherte Messungen'),element('p','I/O-Wartezeit misst erwartete Browser-Dateizugriffe, keinen tatsächlichen Netzwerktransfer. Bytes sind bestätigte Anwendungsbytes; unbestätigte Teilübertragungen sind unbekannt. Workerzeit ist verstrichene Verarbeitung, keine reine CPU-Zeit. Überlappende Summenzeiten sind keine Wandzeit.'));
 const controls=element('div','','ka-filter-row'),selectors=[element('select'),element('select')];
 selectors.forEach((select,i)=>{select.id='performance-run-'+i;const label=element('label',i?'Vergleichslauf':'Importlauf');options(select,[['','Bitte wählen'],...runs.map(r=>[r.id,time(r.at)+' · '+r.status+' · '+r.id.slice(0,8)] as [string,string])],target.dataset.latest===runs[0]?.id && runs.some(r=>r.id===old[i])?old[i]:(runs[i]?.id??''));label.append(select);controls.append(label);});target.dataset.latest=runs[0]?.id??"";target.append(controls);const details=element('div');target.append(details);
 const draw=()=>{details.replaceChildren();const a=runs.find(r=>r.id===selectors[0].value),b=runs.find(r=>r.id===selectors[1].value);const summary=element('div','','table-scroll');table(summary,['Lauf','Status','Dauer (s)','Dateien fertig / erfasst','Hinweis'],[a,b].flatMap(r=>r?[[r.id.slice(0,8),r.status,number(r.ms/1000),number(r.processed)+' / '+number(r.files),r.note]]:[]),'Noch keine Importmessungen.');details.append(summary);
 for(const r of [a,b])if(r){const card=element('section','','card'),scroll=element('div','','table-scroll');card.append(element('h3','Phasen '+r.id.slice(0,8)),element('p','Alle Teilphasen · Spaltenkopf zum Sortieren wählen. Der vollständige private Laufbeleg erhält sämtliche Datei-/Phasenmessungen; Vergleich summiert alle Phasen.'));table(scroll,['Phase','Datei · privat','Status','Dauer ms','I/O-Wartezeit ms · Summe','Längster Zugriff ms','Dateizugriffe','Dateien gelesen','Dateien geschrieben','Byte gelesen','Byte geschrieben','Gelesene Zeilen','Übernommene Zeilen','Ungültige Zeilen · soweit bekannt','Zusammengeführte Dublettenzeilen','Worker-Verarbeitung ms'],r.phases.map(p=>[p.phase,p.file??'—',p.state,number(p.ms),number(p.ioMs),number(p.maxIoMs),number(p.operations),number(p.readFiles),number(p.writtenFiles),bytes(p.readBytes),bytes(p.writtenBytes),number(p.rows),number(p.acceptedRows),number(p.rejectedRows),number(p.duplicateRows),number(p.workerMs)]),'Keine abgeschlossene Phase bekannt.');scroll.dataset.run=r.id;
 scroll.querySelectorAll<HTMLTableRowElement>('tbody tr').forEach((row,i)=>{const p=r.phases[i];const raw=[i,p.ms,p.ioMs,p.maxIoMs,p.operations,p.readFiles,p.writtenFiles,p.readBytes,p.writtenBytes,p.rows,p.acceptedRows,p.rejectedRows,p.duplicateRows,p.workerMs];
 Array.from(row.children).forEach((c,j)=>{if(j>=3)c.setAttribute('data-sort',String(raw[j-2]??''));});});
 const search=element('input');search.type='search';search.placeholder='Phase, Datei oder Status suchen';search.setAttribute('aria-label','Phasen filtern');
 const count=element('span');const filter=()=>{let n=0;const term=search.value.toLocaleLowerCase('de');
 for(const row of scroll.querySelectorAll<HTMLTableRowElement>('tbody tr')){row.hidden=![...row.cells].slice(0,3).some(c=>c.textContent?.toLocaleLowerCase('de').includes(term));if(!row.hidden)n++;}
 count.textContent=' '+number(n)+' von '+number(r.phases.length)+' Phasen';};
 search.oninput=filter;search.disabled=!!activeTrace;filter();card.append(search,count,scroll);details.append(card);}
 if(a&&b){const rows=[...new Set([...a.phases,...b.phases].map(p=>p.phase))].map(phase=>{const left=a.phases.filter(p=>p.phase===phase),right=b.phases.filter(p=>p.phase===phase);const sum=(v:typeof left)=>v.reduce((n,p)=>n+p.ms,0);return[phase,left.length?number(sum(left)):'Nicht gemessen',right.length?number(sum(right)):'Nicht gemessen',left.length&&right.length?number(sum(right)-sum(left)):'Keine Vergleichsbasis'];});const comparison=element('div','','table-scroll');table(comparison,['Phase','Lauf A ms','Lauf B ms','Differenz B − A ms'],rows,'Keine Vergleichsbasis.');details.append(comparison);}
   details.querySelectorAll<HTMLElement>('.table-scroll').forEach((box,i)=>sortTable(box,box.dataset.run||'comparison'+i));
 };selectors.forEach(s=>s.addEventListener('change',draw));draw();
 target.querySelectorAll<HTMLElement>('[data-run]').forEach((e,i)=>{if(saved[i])e.scrollTo(saved[i][0],saved[i][1]);});
}
const sortState=new Map<string,{index:number;dir:number}>();
const collator=new Intl.Collator('de',{numeric:true,sensitivity:'base'});
function sortTable(box:HTMLElement,key:string){
 const t=box.querySelector('table');if(!t||!t.tHead||!t.tBodies.length||t.dataset.sorted)return;
 t.dataset.sorted='1';
 const heads=[...t.tHead.rows[0].cells],rows=[...t.tBodies[0].rows];
 const names=heads.map(h=>h.textContent||'');
 const buttons=heads.map((h,index)=>{
   const b=element('button',names[index]+' ↕');b.type='button';
   b.onclick=()=>{const old=sortState.get(key);sortState.set(key,{index,dir:old?.index===index?-old.dir:1});apply();box.scrollTop=0;};
   h.replaceChildren(b);return b;
 });
 function apply(){
   const state=sortState.get(key);if(!state||!t||!heads[state.index])return;
   const {index,dir}=state;
   buttons.forEach((b,j)=>{b.textContent=names[j]+(j===index?dir===1?' ↑':' ↓':' ↕');heads[j].setAttribute('aria-sort',j===index?dir===1?'ascending':'descending':'none');});
   const items=rows.map(row=>{
     const c=row.cells[index],v=c.dataset.sort??c.textContent?.trim()??'';
     const n=/^[+−–-]?[\d.]+(,\d+)?$/.test(v)?Number(v.replaceAll('.','').replace(',','.').replace(/[−–]/,'-')):NaN;
     return {row,v,n:c.dataset.sort!==undefined?Number(v):n};
   });
   items.sort((a,b)=>!a.v||!b.v?Number(!a.v)-Number(!b.v):dir*(Number.isFinite(a.n)&&Number.isFinite(b.n)?a.n-b.n:collator.compare(a.v,b.v)));
   const fragment=document.createDocumentFragment();for(const item of items)fragment.append(item.row);t.tBodies[0].replaceChildren(fragment);
 }
 apply();
}
if(typeof document!=='undefined')for(const id of ['metrics','metric-comparison']){
 const box=document.getElementById(id);if(box)new MutationObserver(()=>sortTable(box,id)).observe(box,{childList:true});
}
