import { fail, type FileWriter } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { addInvoiceMeasures, dimensions, type CubeCell, type Cohort } from './cube';
import { stageCubeStreams } from './cube-blocks';
import { invoiceVersions } from './invoice-history-spill';
import type { Entry, KaLedger } from './ledger';
import type { Mapping } from './mappings';
import { cell, type Row } from './schema';
import { dateOnly } from './snapshots';
import { exportContracts, summarizeDeliveries } from '../export-contract';

/** Writes private invoice membership to temporary partitions and publishes only aggregates. */
export async function stageInvoiceCube(entries: readonly Entry[], ledger: Pick<KaLedger,'parts'>,
    workspace: ScratchFolder, target: FileWriter, mappings: Mapping[], signal?: AbortSignal, blockBytes?: number,
    progress: (phase:string,done:number)=>void = () => {}) {
  const observed = entries.map(entry=>entry.execution);
  const cutoff = observed.at(-1);
  if (!cutoff) return fail('Für die Rechnungsanalyse fehlt ein Quellstand.');
  if (entries.some(entry=>!entry.source)) return fail('Für die Rechnungsanalyse fehlt ein geprüfter Lieferbeleg.');
  const coverage = summarizeDeliveries(exportContracts.KA_001,entries.map(entry=>entry.source!));
  const current = await createHistorySpill(workspace,undefined,true);
  const history = await createHistorySpill(workspace,undefined,true);
  const changes = await createHistorySpill(workspace,undefined,true);
  const temporary = [current,history,changes];
  let future = 0;
  let historicalFuture = 0;
  try {
    async function add(spill: typeof current, row: Row, origin: string, until?: string) {
      if (cell('KA_001',row,'RECHNUNGSSTATUS')?.trim() !== 'Gebucht') return;
      const date = dateOnly(cell('KA_001',row,'RECHNUNGSDATUM'));
      if (!date) return;
      if (date > cutoff!) {
        if (spill === history) historicalFuture++;
        return;
      }
      const key = JSON.stringify([date,origin,dimensions('KA_001',row,cutoff!,mappings),until ?? null]);
      await spill.add(key,[key,row]);
    }
    for await (const {current: revision,previous} of invoiceVersions(entries,ledger,workspace,signal,undefined,
        event=>progress('Rechnungshistorie · '+event.phase+(event.leaf?' · Blatt '+event.leaf:''),event.rows))) {
      if (previous) await add(history,previous.row,observed[previous.ordinal],observed[revision.ordinal]);
      const day = observed[revision.ordinal];
      const key = JSON.stringify([day,dimensions('KA_001',revision.row,day,mappings)]);
      const business = (row: Row) => row.filter((_,index)=>!['EXPORT_TYP','EXPORT_GRUND'].includes(exportContracts.KA_001.columns[index]));
      const field = !previous ? 'newIds' : JSON.stringify(business(revision.row)) === JSON.stringify(business(previous.row)) ? 'unchangedIds' : 'updatedIds';
      await changes.add(key,[key,field]);
    }
    for await (const {current: revision} of invoiceVersions(entries,ledger,workspace,signal,undefined,
        event=>progress('Aktuelle Rechnungen · '+event.phase+(event.leaf?' · Blatt '+event.leaf:''),event.rows),true)) {
      const day = dateOnly(cell('KA_001',revision.row,'RECHNUNGSDATUM'));
      if (cell('KA_001',revision.row,'RECHNUNGSSTATUS')?.trim() === 'Gebucht' && day && day > cutoff) future++;
      await add(current,revision.row,'');
      await add(history,revision.row,observed[revision.ordinal]);
    }
    async function node(spill: typeof current, historical = false) {
      const memberships = await createHistorySpill(workspace,undefined,true);
      temporary.push(memberships);
      let cellCount = 0;
      async function* cells(): AsyncGenerator<CubeCell> {
        let rows = 0, leafIndex = 0;
        for await (const leaf of spill.leaves()) {
          leafIndex++;
          const groups = new Map<string,{ value: CubeCell; ordinal: number }>();
          for await (const line of leaf) {
            signal?.throwIfAborted();
            if (++rows % 2048 === 0) progress((historical?'Historische':'Aktuelle')+' Filterzellen · Blatt '+leafIndex,rows);
            const [, [key,row]] = JSON.parse(line) as [string,[string,Row]];
            let group = groups.get(key);
            if (!group) {
              const [date,origin,dims,until] = JSON.parse(key);
              if (cellCount >= 250000) fail('Die exakte Filtergrundlage überschreitet das zulässige Zellbudget.');
              group = {value:{date,origin,dims,sums:{},hist:{},...(until?{until}:{})},ordinal:cellCount++};
              groups.set(key,group);
            }
            addInvoiceMeasures(group.value,row);
            const contract = cell('KA_001',row,'VERTRAGSID');
            if (contract) await memberships.add(contract,[contract,group.ordinal]);
          }
          for (const group of groups.values()) yield group.value;
          progress((historical?'Historische':'Aktuelle')+' Filterzellen · Blatt '+leafIndex+' bestätigt',rows);
        }
      }
      async function* contracts(): AsyncGenerator<Cohort> {
        const patterns = await createHistorySpill(workspace,undefined,true);
        temporary.push(patterns);
        let rows = 0, leafIndex = 0;
        for await (const leaf of memberships.leaves()) {
          leafIndex++;
          const members = new Map<string,Set<number>|Uint8Array>();
          for await (const line of leaf) {
            signal?.throwIfAborted();
            if (++rows % 2048 === 0) progress((historical?'Historische':'Aktuelle')+' Vertragszuordnungen · Blatt '+leafIndex,rows);
            const [, [id,index]] = JSON.parse(line) as [string,[string,number]];
            let member = members.get(id) ?? new Set<number>();
            if (member instanceof Set) {
              member.add(index);
              if (member.size > 4096) {
                const bits = new Uint8Array(Math.ceil(cellCount/8));
                for (const cell of member) bits[cell >> 3] |= 1 << (cell & 7);
                member = bits;
              }
            } else member[index >> 3] |= 1 << (index & 7);
            members.set(id,member);
          }
          for (const member of members.values()) {
            const cells = member instanceof Set ? [...member].sort((a,b)=>a-b) :
              Array.from({length:cellCount},(_,index)=>index).filter(index=>member[index >> 3] & (1 << (index & 7)));
            const pattern = JSON.stringify(cells);
            await patterns.add(pattern,pattern);
          }
          progress((historical?'Historische':'Aktuelle')+' Vertragszuordnungen · Blatt '+leafIndex+' bestätigt',rows);
        }
        rows = 0; leafIndex = 0;
        for await (const leaf of patterns.leaves()) {
          leafIndex++;
          const counts = new Map<string,number>();
          for await (const line of leaf) {
            signal?.throwIfAborted();
            if (++rows % 2048 === 0) progress((historical?'Historische':'Aktuelle')+' Vertragsmuster · Blatt '+leafIndex,rows);
            const [,pattern] = JSON.parse(line) as [string,string];
            const count = (counts.get(pattern)??0)+1;
            if (!Number.isSafeInteger(count)) fail('Die Mitgliedschaftszahl überschreitet den sicheren Zahlenbereich.');
            counts.set(pattern,count);
          }
          for (const [pattern,count] of counts) yield {cells:JSON.parse(pattern),count};
          progress((historical?'Historische':'Aktuelle')+' Vertragsmuster · Blatt '+leafIndex+' bestätigt',rows);
        }
      }
      return {meta:{observed,future:historical?historicalFuture:future,horizons:{},coverage,...(historical?{mode:'register-history' as const}:{})},
        arrays:{cells:cells(),contracts:contracts(),entities:[],weights:[]}};
    }
    const root = await node(current), historical = await node(history,true);
    async function* changeCells(): AsyncGenerator<CubeCell> {
      let rows = 0, leafIndex = 0;
      for await (const leaf of changes.leaves()) {
        leafIndex++;
        const groups = new Map<string,CubeCell>();
        for await (const line of leaf) {
          signal?.throwIfAborted();
          if (++rows % 2048 === 0) progress('Rechnungsänderungen · Blatt '+leafIndex,rows);
          const [, [key,field]] = JSON.parse(line) as [string,[string,string]];
          let group = groups.get(key);
          if (!group) { const [date,dims]=JSON.parse(key); group={date,origin:'',dims,sums:{},hist:{}}; groups.set(key,group); }
          const count = (group.sums[field]??0)+1;
          if (!Number.isSafeInteger(count)) fail('Die Zahl der Rechnungsänderungen überschreitet die sichere Zahlengröße.');
          group.sums[field]=count;
        }
        yield* groups.values();
        progress('Rechnungsänderungen · Blatt '+leafIndex+' bestätigt',rows);
      }
    }
    return await stageCubeStreams('KA_001',{...root,history:historical,
      changes:{meta:{observed,future:0,horizons:{},coverage},arrays:{cells:changeCells(),contracts:[],entities:[],weights:[]}}},target,blockBytes);
  } finally { for (const spill of temporary) await spill.close(); }
}
