import { previewLw, type LwReference } from './lw-preview';
import { openWriter } from '../write-files';
import type { Directory } from '../files';
import { kpiSession } from './kpi';
import type { Filter } from './snapshots';
import type { ModelOptions } from './business';
import { analysisSession } from './analysis';
import type { Fristart } from './forecast';
import { csvLimit, identity, parseCSV, type Partition } from './schema';
import { decodePartition, type Entry, PartitionCapacityError, encodePartition } from './ledger';

type Task = { previewLwFile: File; reference?: LwReference; scratchDirectory?:Directory } | { file: File } | { month: string; filter: Fristart | ''; referenceFilter?: Filter; model?: ModelOptions } | { partitions: Partition[]; originalPlans?: Partition[] } | { encodedParts: { entry: Entry; text: string; original?: boolean }[] } | { verifyPart: { entry: Entry; text: string } } | { finish: true };
let kpis: ReturnType<typeof kpiSession> | undefined;
let analysis: ReturnType<typeof analysisSession> | undefined;let taskMeasuredMs=0;
self.addEventListener('message', async ({ data }: MessageEvent<Task>) => {
  let system = false;taskMeasuredMs=0;const started=performance.now();let ioMs=0;
  const respond=(result:unknown)=>self.postMessage({result,workerMs:Math.max(0,performance.now()-started-ioMs-taskMeasuredMs)});
  try {
    if ('previewLwFile' in data) {
      const result=await previewLw(data.previewLwFile,data.reference,(phase,done,total)=>self.postMessage({progress:{phase,done,total}}),{scratch:data.scratchDirectory?openWriter(data.scratchDirectory,48*1024*1024):undefined});
      respond(result);
    } else if ('file' in data) {
      const limit = csvLimit(identity(data.file.name)?.kind ?? null);
      if (data.file.size > limit) throw new Error('Die Datei ist größer als ' + limit / (1024 * 1024) + ' MiB.');
      self.postMessage({ progress: { phase: 'Datei lesen', done: 0, total: data.file.size } });
      self.postMessage({ioStart:true});const readStarted=performance.now(),buffer=await data.file.arrayBuffer();ioMs=performance.now()-readStarted;self.postMessage({io:{name:data.file.name,ms:ioMs,read:buffer.byteLength}});
      let parsePhase='',parseMark=performance.now();const finishPhase=()=>{if(parsePhase){const ms=performance.now()-parseMark;taskMeasuredMs+=ms;self.postMessage({phaseTiming:{phase:parsePhase,ms}});}};
      const parsed = await parseCSV(data.file.name,buffer,(phase,done,total)=>{if(phase!==parsePhase){finishPhase();parsePhase=phase;parseMark=performance.now();}self.postMessage({progress:{phase,done,total}});});finishPhase();
      self.postMessage({ progress: { phase: 'Partition komprimieren', done: 0, total: 0 } });
      system = true;
      const compressionStarted=performance.now();const payload = await encodePartition(parsed.partition);const compressionMs=performance.now()-compressionStarted;taskMeasuredMs+=compressionMs;self.postMessage({phaseTiming:{phase:'Partition komprimieren',ms:compressionMs}});
      respond({parsed,payload});
    } else if ('month' in data) {
      analysis = analysisSession(data.month, data.filter, data.model?.openEnd);
      kpis = kpiSession(data.referenceFilter,data.model,(phase,stage,ms)=>{if(stage==='end')taskMeasuredMs+=ms??0;self.postMessage({taskPhase:phase,stage,ms});});
      respond(null);
    } else if ('verifyPart' in data) {await decodePartition(data.verifyPart.text,data.verifyPart.entry);respond(null);
    } else if ('encodedParts' in data) {const parts:Partition[]=[],original:Partition[]=[];for(const item of data.encodedParts){const part=await decodePartition(item.text,item.entry);(item.original?original:parts).push(part);}analysis!.add(parts);kpis!.add(parts,original);respond(null);
    } else if ('partitions' in data) {
      analysis!.add(data.partitions);
      kpis!.add(data.partitions, data.originalPlans);
      respond(null);
    } else {
      respond({audit:analysis!.finish(),kpi:kpis!.finish()});
    }
  } catch (error) {
    self.postMessage({ system: system && !(error instanceof PartitionCapacityError), error: error instanceof Error ? error.message : 'Die Hintergrundverarbeitung ist fehlgeschlagen.' });
  }
});
