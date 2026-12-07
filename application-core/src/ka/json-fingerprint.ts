import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

// Use JSON.stringify's ordering and treatment of optional fields. Input is the
// validated plain-data release model. Hash incrementally without cloning it.
export function jsonFingerprint(value: unknown): string {
  const hash = sha256.create();
  const encoder = new TextEncoder();
  let buffer = '';
  function append(text: string) {
    buffer += text;
    if (buffer.length >= 32_768) {
      hash.update(encoder.encode(buffer));
      buffer = '';
    }
  }
  function visit(item: unknown) {
    if (Array.isArray(item)) {
      append('[');
      for (let i = 0; i < item.length; i++) {
        if (i) append(',');
        visit(item[i] ?? null);
      }
      append(']');
    } else if (item !== null && typeof item === 'object') {
      append('{');
      let first = true;
      for (const key in item) {
        if (!Object.hasOwn(item, key)) continue;
        const field = (item as Record<string, unknown>)[key];
        if (field === undefined) continue;
        if (!first) append(',');
        first = false;
        append(JSON.stringify(key));
        append(':');
        visit(field);
      }
      append('}');
    } else {
      append(JSON.stringify(item));
    }
  }
  visit(value);
  hash.update(encoder.encode(buffer));
  return bytesToHex(hash.digest());
}
