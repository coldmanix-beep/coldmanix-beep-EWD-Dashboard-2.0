import { cell, type Partition, type Row } from '../ka/schema';
import { calendarDate } from '../export-contract';
import { fail, hasKeys, isRecord } from '../contracts';
import { sourceOverlap, normalizeRelations } from './relations';
import { lwTypes, type LwKind } from './headers';

export const calculationVersion = 'lw-050.1';
export type Availability = 'NOT_COLLECTED' | 'EMPTY' | 'VALID' | 'INVALID';
export function fieldAvailability(columns: readonly string[], row: Row, field: string, valid: (s: string) => boolean = () => true): Availability {
  const i=columns.indexOf(field); return i<0?'NOT_COLLECTED':!row[i]?'EMPTY':valid(row[i]!)?'VALID':'INVALID';
}
export type Mapping = { id:string; revision:number; domain:string; source:LwKind; field:string; raw:string;
  context:string; label:string; outcome:'offen'|'bestätigt'|'abgelehnt'|'technisch'|'ungeklärt';
  validFrom:string; validTo:string|null; approved:boolean; rank:number|null };
export const mappingDomains=['company','sector','tariff','product','productFamily','version','process','processGroup','status','category','reason','reply','format','marketPartner','direction','role','team','incomingType','replyDuty'] as const;
export function safeLabel(s:unknown):s is string {return typeof s==='string' && s.trim().length>0&&s.length<=120&&!/[<>@\\/\u0000-\u001f]/.test(s)&&!/[0-9]{6,}/.test(s);}
export function checkedMappings(value:unknown):Mapping[]{
  if(!Array.isArray(value)||value.length>10000)fail('Der Mappingkatalog ist ungültig.');
  const ids=new Set<string>();
  for(const m of value){
    if(!isRecord(m)||!hasKeys(m,['id','revision','domain','source','field','raw','context','label','outcome','validFrom','validTo','approved','rank'])||
      !/^MAP-[a-zA-Z0-9-]{1,60}$/.test(String(m.id))||ids.has(String(m.id))||!Number.isSafeInteger(m.revision)||Number(m.revision)<1||
      !mappingDomains.includes(m.domain as typeof mappingDomains[number])||!lwTypes.includes(m.source as LwKind)||
      typeof m.field!=='string'||typeof m.raw!=='string'||!m.raw||typeof m.context!=='string'||!safeLabel(m.label)||
      !['offen','bestätigt','abgelehnt','technisch','ungeklärt'].includes(String(m.outcome))||typeof m.approved!=='boolean'||
      !calendarDate(String(m.validFrom))||!(m.validTo===null||calendarDate(String(m.validTo))&&String(m.validTo)>=String(m.validFrom))||
      !(m.rank===null||Number.isSafeInteger(m.rank)&&Number(m.rank)>=0))fail('Eine Zuordnung ist ungültig oder enthält kein sicheres öffentliches Label.');
    ids.add(String(m.id));
  }
  // Two approved simultaneously valid contradictory mappings must never win by file order.
  for(let i=0;i<value.length;i++)for(let j=i+1;j<value.length;j++){
    const a=value[i],b=value[j];if(a.approved&&b.approved&&['domain','source','field','raw'].every(k=>a[k]===b[k])&&(a.context===b.context||!a.context||!b.context)&&
      a.validFrom<=(b.validTo??'9999-12-31')&&b.validFrom<=(a.validTo??'9999-12-31'))fail('Freigegebene Mappingzeiträume überschneiden sich.');
  }
  return value as Mapping[];
}
export const dimensionFields:Record<LwKind,Record<string,string>>={
  LW_002:{sector:'SPARTE',process:'FXPROZESSID',processGroup:'FXPROZESSGRUPPENID',status:'FXPROZESSSTATUSID',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',reply:'NAANTWORTSTATUS',format:'PRUEFIDENT',formatVersion:'PID_VERSION',messageType:'UTILMD_TYP',sender:'SENDER',recipient:'EMPFAENGER',senderRole:'SENDER_ROLLE',recipientRole:'EMPFAENGER_ROLLE'},
  LW_003:{sector:'SPARTE',process:'FXPROZESSID',processGroup:'FXPROZESSGRUPPENID',status:'FXPROZESSSTATUSID',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',reply:'NAANTWORTSTATUS',format:'PRUEFIDENT',formatVersion:'PID_VERSION',messageType:'UTILMD_TYP',sender:'SENDER',recipient:'EMPFAENGER',senderRole:'SENDER_ROLLE',recipientRole:'EMPFAENGER_ROLLE'},
  LW_005:{sector:'SPARTE',company:'LIEFERANT',tariff:'TARIF',version:'VERTRAGSVERSION',operator:'NETZBETREIBER',oldSupplier:'ALTLIEFERANT',category:'KATEGORIE',reason:'TRANSAKTIONSGRUND',move:'UMZUGSART',status:'Status Anmeldung Antwort',reply:'ANMELDUNG_ANTWORT_STATUS',format:'ANMELDUNG_PRUEFIDENT',direction:'UTILMD_RICHTUNG_ANMELDUNG'},
  LW_006:{sector:'SPARTE',category:'KUENDIGUNG_KATEGORIE',reason:'KUENDIGUNG_TRANSAKTIONSGRUND',status:'STATUSID_EINGEHEND',process:'PROZESSID_AUSGEHEND',reply:'NAANTWORTSTATUS',format:'KUENDIGUNG_PRUEFIDENT',sender:'ABSENDER',recipient:'EMPFAENGER',direction:'RICHTUNG_EINGEHEND'},
  LW_007:{sector:'SPARTE',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',status:'ANTWORT_PROZESSSTATUSID',process:'PROZESS',reply:'ANTWORT_STATUS',format:'PRUEFIDENT_EINGANG',sender:'ABSENDER',company:'LIEFERANT',direction:'RICHTUNG_EINGANG'},
};
export const unknown='Nicht zugeordnet';
export const processLabels:Record<string,string>={'11000457':'Stammdatensync und Anmeldung ÜNB','11000473':'Datenclearing aktiv','11000475':'Datenclearing passiv'};
export const publicDimensions=[...new Set(Object.values(dimensionFields).flatMap(Object.keys)), 'workGroup','outcome','incomingType','replyDuty','product','productFamily'];
export type State={observed:string;event:string|null;created:string|null;dims:Record<string,string[]>;processes:number;answers:number;hasRegistration:boolean;conflicts:number;dateQuality:Availability;statusSignature:number;processSignature:number;groupSignature:number};
export type Cohort={count:number;states:number[]};
type PrivateCohort={count:number;states:State[]};
export type Source={observed:string[];states:State[];cohorts:Cohort[];rows:number;excluded:number;mappingRevision:number;completeness:'NOT_PROVEN'};
export type LwCube={version:1;calculation:typeof calculationVersion;sources:Partial<Record<LwKind,Source>>;overlap:ReturnType<typeof sourceOverlap>};
type Entity={rows:Map<string,Row>;states:State[];statusSignatures:Map<string,number>};
const at=(kind:LwKind,row:Row,field:string)=>cell(kind,row,field)?.trim()??'';
export const mappingDomain=(dim:string)=>mappingDomains.includes(dim as typeof mappingDomains[number])?dim:['sender','recipient','operator','oldSupplier'].includes(dim)?'marketPartner':['senderRole','recipientRole'].includes(dim)?'role':'format';
type MappingIndex=Map<string,Mapping[]>;
const mappingKey=(source:string,field:string,raw:string,context:string,domain:string)=>JSON.stringify([source,field,raw,context,domain]);
function mapped(index:MappingIndex,kind:LwKind,field:string,raw:string,day:string,context:string,domain:string){
  return [...index.get(mappingKey(kind,field,raw,context,domain))??[],...context?index.get(mappingKey(kind,field,raw,'',domain))??[]:[]].find(m=>m.validFrom<=day&&(!m.validTo||m.validTo>=day));
}
export function lwSession(mappings:Mapping[]=[],mappingRevision=0){
  checkedMappings(mappings);
  const mappingIndex:MappingIndex=new Map();for(const m of mappings.filter(m=>m.approved)){const key=mappingKey(m.source,m.field,m.raw,m.context,m.domain),values=mappingIndex.get(key)??[];values.push(m);mappingIndex.set(key,values);}
  const parts:Partition[]=[];
  return {add(p:Partition[]){parts.push(...p.filter(p=>lwTypes.includes(p.kind as LwKind)));},finish():LwCube{
    const sources:LwCube['sources']={};
    for(const kind of lwTypes){
      const history=parts.filter(p=>p.kind===kind).sort((a,b)=>a.execution.localeCompare(b.execution));if(!history.length)continue;
      const entities=new Map<string,Entity>();let rowCount=0,excluded=0;
      for(const part of history){
        rowCount+=part.rows.length;
        const validRows=kind==='LW_006'?part.rows.filter(row=>at(kind,row,'KUENDIGUNG_KATEGORIE')==='E02'):part.rows;
        excluded+=part.rows.length-validRows.length;
        const byParent=normalizeRelations({...part,rows:validRows}).parents;
        for(const [id,rows] of byParent){
          const entity:Entity=entities.get(id)??{rows:new Map(),states:[],statusSignatures:new Map()};entities.set(id,entity);
          if(kind==='LW_002')entity.rows.clear();
          for(const row of rows){
            // Typed relationships, not a joined parent count; all distinct answers survive later exports.
            const childFields=kind==='LW_005'?['KUENDIGUNG_ID','KUENDIGUNG_ANTWORT_ID','ANMELDUNG_ID','ANMELDUNG_ANTWORT_ID']:kind==='LW_006'?['KUENDIGUNG_ID','ANTWORT_ID']:kind==='LW_007'?['ANTWORT_ID']:[];
            const child=JSON.stringify(childFields.map(f=>[f,at(kind,row,f)]));entity.rows.set(child,row);
          }
          const values=[...entity.rows.values()],dims:State['dims']={};
          const add=(dimension:string,label:string)=>{const a=dims[dimension]??=[];if(!a.includes(label))a.push(label);};
          let conflicts=0;const outcomes=new Set<string>();
          for(const row of values){const context=at(kind,row,'FXPROZESSID')||at(kind,row,'PROZESSID_AUSGEHEND')||at(kind,row,'Prozess Anmeldung Ausgang')||at(kind,row,'PROZESS');
            for(const [dim,field] of Object.entries(dimensionFields[kind])){
              const parentField=['sector','company','tariff','version','operator','oldSupplier','category','reason','move'].includes(dim);
              const parentValues=parentField?[...new Set(rows.map(r=>at(kind,r,field)))]:[];
              if(parentValues.length>1)conflicts++;
              const raw=parentField?parentValues.length===1?parentValues[0]:'':at(kind,row,field),m=mapped(mappingIndex,kind,field,raw,part.execution,context,mappingDomain(dim));
              let label=m?.label??unknown;
              if(dim==='sector'&&['Strom','Gas','Wärme'].includes(raw))label=raw;
              if(dim==='process'&&processLabels[raw])label=processLabels[raw];
              add(dim,label);if(dim==='status'&&raw)outcomes.add(m?.outcome??'ungeklärt');
            }
            const proc=at(kind,row,'FXPROZESSID');
            add('workGroup',proc==='11000457'?'Technisch':proc==='11000473'||proc==='11000475'?'Operativ':unknown);
          }
          add('outcome',outcomes.size===1?[...outcomes][0]:'ungeklärt');
          add('incomingType',unknown);add('replyDuty',unknown);
          const products=rows.flatMap(row=>{const raw=JSON.stringify(['TARIF','VERTRAGSVERSION','LIEFERANT','SPARTE'].map(f=>cell(kind,row,f)));const m=mapped(mappingIndex,kind,'$product',raw,part.execution,'','product');return m?[m]:[];});
          for(const label of products.length?products.map(m=>m.label):[unknown])add('product',label);
          const families=rows.flatMap(row=>{const raw=JSON.stringify(['TARIF','VERTRAGSVERSION','LIEFERANT','SPARTE'].map(f=>cell(kind,row,f)));const m=mapped(mappingIndex,kind,'$product',raw,part.execution,'','productFamily');return m?[m]:[];});for(const label of families.length?families.map(m=>m.label):[unknown])add('productFamily',label);
          const events=[...new Set(rows.map(row=>at(kind,row,kind==='LW_002'||kind==='LW_003'?'TAG':'DATUM')).filter(Boolean))];
          const created=events.length===1&&calendarDate(events[0].slice(0,10))?events[0].slice(0,10):null;
          if(events.length>1)conflicts++;
          for(const row of rows){const datum=at(kind,row,'DATUM');if(calendarDate(datum.slice(0,10)))for(const [field,expected]of [['TAG',Number(datum.slice(8,10))],['MONAT',Number(datum.slice(5,7))],['JAHR',Number(datum.slice(0,4))]] as const){const raw=at(kind,row,field);if(raw&&/^\d+$/.test(raw)&&Number(raw)!==expected)conflicts++;}}
          const countChildren=(fields:string[])=>new Set(values.flatMap(row=>fields.flatMap(field=>at(kind,row,field)?[JSON.stringify([field,at(kind,row,field)])]:[]))).size;
          const signature='status:'+JSON.stringify([...new Set(values.map(row=>JSON.stringify(Object.entries(dimensionFields[kind]).filter(([d])=>d==='status').map(([,f])=>at(kind,row,f)))))].sort());
          if(!entity.statusSignatures.has(signature))entity.statusSignatures.set(signature,entity.statusSignatures.size);
          const processSignature='process:'+JSON.stringify([...new Set(values.map(row=>at(kind,row,dimensionFields[kind].process??'')))].sort()),groupSignature='group:'+JSON.stringify([dims.workGroup,[...new Set(values.map(row=>at(kind,row,'FXPROZESSGRUPPENID')))].sort()]);for(const signature of [processSignature,groupSignature])if(!entity.statusSignatures.has(signature))entity.statusSignatures.set(signature,entity.statusSignatures.size);
          for(const v of Object.values(dims))v.sort();
          entity.states.push({observed:part.execution,event:created,created:kind==='LW_002'?created:null,dims,
            processes:countChildren(kind==='LW_005'?['KUENDIGUNG_ID','ANMELDUNG_ID']:kind==='LW_006'?['KUENDIGUNG_ID']:[]),
            answers:countChildren(kind==='LW_005'?['KUENDIGUNG_ANTWORT_ID','ANMELDUNG_ANTWORT_ID']:['ANTWORT_ID']),
            hasRegistration:values.some(row=>!!at(kind,row,'ANMELDUNG_ID')),conflicts,dateQuality:created?'VALID':events.length?'INVALID':'EMPTY',statusSignature:entity.statusSignatures.get(signature)!,processSignature:entity.statusSignatures.get(processSignature)!,groupSignature:entity.statusSignatures.get(groupSignature)!});
        }
      }
      const cohorts=new Map<string,PrivateCohort>();
      for(const entity of entities.values()){const key=JSON.stringify(entity.states);const old=cohorts.get(key);if(old)old.count++;else cohorts.set(key,{count:1,states:entity.states});}
      const states:State[]=[],stateIndex=new Map<string,number>();const counted:Cohort[]=[...cohorts.values()].map(c=>({count:c.count,states:c.states.map(s=>{const key=JSON.stringify(s);let i=stateIndex.get(key);if(i===undefined){i=states.length;states.push(s);stateIndex.set(key,i);}return i;})}));
      sources[kind]={observed:history.map(p=>p.execution),states,cohorts:counted,rows:rowCount,excluded,mappingRevision,completeness:'NOT_PROVEN'};
    }
    return checkedLwCube({version:1,calculation:calculationVersion,sources,overlap:sourceOverlap(parts)});
  }};
}
export function checkedLwCube(value:unknown):LwCube{
  if(!isRecord(value)||!hasKeys(value,['version','calculation','sources','overlap'])||value.version!==1||value.calculation!==calculationVersion||!isRecord(value.sources))fail('Unbekannter LW-Aggregatvertrag.');
  if(!Array.isArray(value.overlap)||value.overlap.some(o=>!isRecord(o)||!hasKeys(o,['snapshot','registerAsOf','population','matched','missing','processMismatch','timeMismatch'])||!calendarDate(String(o.snapshot))||!(o.registerAsOf===null||calendarDate(String(o.registerAsOf))&&String(o.registerAsOf)<=String(o.snapshot))||![o.population,o.matched,o.missing,o.processMismatch,o.timeMismatch].every(n=>n===null||Number.isSafeInteger(n)&&Number(n)>=0)||o.registerAsOf!==null&&Number(o.matched)+Number(o.missing)+Number(o.processMismatch)+Number(o.timeMismatch)!==o.population))fail('Ungültiger quellenübergreifender Nachweis.');
  for(const [kind,s] of Object.entries(value.sources)){
    if(!lwTypes.includes(kind as LwKind)||!isRecord(s)||!hasKeys(s,['observed','states','cohorts','rows','excluded','mappingRevision','completeness'])||s.completeness!=='NOT_PROVEN'||
      !Array.isArray(s.observed)||!s.observed.length||s.observed.some((d,i)=>!calendarDate(d)||i>0&&(s.observed as string[])[i-1]>=d)||
      !Array.isArray(s.states)||s.states.length>1000000||!Array.isArray(s.cohorts)||s.cohorts.length>1000000||[s.rows,s.excluded,s.mappingRevision].some(n=>!Number.isSafeInteger(n)||Number(n)<0))fail('Ungültige LW-Quelle.');
    for(const state of s.states){if(!isRecord(state)||!hasKeys(state,['observed','event','created','dims','processes','answers','hasRegistration','conflicts','dateQuality','statusSignature','processSignature','groupSignature'])||
      !s.observed.includes(state.observed)||![state.event,state.created].every(d=>d===null||typeof d==='string'&&calendarDate(d))||!isRecord(state.dims)||
      Object.entries(state.dims).some(([d,v])=>!publicDimensions.includes(d)||!Array.isArray(v)||!v.length||v.some(x=>!safeLabel(x))||new Set(v).size!==v.length)||
      [state.processes,state.answers,state.conflicts,state.statusSignature,state.processSignature,state.groupSignature].some(n=>!Number.isSafeInteger(n)||Number(n)<0)||typeof state.hasRegistration!=='boolean'||!['VALID','EMPTY','INVALID','NOT_COLLECTED'].includes(String(state.dateQuality)))fail('Ungültiger oder nicht öffentlicher LW-Zustand.');}
    for(const c of s.cohorts){if(!isRecord(c)||!hasKeys(c,['count','states'])||!Number.isSafeInteger(c.count)||Number(c.count)<1||!Array.isArray(c.states)||!c.states.length)fail('Ungültige LW-Zählkohorte.');
      let before='';for(const index of c.states){if(!Number.isSafeInteger(index)||index<0||index>=s.states.length)fail('Ungültige Zustandsreferenz.');const state=s.states[index] as State;if(state.observed<=before)fail('Ungeordnete LW-Zustandsfolge.');before=state.observed;}
    }
  }
  return value as LwCube;
}
