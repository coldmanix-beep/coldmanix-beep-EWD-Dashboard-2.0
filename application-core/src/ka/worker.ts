import { analysisSession } from './analysis';
import type { Fristart } from './forecast';
import { parseCSV, type Partition } from './schema';
import { encodePartition } from './ledger';

type Task = { file: File } | { month: string; filter: Fristart | '' } | { partitions: Partition[] } | { finish: true };
let analysis: ReturnType<typeof analysisSession> | undefined;
self.addEventListener('message', async ({ data }: MessageEvent<Task>) => {
  try {
    if ('file' in data) {
      if (data.file.size > 64 * 1024 * 1024) throw new Error('Die Datei ist größer als 64 MiB.');
      self.postMessage({ progress: { phase: 'Datei lesen', done: 0, total: data.file.size } });
      const parsed = await parseCSV(data.file.name, await data.file.arrayBuffer(),
        (phase, done, total) => self.postMessage({ progress: { phase, done, total } }));
      self.postMessage({ progress: { phase: 'Partition komprimieren', done: 0, total: 0 } });
      const payload = await encodePartition(parsed.partition);
      self.postMessage({ result: { parsed, payload } });
    } else if ('month' in data) {
      analysis = analysisSession(data.month, data.filter);
      self.postMessage({ result: null });
    } else if ('partitions' in data) {
      analysis!.add(data.partitions);
      self.postMessage({ result: null });
    } else {
      self.postMessage({ result: analysis!.finish() });
    }
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Die Hintergrundverarbeitung ist fehlgeschlagen.' });
  }
});
