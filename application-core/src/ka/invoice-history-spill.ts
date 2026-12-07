import { fail } from '../contracts';
import { createHistorySpill, type ScratchFolder } from '../csv-spill';
import { analyticalInput } from './analytical-input';
import type { Entry, KaLedger } from './ledger';
import { rowKey, type Row } from './schema';

type Revision = { ordinal: number; row: Row };
type InvoiceVersion = { current: Revision; previous?: Revision };

/** Private invoice facts. The consumer must reduce or persist each fact before requesting the next. */
export async function* invoiceVersions(
  entries: readonly Entry[], ledger: Pick<KaLedger, 'parts'>, scratch: ScratchFolder,
  signal?: AbortSignal, leafBytes?: number,
): AsyncGenerator<InvoiceVersion> {
  const history = await createHistorySpill(scratch, leafBytes, true);
  try {
    let lastDay = '';
    for (const [ordinal, entry] of entries.entries()) {
      if (entry.kind !== 'KA_001' || entry.execution <= lastDay) fail('Rechnungsstände müssen eindeutig und chronologisch sein.');
      lastDay = entry.execution;
      for await (const {partition} of ledger.parts(entry)) {
        signal?.throwIfAborted();
        for (const row of analyticalInput(partition).rows) {
          signal?.throwIfAborted();
          await history.add(rowKey('KA_001',row),[ordinal,row]);
        }
      }
    }
    for await (const leaf of history.leaves()) {
      const latest = new Map<string,Revision>();
      for await (const line of leaf) {
        signal?.throwIfAborted();
        const [, [ordinal,row]] = JSON.parse(line) as [string,[number,Row]];
        const key = rowKey('KA_001',row);
        if (!key) fail('Der private Rechnungsschlüssel fehlt.');
        const previous = latest.get(key);
        if (previous && previous.ordinal >= ordinal) fail('Widersprüchliche Reihenfolge im privaten Rechnungsindex.');
        const current = {ordinal,row};
        latest.set(key,current);
        yield {current,previous};
      }
    }
  } finally {
    await history.close();
  }
}
