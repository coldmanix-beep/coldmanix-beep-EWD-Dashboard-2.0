declare const __KA_BUILD__:string;
import { seal,unseal } from '../ka/ledger';
import { digest, fail, json, type FileReader, type FileWriter } from '../contracts';
import { lwKpis } from './registry';
import { checkedLwCube, type Source } from './model';
import { sliceKpis } from './sliced-kpis';
import { comparisonDay, population } from './query';
import { publicTotalKeys,publicPolicy, type PublicSummary } from './public-contract';
import { checkedSlicedSource, readSlices, sliceName, type SlicedSource } from './sliced-history';
import type { LwKind } from './headers';

// A fixed query surface, not k-anonymity or a claimed statutory privacy approval.
// Fine states/history/facets and user supplied labels NEVER cross this boundary.
export async function summarizePublic(kind:LwKind,metadata:SlicedSource['metadata'],sources:AsyncIterable<Source>):Promise<Source>{
 const day=metadata.observed.at(-1)!,comparison=comparisonDay(metadata as Source,day)??null;
 const withComparison=sliceKpis(kind,{asOf:day,before:comparison??undefined}),without=sliceKpis(kind,{asOf:day,before:''});
 const sectors=new Map<string,number>();
 for await(const source of sources){withComparison.add(source);without.add(source);for(const item of population(source,kind,{asOf:day})){const names=item.state.dims.sector??[];const name=names.length===1&&['Strom','Gas','Dienstleistung'].includes(names[0])?names[0]:'Andere / nicht belegt';sectors.set(name,(sectors.get(name)??0)+item.count);}}
 const current=withComparison.finish(),plain=without.finish(),definitions=lwKpis.filter(k=>k.source===kind);
 const total=[...sectors.values()].reduce((a,b)=>a+b,0);
 // No partially suppressed partition: totals would reveal its small complement.
 const safe=[...sectors.values()].every(n=>n>=2&&(n===total||total-n>=2));
 const publicSummary:PublicSummary={totals:Object.fromEntries(publicTotalKeys.map(k=>[k,current.values[k]??null])) as PublicSummary['totals'],policy:publicPolicy,comparison,metrics:Object.fromEntries(definitions.map(k=>[k.id,current.value(k)])),withoutComparison:Object.fromEntries(definitions.map(k=>[k.id,plain.value(k)])),sectors:safe?Object.fromEntries(sectors):{}};
 return checkedLwCube({version:1,calculation:'lw-051.1',sources:{[kind]:{...metadata,states:[],cohorts:[],publicSummary}},overlap:[]}).sources[kind]!;
}
export async function projectSlices(reader:FileReader,target:FileWriter,index:SlicedSource):Promise<SlicedSource>{
 const key=!index.projection&&reader!==target?await digest(json(['public-projection-052-20261207.1',__KA_BUILD__,index])):undefined;
 if(key){for(const name of(await reader.names()).filter(n=>n.startsWith('ka-lw-public-cache-'+key+'-')&&n.endsWith('.json'))){try{const cached=await unseal(await reader.read(name,256*1024)) as {key:string;index:SlicedSource};if(cached.key!==key||!cached.index?.projection||cached.index.source!==index.source||json(cached.index.metadata)!==json(index.metadata))continue;for await(const s of readSlices(target,cached.index)){if(!s.publicSummary)fail('Projektionscache fehlt.');}return cached.index;}catch{/* Derived cache is optional; normalized history remains authoritative. */}}}
 let projected:Source;
 if(index.projection){const pieces=[];for await(const s of readSlices(reader,index))pieces.push(s);if(pieces.length!==1||!pieces[0].publicSummary)fail('Ungültige öffentliche KPI-Projektion.');projected=pieces[0];}
 else projected=await summarizePublic(index.source,index.metadata,readSlices(reader,index));
 const text=json(projected),hash=await digest(text),name=sliceName(hash),bytes=new TextEncoder().encode(text).length;
 if(bytes>256*1024)fail('Die öffentliche KPI-Projektion überschreitet ihr festes Budget.');
 const names=new Set(await target.names());
 let stored=text,descriptor={hash,bytes};
 for(let attempt=0;names.has(sliceName(descriptor.hash))&&await target.read(sliceName(descriptor.hash),256*1024)!==stored;attempt++){if(attempt>=32)fail('Öffentliche Projektion konnte nicht bestätigt werden.');stored+='\n';descriptor={hash:await digest(stored),bytes:bytes+attempt+1};}
 if(!names.has(sliceName(descriptor.hash)))await target.create(sliceName(descriptor.hash),stored);
 if(await target.read(sliceName(descriptor.hash),256*1024)!==stored)fail('Öffentliche Projektion konnte nicht rückgelesen werden.');
 const result=checkedSlicedSource({source:index.source,metadata:index.metadata,projection:publicPolicy,slices:[descriptor]});
 if(key&&'create'in reader){const name='ka-lw-public-cache-'+key+'-'+descriptor.hash+'.json';try{if(!(await reader.names()).includes(name)){const text=await seal({key,index:result});await(reader as FileWriter).create(name,text);if(await reader.read(name,256*1024)!==text)fail('Abgeleiteter Projektionsbeleg nicht bestätigt.');}}catch{/* Publication only trusts the verified public block, never an unfinished cache. */}}
 return result;
}
export async function projectSmall(kind:LwKind,source:Source):Promise<Source>{const {states,cohorts,publicSummary,...metadata}=source;if(publicSummary)return source;return summarizePublic(kind,metadata,(async function*(){yield source;})());}
