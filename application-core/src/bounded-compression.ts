import { fail } from './contracts';

export async function boundedCompression(data: Uint8Array<ArrayBuffer>, mode: 'compress' | 'decompress', limit: number) {
  const source = new Blob([data]).stream().pipeThrough(mode === 'compress' ? new CompressionStream('gzip') : new DecompressionStream('gzip'));
  const reader = source.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const current = await reader.read();
      if (current.done) break;
      size += current.value.byteLength;
      if (size > limit) { await reader.cancel(); fail('Die Partition überschreitet die sichere Größenbegrenzung.'); }
      chunks.push(current.value);
    }
  } finally { reader.releaseLock(); }
  const combined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.length; }
  return combined;
}
