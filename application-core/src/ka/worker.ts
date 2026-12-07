import { analyticalSession } from './analytical-input';
import { stageReportCubes } from './cube-blocks';
import { openWriter } from '../write-files';
import type { Directory } from '../files';
import { parseFile } from '../csv-stream';
import { kpiSession } from './kpi';
import type { Filter } from './snapshots';
import type { ModelOptions } from './business';
import { analysisSession } from './analysis';
import type { Fristart } from './forecast';
import { limitMessage, csvLimit, identity, parseCSV, type Partition } from './schema';
import { decodePartition, type Entry, PartitionCapacityError, encodePartition } from './ledger';

type Task = { file: File; scratch?: FileSystemDirectoryHandle } | { month: string; cubeScratch?:FileSystemDirectoryHandle; filter: Fristart | ''; referenceFilter?: Filter; model?: ModelOptions } | { partitions: Partition[]; originalPlans?: Partition[] } | { encodedParts: { entry: Entry; text: string; original?: boolean }[];finalDate?:boolean } | {kaChunk:{root:Entry;entry:Entry;text:string;last:boolean;original?:boolean}} | { verifyPart: { entry: Entry; text: string } } | { finish: true };
let pendingKa:Partition[]=[],pendingOriginal:Partition[]=[],incomingKa:Partition|undefined,kaInput=analyticalSession();
const narrow=(part:Partition)=>kaInput.add(part);
let nonKaDates=new Set<string>();let cubeScratch:FileSystemDirectoryHandle|undefined;
let acknowledge:undefined|(()=>void);
let kpis: ReturnType<typeof kpiSession> | undefined;
let analysis: ReturnType<typeof analysisSession> | undefined;let taskMeasuredMs=0;
self.addEventListener('message', async ({ data }: MessageEvent<Task>) => {
  if('segmentAck' in data){acknowledge?.();acknowledge=undefined;return;}
  let system = false;taskMeasuredMs=0;const started=performance.now();let ioMs=0;
  const respond=(result:unknown)=>self.postMessage({result,workerMs:Math.max(0,performance.now()-started-ioMs-taskMeasuredMs)});
  try {
    if ('file' in data) {
      const kind=identity(data.file.name)?.kind;if(kind?.startsWith('LW_')||kind==='REF_001'||data.scratch&&kind?.startsWith('KA_')&&data.file.size>=8*1024*1024){const result=await parseFile(data.file,async(payload,segment)=>{await new Promise<void>(resolve=>{acknowledge=resolve;self.postMessage({segment:{payload,descriptor:segment}});});},(phase,done,total)=>self.postMessage({progress:{phase,done,total}}),(ms,read)=>self.postMessage({io:{name:data.file.name,ms,read}}),data.scratch);ioMs=result.metrics.readMs+result.metrics.waitMs;respond(result);return;}
      const limit = csvLimit(identity(data.file.name)?.kind ?? null);
      if (data.file.size > limit) throw new Error(limitMessage('Datei im Speicher einlesen',data.file.size,limit,'Byte'));
      self.postMessage({ progress: { phase: 'Datei lesen', done: 0, total: data.file.size } });
      self.postMessage({ioStart:true});const readStarted=performance.now(),buffer=await data.file.arrayBuffer();ioMs=performance.now()-readStarted;self.postMessage({io:{name:data.file.name,ms:ioMs,read:buffer.byteLength}});
      let parsePhase='',parseMark=performance.now();const finishPhase=()=>{if(parsePhase){const ms=performance.now()-parseMark;taskMeasuredMs+=ms;self.postMessage({phaseTiming:{phase:parsePhase,ms}});}};
      const parsed = await parseCSV(data.file.name,buffer,(phase,done,total)=>{if(phase!==parsePhase){finishPhase();parsePhase=phase;parseMark=performance.now();}self.postMessage({progress:{phase,done,total}});});finishPhase();
      self.postMessage({ progress: { phase: 'Partition komprimieren', done: 0, total: 0 } });
      system = true;
      const compressionStarted=performance.now();const payload = await encodePartition(parsed.partition);const compressionMs=performance.now()-compressionStarted;taskMeasuredMs+=compressionMs;self.postMessage({phaseTiming:{phase:'Partition komprimieren',ms:compressionMs}});
      respond({parsed,payload});
    } else if ('month' in data) {
      nonKaDates=new Set();cubeScratch=data.cubeScratch;pendingKa=[];pendingOriginal=[];incomingKa=undefined;kaInput=analyticalSession();
      analysis = analysisSession(data.month, data.filter, data.model?.openEnd);
      kpis = kpiSession(data.referenceFilter,data.model,(phase,stage,ms)=>{if(stage==='end')taskMeasuredMs+=ms??0;self.postMessage({taskPhase:phase,stage,ms});});
      respond(null);
    } else if ('verifyPart' in data) {await decodePartition(data.verifyPart.text,data.verifyPart.entry);respond(null);
    } else if('kaChunk' in data){const item=data.kaChunk,part=narrow(await decodePartition(item.text,item.entry));incomingKa??={kind:item.root.kind,execution:item.root.execution,source:item.root.source,rows:[]};if(incomingKa.kind!==part.kind||incomingKa.execution!==part.execution)throw new Error('KA-Abschnittsfolge widerspricht der geprüften Lieferung.');for(const row of part.rows)incomingKa.rows.push(row);if(item.last){if(incomingKa.rows.length!==item.root.rows)throw new Error('KA-Abschnitte sind unvollständig.');(item.original?pendingOriginal:pendingKa).push(incomingKa);incomingKa=undefined;}respond(null);
    } else if ('encodedParts' in data) {const parts:Partition[]=[],original:Partition[]=[];for(const item of data.encodedParts){const decoded=await decodePartition(item.text,item.entry),part=decoded.kind.startsWith('KA_')?narrow(decoded):decoded;(item.original?original:parts).push(part);}if(data.finalDate){parts.push(...pendingKa);original.push(...pendingOriginal);pendingKa=[];pendingOriginal=[];parts.sort((a,b)=>a.kind.localeCompare(b.kind));}parts.filter(p=>!p.kind.startsWith('KA_')).forEach(p=>nonKaDates.add(p.execution));const ka=parts.filter(p=>p.kind.startsWith('KA_'));if(ka.length)analysis!.add(ka);kpis!.add(parts,original);respond(null);
    } else if ('partitions' in data) {
      analysis!.add(data.partitions);
      kpis!.add(data.partitions, data.originalPlans);
      respond(null);
    } else {
      const audit=analysis!.finish();for(const day of nonKaDates){if(!audit.series.some(p=>p.execution===day)){const empty=analysisSession(audit.month,audit.filter);empty.add([{kind:'LW_003',execution:day,rows:[]}]);audit.series.push(...empty.finish().series);}}audit.series.sort((a,b)=>a.execution.localeCompare(b.execution));const kpi=kpis!.finish();if(cubeScratch){const original=openWriter(cubeScratch as Directory,8*1024*1024);const measured={...original,read:async(name:string,limit?:number)=>{const start=performance.now(),text=await original.read(name,limit);const ms=performance.now()-start;ioMs+=ms;self.postMessage({io:{name,ms,read:new TextEncoder().encode(text).length}});return text;},create:async(name:string,text:string)=>{const start=performance.now();await original.create(name,text);const ms=performance.now()-start;ioMs+=ms;self.postMessage({io:{name,ms,written:new TextEncoder().encode(text).length}});}};kpi.report=await stageReportCubes(kpi.report,measured);}respond({audit,kpi});
    }
  } catch (error) {
    self.postMessage({ system: system && !(error instanceof PartitionCapacityError), error: error instanceof Error ? error.message : 'Die Hintergrundverarbeitung ist fehlgeschlagen.' });
  }
});
