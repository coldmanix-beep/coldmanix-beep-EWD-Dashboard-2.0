import { cell, type Partition, type Row } from '../ka/schema';
import { calendarDate } from '../export-contract';
import { fail, hasKeys, isRecord } from '../contracts';
import { sourceOverlap, normalizeRelations, fieldRole, type PrivateChild } from './relations';
import { relationships } from './relations';
import { lwTypes, type LwKind } from './headers';

export const calculationVersion = 'lw-050.3';
export type Availability = 'NOT_COLLECTED' | 'EMPTY' | 'VALID' | 'INVALID';
export function fieldAvailability(columns: readonly string[], row: Row, field: string, valid: (s: string) => boolean = () => true): Availability {
  const i=columns.indexOf(field); return i<0?'NOT_COLLECTED':!row[i]?'EMPTY':valid(row[i]!)?'VALID':'INVALID';
}
export type Mapping = { id:string; revision:number; domain:string; source:LwKind; field:string; raw:string;
  context:string; label:string; outcome:'offen'|'bestätigt'|'abgelehnt'|'technisch'|'ungeklärt';
  validFrom:string; validTo:string|null; approved:boolean; rank:number|null;rankOrder?:'ASC'|'DESC' };
export const mappingDomains=['company','sector','tariff','product','productFamily','version','process','processGroup','processFamily','workGroup','status','category','reason','reply','format','marketPartner','direction','role','team','incomingType','replyDuty'] as const;
export function safeLabel(s:unknown):s is string {return typeof s==='string' && s.trim().length>0&&s.length<=120&&!/[<>@\\/\u0000-\u001f]/.test(s)&&!/[0-9]{6,}/.test(s);}
export function checkedMappings(value:unknown):Mapping[]{
  if(!Array.isArray(value)||value.length>10000)fail('Der Mappingkatalog ist ungültig.');
  const ids=new Set<string>();
  for(const m of value){
    if(!isRecord(m)||!hasKeys(m,['id','revision','domain','source','field','raw','context','label','outcome','validFrom','validTo','approved','rank',...(Object.hasOwn(m,'rankOrder')?['rankOrder']:[])])||
      !/^MAP-[a-zA-Z0-9-]{1,60}$/.test(String(m.id))||ids.has(String(m.id))||!Number.isSafeInteger(m.revision)||Number(m.revision)<1||
      !mappingDomains.includes(m.domain as typeof mappingDomains[number])||!lwTypes.includes(m.source as LwKind)||
      typeof m.field!=='string'||typeof m.raw!=='string'||!m.raw||typeof m.context!=='string'||!safeLabel(m.label)||
      !['offen','bestätigt','abgelehnt','technisch','ungeklärt'].includes(String(m.outcome))||typeof m.approved!=='boolean'||
      !calendarDate(String(m.validFrom))||!(m.validTo===null||calendarDate(String(m.validTo))&&String(m.validTo)>=String(m.validFrom))||
      !(m.rank===null||Number.isSafeInteger(m.rank)&&Number(m.rank)>=0)||Object.hasOwn(m,'rankOrder')&&!['ASC','DESC'].includes(String(m.rankOrder)))fail('Eine Zuordnung ist ungültig oder enthält kein sicheres öffentliches Label.');
    if(m.domain==='workGroup'&&m.field==='FXPROZESSID'&&fixedWorkGroups[String(m.raw)]&&m.label!==fixedWorkGroups[String(m.raw)])fail('Die verbindlich bestätigte Prozessklasse darf nicht durch eine abweichende Zuordnung überschrieben werden.');
    if(m.domain==='workGroup'&&!['Operativ','Technisch','Nicht zugeordnet'].includes(String(m.label)))fail('Arbeitsgruppe bitte ausdrücklich als Operativ, Technisch oder Nicht zugeordnet freigeben.');
    ids.add(String(m.id));
  }
  // Two approved simultaneously valid contradictory mappings must never win by file order.
  for(let i=0;i<value.length;i++)for(let j=i+1;j<value.length;j++){
    const a=value[i],b=value[j];if(a.approved&&b.approved&&['domain','source','field','raw'].every(k=>a[k]===b[k])&&(a.context===b.context||!a.context||!b.context)&&
      a.validFrom<=(b.validTo??'9999-12-31')&&b.validFrom<=(a.validTo??'9999-12-31'))fail('Freigegebene Mappingzeiträume überschneiden sich.');
  }
  return value as Mapping[];
}
export function resolvedOutcome(groups:Map<string,(Mapping|undefined)[]>){
 const results=new Set<string>();
 for(const [process,evidence]of groups){
  if(!process||evidence.some(m=>!m||!m.approved)){results.add('ungeklärt');continue;}
  const known=evidence as Mapping[],outcomes=new Set(known.map(m=>m.outcome));if(outcomes.size===1){results.add(known[0].outcome);continue;}
  const directions=new Set(known.map(m=>m.rankOrder));
  if(!process||directions.size!==1||directions.has(undefined)||known.some(m=>m.rank===null)){results.add('ungeklärt');continue;}
  const rank=known.reduce((n,m)=>known[0].rankOrder==='ASC'?Math.min(n,m.rank!):Math.max(n,m.rank!),known[0].rank!);
  const winners=new Set(known.filter(m=>m.rank===rank).map(m=>m.outcome));results.add(winners.size===1?[...winners][0]:'ungeklärt');
 }return results.size===1?[...results][0]:'ungeklärt';
}
export const dimensionFields:Record<LwKind,Record<string,string>>={
  LW_002:{sector:'SPARTE',process:'FXPROZESSID',processGroup:'FXPROZESSGRUPPENID',status:'FXPROZESSSTATUSID',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',reply:'NAANTWORTSTATUS',format:'PRUEFIDENT',formatVersion:'PID_VERSION',messageType:'UTILMD_TYP',sender:'SENDER',recipient:'EMPFAENGER',senderRole:'SENDER_ROLLE',recipientRole:'EMPFAENGER_ROLLE'},
  LW_003:{sector:'SPARTE',process:'FXPROZESSID',processGroup:'FXPROZESSGRUPPENID',status:'FXPROZESSSTATUSID',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',reply:'NAANTWORTSTATUS',format:'PRUEFIDENT',formatVersion:'PID_VERSION',messageType:'UTILMD_TYP',sender:'SENDER',recipient:'EMPFAENGER',senderRole:'SENDER_ROLLE',recipientRole:'EMPFAENGER_ROLLE'},
  LW_005:{cancelProcess:'Prozess Kuendigung Ausgang',cancelStatus:'Status Kuendigung Antwort',cancelReply:'KUENDIGUNG_ANTWORT_STATUS',cancelFormat:'KUENDIGUNG_ANTWORT_PRUEFIDENT',cancelDirection:'UTILMD_RICHTUNG_KUENDIGUNG_ANTWORT',process:'Prozess Anmeldung Ausgang',sector:'SPARTE',company:'LIEFERANT',tariff:'TARIF',version:'VERTRAGSVERSION',operator:'NETZBETREIBER',oldSupplier:'ALTLIEFERANT',category:'KATEGORIE',reason:'TRANSAKTIONSGRUND',move:'UMZUGSART',status:'Status Anmeldung Antwort',reply:'ANMELDUNG_ANTWORT_STATUS',format:'ANMELDUNG_PRUEFIDENT',direction:'UTILMD_RICHTUNG_ANMELDUNG'},
  LW_006:{sector:'SPARTE',category:'KUENDIGUNG_KATEGORIE',reason:'KUENDIGUNG_TRANSAKTIONSGRUND',status:'STATUSID_EINGEHEND',process:'PROZESSID_AUSGEHEND',reply:'NAANTWORTSTATUS',format:'KUENDIGUNG_PRUEFIDENT',sender:'ABSENDER',recipient:'EMPFAENGER',direction:'RICHTUNG_EINGEHEND'},
  LW_007:{inStatus:'STATUS_EINGANG',sector:'SPARTE',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',status:'ANTWORT_PROZESSSTATUSID',process:'PROZESS',reply:'ANTWORT_STATUS',format:'PRUEFIDENT_EINGANG',sender:'ABSENDER',company:'LIEFERANT',direction:'RICHTUNG_EINGANG'},
};
export function compatibleDimensions(kind:LwKind){return [...Object.keys(dimensionFields[kind]),'outcome','processFamily','team',...(kind==='LW_002'||kind==='LW_003'?['workGroup']:[]),...(kind==='LW_005'?['product','productFamily']:[]),...(kind==='LW_002'?['age','ageCompact']:['day','week','month','weekday'])];}
export function dimensionRole(kind:LwKind,dimension:string){const field=['processFamily','team'].includes(dimension)?dimensionFields[kind].process:dimensionFields[kind][dimension];return field?fieldRole(kind,field):null;}
export const unknown='Nicht zugeordnet';
const fixedWorkGroups:Record<string,string>={'11000457':'Technisch','11000473':'Operativ','11000475':'Operativ'};
export const processLabels:Record<string,string>={'11000457':'Stammdatensync und Anmeldung ÜNB','11000473':'Datenclearing aktiv','11000475':'Datenclearing passiv'};
export const publicDimensions=[...new Set(Object.values(dimensionFields).flatMap(Object.keys)), 'processFamily','team','workGroup','outcome','incomingType','replyDuty','product','productFamily'];
export type RoleFacet={role:string;dims:Record<string,string[]>;count:number};
export type State={facets?:RoleFacet[];observed:string;event:string|null;created:string|null;dims:Record<string,string[]>;processes:number;answers:number;hasRegistration:boolean;conflicts:number;dateQuality:Availability;statusSignature:number;processSignature:number;groupSignature:number};
export type Cohort={count:number;states:number[]};
type PrivateCohort={count:number;states:State[]};
export type Source={observed:string[];states:State[];cohorts:Cohort[];rows:number;excluded:number;mappingRevision:number;completeness:'NOT_PROVEN'};
export type LwCube={version:1;calculation:typeof calculationVersion|'lw-050.1'|'lw-050.2';sources:Partial<Record<LwKind,Source>>;overlap:ReturnType<typeof sourceOverlap>};
type Entity={children:Map<string,PrivateChild>;states:State[];statusSignatures:Map<string,number>};
const at=(kind:LwKind,row:Row,field:string)=>cell(kind,row,field)?.trim()??'';
export const mappingDomain=(dim:string)=>dim.endsWith('Status')?'status':dim.endsWith('Reply')?'reply':dim.endsWith('Format')?'format':dim.endsWith('Direction')?'direction':dim.endsWith('Process')?'process':mappingDomains.includes(dim as typeof mappingDomains[number])?dim:['sender','recipient','operator','oldSupplier'].includes(dim)?'marketPartner':['senderRole','recipientRole'].includes(dim)?'role':'format';
export function mappingContext(kind:LwKind,row:Row,field:string){if(kind==='LW_005')return at(kind,row,fieldRole(kind,field)?.startsWith('Kündigungs')?'Prozess Kuendigung Ausgang':'Prozess Anmeldung Ausgang');return at(kind,row,'FXPROZESSID')||at(kind,row,'PROZESSID_AUSGEHEND')||at(kind,row,'PROZESS');}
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
        const graph=normalizeRelations({...part,rows:validRows}),byParent=graph.parents;
        for(const [id,rows] of byParent){
          const entity:Entity=entities.get(id)??{children:new Map(),states:[],statusSignatures:new Map()};entities.set(id,entity);
          for(const child of graph.childrenByParent.get(id)??[])entity.children.set(JSON.stringify([child.role,child.id]),child);
          const childRecords=[...entity.children.values()],values=childRecords.length?[...new Set(childRecords.map(c=>c.row))]:rows,dims:State['dims']={};
          const roleRows=(field:string)=>{const role=fieldRole(kind,field);return role?childRecords.filter(c=>c.role===role).map(c=>c.row):rows;};
          const add=(dimension:string,label:string)=>{const a=dims[dimension]??=[];if(!a.includes(label))a.push(label);};
          let conflicts=0;const outcomes=new Map<string,(Mapping|undefined)[]>();
          for(const row of values){const context=at(kind,row,'FXPROZESSID')||at(kind,row,'PROZESSID_AUSGEHEND')||at(kind,row,'Prozess Anmeldung Ausgang')||at(kind,row,'PROZESS');
            for(const [dim,field] of Object.entries(dimensionFields[kind])){
              const ownership=fieldRole(kind,field);if(ownership&&!roleRows(field).includes(row))continue;
              const parentField=!ownership;
              const parentValues=parentField?[...new Set(rows.map(r=>at(kind,r,field)))]:[];
              if(parentValues.length>1)conflicts++;
              const raw=parentField?parentValues.length===1?parentValues[0]:'':at(kind,row,field),m=mapped(mappingIndex,kind,field,raw,part.execution,mappingContext(kind,row,field),mappingDomain(dim));
              let label=m?.label??unknown;
              if(dim==='sector'&&['Strom','Gas','Wärme'].includes(raw))label=raw;
              if(dim==='process'&&processLabels[raw])label=processLabels[raw];
              add(dim,label);if(dim==='status'&&raw){const process=at(kind,row,kind==='LW_005'?'ANMELDUNG_ID':kind==='LW_006'?'KUENDIGUNG_ID':'GPKUWECHSELID'),evidence=outcomes.get(process)??[];evidence.push(m);outcomes.set(process,evidence);}
            }
            const proc=at(kind,row,'FXPROZESSID');
            if(kind==='LW_002'||kind==='LW_003'){const approvedGroup=mapped(mappingIndex,kind,'FXPROZESSID',proc,part.execution,context,'workGroup');add('workGroup',fixedWorkGroups[proc]??approvedGroup?.label??unknown);}
          }
          const processField=dimensionFields[kind].process;for(const row of roleRows(processField??'')){const context=at(kind,row,'FXPROZESSID')||at(kind,row,'PROZESSID_AUSGEHEND')||at(kind,row,'Prozess Anmeldung Ausgang')||at(kind,row,'PROZESS');for(const domain of ['processFamily','team']){const classification=processField?mapped(mappingIndex,kind,processField,at(kind,row,processField),part.execution,context,domain):undefined;add(domain,classification?.label??unknown);}}for(const domain of ['processFamily','team'])if(!dims[domain])add(domain,unknown);
          for(const dimension of Object.keys(dimensionFields[kind]))if(!dims[dimension])add(dimension,unknown);
          add('outcome',resolvedOutcome(outcomes));

          const products=rows.flatMap(row=>{const raw=JSON.stringify(['TARIF','VERTRAGSVERSION','LIEFERANT','SPARTE'].map(f=>cell(kind,row,f)));const m=mapped(mappingIndex,kind,'$product',raw,part.execution,'','product');return m?[m]:[];});
          if(kind==='LW_005')for(const label of products.length?products.map(m=>m.label):[unknown])add('product',label);
          const families=rows.flatMap(row=>{const raw=JSON.stringify(['TARIF','VERTRAGSVERSION','LIEFERANT','SPARTE'].map(f=>cell(kind,row,f)));const m=mapped(mappingIndex,kind,'$product',raw,part.execution,'','productFamily');return m?[m]:[];});if(kind==='LW_005')for(const label of families.length?families.map(m=>m.label):[unknown])add('productFamily',label);
          const events=[...new Set(rows.map(row=>at(kind,row,kind==='LW_002'||kind==='LW_003'?'TAG':'DATUM')).filter(Boolean))];
          const created=events.length===1&&calendarDate(events[0].slice(0,10))?events[0].slice(0,10):null;
          if(events.length>1)conflicts++;
          for(const row of rows){const datum=at(kind,row,'DATUM');if(calendarDate(datum.slice(0,10)))for(const [field,expected]of [['TAG',Number(datum.slice(8,10))],['MONAT',Number(datum.slice(5,7))],['JAHR',Number(datum.slice(0,4))]] as const){const raw=at(kind,row,field);if(raw&&/^\d+$/.test(raw)&&Number(raw)!==expected)conflicts++;}}
          const countRole=(suffix:string)=>childRecords.filter(c=>c.role.endsWith(suffix)).length;
          if(childRecords.some(c=>c.role.endsWith('antwort')&&kind!=='LW_007'&&!c.process))conflicts++;
          const signature='status:'+JSON.stringify([...new Set(roleRows(dimensionFields[kind].status).map(row=>JSON.stringify([at(kind,row,dimensionFields[kind].status)])))].sort());
          if(!entity.statusSignatures.has(signature))entity.statusSignatures.set(signature,entity.statusSignatures.size);
          const processSignature='process:'+JSON.stringify([...new Set(roleRows(dimensionFields[kind].process??'').map(row=>at(kind,row,dimensionFields[kind].process??'')))].sort()),groupSignature='group:'+JSON.stringify([dims.workGroup,[...new Set(rows.map(row=>at(kind,row,'FXPROZESSGRUPPENID')))].sort()]);for(const signature of [processSignature,groupSignature])if(!entity.statusSignatures.has(signature))entity.statusSignatures.set(signature,entity.statusSignatures.size);
          const facets:RoleFacet[]=[];
          for(const spec of relationships[kind].children){
            const fields=Object.entries(dimensionFields[kind]).filter(([,field])=>fieldRole(kind,field)===spec.role),records=childRecords.filter(c=>c.role===spec.role),grouped=new Map<string,RoleFacet>();
            for(const child of records){const childDims:Record<string,string[]>={},row=child.row,context=at(kind,row,'FXPROZESSID')||at(kind,row,'PROZESSID_AUSGEHEND')||at(kind,row,'Prozess Anmeldung Ausgang')||at(kind,row,'PROZESS');
              for(const [dimension,field]of fields)childDims[dimension]=[mapped(mappingIndex,kind,field,at(kind,row,field),part.execution,mappingContext(kind,row,field),mappingDomain(dimension))?.label??unknown];
              if(processField&&fieldRole(kind,processField)===spec.role)for(const domain of ['processFamily','team'])childDims[domain]=[mapped(mappingIndex,kind,processField,at(kind,row,processField),part.execution,context,domain)?.label??unknown];
              const key=JSON.stringify(childDims),previous=grouped.get(key);if(previous)previous.count++;else grouped.set(key,{role:spec.role,dims:childDims,count:1});
            }
            if(!grouped.size){const missing=Object.fromEntries(fields.map(([dimension])=>[dimension,[unknown]]));if(processField&&fieldRole(kind,processField)===spec.role)for(const domain of ['processFamily','team'])missing[domain]=[unknown];facets.push({role:spec.role,dims:missing,count:0});}
            else facets.push(...grouped.values());
          }
          for(const v of Object.values(dims))v.sort();
          entity.states.push({facets,observed:part.execution,event:created,created:kind==='LW_002'?created:null,dims,
            processes:countRole('prozess'),
            answers:countRole('antwort'),
            hasRegistration:childRecords.some(c=>c.role==='Anmeldeprozess'),conflicts,dateQuality:created?'VALID':events.length?'INVALID':'EMPTY',statusSignature:entity.statusSignatures.get(signature)!,processSignature:entity.statusSignatures.get(processSignature)!,groupSignature:entity.statusSignatures.get(groupSignature)!});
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
  if(!isRecord(value)||!hasKeys(value,['version','calculation','sources','overlap'])||value.version!==1||!['lw-050.1','lw-050.2',calculationVersion].includes(String(value.calculation))||!isRecord(value.sources))fail('Unbekannter LW-Aggregatvertrag.');
  if(!Array.isArray(value.overlap)||value.overlap.some(o=>!isRecord(o)||!hasKeys(o,['snapshot','registerAsOf','population','matched','missing','processMismatch','timeMismatch'])||!calendarDate(String(o.snapshot))||!(o.registerAsOf===null||calendarDate(String(o.registerAsOf))&&String(o.registerAsOf)<=String(o.snapshot))||![o.population,o.matched,o.missing,o.processMismatch,o.timeMismatch].every(n=>n===null||Number.isSafeInteger(n)&&Number(n)>=0)||o.registerAsOf!==null&&Number(o.matched)+Number(o.missing)+Number(o.processMismatch)+Number(o.timeMismatch)!==o.population))fail('Ungültiger quellenübergreifender Nachweis.');
  for(const [kind,s] of Object.entries(value.sources)){
    if(!lwTypes.includes(kind as LwKind)||!isRecord(s)||!hasKeys(s,['observed','states','cohorts','rows','excluded','mappingRevision','completeness'])||s.completeness!=='NOT_PROVEN'||
      !Array.isArray(s.observed)||!s.observed.length||s.observed.some((d,i)=>!calendarDate(d)||i>0&&(s.observed as string[])[i-1]>=d)||
      !Array.isArray(s.states)||s.states.length>1000000||!Array.isArray(s.cohorts)||s.cohorts.length>1000000||[s.rows,s.excluded,s.mappingRevision].some(n=>!Number.isSafeInteger(n)||Number(n)<0))fail('Ungültige LW-Quelle.');
    for(const state of s.states){if(!isRecord(state)||!hasKeys(state,['observed','event','created','dims','processes','answers','hasRegistration','conflicts','dateQuality','statusSignature','processSignature','groupSignature',...(Object.hasOwn(state,'facets')?['facets']:[])])||
      !s.observed.includes(state.observed)||![state.event,state.created].every(d=>d===null||typeof d==='string'&&calendarDate(d))||!isRecord(state.dims)||
      Object.entries(state.dims).some(([d,v])=>!publicDimensions.includes(d)||value.calculation===calculationVersion&&!compatibleDimensions(kind as LwKind).includes(d)||!Array.isArray(v)||!v.length||v.some(x=>!safeLabel(x))||new Set(v).size!==v.length)||
      [state.processes,state.answers,state.conflicts,state.statusSignature,state.processSignature,state.groupSignature].some(n=>!Number.isSafeInteger(n)||Number(n)<0)||typeof state.hasRegistration!=='boolean'||!['VALID','EMPTY','INVALID','NOT_COLLECTED'].includes(String(state.dateQuality)))fail('Ungültiger oder nicht öffentlicher LW-Zustand.');
      if(value.calculation===calculationVersion&&!Array.isArray(state.facets))fail('Die korrelierten Kindfilter fehlen.');
      if(Object.hasOwn(state,'facets')){
        if(!Array.isArray(state.facets)||state.facets.length>100000)fail('Ungültige Kindfilter.');
        for(const facet of state.facets)if(!isRecord(facet)||!hasKeys(facet,['role','dims','count'])||!relationships[kind as LwKind].children.some(c=>c.role===facet.role)||!Number.isSafeInteger(facet.count)||Number(facet.count)<0||!isRecord(facet.dims)||Object.entries(facet.dims).some(([d,v])=>dimensionRole(kind as LwKind,d)!==facet.role||!Array.isArray(v)||v.length!==1||!safeLabel(v[0])||facet.count===0&&v[0]!==unknown))fail('Ungültige oder nicht öffentliche Kindfilter.');
        const typed=state.facets as RoleFacet[];if(typed.filter(f=>f.role.endsWith('prozess')).reduce((n,f)=>n+f.count,0)!==state.processes||typed.filter(f=>f.role.endsWith('antwort')).reduce((n,f)=>n+f.count,0)!==state.answers)fail('Kindfilter und Nachweismengen widersprechen sich.');
      }
    }
    for(const c of s.cohorts){if(!isRecord(c)||!hasKeys(c,['count','states'])||!Number.isSafeInteger(c.count)||Number(c.count)<1||!Array.isArray(c.states)||!c.states.length)fail('Ungültige LW-Zählkohorte.');
      let before='';for(const index of c.states){if(!Number.isSafeInteger(index)||index<0||index>=s.states.length)fail('Ungültige Zustandsreferenz.');const state=s.states[index] as State;if(state.observed<=before)fail('Ungeordnete LW-Zustandsfolge.');before=state.observed;}
    }
  }
  return value as LwCube;
}
