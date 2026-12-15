/** Shared streaming decoding candidate. Same conservative encoding policy as
 * 0.4.12 decodeCsv(), but it never decodes the complete original into one string.
 * This is a private read-only primitive, not a second import engine.
 */
import { CsvSha256 } from './csv-sha256';
export type CsvEncoding = 'UTF-8' | 'UTF-8 mit BOM' | 'Windows-1252';
const forbidden = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\uFEFF\uFFFD]/;
const corrupt = 'Die Zeichencodierung ist beschädigt oder gemischt. Lassen Sie den Export erneut erstellen.';
const invalidChars = 'Die Datei enthält unzulässige Steuer- oder Ersatzzeichen. Lassen Sie den Export erneut erstellen.';
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw new DOMException('Import abgebrochen.', 'AbortError'); };
async function* byteChunks(file: Blob, chunkBytes: number, signal?: AbortSignal): AsyncGenerator<Uint8Array> {
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 4 || chunkBytes > 8 * 1024 * 1024) throw new Error('Ungültige Chunkgröße.');
  const size = file.size;
  if (!Number.isSafeInteger(size) || size < 0) throw new Error('Ungültige Dateigröße.');
  for (let offset = 0; offset < size; offset += chunkBytes) {
    cancelled(signal);
    const end = Math.min(size,offset + chunkBytes);
    const bytes = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    cancelled(signal);
    if (bytes.length !== end - offset || file.size !== size) throw new Error('Datei konnte nicht vollständig und unverändert gelesen werden.');
    yield bytes;
  }
  cancelled(signal);
  if (file.size !== size) throw new Error('Dateigröße hat sich beim Lesen geändert.');
}
function resemblesUtf8(bytes: Uint8Array): boolean {
  const continuation = (value: number) => value >= 0x80 && value <= 0xbf;
  for (let i = 0; i + 1 < bytes.length; i++) {
    const a = bytes[i], b = bytes[i + 1];
    if (!continuation(b)) continue;
    if (a >= 0xc2 && a <= 0xdf) return true;
    if (!continuation(bytes[i + 2])) continue;
    if (a >= 0xe0 && a <= 0xef && (a !== 0xe0 || b >= 0xa0) && (a !== 0xed || b <= 0x9f)) return true;
    if (a >= 0xf0 && a <= 0xf4 && (a !== 0xf0 || b >= 0x90) && (a !== 0xf4 || b <= 0x8f) && continuation(bytes[i + 3])) return true;
  }
  return false;
}
/** First pass: strict UTF-8 test, preserving the original BOM and mixed-encoding rule.
 * The decoder's partial state and a three-byte lookbehind cover chunk boundaries.
 * Optional hashing uses exactly the bytes passed to this inspection.
 */
async function inspectEncoding(file: Blob, chunkBytes: number, signal: AbortSignal | undefined, progress: (bytes: number) => void, hash?: CsvSha256): Promise<CsvEncoding> {
  if (!file.size) throw new Error('Die CSV muss gefüllt sein.');
  cancelled(signal);
  let bom = false;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let valid = true, utf8Evidence = false, badChars = false, read = 0, tail = new Uint8Array(0);
  for await (const bytes of byteChunks(file, chunkBytes, signal)) {
    if (!read) bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    hash?.update(bytes);
    if (!utf8Evidence) {
      const joined = new Uint8Array(tail.length + bytes.length);
      joined.set(tail); joined.set(bytes, tail.length);
      utf8Evidence = resemblesUtf8(joined);
      tail = joined.slice(Math.max(0, joined.length - 3));
    }
    if (valid) {
      try { if (forbidden.test(decoder.decode(bytes, {stream:true}))) badChars = true; }
      catch { valid = false; }
    }
    read += bytes.length; progress(read); cancelled(signal);
  }
  if (valid) { try { if (forbidden.test(decoder.decode())) badChars = true; } catch { valid = false; } }
  if (valid) { if (badChars) throw new Error(invalidChars); return bom ? 'UTF-8 mit BOM' : 'UTF-8'; }
  if (bom || utf8Evidence) throw new Error(corrupt);
  return 'Windows-1252';
}
export async function inspectCsvEncoding(file: Blob, chunkBytes = 1024 * 1024, signal?: AbortSignal, progress: (bytes: number) => void = () => {}): Promise<CsvEncoding> {
  return inspectEncoding(file,chunkBytes,signal,progress);
}
/** Second pass: bounded decode. The consumer must discard staging on any error. */
async function* decodeChunks(file: Blob, encoding: CsvEncoding, chunkBytes: number, signal: AbortSignal | undefined, progress: (bytes: number) => void, hash?: CsvSha256): AsyncGenerator<string> {
  const decoder = new TextDecoder(encoding === 'Windows-1252' ? 'windows-1252' : 'utf-8', {fatal:true});
  let read = 0;
  for await (const bytes of byteChunks(file, chunkBytes, signal)) {
    hash?.update(bytes);
    let decoded: string;
    try { decoded = decoder.decode(bytes, {stream:true}); } catch { throw new Error(corrupt); }
    if (forbidden.test(decoded)) throw new Error(invalidChars);
    read += bytes.length; progress(read); cancelled(signal);
    if (decoded) yield decoded;
  }
  let rest: string;
  try { rest = decoder.decode(); } catch { throw new Error(corrupt); }
  if (forbidden.test(rest)) throw new Error(invalidChars);
  if (rest) yield rest;
}

export async function* decodeCsvChunks(file: Blob, encoding: CsvEncoding, chunkBytes = 1024 * 1024, signal?: AbortSignal, progress: (bytes: number) => void = () => {}): AsyncGenerator<string> {
  yield* decodeChunks(file,encoding,chunkBytes,signal,progress);
}

export type VerifiedCsvRead = { encoding: CsvEncoding; bytes: number; sha256: string };
export type CsvReadOptions = {
  chunkBytes?: number;
  signal?: AbortSignal;
  expectedSha256?: string;
  progress?: (phase: 'inspect' | 'decode', bytes: number, total: number) => void;
};
/** Both passes hash the actual read bytes, including BOM and CRLF. A result is
 * returned ONLY after successful consumption and final hash agreement.
 * consume() may write to PRIVATE, disposable staging only; the caller must
 * finish/validate the record scanner and discard staging on ANY rejection.
 * No publication, archive deletion or ledger commit is performed here.
 */
export async function readVerifiedCsv(file: Blob, consume: (text: string) => void | Promise<void>, options: CsvReadOptions = {}): Promise<VerifiedCsvRead> {
  const {chunkBytes=1024*1024, signal, expectedSha256, progress=()=>{}} = options;
  if (expectedSha256 !== undefined && !/^[a-f0-9]{64}$/.test(expectedSha256)) throw new Error('Ungültiger erwarteter SHA-256-Wert.');
  const size = file.size;
  const first = new CsvSha256();
  const encoding = await inspectEncoding(file,chunkBytes,signal,n=>progress('inspect',n,size),first);
  const sha256 = first.digestHex();
  if (first.byteLength !== size || file.size !== size || expectedSha256 !== undefined && expectedSha256 !== sha256) throw new Error('Datei stimmt nicht mit dem erwarteten Original überein.');
  const second = new CsvSha256();
  for await (const chunk of decodeChunks(file,encoding,chunkBytes,signal,n=>progress('decode',n,size),second)) {
    cancelled(signal);
    await consume(chunk);
    cancelled(signal);
  }
  cancelled(signal);
  if (second.byteLength !== size || file.size !== size || second.digestHex() !== sha256) throw new Error('Datei hat sich zwischen den Lesephasen geändert. Import zurückstellen.');
  return {encoding,bytes:size,sha256};
}
