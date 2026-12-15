import {records,decodeCsv} from './schema';
import {seal,unseal} from './ledger';
import {fail,digest,newId,type FileWriter} from '../contracts';
export const flags=['Anfangsstatus','freigegeben','wartet_auf_extern','wartet_auf_intern','kritisch','Klärfall','verworfen','beendet_positiv','beendet_negativ','beendet'];
const fields=['ProzessStatus_ID','Prozess-Status_FS','Kurzbezeichnung','Identkey','Prozess_ID','Prozess','ProzessGruppen_ID','Prozess-Gruppe','Tabellen-ID','Tabelle',...flags];
export type StatusRow={id:string;name:string;short:string;key:string;processId:string;process:string;groupId:string;group:string;tableId:string;table:string;flags:string[]};
function validate(rows:StatusRow[]){
 if(!Array.isArray(rows)||!rows.length||rows.length>100000)fail('REF_001 benötigt 1 bis 100.000 Status.');
 const index=new Map<string,StatusRow>();
 for(const r of rows){
 if(!r||![r.id,r.processId,r.groupId,r.tableId].every(v=>typeof v==='string'&&/^\d+$/.test(v))||![r.name,r.short,r.key,r.process,r.group,r.table].every(v=>typeof v==='string')||!r.name||!r.process||!r.group||!Array.isArray(r.flags)||!r.flags.every(v=>flags.includes(v)))fail('Ungültige Referenzdaten. IDs und Bezeichnungen prüfen.');
 if(index.has(r.id))fail('Doppelte ProzessStatus_ID '+r.id+'. Der bisherige Stand bleibt aktiv.');
 index.set(r.id,r);
 }
 return index;
}
export function parseRef(buffer:ArrayBuffer){
 if(buffer.byteLength>32*1024*1024)fail('REF_001 darf höchstens 32 MiB enthalten.');
 const {text,encoding}=decodeCsv(buffer),csv=records(text,127),header=csv.next().value?.fields.map(v=>v.trim())??[];
 if(new Set(header).size!==header.length)fail('Doppelte Spaltenüberschrift.');
 const pos=fields.map(f=>header.indexOf(f));
 if(pos.includes(-1))fail('Fehlende REF_001-Spalten: '+fields.filter((_,i)=>pos[i]<0).join(', '));
 const rows:StatusRow[]=[];
 for(const {fields:values,line} of csv){
 if(values.length===1&&!values[0])continue;
 if(values.length!==header.length)fail('Spaltenzahl in Zeile '+line+' prüfen.');
 const [id,name,short,key,processId,process,groupId,group,tableId,table,...bits]=pos.map(i=>values[i].trim());
 const enabled=flags.filter((_,i)=>{const v=bits[i].toLowerCase();if(!['true','false','0','1','ja','nein','wahr','falsch'].includes(v))fail('Ungültiges Kennzeichen in Zeile '+line+', '+flags[i]);return ['true','1','ja','wahr'].includes(v)});
 rows.push({id,name,short,key,processId,process,groupId,group,tableId,table,flags:enabled});
 }
 validate(rows);rows.sort((a,b)=>a.id.localeCompare(b.id,'de',{numeric:true}));return {rows,encoding};
}
export function resolveStatus(index:Map<string,StatusRow>,id:string,processId='',groupId=''){
 const row=index.get(id.trim());
 if(!row)return {state:id.trim()?'unbekannt':'fehlt',row:null};
 if(processId.trim()&&row.processId!==processId.trim()||groupId.trim()&&row.groupId!==groupId.trim())return {state:'Konflikt',row:null};
 return {state:'zugeordnet',row};
}
export const refPattern=/^ka-ref001-\d{13}-[a-f0-9]{32}\.json$/;
export async function versions(folder:FileWriter){return (await folder.names()).filter(n=>refPattern.test(n)).sort().reverse()}
export async function readRef(folder:FileWriter,file:string){
 if(!refPattern.test(file))return fail('Ungültige Referenzversion.');
 const data=await unseal(await folder.read(file)) as {version:number;rows:StatusRow[];hash:string};
 if(data.version!==1||await digest(JSON.stringify(data.rows))!==data.hash)fail('REF_001 beschädigt.');
 return {...data,index:validate(data.rows),file};
}
export async function saveRef(folder:FileWriter,rows:StatusRow[],expected:string){
 validate(rows);const hash=await digest(JSON.stringify(rows)),latest=(await versions(folder))[0]??'';
 if(latest!==expected)fail('Stand geändert. Datenordner neu verbinden.');
 if(latest&&(await readRef(folder,latest)).hash===hash)return false;
 const stamp=Math.max(Date.now(),latest?Number(latest.split('-')[2])+1:0);
 const file='ka-ref001-'+stamp+'-'+newId()+'.json';
 const text=await seal({version:1,hash,rows});await folder.create(file,text);
 if(await folder.read(file)!==text||(await readRef(folder,file)).hash!==hash)fail('Rücklesen der Referenz fehlgeschlagen.');
 return true;
}
