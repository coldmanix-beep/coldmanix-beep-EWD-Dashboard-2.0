import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { fail, newId } from './contracts';
import type { Row } from './ka/schema';

const encoder = new TextEncoder();
const maxLeafBytes = 12 * 1024 * 1024;
const maxBufferChars = 256 * 1024;
const maxDepth = 64;
const hexadecimal = '0123456789abcdef';
export const historyLeafBytes = 6 * 1024 * 1024;

type SpillRecord = [hash: string, key: string, row: Row];
type Bucket = { name: string; sha256: string; bytes: number };

export interface ScratchFolder {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<{
    getFile(): Promise<Blob>;
    createWritable(): Promise<Pick<FileSystemWritableFileStream, 'write' | 'close' | 'abort'>>;
  }>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<ScratchFolder>;
}

async function* lines(blob: Blob, bucket: Bucket) {
  if (blob.size !== bucket.bytes) fail('Ein temporärer Importabschnitt hat eine abweichende Größe.');
  const reader = blob.stream().getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const digest = sha256.create();
  let remainder = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      digest.update(value);
      const records = (remainder + decoder.decode(value, { stream: true })).split('\n');
      remainder = records.pop()!;
      yield* records;
    }
    if (remainder || decoder.decode() || bytesToHex(digest.digest()) !== bucket.sha256) {
      fail('Ein temporärer Importabschnitt ist unvollständig oder verändert.');
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

class BucketWriter {
  private buckets = new Map<string, {
    stream: Pick<FileSystemWritableFileStream, 'write' | 'close' | 'abort'>;
    pending: string;
    digest: ReturnType<typeof sha256.create>;
    bytes: number;
  }>();

  constructor(private folder: ScratchFolder, private prefix: string, private depth: number) {}

  async write(hash: string, line: string) {
    const name = this.prefix + hash[this.depth];
    let bucket = this.buckets.get(name);
    if (!bucket) {
      if (!hexadecimal.includes(hash[this.depth] ?? ' ') || hash.length !== maxDepth) fail('Ungültiger Schlüssel im Importabschnitt.');
      const handle = await this.folder.getFileHandle(name, { create: true });
      bucket = { stream: await handle.createWritable(), pending: '', digest: sha256.create(), bytes: 0 };
      this.buckets.set(name, bucket);
    }
    bucket.pending += line + '\n';
    if (bucket.pending.length >= maxBufferChars) {
      await this.flush(bucket);
    }
  }

  private async flush(bucket: { stream: Pick<FileSystemWritableFileStream, 'write'>; pending: string;
      digest: ReturnType<typeof sha256.create>; bytes: number }) {
    const bytes = encoder.encode(bucket.pending);
    await bucket.stream.write(bytes);
    bucket.digest.update(bytes);
    bucket.bytes += bytes.byteLength;
    bucket.pending = '';
  }

  async finish() {
    const completed: Bucket[] = [];
    for (const [name, bucket] of this.buckets) {
      if (bucket.pending) await this.flush(bucket);
      await bucket.stream.close();
      this.buckets.delete(name);
      completed.push({ name, sha256: bytesToHex(bucket.digest.digest()), bytes: bucket.bytes });
    }
    return completed;
  }

  async abort() {
    await Promise.allSettled([...this.buckets.values()].map(bucket => bucket.stream.abort()));
    this.buckets.clear();
  }
}

/** Temporary private files route equal keys to the same bucket. Comparison
 * uses the full key and normalized row, so the routing hash cannot merge IDs. */
export async function createCsvSpill(parent: ScratchFolder,
    options: { core?: (row: Row) => string; uniqueOnly?: boolean } = {}) {
  const directory = 'ewd-import-staging-' + newId();
  const scratch = await parent.getDirectoryHandle(directory, { create: true });
  const first = new BucketWriter(scratch, 'bucket-', 0);

  async function collect(file: Blob, bucket: Bucket) {
    type Item = { row: Row; duplicates: number };
    const seen = new Map<string, { core: string; variants: Map<string, Item> }>();
    let bytes = 0;
    for await (const line of lines(file, bucket)) {
      const [, key, row] = JSON.parse(line) as SpillRecord;
      const signature = JSON.stringify(row);
      const core = options.core?.(row) ?? signature;
      let group = seen.get(key);
      if (group && options.uniqueOnly) {
        fail('Die Systemreferenz enthält dieselbe ProzessStatus_ID in mehreren CSV-Abschnitten. Original bleibt erhalten.');
      }
      if (group && group.core !== core) {
        fail('Widersprüchliche Kernattribute derselben Identität in verschiedenen CSV-Abschnitten. Original bleibt erhalten.');
      }
      const same = group?.variants.get(signature);
      if (same) { same.duplicates++; continue; }
      // A single record is separately bounded by the CSV contract.
      if (bytes && bytes + line.length * 2 > maxLeafBytes) return;
      bytes += line.length * 2;
      if (!group) {
        group = { core, variants: new Map() };
        seen.set(key, group);
      }
      group.variants.set(signature, { row, duplicates: 0 });
    }
    return seen;
  }

  async function* distinct(bucket: Bucket, depth: number): AsyncGenerator<{ row: Row; duplicates: number }> {
    const file = await (await scratch.getFileHandle(bucket.name)).getFile();
    const seen = await collect(file, bucket);
    if (!seen) {
      if (depth >= maxDepth) fail('Ein Schlüsselabschnitt überschreitet das Speicherbudget. Original bleibt erhalten.');
      const child = new BucketWriter(scratch, bucket.name + '-', depth);
      let children: Bucket[];
      try {
        for await (const line of lines(file, bucket)) {
          // JSON.stringify emits the quoted, fixed-width hexadecimal hash first.
          await child.write(line.slice(2, 66), line);
        }
        children = await child.finish();
      } finally {
        await child.abort();
      }
      await scratch.removeEntry(bucket.name);
      for (const next of children) yield* distinct(next, depth + 1);
      return;
    }
    await scratch.removeEntry(bucket.name);
    for (const group of seen.values()) yield* group.variants.values();
  }

  return {
    add(key: string, row: Row) {
      const hash = bytesToHex(sha256(encoder.encode(key)));
      return first.write(hash, JSON.stringify([hash, key, row]));
    },
    async *rows() {
      for (const name of await first.finish()) yield* distinct(name, 1);
    },
    async close() {
      await first.abort();
      await parent.removeEntry(directory, { recursive: true });
    },
  };
}

export type CsvSpill = Awaited<ReturnType<typeof createCsvSpill>>;

/** Preserves input order within each entity across all observations. */
export async function createHistorySpill(parent: ScratchFolder, leafBytes = historyLeafBytes, streamSingleKey = false) {
  const name = 'ewd-import-staging-' + newId();
  const scratch = await parent.getDirectoryHandle(name, { create: true });
  const first = new BucketWriter(scratch, 'history-', 0);

  async function* leaves(bucket: Bucket, depth: number): AsyncGenerator<AsyncIterable<string>> {
    const file = await (await scratch.getFileHandle(bucket.name)).getFile();
    if (bucket.bytes <= leafBytes) {
      yield lines(file, bucket);
      await scratch.removeEntry(bucket.name);
      return;
    }
    if (depth >= maxDepth) fail('Die Historie eines Schlüssels überschreitet das Speicherbudget eines Analyseabschnitts.');
    const child = new BucketWriter(scratch, bucket.name + '-', depth);
    let next: Bucket[] = [];
    let multiple = false;
    try {
      let firstHash: string | undefined;
      for await (const line of lines(file, bucket)) {
        const hash = line.slice(2, 66);
        firstHash ??= hash;
        multiple ||= firstHash !== hash;
        await child.write(hash,line);
      }
      if (!multiple) {
        if (!streamSingleKey) fail('Die Historie eines Schlüssels überschreitet das Speicherbudget eines Analyseabschnitts.');
      } else {
        next = await child.finish();
      }
    } finally { await child.abort(); }
    if (!multiple) yield lines(file, bucket);
    await scratch.removeEntry(bucket.name);
    for (const part of next) yield* leaves(part, depth + 1);
  }

  return {
    add(entity: string, value: unknown) {
      const hash = bytesToHex(sha256(encoder.encode(entity)));
      return first.write(hash, JSON.stringify([hash, value]));
    },
    async *leaves() {
      for (const bucket of await first.finish()) yield* leaves(bucket, 1);
    },
    async close() {
      await first.abort();
      await parent.removeEntry(name, { recursive: true });
    },
  };
}
