import { kpiSession } from './kpi';
import type { Filter } from './snapshots';
import type { ModelOptions } from './business';
import { analysisSession } from './analysis';
import type { Fristart } from './forecast';
import { csvLimit, identity, parseCSV, type Partition } from './schema';
import { PartitionCapacityError, encodePartition } from './ledger';

type Task = { file: File } | { month: string; filter: Fristart | ''; referenceFilter?: Filter; model?: ModelOptions } | { partitions: Partition[]; originalPlans?: Partition[] } | { finish: true };
let kpis: ReturnType<typeof kpiSession> | undefined;
let analysis: ReturnType<typeof analysisSession> | undefined;
self.addEventListener('message', async ({ data }: MessageEvent<Task>) => {
  let system = false;
  try {
    if ('file' in data) {
      const limit = csvLimit(identity(data.file.name)?.kind ?? null);
      if (data.file.size > limit) throw new Error('Die Datei ist größer als ' + limit / (1024 * 1024) + ' MiB.');
      self.postMessage({ progress: { phase: 'Datei lesen', done: 0, total: data.file.size } });
      const parsed = await parseCSV(data.file.name, await data.file.arrayBuffer(),
        (phase, done, total) => self.postMessage({ progress: { phase, done, total } }));
      self.postMessage({ progress: { phase: 'Partition komprimieren', done: 0, total: 0 } });
      system = true;
      const payload = await encodePartition(parsed.partition);
      self.postMessage({ result: { parsed, payload } });
    } else if ('month' in data) {
      analysis = analysisSession(data.month, data.filter, data.model?.openEnd);
      kpis = kpiSession(data.referenceFilter, data.model);
      self.postMessage({ result: null });
    } else if ('partitions' in data) {
      analysis!.add(data.partitions);
      kpis!.add(data.partitions, data.originalPlans);
      self.postMessage({ result: null });
    } else {
      self.postMessage({ result: { audit: analysis!.finish(), kpi: kpis!.finish() } });
    }
  } catch (error) {
    self.postMessage({ system: system && !(error instanceof PartitionCapacityError), error: error instanceof Error ? error.message : 'Die Hintergrundverarbeitung ist fehlgeschlagen.' });
  }
});
