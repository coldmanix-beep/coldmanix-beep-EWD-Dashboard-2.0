import { parseFile } from '../csv-stream';
import { kpiSession } from './kpi';
import type { Filter } from './snapshots';
import type { ModelOptions } from './business';
import { analysisSession } from './analysis';
import type { Fristart } from './forecast';
import { csvLimit, identity, parseCSV, type Partition } from './schema';
import { decodePartition, type Entry, PartitionCapacityError, encodePartition } from './ledger';

type Task = { file: File; scratch?: FileSystemDirectoryHandle } | { month: string; filter: Fristart | ''; referenceFilter?: Filter; model?: ModelOptions } | { partitions: Partition[]; originalPlans?: Partition[] } | { encodedParts: { entry: Entry; text: string; original?: boolean }[] } | { verifyPart: { entry: Entry; text: string } } | { finish: true };
let nonKaDates=new Set<string>();
let acknowledge:undefined|(()=>void);
let kpis: ReturnType<typeof kpiSession> | undefined;
let analysis: ReturnType<typeof analysisSession> | undefined;let taskMeasuredMs=0;
self.addEventListener('message', async ({ data }: MessageEvent<Task>) => {
  if('segmentAck' in data){acknowledge?.();acknowledge=undefined;return;}
  let system = false;taskMeasuredMs=0;const started=performance.now();let ioMs=0;
  const respond=(result:unknown)=>self.postMessage({result,workerMs:Math.max(0,performance.now()-started-ioMs-taskMeasuredMs)});
  try {
    if ('file' in data) {
      const kind=identity(data.file.name)?.kind;if(kind?.startsWith('LW_')||kind==='REF_001'){const result=await parseFile(data.file,async(payload,segment)=>{await new Promise<void>(resolve=>{acknowledge=resolve;self.postMessage({segment:{payload,descriptor:segment}});});},(phase,done,total)=>self.postMessage({progress:{phase,done,total}}),(ms,read)=>self.postMessage({io:{name:data.file.name,ms,read}}),data.scratch);ioMs=result.metrics.readMs+result.metrics.waitMs;respond(result);return;}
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
      nonKaDates=new Set();
      analysis = analysisSession(data.month, data.filter, data.model?.openEnd);
      kpis = kpiSession(data.referenceFilter,data.model,(phase,stage,ms)=>{if(stage==='end')taskMeasuredMs+=ms??0;self.postMessage({taskPhase:phase,stage,ms});});
      respond(null);
    } else if ('verifyPart' in data) {await decodePartition(data.verifyPart.text,data.verifyPart.entry);respond(null);
    } else if ('encodedParts' in data) {const parts:Partition[]=[],original:Partition[]=[];for(const item of data.encodedParts){const part=await decodePartition(item.text,item.entry);(item.original?original:parts).push(part);}parts.filter(p=>!p.kind.startsWith('KA_')).forEach(p=>nonKaDates.add(p.execution));analysis!.add(parts.filter(p=>p.kind.startsWith('KA_')));kpis!.add(parts,original);respond(null);
    } else if ('partitions' in data) {
      analysis!.add(data.partitions);
      kpis!.add(data.partitions, data.originalPlans);
      respond(null);
    } else {
      const audit=analysis!.finish();for(const day of nonKaDates){if(!audit.series.some(p=>p.execution===day)){const empty=analysisSession(audit.month,audit.filter);empty.add([{kind:'LW_003',execution:day,rows:[]}]);audit.series.push(...empty.finish().series);}}audit.series.sort((a,b)=>a.execution.localeCompare(b.execution));respond({audit,kpi:kpis!.finish()});
    }
  } catch (error) {
    self.postMessage({ system: system && !(error instanceof PartitionCapacityError), error: error instanceof Error ? error.message : 'Die Hintergrundverarbeitung ist fehlgeschlagen.' });
  }
});
