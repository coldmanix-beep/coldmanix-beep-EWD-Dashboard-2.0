import { fail, type FileWriter } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { createContractPairSort } from './contract-pair-sort';
import { dimensions, type CubeCell, type Cohort } from './cube';
import { checkedCubeIndex, stageCubeStreams, verifyCubeBlocks } from './cube-blocks';
import { schedule } from './planning';
import { dateOnly } from './snapshots';
import { cell, rowKey } from './schema';
import type { Entry, KaLedger } from './ledger';
import type { Mapping } from './mappings';
import { exportContracts, summarizeDeliveries } from '../export-contract';

/** Private partitioned plan reduction. Public blocks contain aggregated patterns only. */
export async function stagePlanCube(entries:readonly Entry[],ledger:Pick<KaLedger,'parts'>,
    workspace:ScratchFolder,target:FileWriter,mappings:Mapping[],signal?:AbortSignal,blockBytes?:number,
    progress:(phase:string,done:number)=>void=()=>{}) {
  const observed=entries.map(entry=>entry.execution);
  if(!observed.length || observed.length>5000 || entries.some((entry,i)=>entry.kind!=='KA_005'||!entry.source||i>0&&entry.execution<=observed[i-1]))
    return fail('Planstände und Lieferbelege müssen eindeutig und chronologisch sein.');
  const coverage=summarizeDeliveries(exportContracts.KA_005,entries.map(entry=>entry.source!));
  const horizons:Record<string,[string,string]>={};
  const resources:{close():Promise<void>}[]=[];
  async function own<T extends {close():Promise<void>}>(promise:Promise<T>){const resource=await promise;resources.push(resource);return resource;}
  try {
    const spill=await own(createHistorySpill(workspace,undefined,true));
    const pairs=await own(createContractPairSort(workspace, signal));
    const patterns=await own(createContractPairSort(workspace, signal));
    let rows=0;
    for(const entry of entries){
      const from=entry.execution.slice(0,4)+'-01-01',to=String(Number(entry.execution.slice(0,4))+2)+'-12-31';
      horizons[entry.execution]=[from,to];let delivered=0;
      for await(const {partition} of ledger.parts(entry)) {
        signal?.throwIfAborted();
        if(partition.kind!=='KA_005'||partition.execution!==entry.execution)fail('Planabschnitt widerspricht dem Lieferbeleg.');
        for(const row of partition.rows){
          const dims=dimensions('KA_005',row,entry.execution,mappings),weight=Number(cell('KA_005',row,'ANZAHL_VERTRAEGE'));
          if(!Number.isSafeInteger(weight)||weight<0)fail('Ungültiges Vertragsgewicht im Planstand.');
          const identity=entry.execution+'/'+rowKey('KA_005',row);
          const result=schedule([row],from,to,{openEnd:true,details:false});
          const add=async(date:string,field:string,value:number,member=false)=>{
            const key=JSON.stringify([date,entry.execution,dims]);
            await spill.add(key,[key,field,value,...(member?[identity,weight]:[])]);
          };
          const start=dateOnly(cell('KA_005',row,'VERTRAGSBEGINN')),end=dateOnly(cell('KA_005',row,'VERTRAGSENDE'));
          if(start&&end&&start<=end){
            if(start<=entry.execution&&end>=entry.execution)await add(entry.execution,'activeWeight',weight);
            if(end!=='4999-12-31'&&end>entry.execution&&end>=from&&end<=to)await add(end,'termination',weight);
          }
          for(const term of result.terms){
            await add(term.date,'count',term.weight,true);
            await add(term.date,dims.frequency==='Monatlich'?'monthly':dims.frequency==='Jährlich'?'annual':'single',term.weight);
          }
          if(result.infinite||result.open||!result.terms.length)
            await add(entry.execution,result.infinite?'invalidRule':result.open?'openRule':'single',result.infinite||result.open||0);
          delivered++;if(++rows%2048===0)progress('Planabschnitte lesen',rows);
        }
      }
      if(delivered!==entry.rows)fail('Planzeilen und Lieferbeleg widersprechen sich.');
    }
    let cellCount=0;
    async function* cells():AsyncGenerator<CubeCell>{
      for await(const leaf of spill.leaves()){
        const groups=new Map<string,{ordinal:number;value:CubeCell}>();
        for await(const line of leaf){
          signal?.throwIfAborted();
          const [, [key,field,value,identity,weight]]=JSON.parse(line) as [string,[string,string,number,string?,number?]];
          let group=groups.get(key);
          if(!group){if(!Number.isSafeInteger(cellCount+1))fail('Die Zahl der Planfilterzellen überschreitet die sichere Zahlengröße.');
            const [date,origin,dims]=JSON.parse(key);group={ordinal:cellCount++,value:{date,origin,dims,sums:{},hist:{}}};groups.set(key,group);}
          const sum=(group.value.sums[field]??0)+value;
          if(!Number.isSafeInteger(sum))fail('Das Plangewicht überschreitet die sichere Zahlengröße.');
          group.value.sums[field]=sum;
          if(identity && weight)await pairs.add(JSON.stringify([identity,weight]),group.ordinal);
        }
        for(const group of groups.values())yield group.value;
      }
    }
    async function* weights():AsyncGenerator<Cohort>{
      let previous='',ordinals:number[]=[];
      async function flush(){
        if(!previous)return;
        const [identity,weight]=JSON.parse(previous) as [string,number];
        if(ordinals.length>4096)fail('Ein Planmuster überschreitet das begrenzte Mitgliedschaftsbudget.');
        await patterns.add(JSON.stringify([ordinals,weight,identity]),0);ordinals=[];
      }
      for await(const [key,ordinal] of pairs.pairs()){
        signal?.throwIfAborted();
        if(key!==previous){await flush();previous=key;}
        if(ordinals.length>=4096)fail('Ein Planmuster überschreitet das begrenzte Mitgliedschaftsbudget.');
        ordinals.push(ordinal);
      }
      await flush();
      let signature='',total=0,cells:number[]=[];
      for await(const [key] of patterns.pairs()){
        signal?.throwIfAborted();
        const [next,weight]=JSON.parse(key) as [number[],number,string];
        const current=JSON.stringify(next);
        if(signature&&current!==signature){yield {cells,count:total};total=0;}
        signature=current;cells=next;total+=weight;
        if(!Number.isSafeInteger(total))fail('Das Planmustergewicht überschreitet die sichere Zahlengröße.');
      }
      if(signature&&total>0)yield {cells,count:total};
    }
    const staged=await stageCubeStreams('KA_005',{meta:{observed,future:0,horizons,coverage,planning:1},
      arrays:{cells:cells(),contracts:[],entities:[],weights:weights()}},target,blockBytes,signal,done=>progress('Ergebnisblöcke',done));
    const index=checkedCubeIndex({...staged,format:'ka-plan-segments-1'});
    await verifyCubeBlocks(target,index);
    return index;
  }finally{
    const cleanup=await Promise.allSettled(resources.map(resource=>resource.close()));
    const failed=cleanup.find(item=>item.status==='rejected');if(failed?.status==='rejected')throw failed.reason;
  }
}
