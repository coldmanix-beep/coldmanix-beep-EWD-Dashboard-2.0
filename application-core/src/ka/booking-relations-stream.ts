import { fail } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { week } from './analysis';
import { invoiceVersions } from './invoice-history-spill';
import type { Entry, KaLedger } from './ledger';
import { bookedTransitions, type Invoice } from './output';
import { cell, rowKey } from './schema';
import { dateOnly } from './snapshots';

type Context = { order: string | null; contract: string | null };
type Evidence = Pick<Invoice,'id'|'order'|'contract'|'date'|'created'|'knownAt'|'booked'>;
type Observation = { date: string; booking: Context } | { invoice: Evidence };

export async function bookingRelations(entries: readonly Entry[], ledger: Pick<KaLedger,'parts'>,
    scratch: ScratchFolder, signal?: AbortSignal) {
  const invoices = entries.filter(entry => entry.kind === 'KA_001');
  const bookings = entries.filter(entry => entry.kind === 'KA_006');
  const lastInWeek = [...new Map(bookings.map(entry => [week(entry.execution),entry])).values()];
  const days = invoices.map(entry => entry.execution);
  const pairs = (observations: Entry[]) => observations.slice(1).flatMap((entry,index) => {
    const before = observations[index].execution;
    return days.some(day => day > before && day <= entry.execution) ? [{
      before, date: entry.execution, values: bookedTransitions([],new Map(),before,entry.execution),
    }] : [];
  });
  const daily = pairs(bookings), weekly = pairs(lastInWeek);
  if (!daily.length && !weekly.length) return {daily:[],weekly:[]};
  const transitions = new Map<string,typeof daily>();
  for (const pair of [...daily,...weekly]) {
    const list = transitions.get(pair.before) ?? [];
    list.push(pair);
    transitions.set(pair.before,list);
  }
  const spill = await createHistorySpill(scratch,undefined,true);
  try {
    for (const entry of bookings) {
      let count = 0;
      for await (const {partition} of ledger.parts(entry)) {
        signal?.throwIfAborted();
        if (partition.kind !== 'KA_006' || partition.execution !== entry.execution)
          fail('Buchungsnachweis: Partition und Lieferbeleg widersprechen sich.');
        for (const row of partition.rows) {
          signal?.throwIfAborted();
          const id = rowKey('KA_006',row);
          const observation: Observation = {date:entry.execution,booking:{
            order:cell('KA_006',row,'ABRAUFTRAGID'),contract:cell('KA_006',row,'VERTRAGSID'),
          }};
          await spill.add(id,[id,observation]);
          count++;
        }
      }
      if (count !== entry.rows) fail('Buchungsnachweis: Lieferbeleg ist unvollständig.');
    }
    for await (const {current} of invoiceVersions(invoices,ledger,scratch,signal)) {
      const row = current.row, id = rowKey('KA_001',row);
      const observation: Observation = {invoice:{id,knownAt:invoices[current.ordinal].execution,
        order:cell('KA_001',row,'ABRAUFTRAGID'),contract:cell('KA_001',row,'VERTRAGSID'),
        date:dateOnly(cell('KA_001',row,'RECHNUNGSDATUM')),created:dateOnly(cell('KA_001',row,'ANGELEGTAM')),
        booked:cell('KA_001',row,'RECHNUNGSSTATUS')?.trim() === 'Gebucht',
      }};
      await spill.add(id,[id,observation]);
    }
    for await (const leaf of spill.leaves()) {
      const groups = new Map<string,{bookings:Map<string,Context>;invoices:Evidence[]}>();
      for await (const line of leaf) {
        signal?.throwIfAborted();
        const [, [id,observation]] = JSON.parse(line) as [string,[string,Observation]];
        let group = groups.get(id);
        if (!group) {
          if ('invoice' in observation) continue;
          group = {bookings:new Map(),invoices:[]};
          groups.set(id,group);
        }
        if ('booking' in observation) group.bookings.set(observation.date,observation.booking);
        else group.invoices.push(observation.invoice);
      }
      for (const [id,group] of groups) for (const [before,context] of group.bookings) {
        for (const pair of transitions.get(before) ?? []) {
          if (group.bookings.has(pair.date)) continue;
          const invoice = group.invoices.findLast(version => version.knownAt <= pair.date);
          const counts = bookedTransitions(invoice ? [invoice] : [],new Map([[id,context]]),before,pair.date);
          for (const field of Object.keys(counts) as (keyof typeof counts)[]) {
            const total = pair.values[field] + counts[field];
            if (!Number.isSafeInteger(total)) fail('Buchungsnachweis überschreitet die sichere Zahlengröße.');
            pair.values[field] = total;
          }
        }
      }
    }
    const points = (list: typeof daily) => list.map(({date,values}) => ({date,values}));
    return {daily:points(daily),weekly:points(weekly)};
  } finally { await spill.close(); }
}
