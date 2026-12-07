import { boundedCompression } from '../bounded-compression';
import type { BaseGroup } from './base-parts';
import { basePartIdentity, referenceTimestamp, sameReferenceVersion, checkedDelivery, describeDelivery, type Delivery } from '../export-contract';
import { digest, fail, hasKeys, isHash, isId, isRecord, json, newId, type FileWriter } from '../contracts';
import { adapters, columnsFor, isoDate, sourceTypes as types, type Kind, type Parsed, type Partition } from './schema';

export type Segment={payloadHash:string;storedBytes:number;rows:number;source?:Delivery};
export type Entry = {
  id: string; kind: Kind; execution: string; importedAt: string; reportPeriod: null;
  hash: string; payloadHash: string; bytes: number; storedBytes: number; rows: number; duplicates: number;
  previous: string | null; source?: Delivery; knowledgePolicy?:'IMPORT_TIME';totalStoredBytes?:number;segmentCount?:number;encoding?:Parsed['encoding'];originalModified?:number; baseGroup?: BaseGroup;
};
type Transaction = { schema: 'ewd-ka-registry-1' | 'ewd-ka-registry-2' | 'ewd-ka-registry-3'; sequence: number; entries: Entry[] };
export type Log = { id: string; time: string; phase: string; ms: number; read: number; written: number; rows: number; outcome: 'Info' | 'Warnung' | 'Fehler'; message: string };
export type Policy = { kind: Kind; weeks: number; granularity: 'source' | 'weekly' };
export const txPattern = /^ka-index-(\d{7})-[a-f0-9]{32}\.json$/;
export const txPreparedPattern = /^ka-index-(\d{7})-[a-f0-9]{32}\.prepared\.json$/;
const preparedName = (name: string) => name.replace(/\.json$/, '.prepared.json');
const logPattern = /^ka-log-[a-f0-9]{32}\.json$/;
const settingsPattern = /^ka-policy-(\d{7})-[a-f0-9]{32}\.json$/;
const payloadName = (hash: string) => 'ka-part-' + hash + '.json';
const bytes = (text: string) => new TextEncoder().encode(text).byteLength;
const counter = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export async function seal(value: unknown) {
  const payload = json(value);
  return json({ payload, sha256: await digest(payload) });
}
export async function unseal(text: string): Promise<unknown> {
  const wrapper: unknown = JSON.parse(text);
  if (!isRecord(wrapper) || !hasKeys(wrapper, ['payload', 'sha256']) || typeof wrapper.payload !== 'string' ||
      !isHash(wrapper.sha256) || await digest(wrapper.payload) !== wrapper.sha256) return fail('Eine gespeicherte Prüfsumme stimmt nicht.');
  return JSON.parse(wrapper.payload);
}

export class PartitionCapacityError extends Error {}
const partitionLimit = 192 * 1024 * 1024;

export async function encodePartition(partition: Partition) {
  const normalized = new TextEncoder().encode(json(partition));
  if (normalized.length > partitionLimit) throw new PartitionCapacityError('Die normalisierte Partition ist zu groß und könnte nicht wiederhergestellt werden. Die Quelle bleibt erhalten. Verwenden Sie den abschnittsweisen normalen Ordnerimport. Es wurde keine Teilmenge aktiviert.');
  const compressed = await boundedCompression(normalized, 'compress', partitionLimit);
  let binary = '';
  for (let i = 0; i < compressed.length; i += 32768) binary += String.fromCharCode(...compressed.subarray(i, i + 32768));
  return json({ format: 'ka-columns-gzip-1', data: btoa(binary) });
}
export async function decodePartition(text: string, entry: Entry): Promise<Partition> {
  if (bytes(text) !== entry.storedBytes || await digest(text) !== entry.payloadHash) fail('Eine historische Partition ist verändert oder unvollständig.');
  const value: unknown = JSON.parse(text);
  if (!isRecord(value) || !hasKeys(value, ['format', 'data']) || value.format !== 'ka-columns-gzip-1' || typeof value.data !== 'string') {
    return fail('Das gespeicherte Partitionsformat wird nicht unterstützt.');
  }
  const raw = Uint8Array.from(atob(value.data), char => char.charCodeAt(0));
  const decoded: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedCompression(raw, 'decompress', partitionLimit)));
  if (!isRecord(decoded) || !hasKeys(decoded, ['kind', 'execution', 'rows', ...(Object.hasOwn(decoded, 'source') ? ['source'] : [])]) || decoded.kind !== entry.kind ||
      decoded.execution !== entry.execution || !Array.isArray(decoded.rows) || decoded.rows.length !== entry.rows ||
      !decoded.rows.every(row => Array.isArray(row) && (row.length === adapters[entry.kind].columns.length||row.length===columnsFor(entry.kind).length) &&
        row.every(value => value === null || typeof value === 'string'))) return fail('Die historische Partition hat ein ungültiges Schema.');
  if (Object.hasOwn(decoded, 'source')) {
    const source = checkedDelivery(decoded.source, adapters[entry.kind], entry.execution);
    const expected=describeDelivery(adapters[entry.kind], entry.execution, decoded.rows as Partition['rows'], source.originalName);if(source.groupAssignment){expected.groupAssignment=source.groupAssignment;expected.role='BASE';expected.baseAsOf=entry.execution;expected.content=(decoded.rows as unknown[]).length?'BASE':'EMPTY';}
    if (json({...source,structure:undefined}) !== json(expected) || entry.source && json(source) !== json(entry.source)) fail('Exportbeleg und normalisierte Daten widersprechen sich.');
  } else if (entry.source) fail('Die Partition hat ihren Exportbeleg verloren.');
  return {...decoded as Partition,...(entry.kind.startsWith('LW_')||entry.kind==='REF_001'?{...(entry.knowledgePolicy?{knowledgePolicy:entry.knowledgePolicy}:{}),knownAt:entry.importedAt,provenanceHash:entry.hash,provenanceId:entry.id}:{})};
}

const logical = (entry: Pick<Entry, 'kind' | 'execution'>) => entry.kind + '/' + entry.execution;
const contextHash = (entry: Entry) => logical(entry) + '/' +
  (entry.kind === 'REF_001' ? (referenceTimestamp(entry.source?.originalName) ?? '') + '/' : '') + entry.hash;
function checkEntries(incoming: unknown[], earlier: Entry[]): Entry[] {
  const ids = new Set(earlier.map(entry => entry.id));
  const hashes = new Set(earlier.map(contextHash));
  const active = new Map(earlier.map(entry => [logical(entry), entry.id]));
  for (const record of incoming) {
    if (!isRecord(record) || !hasKeys(record, ['id', 'kind', 'execution', 'importedAt', 'reportPeriod', 'hash', 'payloadHash',
      'bytes', 'storedBytes', 'rows', 'duplicates', 'previous', ...(Object.hasOwn(record,'knowledgePolicy')?['knowledgePolicy']:[]),...(Object.hasOwn(record,'baseGroup')?['baseGroup']:[]),...(Object.hasOwn(record,'encoding')?['encoding']:[]),...(Object.hasOwn(record,'originalModified')?['originalModified']:[]),...(Object.hasOwn(record,'totalStoredBytes')?['totalStoredBytes']:[]),...(Object.hasOwn(record,'segmentCount')?['segmentCount']:[]),...(Object.hasOwn(record, 'source') ? ['source'] : [])]) || !isId(record.id) || ids.has(record.id) ||
      !types.includes(record.kind as Kind) || typeof record.execution !== 'string' || !isoDate(record.execution) ||
      typeof record.importedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(record.importedAt) ||
      record.reportPeriod !== null || !isHash(record.hash) || !isHash(record.payloadHash) ||
      Object.hasOwn(record,'knowledgePolicy')&&record.knowledgePolicy!=='IMPORT_TIME'||Object.hasOwn(record,'encoding')&&!['UTF-8','UTF-8 mit BOM','Windows-1252'].includes(String(record.encoding))||Object.hasOwn(record,'originalModified')&&!Number.isSafeInteger(record.originalModified)||Object.hasOwn(record,'totalStoredBytes')&&(!counter(record.totalStoredBytes)||Number(record.totalStoredBytes)<Number(record.storedBytes))||Object.hasOwn(record,'segmentCount')&&(!counter(record.segmentCount)||Number(record.segmentCount)<1)||!counter(record.bytes) || !counter(record.storedBytes) || !counter(record.rows) || !counter(record.duplicates)) {
      fail('Das Importregister hat einen ungültigen Eintrag.');
    }
    if (Object.hasOwn(record, 'source')) checkedDelivery(record.source, adapters[record.kind as keyof typeof adapters], String(record.execution));
    if (Object.hasOwn(record, 'baseGroup') && (record.kind !== 'LW_003' || !isRecord(record.baseGroup) ||
        !hasKeys(record.baseGroup, ['parts']) || !Array.isArray(record.baseGroup.parts) ||
        record.baseGroup.parts.length < 2 || record.baseGroup.parts.length > 200 ||
        !record.baseGroup.parts.every(isHash))) fail('Ungültiger Beleg zur gemeinsamen BASE-Version.');
    const key = logical(record as Entry);
    const contextualHash = contextHash(record as Entry);
    if (hashes.has(contextualHash) || record.previous !== (active.get(key) ?? null)) fail('Das Importregister enthält einen Konflikt in der Versionsfolge.');
    ids.add(record.id);
    hashes.add(contextualHash);
    active.set(key, record.id);
  }
  return incoming as Entry[];
}
function decodeTransaction(value: unknown, sequence: number, previous: Entry[]): Transaction {
  if (!isRecord(value) || !hasKeys(value, ['schema', 'sequence', 'entries']) ||
      !['ewd-ka-registry-1', 'ewd-ka-registry-2', 'ewd-ka-registry-3'].includes(String(value.schema)) || value.sequence !== sequence || !Array.isArray(value.entries)) {
    return fail('Die Notiz zum gespeicherten Import konnte nicht geöffnet werden.');
  }
  return { schema: value.schema as Transaction['schema'], sequence, entries: checkEntries(value.entries, previous) };
}

export class KaLedger {
  entries: Entry[] = [];
  rejected = 0;
  io = { read: 0, written: 0 };
  private sequence = 0;
  private known: string[] = [];
  private objects = new Set<string>();
  private readonly pending = new Map<string,{ text: string; entries: Entry[] }>();
  constructor(private folder: FileWriter) {}

  async open() {
    this.entries = [];
    this.rejected = 0;
    this.sequence = 0;
    this.pending.clear();
    this.objects = new Set(await this.folder.names());
    this.known = [...this.objects].filter(name => txPattern.test(name)).sort();
    const counts = new Map<number, number>();
    for (const name of this.known) {
      const number = Number(txPattern.exec(name)![1]);
      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
    for (const name of this.known) {
      const number = Number(txPattern.exec(name)![1]);
      if (number > this.sequence + 1) this.rejected++;
      this.sequence = number;
      if (counts.get(number)! !== 1) { this.rejected++; continue; }
      try {
        const marker = await this.read(name);
        const recovered = marker === '' && this.objects.has(preparedName(name));
        const text = recovered ? await this.read(preparedName(name)) : marker;
        const tx = decodeTransaction(await unseal(text), number, this.entries);
        if (tx.entries.some(entry => !this.objects.has(payloadName(entry.payloadHash)))) fail('Mindestens eine Partition fehlt.');
        if (recovered) this.pending.set(name,{text,entries:tx.entries});
        this.entries.push(...tx.entries);
      } catch { this.rejected++; }
    }
    return this;
  }

  active() {
    return [...new Map(this.entries.map(entry => [entry.baseGroup ? logical(entry) + '/base-group' : entry.kind === 'REF_001' ? logical(entry) + '/' + (referenceTimestamp(entry.source?.originalName) ?? '') : entry.kind.startsWith('LW_')&&entry.kind!=='LW_002'&&entry.source?.structure?entry.id:logical(entry), entry])).values()]
      .sort((a, b) => a.execution.localeCompare(b.execution) || a.kind.localeCompare(b.kind));
  }

  async stage(payload: string, segment: Segment) {
    if (await digest(payload) !== segment.payloadHash || bytes(payload) !== segment.storedBytes) fail('Abschnittsprüfsumme ungültig.');
    await this.storePart(segment.payloadHash,payload);
  }

  private async storePart(hash: string, text: string) {
    const name = payloadName(hash);
    if (this.objects.has(name)) {
      const existing = await this.read(name);
      if (existing === text) return;
      if (existing !== '' || !this.folder.completeEmpty || await digest(text) !== hash) fail('Eine vorhandene Partition stimmt nicht mit der geprüften Fassung überein.');
      await this.folder.completeEmpty(name,text);
      this.io.written += bytes(text);
    } else {
      try { await this.write(name,text); }
      catch (error) {
        const names = await this.folder.names().catch((): string[] => []);
        if (names.includes(name)) this.objects.add(name);
        throw error;
      }
      this.objects.add(name);
    }
    if (await this.read(name) !== text) fail('Die neue Partition konnte beim Wiederlesen nicht bestätigt werden.');
  }
  async import(parsed: Parsed, correction: boolean, prepared?: string) {
    const { kind, execution, rows } = parsed.partition;
    const multipart = basePartIdentity(parsed.partition.source?.originalName ?? '');
    if (multipart && (!parsed.baseGroup || multipart.total !== parsed.baseGroup.parts.length ||
        parsed.hash !== await digest(json(['lw003-base-group-1', execution, parsed.baseGroup.parts])))) {
      fail('Ein BASE-Teil darf nur als geprüfte vollständige Gruppe aktiviert werden.');
    }
    if (!parsed.segments&&parsed.partition.source && json({...checkedDelivery(parsed.partition.source, adapters[kind], execution),structure:undefined}) !== json(describeDelivery(adapters[kind], execution, rows, parsed.partition.source.originalName))) fail('Exportvertrag und gelieferte Daten widersprechen sich.');
    const versions = this.entries.filter(entry => entry.kind === kind && entry.execution === execution);
    if (versions.some(entry => entry.hash === parsed.hash && (kind !== 'REF_001' || sameReferenceVersion(entry.source?.originalName, parsed.partition.source?.originalName)))) return { state: 'duplicate' as const };
    const previous = versions.at(-1);
    const conflicts = kind === 'REF_001' ? versions.some(entry =>
      sameReferenceVersion(entry.source?.originalName, parsed.partition.source?.originalName)) : Boolean(previous);
    if (conflicts && !correction&&!(kind.startsWith('LW_')&&kind!=='LW_002'&&parsed.partition.source?.structure)) fail('Für diesen Stichtag gibt es einen anderen Stand. Prüfen Sie die Datei und bestätigen Sie eine Korrektur.');
    const late = this.active().some(entry => entry.kind === kind && entry.execution > execution);
    const payload = prepared ?? await encodePartition(parsed.partition);
    const entry: Entry = { id: newId(), kind, execution, importedAt: new Date().toISOString(), reportPeriod: null,
      ...(parsed.baseGroup ? { baseGroup: parsed.baseGroup } : {}),...(parsed.knowledgePolicy?{knowledgePolicy:parsed.knowledgePolicy}:{}),encoding:parsed.encoding,...(parsed.originalModified!==undefined?{originalModified:parsed.originalModified}:{}),hash: parsed.hash, payloadHash: await digest(payload), bytes: parsed.bytes, storedBytes: bytes(payload),
      ...(parsed.segments?{totalStoredBytes:bytes(payload)+[...new Map(parsed.segments.map(s=>[s.payloadHash,s.storedBytes])).values()].reduce((a,b)=>a+b,0),segmentCount:parsed.segments.length}:{}),rows: parsed.storedRows??rows.length, duplicates: parsed.duplicates, previous: previous?.id ?? null, ...(parsed.partition.source ? { source: parsed.partition.source } : {}) };
    if(parsed.segments){for await(const part of this.parts(entry,payload)){if(part.partition.kind!==kind)fail('Abschnitt hat falsche Quelle.');}}
    await this.commit([entry], new Map([[entry.payloadHash, payload]]));
    return { state: conflicts ? 'correction' as const : late ? 'late' as const : 'new' as const, entry };
  }

  assertReadableHistory() {
    if (this.rejected) fail('Das Importregister ist unvollständig. Prüfen Sie eine Sicherung, bevor Sie neu auswerten, sichern oder freigeben.');
  }

  async finishPending() {
    this.assertReadableHistory();
    if (!this.pending.size) return;
    if (!this.folder.completeEmpty) fail('Ein unterbrochener Importbeleg benötigt Schreibzugriff auf den Datenordner.');
    for (const [name,{ text, entries }] of this.pending) {
      if (await this.read(preparedName(name)) !== text) fail('Der vorbereitete Importbeleg wurde seit dem Öffnen verändert.');
      if (await this.read(name) === '') {
        for (const entry of entries) await this.verify(entry);
        await this.folder.completeEmpty(name,text);
        this.io.written += bytes(text);
      }
      if (await this.read(name) !== text) fail('Der wiederaufgenommene Importbeleg konnte nicht bestätigt werden.');
      this.pending.delete(name);
    }
  }

  async assertUnchanged() {
    this.assertReadableHistory();
    const names = new Set(await this.folder.names());
    if (json([...names].filter(name => txPattern.test(name)).sort()) !== json(this.known) ||
        this.entries.some(entry => !names.has(payloadName(entry.payloadHash)))) {
      fail('Gespeicherte Daten wurden seit dem Öffnen verändert. Wählen Sie den Datenordner erneut aus.');
    }
  }

  async readEncoded(entry: Entry) { return this.read(payloadName(entry.payloadHash)); }
  async *encodedParts(entry:Entry,encoded?:string):AsyncGenerator<{entry:Entry;text:string}>{
    const text=encoded??await this.readEncoded(entry);if(bytes(text)!==entry.storedBytes||await digest(text)!==entry.payloadHash)fail('Eine historische Partition ist verändert oder unvollständig.');const value=JSON.parse(text);
    if(value.format!=='ka-segments-1'){yield {entry,text};return;}
    if(!hasKeys(value,['format','kind','execution','rows','source','segments'])||value.kind!==entry.kind||value.execution!==entry.execution||value.rows!==entry.rows||json(value.source)!==json(entry.source)||!Array.isArray(value.segments)||!value.segments.length||value.segments.some((s:unknown)=>!isRecord(s)||!hasKeys(s,['payloadHash','storedBytes','rows',...(Object.hasOwn(s,'source')?['source']:[])])||!isHash(s.payloadHash)||!counter(s.rows)||!counter(s.storedBytes))||value.segments.reduce((n:number,s:Segment)=>n+s.rows,0)!==entry.rows)fail('Ungültiger Abschnittsindex.');
    for(const segment of value.segments as Segment[]){const piece={...entry,...segment};const encoded=await this.read(payloadName(segment.payloadHash));yield {entry:piece,text:encoded};}
  }
  async *parts(entry:Entry,encoded?:string){for await(const p of this.encodedParts(entry,encoded))yield {...p,partition:await decodePartition(p.text,p.entry)};}
  async verify(entry:Entry){for await(const _ of this.parts(entry)){} }
  async load(entry: Entry) {const rows:Partition['rows']=[];let result:Partition|undefined;for await(const p of this.parts(entry)){result=p.partition;rows.push(...p.partition.rows);}return {...result!,rows,source:entry.source};}


  private async commit(incoming: Entry[], payloads: Map<string, string>) {
    if (this.rejected) fail('Das Register enthält beschädigte Stände. Prüfen Sie die Sicherung in einem getrennten Ordner.');
    if (json((await this.folder.names()).filter(name => txPattern.test(name)).sort()) !== json(this.known)) {
      fail('Die Historie wurde in einer anderen Sitzung verändert. Öffnen Sie den Datenordner erneut.');
    }
    await this.finishPending();
    checkEntries(incoming, this.entries);
    for (const [hash, text] of payloads) await this.storePart(hash,text);
    const next = this.sequence + 1;
    const name = 'ka-index-' + String(next).padStart(7, '0') + '-' + newId() + '.json';
    const marker = await seal({ schema: incoming.some(entry => entry.segmentCount || entry.knowledgePolicy || entry.encoding) ? 'ewd-ka-registry-3' : incoming.some(entry => entry.source) ? 'ewd-ka-registry-2' : 'ewd-ka-registry-1', sequence: next, entries: incoming });
    const prepared = preparedName(name);
    await this.write(prepared,marker);
    if (await this.read(prepared) !== marker) fail('Der vorbereitete Registereintrag konnte nicht bestätigt werden.');
    await this.write(name, marker);
    if (await this.read(name) !== marker) fail('Der neue Registereintrag konnte nicht bestätigt werden.');
    this.known.push(name);
    this.sequence = next;
    this.entries.push(...incoming);
  }

  async backup() {
    this.assertReadableHistory();
    const parts: Record<string, string> = {};
    for (const entry of this.entries) {
      const name = entry.payloadHash;
      if (Object.hasOwn(parts, name)) continue;
      const text = await this.read(payloadName(name));
      await this.verify(entry);
      parts[name] = text;for await(const p of this.parts(entry)){parts[p.entry.payloadHash]=p.text;}
    }
    return seal({ schema: 'ewd-ka-backup-1', entries: this.entries, parts });
  }

  async restore(text: string) {
    if (this.entries.length || this.known.length) fail('Für eine Wiederherstellung wählen Sie einen getrennten leeren Datenordner.');
    const value = await unseal(text);
    if (!isRecord(value) || !hasKeys(value, ['schema', 'entries', 'parts']) || value.schema !== 'ewd-ka-backup-1' ||
        !Array.isArray(value.entries) || !isRecord(value.parts)) return fail('Wählen Sie eine geprüfte KA-Sicherung.');
    const entries = checkEntries(value.entries, []);
    if (!entries.length) return fail('Die Sicherung enthält keine Importe.');
    const payloads = new Map<string, string>();
    for (const entry of entries) {
      const part = value.parts[entry.payloadHash];
      if (typeof part !== 'string') return fail('Eine Partition fehlt in der Sicherung.');
      if (!payloads.has(entry.payloadHash)&&JSON.parse(part).format!=='ka-segments-1') await decodePartition(part, entry);
      if(JSON.parse(part).format==='ka-segments-1'){for(const s of JSON.parse(part).segments){const child=value.parts[s.payloadHash];if(typeof child!=='string')fail('Sicherungsabschnitt fehlt.');await decodePartition(child,{...entry,...s});payloads.set(s.payloadHash,child);}}
      payloads.set(entry.payloadHash, part);
    }
    if (Object.keys(value.parts).length !== payloads.size) fail('Die Sicherung enthält unerwartete Dateien.');
    await this.commit(entries, payloads);
  }

  async log(event: Log) { await this.write('ka-log-' + newId() + '.json', await seal(event)); }
  async logs() {
    const result: Log[] = [];
    const names = (await this.folder.names()).filter(name => logPattern.test(name));
    for (const name of names) {
      try {
        const value = await unseal(await this.read(name));
        if (isRecord(value) && isId(value.id) && typeof value.time === 'string' && typeof value.phase === 'string' &&
            typeof value.message === 'string' && ['Info', 'Warnung', 'Fehler'].includes(String(value.outcome))) result.push(value as Log);
      } catch { /* A damaged log is reported independently from the data history. */ }
    }
    return { events: result.sort((a, b) => a.time.localeCompare(b.time)), unreadable: names.length - result.length };
  }
  async settings() {
    const names = (await this.folder.names()).filter(name => settingsPattern.test(name)).sort().reverse();
    for (const name of names) {
      try {
        const value = await unseal(await this.read(name));
        if (!isRecord(value) || !Array.isArray(value.policies) || !['compact', 'wide'].includes(String(value.layout))) continue;
        const policies = value.policies.filter(policy => isRecord(policy) && types.includes(policy.kind as Kind) &&
          counter(policy.weeks) && Number(policy.weeks) <= 5200 && ['source', 'weekly'].includes(String(policy.granularity))) as Policy[];
        return { layout: value.layout as 'compact' | 'wide', policies, version: Number(settingsPattern.exec(name)![1]), name };
      } catch { /* Continue with an earlier valid configuration. */ }
    }
    return { layout: 'compact' as const, policies: [] as Policy[], version: 0, name: '' };
  }
  async saveSettings(layout: 'compact' | 'wide', policies: Policy[]) {
    const names = (await this.folder.names()).filter(name => settingsPattern.test(name)).sort();
    const number = Number(settingsPattern.exec(names.at(-1) ?? '')?.[1] ?? 0) + 1;
    await this.write('ka-policy-' + String(number).padStart(7, '0') + '-' + newId() + '.json', await seal({ layout, policies }));
  }
  private async read(name: string) {
    const text = await this.folder.read(name);
    this.io.read += bytes(text);
    return text;
  }
  private async write(name: string, text: string) {
    await this.folder.create(name, text);
    this.io.written += bytes(text);
  }
}
