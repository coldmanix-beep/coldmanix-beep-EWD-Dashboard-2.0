// Integration proposal for application-core/src/ka, base 42d2ab2.
// This adapter is NOT yet compiled or exercised in the full repository.
import { fail, type FileWriter } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { createContractPairSort } from './contract-pair-sort';
import { contractPatternSegments } from './contract-pattern-stream';
import { createSnapshotEntityPatterns, type SnapshotMovementPosition } from './snapshot-entity-stream';
import { addSnapshotMeasures, dimensions, type CubeCell } from './cube';
import { classifyErrors, errorCatalogVersion } from './error-catalog';
import { stageCubeStreams, verifySnapshotEntities } from './cube-blocks';
import type { Entry, KaLedger } from './ledger';
import type { Mapping } from './mappings';
import { cell, rowKey, type Row } from './schema';
import { snapshotIndependentMeasures, snapshotMovementClass } from './snapshots';
import { exportContracts, summarizeDeliveries } from '../export-contract';

type Kind='KA_003'|'KA_006';
/**
 * Stage independent snapshot results ONLY. M3 evidence and dependent series are
 * not supplied here. Caller must mark those unavailable, not present zero as proof.
 * This function writes private staged result blocks, not a release marker.
 */
export async function stageSnapshotCube(kind:Kind, entries:readonly Entry[], ledger:Pick<KaLedger,'parts'>,
    workspace:ScratchFolder,target:FileWriter,mappings:Mapping[],signal?:AbortSignal,blockBytes?:number,
    progress:(phase:string,done:number)=>void=()=>{},
    onIndependent?:(day:string,measures:Readonly<Record<string,number>>)=>void,
    onEntity?:(positions:readonly SnapshotMovementPosition[])=>void) {
  const observed=entries.map(e=>e.execution);
  if(!observed.length||observed.length>5000||entries.some((e,i)=>e.kind!==kind||!e.source||i>0&&e.execution<=observed[i-1]))
    return fail('Snapshot-Staende und Lieferbelege muessen eindeutig und chronologisch sein.');
  const coverage=summarizeDeliveries(exportContracts[kind],entries.map(e=>e.source!));
  const resources:{close():Promise<void>}[]=[];
  async function own<T extends {close():Promise<void>}>(value:Promise<T>){const v=await value;resources.push(v);return v;}
  try {
    const spill=await own(createHistorySpill(workspace,undefined,true));
    const contracts=await own(createContractPairSort(workspace, signal, (phase,done)=>progress(kind+' '+phase,done)));
    const entities=await own(createSnapshotEntityPatterns(()=>createContractPairSort(workspace, signal, (phase,done)=>progress(kind+' '+phase,done)),observed.length,signal,progress,onEntity));
    let rows=0,cellCount=0;
    for(const [day,entry] of entries.entries()){
      let delivered=0;
      for await(const {partition} of ledger.parts(entry)){
        signal?.throwIfAborted();
        if(partition.kind!==kind||partition.execution!==entry.execution)fail('Snapshot-Abschnitt widerspricht dem Lieferbeleg.');
        for(const row of partition.rows){
          signal?.throwIfAborted();
          onIndependent?.(entry.execution,snapshotIndependentMeasures(kind,row,entry.execution));
          const dims=dimensions(kind,row,entry.execution,mappings);
          const raw=cell(kind,row,kind==='KA_003'?'Fehlergrund':'FEHLERGRUND')?.trim()??'';
          const local=mappings.findLast(rule=>rule.kind===kind&&rule.dimension==='error'&&rule.raw===raw);
          const found=classifyErrors(kind,raw);
          const errors=local?[dims.error]:found.labels,clusters=local?[dims.errorCluster]:found.clusters;
          const key=JSON.stringify([entry.execution,'',dims,errors,clusters]);
          await spill.add(key,[key,row,day]);
          delivered++;if(++rows%2048===0)progress(kind+' Snapshot-Partitionen schreiben',rows);
        }
      }
      if(delivered!==entry.rows)fail('Snapshot-Zeilen und Lieferbeleg widersprechen sich.');
    }
    async function* cells():AsyncGenerator<CubeCell>{
      let processed=0;
      for await(const leaf of spill.leaves()){
        // Bounded leaf, or streaming hot key (one cell). Do not combine leaves.
        const groups=new Map<string,{ordinal:number;value:CubeCell}>();
        for await(const line of leaf){
          signal?.throwIfAborted();
          const [, [key,row,day]]=JSON.parse(line) as [string,[string,Row,number]];
          let group=groups.get(key);
          if(!group){const [date,origin,dims,errors,clusters]=JSON.parse(key);
            if(!Number.isSafeInteger(cellCount+1))fail('KA-Zellzahl ausserhalb des sicheren Zahlenbereichs.');
            group={ordinal:cellCount++,value:{date,origin,dims,errors,clusters,sums:{},hist:{}}};groups.set(key,group);}
          addSnapshotMeasures(group.value,kind,row,observed[day]);
          const contract=cell(kind,row,kind==='KA_003'?'VertragID':'VERTRAGSID');
          if(contract)await contracts.add(contract,group.ordinal);
          await entities.add({id:rowKey(kind,row),ordinal:group.ordinal,day,
            ...(onEntity?{movementClass:snapshotMovementClass(kind,row,observed[day])}:{}),
            error:JSON.stringify(group.value.errors),text:cell(kind,row,kind==='KA_003'?'Fehlergrund':'FEHLERGRUND')?.trim()??'',
            status:kind==='KA_006'?cell(kind,row,'RECHNUNGSSTATUS')?.trim()??'':''});
          if(++processed%2048===0)progress(kind+' Filterzellen reduzieren',processed);
        }
        for(const group of groups.values())yield group.value;
      }
      if(processed!==rows)fail('Snapshot-Partitionen sind unvollstaendig.');
    }
    const result=await stageCubeStreams(kind,{meta:{observed,future:0,horizons:{},coverage,catalog:errorCatalogVersion},
      arrays:{cells:cells(),contracts:contractPatternSegments(contracts.pairs(),workspace,signal,(done,phase)=>progress(kind+' Vertragsmuster · '+phase,done)),
        entities:entities.patterns(false),weights:[]}},target,blockBytes,signal,
        done=>progress(kind+' Ergebnisblöcke',done));
    const snapshot={...result,format:'ka-snapshot-segments-1' as const};
    await verifySnapshotEntities(target,snapshot,signal,done=>progress(kind+' Entitätszuordnungen rücklesen und validieren',done));
    return snapshot;
  }finally{
    const cleanup=await Promise.allSettled(resources.map(r=>r.close()));
    const bad=cleanup.find(r=>r.status==='rejected');if(bad?.status==='rejected')throw bad.reason;
  }
}
