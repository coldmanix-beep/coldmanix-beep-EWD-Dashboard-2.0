import { checkedEntityCohort, movementFromEntities, lifecycleFromEntities } from './snapshot-entity-stream';
import { digest, fail, hasKeys, isHash, isRecord, json, type FileReader, type FileWriter } from '../contracts';
import { checkedCube, cubeQueryAccumulator, dimensionValues, matchesCubeCell, profile, type Query, type SourceCube } from './cube';
import { checkedReport, type Report } from './kpi';
import type { KaKind } from './schema';
import type { ContractSegment } from './contract-pattern-stream';
import { week } from './analysis';
import { invoicePeriodRange, invoicePeriodValues } from './operational';
const fields=['cells','contracts','entities','weights'] as const;
export const cubeBlockBytes=8*1024*1024;
export const cubeHydrationBudget=128*1024*1024;
export const cubeBlockPattern=/^ka-cube-block-([a-f0-9]{64})\.json$/;
export const cubeBlockName=(hash:string)=>'ka-cube-block-'+hash+'.json';
type Block={hash:string;bytes:number;count:number};
type Node={meta:Omit<SourceCube,'cells'|'contracts'|'entities'|'weights'|'history'|'changes'>;arrays:Record<typeof fields[number],Block[]>;history?:Node;changes?:Node};
export type CubeSourceIndex={format:'ka-cube-segments-1'|'ka-snapshot-segments-1'|'ka-plan-segments-1';kind:KaKind;root:Node;totalBytes:number};
const kinds=['KA_001','KA_003','KA_005','KA_006'];
export function checkedCubeIndex(value:unknown):CubeSourceIndex{
 if(!isRecord(value)||!hasKeys(value,['format','kind','root','totalBytes'])||!['ka-cube-segments-1','ka-snapshot-segments-1','ka-plan-segments-1'].includes(String(value.format))||(value.format==='ka-snapshot-segments-1'&&!['KA_003','KA_006'].includes(String(value.kind)))||(value.format==='ka-plan-segments-1'&&value.kind!=='KA_005')||!kinds.includes(String(value.kind))||!Number.isSafeInteger(value.totalBytes)||Number(value.totalBytes)<0)fail('Ungültiger KA-Ergebnisindex.');
 const kind=String(value.kind);let total=0,blocks=0;
 function node(value:unknown,depth:number):void{if(depth>2||!isRecord(value)||!hasKeys(value,['meta','arrays',...(Object.hasOwn(value,'history')?['history']:[]),...(Object.hasOwn(value,'changes')?['changes']:[])])||!isRecord(value.meta)||!isRecord(value.arrays)||!hasKeys(value.arrays,fields))fail('Ungültiger KA-Ergebnisknoten.');const meta=value.meta;if(['cells','contracts','entities','weights','history','changes'].some(k=>Object.hasOwn(meta,k)))fail('KA-Metadaten dürfen keine Ergebnisdaten enthalten.');checkedCube({version:4,profile,sources:{[kind]:{...meta,cells:[],contracts:[],entities:[],weights:[]}}});for(const key of fields){const list=value.arrays[key];if(!Array.isArray(list))fail('Ungültige KA-Blockliste.');for(const b of list){if(++blocks>32768||!isRecord(b)||!hasKeys(b,['hash','bytes','count'])||!isHash(b.hash)||!Number.isSafeInteger(b.bytes)||Number(b.bytes)<1||Number(b.bytes)>cubeBlockBytes||!Number.isSafeInteger(b.count)||Number(b.count)<1)fail('Ungültiger KA-Ergebnisblock.');total+=Number(b.bytes);}}if(value.history)node(value.history,depth+1);if(value.changes)node(value.changes,depth+1);}
 node(value.root,0);if(total!==value.totalBytes)fail('KA-Ergebnisindex und Blockgrößen widersprechen sich.');return value as CubeSourceIndex;
}
export function* cubeBlocks(index:CubeSourceIndex):Generator<Block>{function* walk(n:Node):Generator<Block>{for(const f of fields)yield* n.arrays[f];if(n.history)yield*walk(n.history);if(n.changes)yield*walk(n.changes);}yield*walk(checkedCubeIndex(index).root);}
async function readBlock(reader:FileReader,b:Block){const text=await reader.read(cubeBlockName(b.hash),cubeBlockBytes);if(new TextEncoder().encode(text).length!==b.bytes||await digest(text)!==b.hash)fail('KA-Ergebnisblock fehlt oder wurde verändert.');const value=JSON.parse(text);if(!isRecord(value)||!hasKeys(value,['format','items'])||value.format!=='ka-cube-block-1'||!Array.isArray(value.items)||value.items.length!==b.count)fail('Ungültiges KA-Blockformat.');return {text,items:value.items};}
export async function verifyCubeBlocks(reader:FileReader,index:CubeSourceIndex,signal?:AbortSignal){
  for(const b of cubeBlocks(index)){signal?.throwIfAborted();await readBlock(reader,b);}
  async function verify(n:Node):Promise<void>{
    const cellCount=n.arrays.cells.reduce((sum,block)=>sum+block.count,0);
    if(!Number.isSafeInteger(cellCount))fail('Ungültige KA-Zellzahl.');
    for(const field of ['contracts','weights'] as const)for await(const _ of cohortSegments(reader,n.arrays[field],cellCount,signal)) { /* validate sequence */ }
    for(const b of n.arrays.entities){
      signal?.throwIfAborted();
      for(const item of (await readBlock(reader,b)).items)checkedEntityCohort(item,cellCount,n.meta.observed.length);
    }
    if(n.history)await verify(n.history);
    if(n.changes)await verify(n.changes);
  }
  await verify(checkedCubeIndex(index).root);
  if(index.format==='ka-snapshot-segments-1')await verifySnapshotEntities(reader,index,signal);
}
export async function cubeBlockDimensions(reader: FileReader, index: CubeSourceIndex, signal?: AbortSignal) {
  const {root,kind} = checkedCubeIndex(index);
  const result = new Map<string,Set<string>>();
  for (const block of [...root.arrays.cells,...root.history?.arrays.cells ?? []]) {
    signal?.throwIfAborted();
    const {items} = await readBlock(reader,block);
    const meta = root.history?.arrays.cells.includes(block) ? root.history.meta : root.meta;
    checkedCube({version:4,profile,sources:{[kind]:{...meta,cells:items,contracts:[],entities:[],weights:[]}}});
    for (const item of items as SourceCube['cells']) for (const [dimension,value] of Object.entries(item.dims)) {
      const values = result.get(dimension) ?? new Set<string>();
      values.add(value);
      if (values.size > 20000) fail('Die Filterauswahl überschreitet das begrenzte Anzeigebudget.');
      result.set(dimension,values);
    }
  }
  return Object.fromEntries([...result].map(([key,values])=>[key,[...values].sort()]));
}
/** Read event dates from bounded verified blocks without hydrating a source. */
export async function cubeBlockDates(reader:FileReader,index:CubeSourceIndex,signal?:AbortSignal){
 const checked=checkedCubeIndex(index), dates=new Set<string>();
 for(const block of checked.root.arrays.cells){
  signal?.throwIfAborted();
  const {items}=await readBlock(reader,block);
  checkedCube({version:4,profile,sources:{[checked.kind]:{...checked.root.meta,cells:items,contracts:[],entities:[],weights:[]}}});
  for(const item of items as SourceCube['cells']){if((item.sums.count??0)<=0&&(item.sums.termination??0)<=0)continue;dates.add(item.date);if(dates.size>20000)fail('Die Datumsauswahl überschreitet das begrenzte Anzeigebudget.');}
 }
 return [...dates].sort();
}
async function storeBlock(target:FileWriter,names:Set<string>,body:string,count:number):Promise<Block>{let text=body;for(let attempt=0;attempt<32;attempt++){const hash=await digest(text),bytes=new TextEncoder().encode(text).length,name=cubeBlockName(hash);if(bytes>cubeBlockBytes)fail('Kein Platz für eine sichere KA-Ersatzadresse.');if(!names.has(name)){await target.create(name,text);names.add(name);}else{const previous=await target.read(name,cubeBlockBytes);if(previous===''&&target.completeEmpty)await target.completeEmpty(name,text);else if(previous!==text){text+='\n';continue;}}const b={hash,bytes,count};await readBlock(target,b);return b;}return fail('Abweichende KA-Ergebnisblöcke bleiben erhalten. Bitte Freigaben prüfen.');}
export async function copyCubeBlocks(reader:FileReader,target:FileWriter,index:CubeSourceIndex){const names=new Set(await target.names());let totalBytes=0;async function copy(n:Node):Promise<Node>{const arrays={} as Node['arrays'];for(const f of fields){arrays[f]=[];for(const b of n.arrays[f]){const{text}=await readBlock(reader,b),next=await storeBlock(target,names,text,b.count);arrays[f].push(next);totalBytes+=next.bytes;}}return{meta:n.meta,arrays,...(n.history?{history:await copy(n.history)}:{}),...(n.changes?{changes:await copy(n.changes)}:{})};}const root=await copy(checkedCubeIndex(index).root);return checkedCubeIndex({...index,root,totalBytes});}
type CubeStreams = {
  meta: Node['meta'];
  arrays: {[Field in typeof fields[number]]: Iterable<SourceCube[Field][number] | (Field extends 'contracts' ? ContractSegment : never)> | AsyncIterable<SourceCube[Field][number] | (Field extends 'contracts' ? ContractSegment : never)>};
  history?: CubeStreams;
  changes?: CubeStreams;
};

export async function stageCubeStreams(kind: KaKind, source: CubeStreams, target: FileWriter, blockBytes = cubeBlockBytes,
    signal?: AbortSignal, progress?:(done:number)=>void): Promise<CubeSourceIndex> {
  if (!Number.isSafeInteger(blockBytes) || blockBytes < 512 || blockBytes > cubeBlockBytes) fail('Ungültiges KA-Blockbudget.');
  const names = new Set(await target.names());
  const encoder = new TextEncoder();
  let totalBytes = 0, completed=0;
  async function stageNode(streams: CubeStreams): Promise<Node> {
    const arrays = {} as Node['arrays'];
    for (const field of fields) {
      const blocks: Block[] = [];
      let items: string[] = [], size = 64;
      async function flush() {
        if (!items.length) return;
        const text = '{"format":"ka-cube-block-1","items":['+items.join(',')+']}';
        signal?.throwIfAborted();
        const block = await storeBlock(target,names,text,items.length);
        blocks.push(block);
        totalBytes += block.bytes;
        progress?.(++completed);
        items = [];
        size = 64;
      }
      for await (const item of streams.arrays[field]) {
        signal?.throwIfAborted();
        const text = json(item), bytes = encoder.encode(text).length;
        if (bytes+64 > blockBytes) fail('Ein KA-Einzelaggregat überschreitet das sichere Blockbudget.');
        if (items.length && size+bytes+1 > blockBytes) await flush();
        items.push(text);
        size += bytes+1;
      }
      await flush();
      arrays[field] = blocks;
    }
    return {meta:streams.meta,arrays,
      ...(streams.history?{history:await stageNode(streams.history)}:{}),
      ...(streams.changes?{changes:await stageNode(streams.changes)}:{})};
  }
  const root = await stageNode(source);
  return checkedCubeIndex({format:'ka-cube-segments-1',kind,root,totalBytes});
}

export function stageCubeSource(kind: KaKind, source: SourceCube, target: FileWriter) {
  function streams({cells,contracts,entities,weights,history,changes,...meta}: SourceCube): CubeStreams {
    return {meta,arrays:{cells,contracts,entities,weights},
      ...(history?{history:streams(history)}:{}),...(changes?{changes:streams(changes)}:{})};
  }
  return stageCubeStreams(kind,streams(source),target);
}
export async function hydrateCube(reader:FileReader,index:CubeSourceIndex):Promise<SourceCube>{performance.mark('ka-cube-hydration');checkedCubeIndex(index);if(index.format==='ka-snapshot-segments-1'||index.format==='ka-plan-segments-1')fail('Segmentierte Ergebnisse müssen blockweise abgefragt werden.');if(index.totalBytes>cubeHydrationBudget)fail('KA-Detailansicht überschreitet das geprüfte Arbeitsbudget von128MiB. Exakte KPI-Gesamtwerte und vorige Version bleiben verfügbar; keine Teilmenge wird als vollständig gezeigt.');async function node(n:Node):Promise<SourceCube>{const result={...n.meta,cells:[],contracts:[],entities:[],weights:[]} as SourceCube;for(const f of fields)for(const b of n.arrays[f]){const{items}=await readBlock(reader,b);for(const item of items)(result[f] as unknown[]).push(item);}if(n.history)result.history=await node(n.history);if(n.changes)result.changes=await node(n.changes);return result;}const result=await node(index.root);return checkedCube({version:4,profile,sources:{[index.kind]:result}}).sources[index.kind]!;}
export function largeCube(source:SourceCube){let bytes=0;function test(s:SourceCube):boolean{for(const f of fields)for(const item of s[f]){bytes+=new TextEncoder().encode(json(item)).length;if(bytes>8*1024*1024)return true;}return Boolean(s.history&&test(s.history)||s.changes&&test(s.changes));}return test(source);}
export async function stageReportCubes(report:Report,target:FileWriter):Promise<Report>{if(!report.cube||report.cube.version!==4)return report;const sources={...report.cube.sources},cubeBlocks={...report.cubeBlocks};for(const kind of Object.keys(sources) as KaKind[]){if(largeCube(sources[kind]!)){cubeBlocks[kind]=await stageCubeSource(kind,sources[kind]!,target);delete sources[kind];}}return{...report,cube:{...report.cube,sources},...(Object.keys(cubeBlocks).length?{cubeBlocks}:{})};}

// Bound repeated block lookup by both verified serialized bytes and block count.
async function cellLookup(reader: FileReader, node: Node, kind: KaKind, signal?: AbortSignal) {
  const starts: number[] = [];
  let total = 0;
  for (const block of node.arrays.cells) {
    starts.push(total);
    total += block.count;
    if (!Number.isSafeInteger(total)) fail('Ungültige KA-Zellzahl.');
  }
  const cache = new Map<number,SourceCube['cells']>();
  let cachedBytes = 0;
  return async (ordinal: number) => {
    signal?.throwIfAborted();
    if (!Number.isSafeInteger(ordinal) || ordinal < 0 || ordinal >= total) fail('Ungültige KA-Zellzuordnung.');
    let low = 0, high = starts.length;
    while (low + 1 < high) { const mid = Math.floor((low + high) / 2); if (starts[mid] <= ordinal) low = mid; else high = mid; }
    let cells = cache.get(low);
    if (cells) {
      cache.delete(low); // Refresh recency after a hit.
    } else {
      const block = node.arrays.cells[low];
      while (cache.size && (cache.size >= 8 || cachedBytes + block.bytes > 8 * 1024 * 1024)) {
        const oldest = cache.keys().next().value!;
        cache.delete(oldest);
        cachedBytes -= node.arrays.cells[oldest].bytes;
      }
      const {items} = await readBlock(reader,block);
      checkedCube({version:4,profile,sources:{[kind]:{...node.meta,cells:items,contracts:[],entities:[],weights:[]}}});
      cells = items as SourceCube['cells'];
      cachedBytes += block.bytes;
    }
    cache.set(low,cells);
    return cells[ordinal-starts[low]];
  };
}
const querySelectionBytes = 128 * 1024;

/** Segment boundaries may cross files; a weight closes exactly one pattern. */
async function* cohortSegments(reader:FileReader, blocks:Block[], cellCount:number, signal?:AbortSignal):AsyncGenerator<{cells:number[]; weight?:number}> {
  let mode:'legacy'|'segmented'|undefined, pattern=0, segment=0, previous=-1, open=false;
  for (const block of blocks) {
    signal?.throwIfAborted();
    const {items}=await readBlock(reader,block);
    for (const item of items) {
      if (!isRecord(item) || !Array.isArray(item.cells) || !item.cells.length ||
          item.cells.some((id,i,all)=>!Number.isSafeInteger(id)||id<0||id>=cellCount||(i>0&&id<=all[i-1]))) fail('Ungültige KA-Zellzuordnung.');
      if (hasKeys(item,['cells','count'])) {
        if (mode==='segmented'||!Number.isSafeInteger(item.count)||Number(item.count)<1) fail('Ungültiges KA-Vertragsmuster.');
        mode='legacy'; yield {cells:item.cells,weight:Number(item.count)}; continue;
      }
      const last=Object.hasOwn(item,'weight');
      if (mode==='legacy'||!hasKeys(item,['format','pattern','segment','cells',...(last?['weight']:[])])||
          item.format!=='ka-contract-segment-1'||item.pattern!==pattern||item.segment!==segment||
          item.cells[0]<=previous||(last&&(!Number.isSafeInteger(item.weight)||Number(item.weight)<1))) fail('Ungültiges oder unvollständiges KA-Vertragssegment.');
      mode='segmented';open=true;previous=item.cells.at(-1);segment++;
      yield {cells:item.cells,...(last?{weight:Number(item.weight)}:{})};
      if(last){pattern++;segment=0;previous=-1;open=false;}
    }
  }
  if(open)fail('Das letzte KA-Vertragsmuster ist unvollständig.');
}

/** Global cell ordinals remain unchanged across blocks. Each cohort contributes once. */
export async function queryCubeBlocks(reader: FileReader, index: CubeSourceIndex, query: Query = {},
    view: 'current'|'history'|'changes' = 'current', signal?: AbortSignal) {
  const {root,kind} = checkedCubeIndex(index);
  const node = view === 'current' ? root : root[view];
  if (!node) return null;
  const cellCount=node.arrays.cells.reduce((sum,block)=>sum+block.count,0);
  if (!Number.isSafeInteger(cellCount)) fail('Ungültige KA-Zellzahl.');
  const selected=Math.ceil(cellCount/8)<=querySelectionBytes ? new Uint8Array(Math.ceil(cellCount/8)) : undefined;
  const lookup = selected ? undefined : await cellLookup(reader,node,kind,signal);
  const aggregate=cubeQueryAccumulator(node.meta,query);
  let ordinal=0;
  for (const block of node.arrays.cells) {
    signal?.throwIfAborted();
    const {items}=await readBlock(reader,block);
    checkedCube({version:4,profile,sources:{[kind]:{...node.meta,cells:items,contracts:[],entities:[],weights:[]}}});
    for (const item of items as SourceCube['cells']) {
      if (aggregate.add(item) && selected) selected[Math.floor(ordinal/8)]|=1<<(ordinal%8);
      ordinal++;
    }
  }
  async function count(field: 'contracts'|'weights') {
    let count=0, matches=false;
    for await (const item of cohortSegments(reader,node!.arrays[field],cellCount,signal)) {
      if (!matches) for (const id of item.cells) {
        if (selected ? Boolean(selected[Math.floor(id/8)]&(1<<(id%8))) : matchesCubeCell(await lookup!(id),node!.meta.mode,query)) { matches = true; break; }
      }
      if (item.weight!==undefined) {
        if(matches) count+=item.weight;
        if (!Number.isSafeInteger(count)) fail('Die Mitgliedschaftszahl überschreitet den sicheren Zahlenbereich.');
        matches=false;
      }
    }
    return count;
  }
  return aggregate.finish(await count('contracts'),await count('weights'));
}

export async function queryInvoiceGroups(reader: FileReader, index: CubeSourceIndex, query: Query,
    dimensions: string[], view: 'current'|'history' = 'current', signal?: AbortSignal) {
  if (index.kind !== 'KA_001') fail('Ungültige Rechnungsgruppierung.');
  return queryBlockGroups(reader,index,query,dimensions,view,signal);
}

export async function querySourceGroups(reader: FileReader,index: CubeSourceIndex,query: Query,dimension: string,signal?: AbortSignal) {
  if (index.kind !== 'KA_003' && index.kind !== 'KA_005' && index.kind !== 'KA_006') fail('Ungültige Bestands- oder Plangruppierung.');
  return queryBlockGroups(reader,index,query,[dimension],'current',signal);
}

/** Counts each contract once in every group it actually belongs to. */
async function queryBlockGroups(reader: FileReader, index: CubeSourceIndex, query: Query,
    dimensions: string[], view: 'current'|'history', signal?: AbortSignal) {
  if (dimensions.length < 1 || dimensions.length > 2 || new Set(dimensions).size !== dimensions.length) fail('Ungültige Gruppierung.');
  const selectedNode = view === 'history' ? checkedCubeIndex(index).root.history : checkedCubeIndex(index).root;
  if (!selectedNode) return [];
  const count = selectedNode.arrays.cells.reduce((sum,block)=>sum+block.count,0);
  if (!Number.isSafeInteger(count)) fail('Ungültige KA-Zellzahl.');
  const overlapping=dimensions.some(dimension=>dimension==='error'||dimension==='errorCluster');
  const memberships = !overlapping&&count*4<=querySelectionBytes ? new Int32Array(count).fill(-1) : undefined;
  const lookup = memberships ? undefined : await cellLookup(reader,selectedNode,index.kind,signal);
  const groupLabels = (cell:SourceCube['cells'][number]) => {
    let labels:string[][]=[[]];
    for(const dimension of dimensions){
      const values=dimension==='@week'?[week(cell.date)]:dimension==='@month'?[cell.date.slice(0,7)+'-01']:
        dimension==='@year'?[cell.date.slice(0,4)+'-01-01']:dimension==='@day'?[cell.date]:dimensionValues(cell,dimension);
      if(!values.length)fail('Die gewählte Gruppierung ist für die Quelle nicht verfügbar.');
      const filter=query.filters?.[dimension];
      const accepted=filter?.length?values.filter(value=>filter.includes(value)):values;
      labels=labels.flatMap(group=>accepted.map(value=>[...group,value]));
    }
    return labels;
  };
  type Group = {labels:string[]; aggregate:ReturnType<typeof cubeQueryAccumulator>; contracts:number; weights:number; index:number};
  const groups = new Map<string,Group>();
  const ordered: Group[] = [];
  let histogramEntries = 0;
  let ordinal = 0;
  for (const block of selectedNode.arrays.cells) {
    signal?.throwIfAborted();
    const {items} = await readBlock(reader,block);
    checkedCube({version:4,profile,sources:{[index.kind]:{...selectedNode.meta,cells:items,contracts:[],entities:[],weights:[]}}});
    for (const cell of items as SourceCube['cells']) {
      if (!matchesCubeCell(cell,selectedNode.meta.mode,query)) { ordinal++; continue; }
      for(const labels of groupLabels(cell)){
        const key = JSON.stringify(labels);
        let group = groups.get(key);
        if (!group) {
          if (groups.size >= 20000) fail('Die Gruppierung überschreitet das begrenzte Anzeigebudget.');
          group = {labels,aggregate:cubeQueryAccumulator(selectedNode.meta,query),contracts:0,weights:0,index:ordered.length};
          groups.set(key,group); ordered.push(group);
        }
        const before = group.aggregate.histogramEntries;
        group.aggregate.add(cell);
        histogramEntries += group.aggregate.histogramEntries-before;
        // Separate bound for displayed distributions, independent of source rows.
        // No invoice identities or complete source cube are retained here.
        if(histogramEntries>1048576)fail('Die Gruppenverteilungen überschreiten das begrenzte Anzeigebudget. Bitte die Auswahl eingrenzen.');
        if (memberships) memberships[ordinal] = group.index;
      }
      ordinal++;
    }
  }
  for(const field of ['contracts','weights'] as const){
    let seen = new Set<number>();
    for await (const item of cohortSegments(reader,selectedNode.arrays[field],count,signal)) {
      for (const id of item.cells) {
        if (memberships) { if (memberships[id] >= 0) seen.add(memberships[id]); }
        else {
          const cell = await lookup!(id);
          if (!matchesCubeCell(cell,selectedNode.meta.mode,query)) continue;
          for(const labels of groupLabels(cell)){
            const group = groups.get(JSON.stringify(labels));
            if (!group) fail('Die KA-Gruppierung stimmt nicht mit den Ergebnisblöcken überein.');
            seen.add(group.index);
          }
        }
      }
      if(item.weight!==undefined){
        for (const id of seen) {
          const total=ordered[id][field]+item.weight;
          if (!Number.isSafeInteger(total)) fail('Die Gruppenmitgliedschaften überschreiten den sicheren Zahlenbereich.');
          ordered[id][field]=total;
        }
        seen=new Set<number>();
      }
    }
  }
  return ordered.map(group=>({labels:group.labels,values:group.aggregate.finish(group.contracts,group.weights)}));
}

export type PeriodGroup = {period: import('./output').OutputPeriod; date:string; prefix:string; values:import('./kpi').Point['values']};
export type PeriodIndex = {format:'ka-period-blocks-1'; blocks:Block[]};

export function checkedPeriodIndex(value:unknown): PeriodIndex {
  if(!isRecord(value)||!hasKeys(value,['format','blocks'])||value.format!=='ka-period-blocks-1'||
      !Array.isArray(value.blocks)||value.blocks.length>32768) return fail('Ungültiger KA-Zeitreihenindex.');
  for(const block of value.blocks){
    if(!isRecord(block)||!hasKeys(block,['hash','bytes','count'])||!isHash(block.hash)||
       !Number.isSafeInteger(block.bytes)||Number(block.bytes)<1||Number(block.bytes)>cubeBlockBytes||
       !Number.isSafeInteger(block.count)||Number(block.count)<1) fail('Ungültiger KA-Zeitreihenblock.');
  }
  return value as PeriodIndex;
}

function checkedPeriodGroup(value:unknown):PeriodGroup {
  if(!isRecord(value)||!hasKeys(value,['period','date','prefix','values'])||
      !['outputWeek','outputMonth','outputYear'].includes(String(value.period))||
      typeof value.prefix!=='string'||!isRecord(value.values))return fail('Ungültige KA-Periodengruppe.');
  checkedReport({version:1,series:{[String(value.period)]:[{date:value.date,
    values:Object.fromEntries(Object.entries(value.values).map(([field,amount])=>[value.prefix+field,amount]))}]}});
  return value as PeriodGroup;
}

export async function stagePeriodGroups(groups: AsyncIterable<PeriodGroup>, target:FileWriter):Promise<PeriodIndex> {
  const names=new Set(await target.names()), encoder=new TextEncoder(), blocks:Block[]=[];
  let items:string[]=[], bytes=64;
  async function flush(){
    if(!items.length)return;
    blocks.push(await storeBlock(target,names,'{"format":"ka-cube-block-1","items":['+items.join(',')+']}',items.length));
    items=[];bytes=64;
  }
  for await(const group of groups){
    const text=json(checkedPeriodGroup(group)), size=encoder.encode(text).length+1;
    if(size+64>cubeBlockBytes)fail('Eine KA-Periodengruppe überschreitet das Blockbudget.');
    if(bytes+size>cubeBlockBytes)await flush();
    items.push(text);bytes+=size;
  }
  await flush();
  return checkedPeriodIndex({format:'ka-period-blocks-1',blocks});
}

export async function* readPeriodGroups(reader:FileReader,index:PeriodIndex){
  for(const block of checkedPeriodIndex(index).blocks){
    const {items}=await readBlock(reader,block);
    for(const item of items)yield checkedPeriodGroup(item);
  }
}

export async function copyPeriodBlocks(reader:FileReader,target:FileWriter,index:PeriodIndex):Promise<PeriodIndex>{
  const names=new Set(await target.names()), blocks:Block[]=[];
  for(const block of checkedPeriodIndex(index).blocks){
    const {text,items}=await readBlock(reader,block);
    for(const item of items)checkedPeriodGroup(item);
    blocks.push(await storeBlock(target,names,text,block.count));
  }
  return {...index,blocks};
}

/** Reads only cell pages for the selected latency/age distribution. */
export async function queryCubeBlockHistogram(reader:FileReader,index:CubeSourceIndex,query:Query,
    field:'lag'|'age'|'overdue',view:'current'|'history'='current',signal?:AbortSignal) {
  const {root,kind}=checkedCubeIndex(index);
  const node=view==='current'?root:root.history;
  if(!node)return [];
  const frequencies=new Map<number,number>();
  for(const block of node.arrays.cells){
    signal?.throwIfAborted();
    const {items}=await readBlock(reader,block);
    checkedCube({version:4,profile,sources:{[kind]:{...node.meta,cells:items,contracts:[],entities:[],weights:[]}}});
    for(const cell of items as SourceCube['cells']){
      if(!matchesCubeCell(cell,node.meta.mode,query))continue;
      for(const [days,count] of cell.hist[field]??[]){
        const sum=(frequencies.get(days)??0)+count;
        if(!Number.isSafeInteger(sum))fail('Die Häufigkeit überschreitet den sicheren Zahlenbereich.');
        frequencies.set(days,sum);
      }
    }
  }
  return [...frequencies].sort(([a],[b])=>a-b);
}

/** Same calendar contract as the legacy view; input pages remain bounded. */
export async function queryInvoicePeriods(reader:FileReader,index:CubeSourceIndex,query:Query,
    grain:'week'|'month',selected='',comparison='',partial=false,signal?:AbortSignal){
  if(index.kind!=='KA_001')return fail('Der Periodenvergleich benötigt das Rechnungsregister.');
  const {root}=checkedCubeIndex(index);
  const range=invoicePeriodRange(query.origin||root.meta.observed.at(-1)!,grain,selected,comparison,partial);
  if(!range)return null;
  const scope={filters:query.filters,...(query.origin?{origin:query.origin}:{})};
  const view=query.origin?'history':'current';
  const current=await queryCubeBlocks(reader,index,{...scope,from:range.from,to:range.to},view,signal);
  const previous=await queryCubeBlocks(reader,index,{...scope,from:range.beforeFrom,to:range.beforeTo},view,signal);
  if(!current||!previous)return null;
  return invoicePeriodValues(range,current,previous);
}

/** Snapshot entities are verified one block at a time; no source identities are exposed. */
async function* snapshotEntities(reader:FileReader,index:CubeSourceIndex,signal?:AbortSignal) {
  const {root,kind}=checkedCubeIndex(index);
  if(kind!=='KA_003'&&kind!=='KA_006')fail('Keine Snapshot-Quelle.');
  const count=root.arrays.cells.reduce((n,b)=>n+b.count,0);
  for(const block of root.arrays.entities){
    signal?.throwIfAborted();
    for(const value of (await readBlock(reader,block)).items)
      yield checkedEntityCohort(value,count,root.meta.observed.length);
  }
}
/** Verify per-day entity coverage and detect duplicate positions before publication. */
export async function verifySnapshotEntities(reader:FileReader,index:CubeSourceIndex,signal?:AbortSignal,progress?:(done:number)=>void){
  const {root,kind}=checkedCubeIndex(index);
  if(kind!=='KA_003'&&kind!=='KA_006')fail('Keine Snapshot-Quelle.');
  const totals=new Map(root.meta.observed.map(day=>[day,0]));
  for(const block of root.arrays.cells){
    signal?.throwIfAborted();
    const {items}=await readBlock(reader,block);
    checkedCube({version:4,profile,sources:{[kind]:{...root.meta,cells:items,contracts:[],entities:[],weights:[]}}});
    for(const cell of items as SourceCube['cells']){
      const sum=(totals.get(cell.date)??0)+(cell.sums.count??0);
      if(!Number.isSafeInteger(sum))fail('Die Snapshot-Zahl überschreitet den sicheren Zahlenbereich.');
      totals.set(cell.date,sum);
    }
  }
  const lookup=await cellLookup(reader,root,kind,signal), actual=new Map<string,number>();
  let verified = 0;
  for await(const entity of snapshotEntities(reader,index,signal)){
    const seen=new Set<string>();
    for(const ordinal of entity.cells){
      const cell=await lookup(ordinal);
      if(!totals.has(cell.date)||seen.has(cell.date))fail('Mehrdeutige KA-Entität am Stichtag.');
      seen.add(cell.date);
      const sum=(actual.get(cell.date)??0)+entity.count;
      if(!Number.isSafeInteger(sum))fail('Die Snapshot-Zahl überschreitet den sicheren Zahlenbereich.');
      actual.set(cell.date,sum);
      if (++verified % 2048 === 0) {
        progress?.(verified);
        if(signal) await new Promise<void>(resolve=>setTimeout(resolve,0));
      }
    }
  }
  progress?.(verified);
  for(const [day,total] of totals)if((actual.get(day)??0)!==total)fail('Snapshot-Bestand und Entitätsmuster widersprechen sich.');
}
export async function querySnapshotMovement(reader:FileReader,index:CubeSourceIndex,query:Query,
    before:string,after:string,signal?:AbortSignal){
  const {root,kind}=checkedCubeIndex(index),observed=root.meta.observed;
  if(!observed.includes(before)||!observed.includes(after)||before>=after)return null;
  const left=await queryCubeBlocks(reader,index,{...query,from:before,to:before},'current',signal);
  const right=await queryCubeBlocks(reader,index,{...query,from:after,to:after},'current',signal);
  if(!left||!right) return null;
  return movementFromEntities(snapshotEntities(reader,index,signal),observed,query,before,after,
    await cellLookup(reader,root,kind,signal),
    (cell,q)=>matchesCubeCell(cell,root.meta.mode,q),{before:left.count,after:right.count},signal);
}
export async function querySnapshotLifecycle(reader:FileReader,index:CubeSourceIndex,query:Query,
    asOf:string,evidenceComplete:boolean,signal?:AbortSignal){
  const {root,kind}=checkedCubeIndex(index);
  return lifecycleFromEntities(snapshotEntities(reader,index,signal),root.meta.observed,query,asOf,
    await cellLookup(reader,root,kind,signal),(cell,q)=>matchesCubeCell(cell,root.meta.mode,q),evidenceComplete,signal);
}

/** One pass over verified cohorts for the unfiltered daily and weekly stock balances. */
export async function snapshotBalances(reader:FileReader,index:CubeSourceIndex,signal?:AbortSignal) {
  const {root,kind} = checkedCubeIndex(index);
  const observed = root.meta.observed;
  const lastInWeek = [...new Map(observed.map(day => [week(day),day])).values()];
  const series = (days:readonly string[]) => days.map((date,i) => ({
    date,
    values:{stock:0,interval:i ? (Date.parse(date)-Date.parse(days[i-1]))/86400000 : null,
      incoming:i ? 0 : null,outgoing:i ? 0 : null,retained:i ? 0 : null,shifts:i ? 0 : null,
      reentry:i ? 0 : null,newOnly:i ? 0 : null},
  }));
  const daily=series(observed), weekly=series(lastInWeek);
  const byDay=new Map(observed.map((day,i)=>[day,i])), byWeek=new Map(lastInWeek.map((day,i)=>[day,i]));
  const lookup=await cellLookup(reader,root,kind,signal);
  for await (const entity of snapshotEntities(reader,index,signal)) {
    const positions=new Map<number,number>(),weeklyPositions=new Map<number,number>();
    for(const [position,ordinal] of entity.cells.entries()){
      const {date}=await lookup(ordinal), day=byDay.get(date), weekIndex=byWeek.get(date);
      if(day===undefined || positions.has(day))fail('Mehrdeutige Entität in der Bestandsbilanz.');
      positions.set(day,position);
      if(weekIndex!==undefined)weeklyPositions.set(weekIndex,position);
    }
    const add=(target:typeof daily,active:Map<number,number>)=>{
      const first=Math.min(...active.keys());
      for(const [i,position] of active){
        const values=target[i].values,previous=active.get(i-1);
        const increment=(v:typeof values,field:keyof typeof values)=>{
          const total=(v[field]??0)+entity.count;
          if(!Number.isSafeInteger(total))fail('Bestandsbilanz überschreitet die sichere Zahlengröße.');
          v[field]=total;
        };
        increment(values,'stock');
        if(i>0){
          if(previous===undefined){
            increment(values,'incoming');
            increment(values,first<i?'reentry':'newOnly');
          }else{
            increment(values,'retained');
            if(entity.texts?.[previous]!==entity.texts?.[position])increment(values,'shifts');
          }
        }
        if(i+1<target.length&&!active.has(i+1))increment(target[i+1].values,'outgoing');
      }
    };
    add(daily,positions);
    add(weekly,weeklyPositions);
  }
  return {daily,weekly};
}
