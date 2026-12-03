import { maxImportBytes, syntheticOrders } from './importer';
import { stockProvider } from './kpi';

self.addEventListener('message', async ({ data }: MessageEvent<{ file?: File; known?: { hashes: string[]; dates: string[] }; rows: Parameters<typeof stockProvider.compute>[0] }>) => {
  try {
    if (data.file && data.file.size > maxImportBytes) throw new Error('Die Testdatei ist zu groß.');
    const input = data.file && await data.file.arrayBuffer();
    const imported = input && await syntheticOrders.parse(input,
      (phase, done, total) => self.postMessage({ progress: { phase, done, total } }));
    if (imported && data.known) {
      if (data.known.hashes.includes(imported.hash)) throw new Error('Diese Datei wurde bereits übernommen. Der Bestand bleibt unverändert.');
      if (imported.dates.some(date => data.known?.dates.includes(date))) {
        throw new Error('Ein Stichtag ist schon vorhanden. Geänderte Stichtage gehören in eine spätere Ausbaustufe.');
      }
      if (data.rows.length + imported.rows.length > 1_000_000) throw new Error('Der Testbestand darf eine Million Aufträge nicht überschreiten.');
      if (data.known.dates.length + imported.dates.length > 1000) throw new Error('Der Testbestand darf höchstens 1.000 Stichtage umfassen.');
    }
    const rows = imported ? [...data.rows, ...imported.rows] : data.rows;
    const partitions = stockProvider.compute(rows, (done, total) =>
      self.postMessage({ progress: { phase: 'aufbereiten', done, total } }));
    self.postMessage({ imported, partitions });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Die Datei konnte nicht verarbeitet werden.' });
  }
});
