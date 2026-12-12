// Application-level awaited I/O, not network transfer or CPU profiling.
import { newId } from './contracts';
export type PhaseMetric = { phase: string; file?:string; ms: number; ioMs?: number; maxIoMs?: number; operations?: number; readBytes?: number; writtenBytes?: number; readFiles?: number; writtenFiles?: number; rows: number | null; acceptedRows?:number|null; rejectedRows?:number|null; duplicateRows?:number|null; state: 'läuft' | 'beendet' | 'unterbrochen'; workerMs?: number };
export type RunMetric = { version: 1; program?: string; id: string; at: string; ended: string | null; status: 'läuft' | 'PASS' | 'WARN' | 'BLOCK' | 'Abgebrochen' | 'Unterbrochen'; ms: number; phases: PhaseMetric[]; files: number|null; processed: number|null; currentFile: string; note: string; heartbeatMaxMs: number | null; invoiceWindow?:{configuredLeafBytes:number;observedMaxKeys:number;observedLeaves:number} };
export const metricPattern = /^ka-performance-[a-f0-9]{32}-(?:start|end)\.json$/;
export let activeTrace: RunTrace | undefined;
export class RunTrace {
  readonly value: RunMetric = { version: 1, id: newId(), at: new Date().toISOString(), ended: null, status: 'läuft', ms: 0, phases: [], files: null, processed: 0, currentFile: '', note: '', heartbeatMaxMs: null };
  readonly started = performance.now(); lastProgress = this.started; phaseStarted = this.started; pending = 0;
  private reads = new Map<PhaseMetric, Set<string>>(); private writes = new Map<PhaseMetric, Set<string>>();
  constructor(program?: string) {
    if (program) this.value.program = program;
    activeTrace = this;
    this.phase('Import vorbereiten');
  }
  get current() { return this.value.phases.at(-1)!; }
  phase(name: string) { if (this.current?.phase === name && this.current?.file === this.value.currentFile) return; this.closePhase(); this.phaseStarted = performance.now(); this.value.phases.push({ phase: name, file:this.value.currentFile, ms: 0, ioMs: 0, maxIoMs: 0, operations: 0, readBytes: 0, writtenBytes: 0, readFiles: 0, writtenFiles: 0, rows: null, acceptedRows:null,rejectedRows:null,duplicateRows:null, state: 'läuft' }); this.lastProgress = performance.now(); }
  closePhase(interrupted = false) { if (this.current) { this.current.ms = performance.now() - this.phaseStarted; this.current.state = interrupted||this.current.state==='unterbrochen' ? 'unterbrochen' : 'beendet'; } }
  record(target: PhaseMetric, name: string, ms: number, read: number, written: number) { target.operations=(target.operations??0)+1; target.ioMs=(target.ioMs??0)+ms; target.maxIoMs = Math.max(target.maxIoMs??0, ms); target.readBytes=(target.readBytes??0)+read; target.writtenBytes=(target.writtenBytes??0)+written; if (read) { const set = this.reads.get(target) ?? new Set<string>(); set.add(name); this.reads.set(target,set); target.readFiles = set.size; } if (written) { const set=this.writes.get(target)??new Set<string>();set.add(name);this.writes.set(target,set);target.writtenFiles=set.size; } this.lastProgress=performance.now(); }
  snapshot() { this.value.ms=performance.now()-this.started;if(this.current?.state==='läuft')this.current.ms=performance.now()-this.phaseStarted;return structuredClone(this.value); }
  end(status: RunMetric['status'], note: string) { this.closePhase(status==='BLOCK'||status==='Abgebrochen'); this.value.status=status;this.value.note=note;this.value.ended=new Date().toISOString();this.snapshot();if(activeTrace===this)activeTrace=undefined;return this.value; }
}
export async function ioMeasure<T>(operation: string, name: string, fn: () => Promise<T>, size?: (result: T) => { read?: number; written?: number }): Promise<T> {
  const trace=activeTrace;if(!trace)return fn();const phase=trace.current,start=performance.now();if(/\.csv$/i.test(name))trace.value.currentFile=name;trace.pending++;
  let result:T|undefined,done=false;
  try { result=await fn();done=true;return result; }
  finally { if(trace&&phase){trace.pending--;const bytes=done&&size?size(result as T):{};trace.record(phase,name,performance.now()-start,bytes.read??0,bytes.written??0);trace.value.note=operation+(done?'':' · Zugriff nicht bestätigt');} }
}
const locations=new WeakMap<File,string>();
export function tagFile(file:File,path:string){locations.set(file,path);return file;}
export const readBuffer = (file: File) => ioMeasure('Dateiinhalt lesen',locations.get(file)??file.name,()=>file.arrayBuffer(),buffer=>({read:buffer.byteLength}));

export function supportTiming(run: RunMetric) {
  const validProgram = typeof run.program === 'string' && /^\d+\.\d+\.\d+$/.test(run.program);
  const knownStatus = ['läuft', 'PASS', 'WARN', 'BLOCK', 'Abgebrochen', 'Unterbrochen'].includes(run.status);
  return {
    schemaVersion: 1,
    programVersion: validProgram ? run.program : null,
    status: knownStatus ? run.status : null,
    durationMs: Number.isFinite(run.ms) && run.ms >= 0 ? Math.round(run.ms) : null,
    maxHeartbeatDelayMs: run.heartbeatMaxMs !== null && Number.isFinite(run.heartbeatMaxMs)
      ? Math.round(run.heartbeatMaxMs) : null,
    measurement: 'Zeitmessung der Anwendung im Browser; keine Speichermessung',
  };
}
