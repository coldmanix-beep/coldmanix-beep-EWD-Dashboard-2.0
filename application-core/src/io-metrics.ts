// Application-level awaited I/O, not network transfer or CPU profiling.
import { newId } from './contracts';
export type ProgressUnit = 'Byte' | 'Datensätze' | 'Dateien' | 'Lieferungen' | 'Partitionen' | 'Zuordnungen' | 'Muster' | 'Sortierläufe' | 'Ergebnisblöcke';
export type PhaseMetric = { phase: string; file?:string; started?:string; ended?:string; progress?:{done:number;total:number|null;unit:ProgressUnit}; lastConfirmed?:string; ms: number; ioMs?: number; maxIoMs?: number; operations?: number; readBytes?: number; writtenBytes?: number; readFiles?: number; writtenFiles?: number; rows: number | null; acceptedRows?:number|null; rejectedRows?:number|null; duplicateRows?:number|null; state: 'läuft' | 'beendet' | 'unterbrochen' | 'fehlgeschlagen'; workerMs?: number };
export type RunMetric = { version: 1; program?: string; id: string; at: string; ended: string | null; status: 'läuft' | 'PASS' | 'WARN' | 'BLOCK' | 'Abgebrochen' | 'Unterbrochen'; ms: number; phases: PhaseMetric[]; files: number|null; processed: number|null; currentFile: string; note: string; heartbeatMaxMs: number | null; displayCost?:{ms:number;samples:number}; fileOutcomes?:{stored:number;duplicate:number;conflict:number;error:number;open:number}; checkpoint?:{at:string;index:number}; invoiceWindow?:{configuredLeafBytes:number;observedMaxKeys:number;observedLeaves:number} };
export const metricPattern = /^ka-performance-[a-f0-9]{32}-(?:start|end|checkpoint-\d{6})\.json$/;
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
  confirm() {
    this.lastProgress = performance.now();
    this.current.lastConfirmed = new Date().toISOString();
  }
  progress(done: number, total: number | undefined, unit: ProgressUnit) {
    if (!Number.isFinite(done) || done < 0) return;
    if (this.current.progress?.done !== done || this.current.progress.unit !== unit) this.confirm();
    this.current.progress = {done, total: total && total > 0 ? total : null, unit};
  }
  phase(name: string) { if (this.current?.phase === name && this.current?.file === this.value.currentFile) return; this.closePhase(); this.phaseStarted = performance.now(); this.value.phases.push({ phase: name, file:this.value.currentFile, started:new Date().toISOString(), ms: 0, ioMs: 0, maxIoMs: 0, operations: 0, readBytes: 0, writtenBytes: 0, readFiles: 0, writtenFiles: 0, rows: null, acceptedRows:null,rejectedRows:null,duplicateRows:null, state: 'läuft' }); this.lastProgress = performance.now(); }
  closePhase(interrupted = false) { if (this.current) { this.current.ms = performance.now() - this.phaseStarted; this.current.ended = new Date().toISOString(); if (this.current.state==='läuft') this.current.state = interrupted ? 'unterbrochen' : 'beendet'; } }
  record(target: PhaseMetric, name: string, ms: number, read: number, written: number, confirmed = true) { target.operations=(target.operations??0)+1; target.ioMs=(target.ioMs??0)+ms; target.maxIoMs = Math.max(target.maxIoMs??0, ms); target.readBytes=(target.readBytes??0)+read; target.writtenBytes=(target.writtenBytes??0)+written; if (read) { const set = this.reads.get(target) ?? new Set<string>(); set.add(name); this.reads.set(target,set); target.readFiles = set.size; } if (written) { const set=this.writes.get(target)??new Set<string>();set.add(name);this.writes.set(target,set);target.writtenFiles=set.size; } if (confirmed) { this.lastProgress=performance.now(); target.lastConfirmed=new Date().toISOString(); } }
  snapshot() { this.value.ms=performance.now()-this.started;if(this.current?.state==='läuft')this.current.ms=performance.now()-this.phaseStarted;return structuredClone(this.value); }
  end(status: RunMetric['status'], note: string) { this.closePhase(status==='BLOCK'||status==='Abgebrochen'); if(status==='BLOCK')this.current.state='fehlgeschlagen'; this.value.status=status;this.value.note=note;this.value.ended=new Date().toISOString();this.snapshot();if(activeTrace===this)activeTrace=undefined;return this.value; }
}
export async function ioMeasure<T>(operation: string, name: string, fn: () => Promise<T>, size?: (result: T) => { read?: number; written?: number }): Promise<T> {
  const trace=activeTrace;if(!trace)return fn();const phase=trace.current,start=performance.now();if(/\.csv$/i.test(name))trace.value.currentFile=name;trace.pending++;
  let result:T|undefined,done=false;
  try { result=await fn();done=true;return result; }
  finally { if(trace&&phase){trace.pending--;const bytes=done&&size?size(result as T):{};trace.record(phase,name,performance.now()-start,bytes.read??0,bytes.written??0,done);trace.value.note=operation+(done?'':' · Zugriff nicht bestätigt');} }
}
const locations=new WeakMap<File,string>();
export function tagFile(file:File,path:string){locations.set(file,path);return file;}
export const readBuffer = (file: File) => ioMeasure('Dateiinhalt lesen',locations.get(file)??file.name,()=>file.arrayBuffer(),buffer=>({read:buffer.byteLength}));

function phaseCode(label: string) {
  if (/Vertragsmuster.*Mustervergleich/.test(label)) return 'PATTERN_COMPARE';
  if (/Vertragsmuster|Vertragszuordnungen/.test(label)) return 'CONTRACT_MEMBERSHIPS';
  if (/Sortieren|Sortierläufe|Merge/.test(label)) return 'SORT_MERGE';
  if (/Ergebnisblöcke/.test(label)) return 'RESULT_BLOCKS';
  if (/Freigabe|Veröffentlichen/.test(label)) return 'PUBLICATION';
  if (/Archiv/.test(label)) return 'ARCHIVE';
  if (/rücklesen|rückgelesen|validieren/.test(label)) return 'VERIFY';
  if (/Speichern|gespeichert/.test(label)) return 'PERSIST';
  if (/prüfen|Vorbereitung/.test(label)) return 'CHECK';
  if (/Einlesen|einlesen|CSV lesen/.test(label)) return 'READ';
  if (/^KA_00[1356]|^LW_00[23567]|Analyse|auswerten|berechnen/.test(label)) return 'ANALYZE';
  return 'OTHER';
}
const progressUnits = ['Byte','Datensätze','Dateien','Lieferungen','Partitionen','Zuordnungen','Muster','Sortierläufe','Ergebnisblöcke'];
const measured = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
export function supportTiming(run: RunMetric, includeVolumes = false) {
  const validProgram = typeof run.program === 'string' && /^\d+\.\d+\.\d+$/.test(run.program);
  const knownStatus = ['läuft', 'PASS', 'WARN', 'BLOCK', 'Abgebrochen', 'Unterbrochen'].includes(run.status);
  const runStart = Date.parse(run.at);
  const relative = (at?: string) => at ? measured(Date.parse(at) - runStart) : null;
  return {
    schemaVersion: 2,
    programVersion: validProgram ? run.program : null,
    status: knownStatus ? run.status : null,
    failureClass: run.status === 'BLOCK' ? 'BLOCKED' : run.status === 'Abgebrochen' ? 'CANCELLED' :
      run.status === 'Unterbrochen' ? 'INTERRUPTED' : null,
    durationMs: measured(run.ms),
    maxHeartbeatDelayMs: measured(run.heartbeatMaxMs),
    displayElapsedMs: measured(run.displayCost?.ms),
    phases: run.phases.map(p => ({
      code: phaseCode(p.phase), startOffsetMs: relative(p.started), endOffsetMs: relative(p.ended),
      lastConfirmedOffsetMs: relative(p.lastConfirmed),
      status: ['läuft','beendet','unterbrochen','fehlgeschlagen'].includes(p.state) ? p.state : null,
      durationMs: measured(p.ms), ioElapsedMs: measured(p.ioMs),
      maxIoMs: measured(p.maxIoMs), workerElapsedMs: measured(p.workerMs),
      progressUnit: p.progress && progressUnits.includes(p.progress.unit) ? p.progress.unit : null,
      ...(includeVolumes ? {operations:measured(p.operations),readBytes:measured(p.readBytes),
        writtenBytes:measured(p.writtenBytes),done:measured(p.progress?.done),total:measured(p.progress?.total)} : {}),
    })),
    measurement: 'Zeitmessung der Anwendung im Browser; keine Speichermessung',
  };
}
