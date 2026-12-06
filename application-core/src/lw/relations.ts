import type { Partition, Row } from '../ka/schema';
import { storageColumns } from './structures';
import { exportContracts } from '../export-contract';
import { fail } from '../contracts';
const cell=(kind:Partition['kind'],row:Row,field:string)=>row[storageColumns(kind as LwKind).indexOf(field)]??null;
import type { LwKind } from './headers';
export const relationships:Record<LwKind,{parent:string;children:{role:string;key:string;process:string|null}[]}>={
 LW_002:{parent:'GPKUWECHSELID',children:[]},LW_003:{parent:'GPKUWECHSELID',children:[]},
 LW_005:{parent:'CRMAUFTRAGSID',children:[{role:'Kündigungsprozess',key:'KUENDIGUNG_ID',process:null},{role:'Kündigungsantwort',key:'KUENDIGUNG_ANTWORT_ID',process:'KUENDIGUNG_ID'},{role:'Anmeldeprozess',key:'ANMELDUNG_ID',process:null},{role:'Anmeldeantwort',key:'ANMELDUNG_ANTWORT_ID',process:'ANMELDUNG_ID'}]},
 LW_006:{parent:'CRMAUFTRAGSID',children:[{role:'Kündigungsprozess',key:'KUENDIGUNG_ID',process:null},{role:'Kündigungsantwort',key:'ANTWORT_ID',process:'KUENDIGUNG_ID'}]},
 LW_007:{parent:'GPKUWECHSELID',children:[{role:'Eingangsantwort',key:'ANTWORT_ID',process:null}]},
};
export function fieldRole(kind:LwKind,field:string):string|null{
 if(kind==='LW_005'){
  if(field.startsWith('KA_')||field.startsWith('K_ANTWORT')||field.startsWith('KUENDIGUNG_ANTWORT_')||['Status Kuendigung Antwort','Prozess Kuendigung Antwort','UTILMD_RICHTUNG_KUENDIGUNG_ANTWORT'].includes(field))return 'Kündigungsantwort';
  if(field.startsWith('K_')||field.startsWith('KUENDIGUNG_')||['Status Kuendigung Ausgang','Prozess Kuendigung Ausgang','UTILMD_RICHTUNG_KUENDIGUNG'].includes(field))return 'Kündigungsprozess';
  if(field.startsWith('AA_')||field.startsWith('A_ANTWORT')||field.startsWith('ANMELDUNG_ANTWORT_')||['Status Anmeldung Antwort','Prozess Anmeldung Antwort','UTILMD_RICHTUNG_ANMELDUNG_ANTWORT'].includes(field))return 'Anmeldeantwort';
  if(field.startsWith('A_')||field.startsWith('ANMELDUNG_')||['Status Anmeldung Ausgang','Prozess Anmeldung Ausgang','UTILMD_RICHTUNG_ANMELDUNG'].includes(field))return 'Anmeldeprozess';
 }
 if(kind==='LW_006'){
  if(field.startsWith('K_')||field.startsWith('KUENDIGUNG_')||field.endsWith('_AUSGEHEND'))return 'Kündigungsprozess';
  if(field.startsWith('ANTWORT_')||field.endsWith('_EINGEHEND')||field==='NAANTWORTSTATUS')return 'Kündigungsantwort';
 }
 if(kind==='LW_007'&&(field.startsWith('ANTWORT_')||field==='STATUS_ANTWORT'||field.endsWith('_ANTWORT')))return 'Eingangsantwort';
 return null;
}
export type PrivateChild={source:LwKind;role:string;id:string;parent:string;process:string|null;observed:string;row:Row;signature:string};
export function normalizeRelations(partition:Partition,progress?:(done:number,total:number)=>void){
 const kind=partition.kind as LwKind,spec=relationships[kind],parents=new Map<string,Row[]>(),children=new Map<string,PrivateChild>(),childrenByParent=new Map<string,PrivateChild[]>();let missingProcess=0,index=0;
 const ownFields=new Map(spec.children.map(c=>[c.role,storageColumns(kind as LwKind).map((field,index)=>({field,index})).filter(f=>!f.field.startsWith('EBD_')&&fieldRole(kind,f.field)===c.role).map(f=>f.index)]));
 for(const row of partition.rows){const parent=cell(kind,row,spec.parent)!;if(!parent?.trim())fail('Der Hauptschlüssel einer normalisierten Beziehung fehlt.');const old=parents.get(parent)??[];old.push(row);parents.set(parent,old);
  for(const c of spec.children){const id=cell(kind,row,c.key);if(!id)continue;const process=c.process?cell(kind,row,c.process):null;if(c.process&&!process)missingProcess++;
   const key=JSON.stringify([kind,c.role,parent,id]),signature=JSON.stringify([process,ownFields.get(c.role)!.map(index=>row[index])]),previous=children.get(key);
   if(previous&&previous.signature!==signature)fail('Widersprüchliche Attribute derselben '+c.role+' innerhalb der Datei. Bitte den Export fachlich prüfen; keine Zeile wird willkürlich ausgewählt.');
   if(!previous)children.set(key,{source:kind,role:c.role,id,parent,process,observed:partition.execution,row,signature});
  }
  if(++index%2048===0)progress?.(index,partition.rows.length);
 }
 for(const child of children.values()){const group=childrenByParent.get(child.parent)??[];group.push(child);childrenByParent.set(child.parent,group);}
 progress?.(index,partition.rows.length);return {parents,children,childrenByParent,missingProcess};
}
// Explicit evidence only: same typed process identity, compatible declared knowledge,
// matching process and creation day. Missing is not an error/completion rate.
export function sourceOverlap(parts:Partition[]){
 const snapshots=parts.filter(p=>p.kind==='LW_002').sort((a,b)=>a.execution.localeCompare(b.execution)),registers=parts.filter(p=>p.kind==='LW_003').sort((a,b)=>a.execution.localeCompare(b.execution));
 return snapshots.map(snapshot=>{const register=new Map<string,Row>();let registerAsOf:string|null=null;for(const p of registers.filter(p=>p.execution<=snapshot.execution)){registerAsOf=p.execution;for(const row of p.rows)register.set(cell('LW_003',row,'GPKUWECHSELID')!,row);}
  let matched=0,missing=0,processMismatch=0,timeMismatch=0;for(const row of snapshot.rows){const other=register.get(cell('LW_002',row,'GPKUWECHSELID')!);if(!other){missing++;continue;}const process=cell('LW_002',row,'FXPROZESSID'),date=cell('LW_002',row,'TAG');if(!process||process!==cell('LW_003',other,'FXPROZESSID'))processMismatch++;else if(!date||date!==cell('LW_003',other,'TAG')||date>snapshot.execution)timeMismatch++;else matched++;}
  return {snapshot:snapshot.execution,registerAsOf,population:snapshot.rows.length,matched:registerAsOf?matched:null,missing:registerAsOf?missing:null,processMismatch:registerAsOf?processMismatch:null,timeMismatch:registerAsOf?timeMismatch:null};
 });
}
