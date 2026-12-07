import { readBuffer } from './io-metrics';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { fail, digest } from './contracts';
import { createCsvSpill, type CsvSpill, type ScratchFolder } from './csv-spill';
import { describeDelivery, exportContracts } from './export-contract';
import { identity, parseCSV, rowKey, columnsFor, resemblesUtf8, limitMessage, csvLimit, streamInputLimit, adapters, type Parsed, type Progress, type Row } from './ka/schema';
import { encodePartition, type Segment } from './ka/ledger';
const blockBytes=2*1024*1024;
export async function* fileChunks(file:Blob,signal?:AbortSignal,onRead?:(ms:number,bytes:number)=>void){for(let offset=0;offset<file.size;offset+=blockBytes){signal?.throwIfAborted();const part=new File([file.slice(offset,offset+blockBytes)],file instanceof File?file.name:'CSV-Abschnitt'),started=performance.now(),buffer=await readBuffer(part);onRead?.(performance.now()-started,buffer.byteLength);yield new Uint8Array(buffer);}}
export async function hashFile(file:Blob,progress:Progress=()=>{},signal?:AbortSignal){const hash=sha256.create();let n=0;for await(const chunk of fileChunks(file,signal)){hash.update(chunk);n+=chunk.length;progress('Original prüfen',n,file.size);}return bytesToHex(hash.digest());}
// CSV record boundaries only; the same strict field parser performs validation.
async function* records(file:Blob,encoding:string,onRead?:(ms:number,bytes:number)=>void){const decoder=new TextDecoder(encoding,{fatal:true});let pending='',offset=0,start=0,quoted=false;
 const scan=function*(end=false){for(;offset<pending.length;offset++){const c=pending[offset];if(c==='"'){if(quoted){if(offset+1===pending.length&&!end)break;if(pending[offset+1]==='"'){offset++;continue;}}quoted=!quoted;}
  if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&offset+1===pending.length&&!end)break;if(c==='\r'&&pending[offset+1]==='\n')offset++;yield pending.slice(start,offset+1);start=offset+1;}}
  if(start){pending=pending.slice(start);offset-=start;start=0;}if(pending.length>32*1024*1024)fail(limitMessage('Logischen CSV-Datensatz lesen',pending.length,32*1024*1024,'UTF-16-Codeeinheiten'));};
 for await(const chunk of fileChunks(file,undefined,onRead)){pending+=decoder.decode(chunk,{stream:true});yield*scan();}pending+=decoder.decode();yield*scan(true);if(pending)yield pending;
}
type Stager = (payload: string, segment: Segment) => Promise<void>;
type ReaderMetric = (ms: number, bytes: number) => void;

export async function parseFile(file: File, onSegment: Stager, progress: Progress = () => {},
    onRead?: ReaderMetric, scratch?: ScratchFolder) {
  const kind = identity(file.name)?.kind;
  const geoColumns = kind === 'LW_007' ? columnsFor(kind).map(column => /^(CRM|MAKO|LIEFERSTELLE)_(PLZ|ORT)$/.test(column)) : undefined;
  const spill = scratch && Boolean(kind) ? await createCsvSpill(scratch, {
    uniqueOnly: kind === 'REF_001',
    core: geoColumns && (row => JSON.stringify(row.map((value, i) => geoColumns[i] ? null : value))),
  }) : undefined;
  try {
    return await parseIntoSegments(file, onSegment, progress, onRead, spill);
  } finally {
    await spill?.close();
  }
}

async function parseIntoSegments(file: File, onSegment: Stager, progress: Progress, onRead?: ReaderMetric, spill?: CsvSpill) {
  let readMs = 0, parseMs = 0, totalRead = 0;
  const measuredRead = (ms: number, bytes: number) => {
    readMs += ms;
    totalRead += bytes;
    onRead?.(ms, bytes);
    if (totalRead > file.size) progress('CSV lesen',totalRead-file.size,file.size);
  };
  if (!file.size) fail('Die CSV ist leer.');
  const fileKind=identity(file.name)?.kind ?? null;
  const limit = spill ? streamInputLimit(fileKind) : csvLimit(fileKind);
  if(file.size>limit)fail(limitMessage('CSV zum Einlesen prüfen',file.size,limit,'Byte'));
  const original = sha256.create(), utf8 = new TextDecoder('utf-8', { fatal: true });
  let utfValid = true, done = 0, bom = false, looksUtf8 = false;
  for await (const chunk of fileChunks(file, undefined, measuredRead)) {
    if (!done) bom = chunk[0] === 239 && chunk[1] === 187 && chunk[2] === 191;
    original.update(chunk);
    looksUtf8 ||= resemblesUtf8(chunk);
    if (utfValid) try { utf8.decode(chunk, { stream: true }); } catch { utfValid = false; }
    done += chunk.length;
    progress('Original prüfen', done, file.size);
  }
  if (utfValid) try { utf8.decode(); } catch { utfValid = false; }
  if ((bom || looksUtf8) && !utfValid) fail('Die UTF-8-Datei enthält beschädigte Zeichen.');
  const encoding = utfValid ? 'utf-8' : 'windows-1252';
  const seen = new Map<string, string>(), seenGeo = new Set<string>();
  const encoder = new TextEncoder();
  let header = '', body = '', readRows = 0, duplicates = 0;
  let contentRole:string|undefined;
  let example: Parsed['partition'] | undefined, skippedLines = 0, bodyLines = 0;

  const referenceValidator = identity(file.name)?.kind === 'REF_001' ? await import('./lw/status-library') : undefined;
  const verifyReference = referenceValidator?.trackReferenceRelations();
  const sink = segmentSink(file.name, onSegment, progress);
  async function flush() {
    const parseStarted = performance.now();
    const parsed = await parseCSV(file.name, encoder.encode(header + body).buffer, undefined, skippedLines);
    skippedLines += bodyLines;
    bodyLines = 0;
    body = '';
    if(parsed.partition.kind==='KA_001'&&parsed.readRows){const content=parsed.partition.source!.content;if(contentRole&&contentRole!==content)fail('BASE und DELTA sind in derselben Datei gemischt. Original bleibt erhalten.');contentRole=content;if(file.size>64*1024*1024&&content!=='BASE')fail(limitMessage('KA_001 ohne bestätigten BASE-Inhalt prüfen',file.size,64*1024*1024,'Byte'));}
    example = { ...parsed.partition, rows: [] };
    readRows += parsed.readRows;
    progress('CSV-Zeilen gezählt', readRows, 0);
    if ((!spill||parsed.partition.kind.startsWith('KA_')) && readRows > adapters[parsed.partition.kind].maxRows) {
      fail(limitMessage('Logische CSV-Datensätze lesen',readRows,adapters[parsed.partition.kind].maxRows,'Datensätze'));
    }
    duplicates += parsed.duplicates;
    parseMs += performance.now() - parseStarted;
    const { kind, rows } = parsed.partition;
    if (referenceValidator && verifyReference) referenceValidator.statusDefinitions(rows).forEach(verifyReference);
    if (spill) {
      for (const row of rows) await spill.add(rowKey(kind, row), row);
      return;
    }
    const unique: Row[] = [];
    const cols = columnsFor(kind), geo = kind === 'LW_007';
    for (const row of rows) {
      const key = rowKey(kind, row);
      const core = geo ? row.map((value, i) => /^(CRM|MAKO|LIEFERSTELLE)_(PLZ|ORT)$/.test(cols[i]) ? null : value) : row;
      const signature = bytesToHex(sha256(encoder.encode(JSON.stringify(core))));
      const old = seen.get(key);
      if (old && kind === 'REF_001') fail('Die Systemreferenz enthält dieselbe ProzessStatus_ID in mehreren CSV-Abschnitten. Original bleibt erhalten.');
      if (old && old !== signature) fail('Widersprüchliche Kernattribute derselben Identität in verschiedenen CSV-Abschnitten. Original bleibt erhalten.');
      if (!geo && old) { duplicates++; continue; }
      if (geo) {
        const whole = key + '/' + bytesToHex(sha256(encoder.encode(JSON.stringify(row))));
        if (seenGeo.has(whole)) { duplicates++; continue; }
        seenGeo.add(whole);
      }
      seen.set(key, signature);
      unique.push(row);
    }
    await sink.stage(example, unique);
  }

  for await (const record of records(file, encoding, measuredRead)) {
    if (!header) {
      header = record.endsWith('\n') || record.endsWith('\r') ? record : record + '\n';
      continue;
    }
    body += record;
    bodyLines += record.match(/\r\n|\r|\n/g)?.length ?? 0;
    if (body.length >= blockBytes) await flush();
  }
  if (header && (body || !example)) await flush();
  if (!example) return fail('CSV-Kopfzeile fehlt.');
  if (fileKind === 'KA_001' && file.size > 64*1024*1024 && contentRole !== 'BASE') fail('Eine große KA_001-Datei benötigt bestätigte BASE-Datenzeilen.');
  if (spill) {
    duplicates += await drainRows(spill, example, sink);
  }
  const normalized = sink.finish(example);
  const { rows: storedRows, source: ranges, segments, payload, waitMs, compressionMs } = normalized;
  progress('CSV-Zeilen vollständig bestätigt', storedRows, storedRows);
  const parsed: Parsed = {
    knowledgePolicy: 'IMPORT_TIME', encoding: utfValid ? bom ? 'UTF-8 mit BOM' : 'UTF-8' : 'Windows-1252',
    hash: bytesToHex(original.digest()), bytes: file.size, originalModified: file.lastModified,
    readRows, duplicates, storedRows, segments, partition: { ...example, source: ranges },
  };
  return { metrics: { readMs, waitMs, parseMs, compressionMs }, parsed, payload };
}

export function segmentSink(originalName: string|null, onSegment: Stager, progress: Progress = () => {}) {
  const segments: Segment[] = [];
  let rows = 0, waitMs = 0, compressionMs = 0;
  return {
    async stage(template: Parsed['partition'], data: Row[]) {
      if (segments.length >= 8192) fail(limitMessage('Neue Partition speichern',segments.length+1,8192,'Partitionen'));
      const { kind, execution } = template;
      const source = describeDelivery(exportContracts[kind], execution, data, originalName);
      if (template.source?.structure) source.structure = template.source.structure;
      if(template.source?.groupAssignment){source.groupAssignment=template.source.groupAssignment;source.role='BASE';source.filenameRole=null;source.baseAsOf=execution;source.content=data.length?'BASE':'EMPTY';}
      const start = performance.now();
      const payload = await encodePartition({ kind, execution, rows: data, source });
      const segment = { payloadHash: await digest(payload), storedBytes: new TextEncoder().encode(payload).length, rows: data.length, source };
      compressionMs += performance.now() - start;
      const before = performance.now();
      await onSegment(payload, segment);
      waitMs += performance.now() - before;
      segments.push(segment);
      rows += data.length;
      progress('CSV-Abschnitte bestätigt', segments.length, 0);
    },
    finish(template: Parsed['partition']) {
      const source = structuredClone(segments[0].source!);
      for (const role of Object.keys(source.dates)) {
        const total = source.dates[role];
        for (const segment of segments.slice(1)) {
          const range = segment.source!.dates[role];
          if (range.first && (!total.first || range.first < total.first)) total.first = range.first;
          if (range.last && (!total.last || range.last > total.last)) total.last = range.last;
          total.values += range.values;
          total.missing += range.missing;
          total.invalid += range.invalid;
          total.future += range.future;
        }
      }
      if (rows) source.content = segments.find(segment => segment.rows)!.source!.content;
      const payload = JSON.stringify({ format: 'ka-segments-1', kind: template.kind, execution: template.execution,
        rows, source, segments });
      return { payload, rows, source, segments, waitMs, compressionMs };
    },
  };
}

export async function drainRows(spill: CsvSpill, template: Parsed['partition'], sink: ReturnType<typeof segmentSink>) {
  const encoder = new TextEncoder();
  let duplicates = 0, rows: Row[] = [], bytes = 0;
  for await (const item of spill.rows()) {
    duplicates += item.duplicates;
    const size = encoder.encode(JSON.stringify(item.row)).byteLength + 1;
    if (rows.length && bytes + size > blockBytes) {
      await sink.stage(template, rows);
      rows = [];
      bytes = 0;
    }
    rows.push(item.row);
    bytes += size;
  }
  await sink.stage(template, rows);
  return duplicates;
}
