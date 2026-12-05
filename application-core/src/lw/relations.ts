import { cell, type Partition, type Row } from '../ka/schema';
import type { LwKind } from './headers';
export const relationships:Record<LwKind,{parent:string;children:{role:string;key:string;process:string|null}[]}>={
 LW_002:{parent:'GPKUWECHSELID',children:[]},LW_003:{parent:'GPKUWECHSELID',children:[]},
 LW_005:{parent:'CRMAUFTRAGSID',children:[{role:'Kündigungsprozess',key:'KUENDIGUNG_ID',process:null},{role:'Kündigungsantwort',key:'KUENDIGUNG_ANTWORT_ID',process:'KUENDIGUNG_ID'},{role:'Anmeldeprozess',key:'ANMELDUNG_ID',process:null},{role:'Anmeldeantwort',key:'ANMELDUNG_ANTWORT_ID',process:'ANMELDUNG_ID'}]},
 LW_006:{parent:'CRMAUFTRAGSID',children:[{role:'Kündigungsprozess',key:'KUENDIGUNG_ID',process:null},{role:'Kündigungsantwort',key:'ANTWORT_ID',process:'KUENDIGUNG_ID'}]},
 LW_007:{parent:'GPKUWECHSELID',children:[{role:'Eingangsantwort',key:'ANTWORT_ID',process:null}]},
};
export type PrivateChild={source:LwKind;role:string;id:string;parent:string;process:string|null;observed:string;row:Row};
export function normalizeRelations(partition:Partition){
 const kind=partition.kind as LwKind,spec=relationships[kind],parents=new Map<string,Row[]>(),children=new Map<string,PrivateChild>();let missingProcess=0;
 for(const row of partition.rows){const parent=cell(kind,row,spec.parent)!;const old=parents.get(parent)??[];old.push(row);parents.set(parent,old);
  for(const c of spec.children){const id=cell(kind,row,c.key);if(!id)continue;const process=c.process?cell(kind,row,c.process):null;if(c.process&&!process)missingProcess++;
   // Typed role + parent + identity; equal numeric strings in distinct roles are different objects.
   children.set(JSON.stringify([kind,c.role,parent,id]),{source:kind,role:c.role,id,parent,process,observed:partition.execution,row});
  }
 }return {parents,children,missingProcess};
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
