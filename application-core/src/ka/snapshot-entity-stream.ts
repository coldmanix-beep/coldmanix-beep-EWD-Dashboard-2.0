/**
 * KA_003/006 entity patterns, based on cube.ts at 42d2ab2.
 * Private full-key external sorting; public output uses existing Cohort format.
 * The caller supplies createContractPairSort(workspace), not a new database.
 */
export type Pair = [string, number];
export interface PairSort {
  add(key: string, value: number): Promise<void>;
  pairs(): AsyncIterable<Pair>;
  close(): Promise<void>;
}
export type SortFactory = () => Promise<PairSort>;
export type EntityCohort = {
  cells: number[]; count: number;
  errors?: number[]; texts?: number[]; statuses?: number[]; evidence?: number[];
};
export type Observation = {
  id: string; ordinal: number; day: number;
  error: string; text: string; status: string;
  movementClass?: number;
};
export type SnapshotMovementPosition = { day:number; text:number; movementClass:number };
export type EntityQuery = {from?: string; to?: string; origin?: string; filters?: Record<string,string[]>};
export type EntityCell = {date: string; dims: Record<string,string>};
export type EntityLookup<C extends EntityCell> = (ordinal:number) => Promise<C>;
export type EntityMatcher<C extends EntityCell,Q extends EntityQuery> = (cell:C, query:Q) => boolean;
const fields = ['errors','texts','statuses'] as const;
type Equality = typeof fields[number];
const fail = (message:string):never => {throw new Error(message);};
const integer = (n:unknown):n is number => typeof n==='number' && Number.isSafeInteger(n) && n>=0;
function addExact(a:number,b:number) {const n=a+b;if(!Number.isSafeInteger(n))fail('KA-Entitaetszahl ausserhalb des sicheren Zahlenbereichs.');return n;}
function validateDays(days:number) {if(!integer(days)||days===0||days>5000)fail('Ungueltige Zahl beobachteter KA-Stichtage.');}
const padded=(n:number)=>String(n).padStart(16,'0');

/**
 * One snapshot identity may occur at most once per observed day.
 * Four private sorts of full values would suffice; here three sort streams are
 * used: equality classes, ordered positions, identical public patterns.
 * No map is proportional to the complete source or to all private identities.
 */
export async function createSnapshotEntityPatterns(makeSort:SortFactory, observedCount:number,
    signal?:AbortSignal, progress:(phase:string,done:number)=>void=()=>{},
    onEntity?:(positions:readonly SnapshotMovementPosition[])=>void) {
  validateDays(observedCount);
  const resources:PairSort[]=[];
  let state:'adding'|'reading'|'closed'='adding', rows=0;
  async function allocate(){const s=await makeSort();resources.push(s);return s;}
  async function close(){if(state==='closed')return;state='closed';const results=await Promise.allSettled(resources.splice(0).map(s=>s.close()));const bad=results.find(r=>r.status==='rejected');if(bad?.status==='rejected')throw bad.reason;}
  let equal:PairSort, ordered:PairSort;
  try{equal=await allocate();ordered=await allocate();}catch(e){await close();throw e;}
  function writable(){signal?.throwIfAborted();if(state!=='adding')fail('KA-Entitaetshistorie bereits abgeschlossen.');}
  return {
    async add(o:Observation) {
      writable();
      if(typeof o.id!=='string'||!o.id||!integer(o.ordinal)||!integer(o.day)||o.day>=observedCount||
        typeof o.error!=='string'||typeof o.text!=='string'||typeof o.status!=='string')fail('Ungueltige private KA-Entitaetszuordnung.');
      await ordered.add(JSON.stringify([o.id,padded(o.ordinal),'day']),o.day);
      if(onEntity){
        if(!integer(o.movementClass))fail('Ungueltige private KA-Bewegungsklasse.');
        await ordered.add(JSON.stringify([o.id,padded(o.ordinal),'movementClass']),o.movementClass!);
      }
      await equal.add(JSON.stringify([o.id,'errors',o.error]),o.ordinal);
      await equal.add(JSON.stringify([o.id,'texts',o.text]),o.ordinal);
      await equal.add(JSON.stringify([o.id,'statuses',o.status]),o.ordinal);
      rows=addExact(rows,1);if(rows%2048===0)progress('Entitaetspositionen schreiben',rows);
    },
    /** Only supply M3 evidence from an independently verified dependency. */
    async addEvidence(id:string,day:number) {
      writable();if(!id||!integer(day)||day>=observedCount)fail('Ungueltiger privater Buchungsnachweis.');
      await ordered.add(JSON.stringify([id,'~','evidence']),day);
    },
    async *patterns(evidenceComplete=false):AsyncGenerator<EntityCohort> {
      writable();state='reading';
      try {
        let prior:string|undefined, representative=0, sorted=0;
        // Complete equality is tested by the existing full-key sort, never hash equality.
        for await(const [key,ordinal] of equal.pairs()) {
          signal?.throwIfAborted();
          const [id,field]=JSON.parse(key) as [string,Equality,string];
          if(key!==prior){prior=key;representative=ordinal;}
          await ordered.add(JSON.stringify([id,padded(ordinal),field]),representative);
          if(++sorted%2048===0)progress('Gleichheitsklassen reduzieren',sorted);
        }
        await equal.close();resources.splice(resources.indexOf(equal),1);
        const patterns=await allocate();
        let id:string|undefined, currentOrdinal:number|undefined, currentDay:number|undefined, currentClass:number|undefined;
        let movementPositions:SnapshotMovementPosition[]=[];
        let current:Partial<Record<Equality,number>>={}, cohort!:Omit<EntityCohort,'count'>;
        let seenDays!:Set<number>, ranks!:Record<Equality,Map<number,number>>;
        let serial=0, positions=0;
        function reset() {
          cohort={cells:[],errors:[],texts:[],statuses:[],...(evidenceComplete?{evidence:[]}:{})};
          seenDays=new Set();ranks={errors:new Map(),texts:new Map(),statuses:new Map()};
          currentOrdinal=undefined;currentDay=undefined;currentClass=undefined;current={};movementPositions=[];
        }
        reset();
        function finishPosition(){
          if(currentOrdinal===undefined)return;
          if(currentDay===undefined||seenDays.has(currentDay)||fields.some(f=>current[f]===undefined))
            fail('Mehrdeutige oder unvollstaendige KA-Entitaetsposition.');
          if(cohort.cells.length>=observedCount)fail('KA-Entitaet hat mehr Positionen als Stichtage.');
          seenDays.add(currentDay!);cohort.cells.push(currentOrdinal);
          for(const field of fields){const r=ranks[field],v=current[field]!;if(!r.has(v))r.set(v,r.size);cohort[field]!.push(r.get(v)!);}
          if(onEntity){
            if(currentClass===undefined)fail('Private KA-Bewegungsklasse fehlt.');
            movementPositions.push({day:currentDay!,text:cohort.texts!.at(-1)!,movementClass:currentClass!});
          }
          positions=addExact(positions,1);currentOrdinal=undefined;currentDay=undefined;currentClass=undefined;current={};
        }
        async function finishEntity(){
          finishPosition();if(id===undefined)return;
          if(!cohort.cells.length)fail('Buchungsnachweis ohne beobachtete KA-Entitaet.');
          onEntity?.(movementPositions);
          // <= 5000 positions; only integers, no private text or identity in this key.
          await patterns.add(JSON.stringify(cohort),serial++);
          if(serial%2048===0)progress('Entitaetsmuster schreiben',serial);
        }
        for await(const [key,value] of ordered.pairs()) {
          signal?.throwIfAborted();const [next,position,field]=JSON.parse(key) as [string,string,string];
          if(next!==id){await finishEntity();reset();id=next;}
          if(position==='~'){
            finishPosition();
            if(!evidenceComplete||field!=='evidence'||!cohort.evidence||value>=observedCount||
              (cohort.evidence.length>0&&value<=cohort.evidence[cohort.evidence.length-1]))fail('Ungueltige Buchungsnachweisfolge.');
            cohort.evidence!.push(value);continue;
          }
          const ordinal=Number(position);
          if(!integer(ordinal)||padded(ordinal)!==position)fail('Ungueltige KA-Zellnummer.');
          if(ordinal!==currentOrdinal){finishPosition();currentOrdinal=ordinal;}
          if(field==='day'){
            if(currentDay!==undefined||value>=observedCount)fail('Mehrere Stichtage fuer dieselbe Entitaetsposition.');
            currentDay=value;
          }else if(field==='movementClass'){
            if(!onEntity||currentClass!==undefined||!integer(value))fail('Mehrdeutige private KA-Bewegungsklasse.');
            currentClass=value;
          }else{
            if(!fields.includes(field as Equality)||current[field as Equality]!==undefined||value>ordinal)fail('Mehrdeutige KA-Gleichheitsklasse.');
            current[field as Equality]=value;
          }
        }
        await finishEntity();
        if(positions!==rows)fail('KA-Entitaetspositionen sind nicht eindeutig oder unvollstaendig.');
        await ordered.close();resources.splice(resources.indexOf(ordered),1);
        let last:string|undefined, count=0;
        for await(const [key] of patterns.pairs()) {
          signal?.throwIfAborted();
          if(last!==undefined&&key!==last){yield {...JSON.parse(last),count};count=0;}
          last=key;count=addExact(count,1);
        }
        if(last!==undefined)yield {...JSON.parse(last),count};
        progress('Entitaetsmuster bestaetigt',serial);
      } finally {await close();}
    },
    close,
  };
}

/** Existing Cohort schema, including legacy optional equality arrays. */
export function checkedEntityCohort(value:unknown, cellCount:number, observedCount:number):EntityCohort {
  validateDays(observedCount);
  if(!integer(cellCount)||typeof value!=='object'||value===null||Array.isArray(value))fail('Ungueltiges KA-Entitaetsmuster.');
  const v=value as Record<string,unknown>;
  const allowed=['cells','count','errors','texts','statuses','evidence'];
  if(Object.keys(v).some(k=>!allowed.includes(k))||!integer(v.count)||v.count<1||!Array.isArray(v.cells)||
    !v.cells.length||v.cells.length>observedCount||v.cells.some((n,i,a)=>!integer(n)||n>=cellCount||(i>0&&n<=a[i-1])))
    fail('Ungueltige KA-Entitaetszellen.');
  const length=(v.cells as number[]).length;
  for(const field of fields)if(Object.hasOwn(v,field)){
    const a=v[field];if(!Array.isArray(a)||a.length!==length||a.some(n=>!integer(n)||n>=length))fail('Ungueltige KA-Gleichheitsfolge.');
  }
  if(Object.hasOwn(v,'evidence')){const a=v.evidence;if(!Array.isArray(a)||a.some((n,i)=>!integer(n)||n>=observedCount||(i>0&&n<=a[i-1])))fail('Ungueltige KA-Buchungsnachweisfolge.');}
  return v as unknown as EntityCohort;
}
export type Movement = {before:number;after:number;incoming:number;outgoing:number;retained:number;newIds:number;removedIds:number;filterIn:number;filterOut:number;net:number;reentry:number;newOnly:number;errorChanges:number;statusChanges:number;rawTextChanges:number};

/** The movementCube() contract, without loading all cells/entities at once. */
export async function movementFromEntities<C extends EntityCell,Q extends EntityQuery>(
  entities:AsyncIterable<EntityCohort>, observed:readonly string[], query:Q, before:string, after:string,
  lookup:EntityLookup<C>, matches:EntityMatcher<C,Q>, expected:{before:number;after:number}, signal?:AbortSignal):Promise<Movement|null> {
  if(!observed.includes(before)||!observed.includes(after)||before>=after)return null;
  const left={...query,from:before,to:before},right={...query,from:after,to:after};
  const result:Movement={before:0,after:0,incoming:0,outgoing:0,retained:0,newIds:0,removedIds:0,filterIn:0,filterOut:0,net:0,reentry:0,newOnly:0,errorChanges:0,statusChanges:0,rawTextChanges:0};
  for await(const group of entities){
    signal?.throwIfAborted();let old:{cell:C;position:number}|undefined,now:typeof old, earlier=false;
    const days=new Set<string>();
    for(const [position,ordinal] of group.cells.entries()){
      signal?.throwIfAborted();const cell=await lookup(ordinal);
      if(!observed.includes(cell.date)||days.has(cell.date))fail('Mehrdeutige KA-Entitaet am Stichtag.');days.add(cell.date);
      if(cell.date===before)old={cell,position};if(cell.date===after)now={cell,position};if(cell.date<before)earlier=true;
    }
    const l=Boolean(old&&matches(old.cell,left)),r=Boolean(now&&matches(now.cell,right)),n=group.count;
    const inc=(field:keyof Movement)=>{result[field]=addExact(result[field],n);};
    if(l)inc('before');if(r)inc('after');
    if(r&&!l){inc('incoming');if(!old){inc('newIds');inc(earlier?'reentry':'newOnly');}else inc('filterIn');}
    if(l&&!r){inc('outgoing');inc(now?'filterOut':'removedIds');}
    if(l&&r)inc('retained');
    if(old&&now&&(l||r)){
      if(group.texts&&group.texts[old.position]!==group.texts[now.position])inc('rawTextChanges');
      if(group.errors?group.errors[old.position]!==group.errors[now.position]:old.cell.dims.error!==now.cell.dims.error)inc('errorChanges');
      if(group.statuses?group.statuses[old.position]!==group.statuses[now.position]:old.cell.dims.status!==now.cell.dims.status)inc('statusChanges');
    }
  }
  result.net=result.incoming-result.outgoing;
  if(result.before!==expected.before||result.after!==expected.after||result.before+result.net!==result.after||
    result.retained+result.outgoing!==result.before||result.retained+result.incoming!==result.after)fail('KA-Bestandsbilanz und Entitaetsmuster widersprechen sich.');
  return result;
}

/** Missing M3 dependency must not be interpreted as a negative booking proof. */
export async function lifecycleFromEntities<C extends EntityCell,Q extends EntityQuery>(
  entities:AsyncIterable<EntityCohort>, observed:readonly string[], query:Q, asOf:string,
  lookup:EntityLookup<C>, matches:EntityMatcher<C,Q>, evidenceComplete:boolean, signal?:AbortSignal) {
  const day=observed.indexOf(asOf);if(day<0)return null;
  let ever=0,open=0,withEvidence=0,disappearedUnknown=0,openWithEvidence=0;
  for await(const group of entities){
    signal?.throwIfAborted();let found=false,present=false;const days=new Set<string>();
    if(evidenceComplete&&!group.evidence)fail('Buchungsnachweis ist nicht vollstaendig.');
    for(const ordinal of group.cells){signal?.throwIfAborted();const cell=await lookup(ordinal);
      if(!observed.includes(cell.date)||days.has(cell.date))fail('Mehrdeutige KA-Entitaet am Stichtag.');days.add(cell.date);
      found||=matches(cell,{...query,from:'',to:asOf});present||=matches(cell,{...query,from:asOf,to:asOf});}
    if(!found)continue;const n=group.count,confirmed=evidenceComplete&&group.evidence!.includes(day);
    ever=addExact(ever,n);if(present)open=addExact(open,n);if(confirmed)withEvidence=addExact(withEvidence,n);
    if(!present&&!confirmed)disappearedUnknown=addExact(disappearedUnknown,n);if(present&&confirmed)openWithEvidence=addExact(openWithEvidence,n);
  }
  return {ever,open,withEvidence:evidenceComplete?withEvidence:null,disappearedUnknown:evidenceComplete?disappearedUnknown:null,openWithEvidence:evidenceComplete?openWithEvidence:null};
}
