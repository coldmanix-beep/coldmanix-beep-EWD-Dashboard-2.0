import { activeTrace, metricPattern, supportTiming, type RunMetric } from '../io-metrics';
import type { FileWriter } from '../contracts';
import { runPattern, type WeekRun } from './weekly';
import { seal, unseal } from './ledger';
import { download, element, options } from '../ui';
import { number, time, bytes } from '../locale';
import { adminTable as table, type AdminCell } from './admin-table';

let history: RunMetric[] = [];
const MAX_CHECKPOINT_PHASES = 60;
const checkpointLimit = 192 * 1024;

async function writeMetric(folder: FileWriter, name: string, value: RunMetric, limit?: number) {
  const text = await seal(value);
  if (limit && new TextEncoder().encode(text).length > limit) throw Error('Diagnosebeleg ist zu groß.');
  await folder.create(name, text);
  if (await folder.read(name, limit) !== text) throw Error('Die Laufmessung konnte nicht bestätigt werden.');
}
export async function persistMetric(folder: FileWriter, value: RunMetric, end: boolean) {
  await writeMetric(folder, 'ka-performance-' + value.id + (end ? '-end' : '-start') + '.json', value);
  if (end) history = [value, ...history.filter(row => row.id !== value.id)];
}
export async function persistCheckpoint(folder: FileWriter, value: RunMetric, index: number) {
  const name = 'ka-performance-' + value.id + '-checkpoint-' + String(index).padStart(6,'0') + '.json';
  await writeMetric(folder, name, {...value, phases:value.phases.slice(-MAX_CHECKPOINT_PHASES),
    checkpoint:{index,at:new Date().toISOString()}}, checkpointLimit);
  return name;
}
/** An unfinished write cannot displace an earlier verified diagnostic checkpoint. */
export async function readMetrics(folder: FileWriter) {
  const names = await folder.names(), found = new Map<string, RunMetric>();
  const metrics = names.filter(n => metricPattern.test(n)).sort().reverse();
  const ordered = [...metrics.filter(n=>n.endsWith('-end.json')),
    ...metrics.filter(n=>n.includes('-checkpoint-')), ...metrics.filter(n=>n.endsWith('-start.json'))];
  for (const name of ordered) {
    const [,id,suffix] = /^ka-performance-([a-f0-9]{32})-(.+)\.json$/.exec(name)!;
    if (found.has(id)) continue;
    const checkpoint = suffix.startsWith('checkpoint-');
    try {
      const text = await folder.read(name, checkpoint ? checkpointLimit : undefined);
      if (!text) continue;
      const v = await unseal(text) as RunMetric;
      if (v.version !== 1 || v.id !== id || !Array.isArray(v.phases) || v.phases.length > 50000 ||
          !Number.isFinite(v.ms) || (suffix === 'end') !== Boolean(v.ended) ||
          checkpoint && v.checkpoint?.index !== Number(suffix.slice(11))) throw Error('Ein Laufmessbeleg ist ungültig.');
      if (v.ended) { found.set(id,v); continue; }
      const phases = v.phases.map(p => p.state === 'läuft' ? {...p,state:'unterbrochen' as const} : p);
      found.set(id, {...v, phases, status:'Unterbrochen',
        note:(checkpoint ? 'Letzter geprüfter Diagnose-Zwischenbeleg. ' : 'Nur Startbeleg vorhanden. ') +
          'Kein Abschluss belegt. Vor Wiederanlauf letzte Freigabe und Importbelege prüfen.'});
    } catch (error) {
      if (!checkpoint) throw error;
    }
  }
  for (const name of names.filter(n => runPattern.test(n))) {
    const text = await folder.read(name);
    if (!text) continue;
    const old = await unseal(text) as WeekRun;
    if (old.performanceId && found.has(old.performanceId)) continue;
    if (old.version !== 1 || !Array.isArray(old.steps) || !Number.isFinite(old.ms)) throw Error('Alter Laufbeleg ungültig.');
    const id = 'legacy-' + name;
    found.set(id,{version:1,id,at:old.at,ended:null,status:old.status,ms:old.ms,files:old.batch?.info.files.length??null,
      processed:old.batch?.results.filter(r=>!['Offen','Läuft','Abgebrochen','Nicht verarbeitet'].includes(r.state)).length??null,
      currentFile:'',note:'Historischer Lauf. Zeitzuteilung und Abschlusszeit bleiben unbekannt.',heartbeatMaxMs:null,
      phases:old.steps.map(p=>({phase:p.phase,ms:p.ms,readBytes:p.read,writtenBytes:p.written,rows:null,state:'beendet'}))});
  }
  history = [...found.values()].sort((a,b) => b.at.localeCompare(a.at));
  return history;
}
const amount = (value: number | null | undefined, format = number) => ({value:value??null,text:format(value)});
const timestamp = (value: string | null | undefined) => ({value:value??null,text:time(value)});
const durationColumn = (label: string) => ({label,kind:'number' as const});
const phaseColumns = ['Phase','Datei · privat','Status',{label:'Start',kind:'date' as const},{label:'Ende',kind:'date' as const},
  {label:'Letzte Bestätigung',kind:'date' as const},durationColumn('Dauer ms'),durationColumn('I/O-Wartezeit ms'),
  durationColumn('Längster Zugriff ms'),durationColumn('Dateizugriffe'),durationColumn('Dateien gelesen'),
  durationColumn('Dateien geschrieben'),durationColumn('Byte gelesen'),durationColumn('Byte geschrieben'),
  durationColumn('Gelesene Zeilen'),durationColumn('Übernommene Zeilen'),durationColumn('Ungültige Zeilen'),
  durationColumn('Dublettenzeilen'),durationColumn('Worker-Verarbeitung ms'),'Fortschritt'];
function outcomes(r: RunMetric) {
  const v = r.fileOutcomes;
  return v ? number(v.stored)+' übernommen · '+number(v.duplicate)+' Dubletten · '+number(v.conflict)+
    ' Konflikte · '+number(v.error)+' Fehler · '+number(v.open)+' offen' : 'Keine Daten';
}
const views = new WeakMap<HTMLElement, ReturnType<typeof mount>>();
export function renderMetrics(target: HTMLElement) {
  let view = views.get(target);
  if (!view) { view = mount(target); views.set(target,view); }
  view();
}
function mount(target: HTMLElement) {
  target.replaceChildren(element('h2','Importläufe · dauerhaft gespeicherte Messungen'),
    element('p','I/O-Wartezeit misst erwartete Browser-Dateizugriffe. Workerzeit misst verstrichene Verarbeitung. Überlappende Summenzeiten können die Laufzeit überschreiten.'));
  const controls = element('div','','ka-filter-row'), summary=element('div'), active=element('p'), comparison=element('div');
  const selectors = [element('select'),element('select')];
  for (const [i,select] of selectors.entries()) {
    select.id = 'performance-run-'+i;
    const label = element('label', i ? 'Vergleichslauf' : 'Importlauf');
    label.append(select); controls.append(label);
  }
  const exportPanel = element('details'), preview = element('pre'), include = element('input'),
    save = element('button','Bereinigten Zeitbericht speichern'), reloadPreview = element('button','Vorschau aktualisieren');
  exportPanel.append(element('summary','Bereinigter Zeitbericht · Vorschau'));
  include.type = 'checkbox';
  const volumeLabel = element('label','Volumen- und Zählwerte aufnehmen');
  volumeLabel.prepend(include);
  exportPanel.append(volumeLabel, reloadPreview, preview, save);
  target.append(active, controls, summary, exportPanel);
  const slots = selectors.map(() => {
    const box = element('section','','card'), title = element('h3'), container = element('div'), filter = element('select');
    options(filter,[['all','Alle'],['open','Nicht beendet'],['done','Beendet'],['errors','Unterbrochen / Fehler']]);
    filter.value = 'all';
    const label = element('label','Phasenstatus'); label.append(filter);
    box.append(title,label,container); target.append(box);
    return {box,title,container,filter};
  });
  target.append(comparison);
  let latest: RunMetric | undefined, choices = '';
  const selectionTouched = [false,false];
  const exportText = () => latest ? JSON.stringify(supportTiming(latest,include.checked),null,2) : '';
  const refreshPreview = () => { if (exportPanel.open) preview.textContent = exportText(); };
  reloadPreview.onclick = refreshPreview;
  exportPanel.ontoggle = refreshPreview;
  include.onchange = refreshPreview;
  save.onclick = () => { if (latest && preview.textContent) download('EWD-Zeitbericht.json',preview.textContent); };
  function draw() {
    // Running state is read in place. The slow diagnostic export is built only upon request.
    const trace = activeTrace, live = trace?.value;
    if (trace && live) {
      live.ms = performance.now()-trace.started;
      trace.current.ms = performance.now()-trace.phaseStarted;
    }
    const runs = live ? [live,...history.filter(r=>r.id!==live.id)] : history;
    const nextChoices = runs.map(r=>r.id+r.status).join(',');
    if (nextChoices !== choices) {
      selectors.forEach((select,i) => options(select,[['','Bitte wählen'],...runs.map(r=>[r.id,time(r.at)+' · '+r.status+' · '+r.id.slice(0,8)] as [string,string])],selectionTouched[i] ? select.value : runs[i]?.id??''));
      choices = nextChoices;
    }
    const selected = selectors.map(s=>runs.find(r=>r.id===s.value));
    const changedRun = latest?.id !== selected[0]?.id;
    latest = selected[0];
    if (changedRun) refreshPreview();
    active.textContent = trace ? 'Aktive Phase · '+trace.current.phase+' · '+number(trace.current.ms/1000)+' s · Letzte Bestätigung '+time(trace.current.lastConfirmed) : '';
    table(summary,['Lauf','Status',{label:'Start',kind:'date'},{label:'Ende',kind:'date'},durationColumn('Dauer (s)'),'Dateiergebnisse','Hinweis'],
      selected.flatMap(r=>r?[[r.id.slice(0,8),r.status,timestamp(r.at),timestamp(r.ended),amount(r.ms/1000),outcomes(r),r.note]]:[]),'Noch keine Importmessungen.');
    exportPanel.hidden = !latest;
    slots.forEach(({box,title,container,filter},i)=>{
      const r = selected[i]; box.hidden = !r; if (!r) return;
      title.textContent = 'Phasen '+r.id.slice(0,8)+(r.checkpoint?' · Letzter Zwischenbeleg '+time(r.checkpoint.at):'');
      const phases = r.phases.filter(p=>filter.value==='all' || filter.value==='open'&&p.state!=='beendet' ||
        filter.value==='done'&&p.state==='beendet' || filter.value==='errors'&&(p.state==='unterbrochen'||p.state==='fehlgeschlagen'));
      if (r === live && phases.at(-1)?.state === 'läuft') phases.unshift(phases.pop()!);
      table(container,phaseColumns,phases.map(p=>[p.phase,p.file??null,p.state,timestamp(p.started),timestamp(p.ended),
        timestamp(p.lastConfirmed),amount(p.ms),amount(p.ioMs),amount(p.maxIoMs),amount(p.operations),
        amount(p.readFiles),amount(p.writtenFiles),amount(p.readBytes,bytes),amount(p.writtenBytes,bytes),
        amount(p.rows),amount(p.acceptedRows),amount(p.rejectedRows),amount(p.duplicateRows),amount(p.workerMs),
        p.progress ? number(p.progress.done)+(p.progress.total===null?'':' / '+number(p.progress.total))+' '+p.progress.unit : null]),
      'Keine entsprechende Phase bekannt.');
    });
    const [a,b] = selected;
    comparison.hidden = !a || !b;
    if (a && b) {
      const totals = new Map<string,[number|null,number|null]>();
      for (const [i,run] of [a,b].entries()) for (const p of run.phases) {
        const times = totals.get(p.phase) ?? [null,null];
        times[i] = (times[i]??0)+p.ms;
        totals.set(p.phase,times);
      }
      const rows: AdminCell[][] = [...totals].map(([label,[x,y]])=>[label,amount(x),amount(y),amount(x===null||y===null?null:y-x)]);
      table(comparison,['Phase',durationColumn('Lauf A ms'),durationColumn('Lauf B ms'),durationColumn('Differenz B − A ms')],rows,'Keine Vergleichsdaten.');
    }
  }
  for (const {filter} of slots) filter.onchange = draw;
  selectors.forEach((select,i)=>select.onchange=()=>{selectionTouched[i]=true;draw();refreshPreview();});
  return draw;
}
