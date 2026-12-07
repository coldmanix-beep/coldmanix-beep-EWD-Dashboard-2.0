import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { columnsFor,type Partition } from './schema';
// These display identifiers are NOT read by any KA calculation/filter. Their
// equality still matters to the existing full-row change audit. Originals stay
// unchanged in the verified ledger. A typed digest avoids retaining long text.
const equalityOnly=new Set(['RECHNUNG','VERTRAG','VertragFS']);
export function analyticalInput(part:Partition):Partition{if(!part.kind.startsWith('KA_'))return part;const columns=columnsFor(part.kind);return{...part,rows:part.rows.map(row=>row.map((v,i)=>v!==null&&equalityOnly.has(columns[i])?(v.length>512?'H:'+v.length+':'+bytesToHex(sha256(new TextEncoder().encode(v))):'S:'+v):v))};}
export function analyticalBytes(part:Partition){let bytes=0;for(const row of part.rows){bytes+=64+row.length*8;for(const value of row)if(value!==null)bytes+=value.length*2+16;}return bytes;}
export const kaInputBudget=256*1024*1024;
export function analyticalSession(){const strings=new Map<string,string>();let estimated=0;return{add(part:Partition){const projected=analyticalInput(part);for(const row of projected.rows){estimated+=64+row.length*8;for(let i=0;i<row.length;i++){const value=row[i];if(value===null)continue;const prior=strings.get(value);if(prior!==undefined){row[i]=prior;continue;}estimated+=value.length*2+16;if(value.length<=512&&strings.size<50_000){const copy=new TextDecoder().decode(new TextEncoder().encode(value));strings.set(copy,copy);row[i]=copy;}}}if(estimated>kaInputBudget)throw new Error('Die KA-Arbeitsdaten überschreiten das geprüfte256MiB-Analysebudget. Letzte Freigabe und Originale bleiben erhalten; keine Daten werden gekürzt.');return projected;},get estimatedRetainedBytes(){return estimated;},get internedStrings(){return strings.size;}};}
