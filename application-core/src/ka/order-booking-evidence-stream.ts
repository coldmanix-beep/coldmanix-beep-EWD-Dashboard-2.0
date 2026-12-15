import { fail } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { week } from './analysis';
import { invoiceVersions } from './invoice-history-spill';
import type { Entry, KaLedger } from './ledger';
import { departureEvidence } from './output';
import { cell, type Row } from './schema';
import { dateOnly } from './snapshots';

type Order = { contract: string | null; withReason: boolean };
type Invoice = { order: string; contract: string; booked: boolean; date: string; created: string; knownAt: string };
type Observation = { date: string; order: Order } | { invoice: Invoice; next: string | null };

export async function orderBookingEvidence(entries: readonly Entry[], ledger: Pick<KaLedger,'parts'>,
    scratch: ScratchFolder, signal?: AbortSignal) {
  const invoices = entries.filter(entry => entry.kind === 'KA_001');
  const orders = entries.filter(entry => entry.kind === 'KA_003');
  const lastInWeek = [...new Map(orders.map(entry => [week(entry.execution),entry])).values()];
  const days = invoices.map(entry => entry.execution);
  const pairs = (observations: Entry[]) => observations.slice(1).flatMap((entry,index) => {
    const before = observations[index].execution;
    return days.some(day => day > before && day <= entry.execution) ? [{
      before, date: entry.execution, values: {bookedEvidence:0,bookedGroup0:0,bookedGroup1:0},
    }] : [];
  });
  const daily = pairs(orders), weekly = pairs(lastInWeek);
  if (!daily.length && !weekly.length) return {daily:[],weekly:[]};
  const getPairIndex = (list: typeof daily, date: string) => {
    let left = 0, right = list.length;
    while (left < right) {
      const middle = Math.floor((left + right) / 2);
      if (list[middle].date < date) left = middle + 1;
      else right = middle;
    }
    return left;
  };
  const spill = await createHistorySpill(scratch,undefined,true);
  try {
    for (const entry of orders) {
      let count = 0;
      for await (const {partition} of ledger.parts(entry)) {
        signal?.throwIfAborted();
        if (partition.kind !== 'KA_003' || partition.execution !== entry.execution)
          fail('Auftragsnachweis: Partition und Lieferbeleg widersprechen sich.');
        for (const row of partition.rows) {
          signal?.throwIfAborted();
          count++;
          const id = cell('KA_003',row,'AbrechnungID');
          if (!id) continue;
          const observation: Observation = {date:entry.execution,order:{
            contract:cell('KA_003',row,'VertragID'),withReason:Boolean(cell('KA_003',row,'Fehlergrund')?.trim()),
          }};
          await spill.add(id,[id,observation]);
        }
      }
      if (count !== entry.rows) fail('Auftragsnachweis: Lieferbeleg ist unvollständig.');
    }
    const route = async (version: {ordinal:number;row:Row}, next: string | null) => {
      const row = version.row;
      const order = cell('KA_001',row,'ABRAUFTRAGID'), contract = cell('KA_001',row,'VERTRAGSID');
      const date = dateOnly(cell('KA_001',row,'RECHNUNGSDATUM')), created = dateOnly(cell('KA_001',row,'ANGELEGTAM'));
      if (!order || !contract || !date || !created || cell('KA_001',row,'RECHNUNGSSTATUS')?.trim() !== 'Gebucht') return;
      const knownAt = invoices[version.ordinal].execution;
      const observation: Observation = {invoice:{order,contract,date,created,knownAt,booked:true},next};
      await spill.add(order,[order,observation]);
    };
    for await (const {current,previous} of invoiceVersions(invoices,ledger,scratch,signal,undefined,undefined,false,
      version => route(version,null))) {
      if (previous) await route(previous,invoices[current.ordinal].execution);
    }
    for await (const leaf of spill.leaves()) {
      const groups = new Map<string,{orders:Map<string,Order>;confirmed:Set<number>}>();
      for await (const line of leaf) {
        signal?.throwIfAborted();
        const [, [key,observation]] = JSON.parse(line) as [string,[string,Observation]];
        let group = groups.get(key);
        if ('order' in observation) {
          if (!group) {
            group={orders:new Map(),confirmed:new Set()};
            groups.set(key,group);
          }
          group.orders.set(observation.date,observation.order);
        } else if (group) {
          const {invoice,next} = observation;
          for (const [list,offset] of [[daily,0],[weekly,daily.length]] as const) {
            // Each list contains disjoint observation windows. A version
            // can contribute to at most one window in each list.
            const position = getPairIndex(list,invoice.knownAt);
            const pair = list[position], index = offset + position;
            if (!pair || group.confirmed.has(index) || group.orders.has(pair.date) || next && next <= pair.date) continue;
            const former = group.orders.get(pair.before);
            if (!former || !departureEvidence([invoice],new Map([[key,former]]),pair.before,pair.date).size) continue;
            group.confirmed.add(index);
            const field = former.withReason ? 'bookedGroup1' : 'bookedGroup0';
            if (!Number.isSafeInteger(++pair.values.bookedEvidence)) fail('Auftragsnachweis überschreitet die sichere Zahlengröße.');
            pair.values[field]++;
          }
        }
      }
    }
    const points = (list: typeof daily) => list.map(({date,values}) => ({date,values}));
    return {daily:points(daily),weekly:points(weekly)};
  } finally { await spill.close(); }
}
