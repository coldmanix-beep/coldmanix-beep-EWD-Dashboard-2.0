import { fail } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import type { Entry, KaLedger } from './ledger';
import { cell, rowKey } from './schema';

/** Private order keys stay in short-lived spill files and never enter a result. */
export async function orderRelations(entries: readonly Entry[], ledger: Pick<KaLedger,'parts'>,
    scratch: ScratchFolder, signal?: AbortSignal) {
  const orders = new Map(entries.filter(e=>e.kind==='KA_003').map(e=>[e.execution,e]));
  const bookings = new Map(entries.filter(e=>e.kind==='KA_006').map(e=>[e.execution,e]));
  const results: {date:string;joins:Record<string,number>;links:Record<string,number>}[] = [];
  for (const date of [...orders.keys()].filter(day=>bookings.has(day)).sort()) {
    signal?.throwIfAborted();
    const spill=await createHistorySpill(scratch,undefined,true);
    let withoutOrder=0;
    try {
      for (const entry of [orders.get(date)!,bookings.get(date)!]) {
        let count=0;
        for await (const {partition} of ledger.parts(entry)) {
          signal?.throwIfAborted();
          if(partition.kind!==entry.kind || partition.execution!==date) fail('Auftragsbeziehung: Partition und Lieferbeleg widersprechen sich.');
          for(const row of partition.rows) {
            count++;
            if(entry.kind==='KA_003') {
              const key=rowKey('KA_003',row);
              for(const mode of ['joins','links']) { const group=JSON.stringify([mode,key]);
                await spill.add(group,[group,'order',cell('KA_003',row,'VertragID')]); }
            } else {
              const key=cell('KA_006',row,'ABRAUFTRAGID');
              if(!key?.trim()) { withoutOrder++; continue; }
              for(const mode of ['joins','links']) { const group=JSON.stringify([mode,mode==='joins'?key.trim():key]);
                await spill.add(group,[group,'booking',cell('KA_006',row,'VERTRAGSID')]); }
            }
          }
        }
        if(count!==entry.rows || !Number.isSafeInteger(count) || !Number.isSafeInteger(withoutOrder)) fail('Auftragsbeziehung: Lieferbeleg ist unvollständig.');
      }
      const sums=()=>({a:0,b:0,intersection:0,qualified:0,conflicts:0,missingContract:0,multiple:0});
      const totals={joins:sums(),links:sums()};
      for await(const leaf of spill.leaves()) {
        const groups=new Map<string,{order:boolean;expected:string|null;bookings:number;qualified:boolean;conflict:boolean;missing:boolean}>();
        for await(const line of leaf) {
          signal?.throwIfAborted();
          const [, [key,type,contract]]=JSON.parse(line) as [string,[string,'order'|'booking',string|null]];
          let group=groups.get(key);
          if(!group){group={order:false,expected:null,bookings:0,qualified:false,conflict:false,missing:false};groups.set(key,group);}
          if(type==='order') {
            if(group.bookings) fail('Auftragsbeziehung: unerwartete Partitionsreihenfolge.');
            group.order=true;group.expected=contract;
          } else {
            group.bookings++;
            if(group.order) {
              if(!group.expected?.trim() || !contract?.trim())group.missing=true;
              if(group.expected?.trim() && contract?.trim() && contract!==group.expected)group.conflict=true;
              if(group.expected?.trim() && contract===group.expected)group.qualified=true;
            }
          }
        }
        for(const [key,group] of groups) {
          const mode=(JSON.parse(key) as [keyof typeof totals,string])[0], t=totals[mode];
          if(!t)fail('Auftragsbeziehung: unbekannte Gruppierung.');
          if(group.order)t.a++;
          if(group.bookings)t.b++;
          if(group.bookings>1)t.multiple++;
          if(group.order && group.bookings){t.intersection++;if(group.qualified)t.qualified++;if(group.conflict)t.conflicts++;if(group.missing)t.missingContract++;}
        }
      }
      const values=(t:ReturnType<typeof sums>)=>({orders:t.a,bookingOrders:t.b,intersection:t.intersection,union:t.a+t.b-t.intersection,withoutOrder,
        onlyOrders:t.a-t.intersection,onlyBookings:t.b-t.intersection,qualified:t.qualified,conflicts:t.conflicts,missingContract:t.missingContract,multiple:t.multiple});
      const joins=values(totals.joins),links=values(totals.links);
      if([...Object.values(joins),...Object.values(links)].some(value=>!Number.isSafeInteger(value)))fail('Auftragsbeziehung überschreitet die sichere Zahlengröße.');
      results.push({date,joins,links});
    } finally { await spill.close(); }
  }
  return results;
}
