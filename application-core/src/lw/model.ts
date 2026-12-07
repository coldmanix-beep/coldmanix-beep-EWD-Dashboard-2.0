import { checkedSummary, type PublicSummary } from './public-contract';
import { dayInBerlin } from '../locale';
import { referenceFrom, lookupStatus, flagFields, threeState, type StatusLibrary } from './status-library';
import { storageColumns, fieldAliases } from './structures';
import { cell, type Partition, type Row } from '../ka/schema';
import { calendarDate } from '../export-contract';
import { fail, hasKeys, isRecord } from '../contracts';
import { sourceOverlap, normalizeRelations, fieldRole, type PrivateChild } from './relations';
import { relationships } from './relations';
import { lwTypes, type LwKind } from './headers';

export const calculationVersion = 'lw-051.1';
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
type MarketDecision = 'bestätigt' | 'abgelehnt';
function reportedMarketDecision(kind: LwKind, child: PrivateChild): MarketDecision | null {
  if ((kind !== 'LW_006' && kind !== 'LW_007') || !child.id || !child.role.endsWith('antwort')) return null;
  const row = child.row;
  const origin = at(kind,row,kind === 'LW_006' ? 'EBD_QUELLE' : 'EBD_TEXTQUELLE');
  const checked = at(kind,row,'EBD_QUELLENPRUEFUNG').toLocaleUpperCase('de-DE');
  const checkedCode = at(kind,row,'EBD_CODE_PRUEFUNG').toLocaleUpperCase('de-DE');
  // Consume an expressly confirmed result supplied by the export. System flags,
  // descriptions, provisional results and unverified code checks are independent.
  if (!origin || checked !== 'BESTÄTIGT' || checkedCode !== 'BESTÄTIGT') return null;
  const result = at(kind,row,'EBD_FACHLICHES_ERGEBNIS').toLocaleUpperCase('de-DE');
  return result === 'ZUSTIMMUNG' ? 'bestätigt' : result === 'ABLEHNUNG' ? 'abgelehnt' : null;
}

export const dimensionFields:Record<LwKind,Record<string,string>>={
  LW_002:{shortLabel:'KURZBEZEICHNUNG',step:'PROZESSSCHRITT',communication:'KOMMUNIKATION',sector:'SPARTE',process:'FXPROZESSID',processGroup:'FXPROZESSGRUPPENID',status:'FXPROZESSSTATUSID',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',reply:'NAANTWORTSTATUS',format:'PRUEFIDENT',formatVersion:'PID_VERSION',messageType:'UTILMD_TYP',sender:'SENDER',recipient:'EMPFAENGER',senderRole:'SENDER_ROLLE',recipientRole:'EMPFAENGER_ROLLE'},
  LW_003:{shortLabel:'KURZBEZEICHNUNG',step:'PROZESSSCHRITT',communication:'KOMMUNIKATION',sector:'SPARTE',process:'FXPROZESSID',processGroup:'FXPROZESSGRUPPENID',status:'FXPROZESSSTATUSID',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',reply:'NAANTWORTSTATUS',format:'PRUEFIDENT',formatVersion:'PID_VERSION',messageType:'UTILMD_TYP',sender:'SENDER',recipient:'EMPFAENGER',senderRole:'SENDER_ROLLE',recipientRole:'EMPFAENGER_ROLLE'},
  LW_005:{cancelProcess:'Prozess Kuendigung Ausgang',cancelStatus:'Status Kuendigung Antwort',cancelReply:'KUENDIGUNG_ANTWORT_STATUS',cancelFormat:'KUENDIGUNG_ANTWORT_PRUEFIDENT',cancelDirection:'UTILMD_RICHTUNG_KUENDIGUNG_ANTWORT',process:'Prozess Anmeldung Ausgang',sector:'SPARTE',company:'LIEFERANT',tariff:'TARIF',version:'VERTRAGSVERSION',operator:'NETZBETREIBER',oldSupplier:'ALTLIEFERANT',category:'KATEGORIE',reason:'TRANSAKTIONSGRUND',move:'UMZUGSART',status:'Status Anmeldung Antwort',reply:'ANMELDUNG_ANTWORT_STATUS',format:'ANMELDUNG_PRUEFIDENT',direction:'UTILMD_RICHTUNG_ANMELDUNG'},
  LW_006:{sector:'SPARTE',category:'KUENDIGUNG_KATEGORIE',reason:'KUENDIGUNG_TRANSAKTIONSGRUND',status:'STATUSID_EINGEHEND',process:'PROZESSID_AUSGEHEND',reply:'NAANTWORTSTATUS',format:'KUENDIGUNG_PRUEFIDENT',sender:'ABSENDER',recipient:'EMPFAENGER',direction:'RICHTUNG_EINGEHEND'},
  LW_007:{inStatus:'STATUS_EINGANG',sector:'SPARTE',category:'NAKATEGORIE',reason:'NATRANSAKTIONSGRUND',status:'ANTWORT_PROZESSSTATUSID',process:'PROZESS',reply:'ANTWORT_STATUS',format:'PRUEFIDENT_EINGANG',sender:'ABSENDER',company:'LIEFERANT',direction:'RICHTUNG_EINGANG'},
};
export function compatibleDimensions(kind:LwKind){return [...Object.keys(dimensionFields[kind]),'outcome','processFamily','team',...(kind==='LW_002'||kind==='LW_003'?['workGroup']:[]),...(kind==='LW_005'?['product','productFamily']:[]),...(kind==='LW_002'?['age','ageCompact']:['day','week','month','weekday']),...(kind==='LW_005'?['reportedBeginMonth']:[]),...(kind==='LW_007'?['incomingType','replyDuty','reportedEndMonth']:[])];}
export function dimensionRole(kind:LwKind,dimension:string){const field=['processFamily','team'].includes(dimension)?dimensionFields[kind].process:dimensionFields[kind][dimension];return field?fieldRole(kind,field):null;}
export const unknown='Nicht zugeordnet';
const fixedWorkGroups:Record<string,string>={'11000457':'Technisch','11000473':'Operativ','11000475':'Operativ'};
export const processLabels:Record<string,string>={'11000457':'Stammdatensync und Anmeldung ÜNB','11000473':'Datenclearing aktiv','11000475':'Datenclearing passiv'};
export const publicDimensions=[...new Set(Object.values(dimensionFields).flatMap(Object.keys)), 'processFamily','team','workGroup','outcome','incomingType','replyDuty','product','productFamily'];
export type RoleFacet={role:string;dims:Record<string,string[]>;count:number};
export type Facts={partnerRole?:string|null;partnerLabel?:string|null;cancellation:boolean|null;inputType:string|null;replyDuty:boolean|null;reportedBegin:string|null;reportedEnd:string|null;beginConfirmed:boolean;endEligible:boolean;referenceMissing:number;flagConflicts:number;multipleReferences:boolean;orderToAnswerHours:number|null;shippingHours:number|null;deadlineExceeded:boolean|null;system:Record<string,boolean|null>};
export type Provenance={structureRevision?:number;nominalDates:string[];knownAt:string|null;unconfirmedSnapshots:string[];referenceRevision:string|null;window:'SNAPSHOT'|'ROLLING_21_DAYS'|'LEGACY_NOT_PROVEN'};
export type State={facts?:Facts;facets?:RoleFacet[];observed:string;event:string|null;created:string|null;dims:Record<string,string[]>;processes:number;answers:number;hasRegistration:boolean;conflicts:number;dateQuality:Availability;statusSignature:number;processSignature:number;groupSignature:number};
export type Cohort={count:number;states:number[]};
export type Source={publicSummary?:PublicSummary;provenance?:Provenance;observed:string[];states:State[];cohorts:Cohort[];rows:number;excluded:number;mappingRevision:number;completeness:'NOT_PROVEN'};
export type LwCube={version:1;calculation:typeof calculationVersion|'lw-050.1'|'lw-050.2'|'lw-050.3';sources:Partial<Record<LwKind,Source>>;overlap:ReturnType<typeof sourceOverlap>};
type Entity={children:Map<string,PrivateChild>;states:State[];statusSignatures:string[];latestNominal?:string;latestRows?:Row[]};
const at=(kind:LwKind,row:Row,field:string)=>cell(kind,row,field)?.trim()??'';
export const mappingDomain=(dim:string)=>dim.endsWith('Status')?'status':dim.endsWith('Reply')?'reply':dim.endsWith('Format')?'format':dim.endsWith('Direction')?'direction':dim.endsWith('Process')?'process':mappingDomains.includes(dim as typeof mappingDomains[number])?dim:['sender','recipient','operator','oldSupplier'].includes(dim)?'marketPartner':['senderRole','recipientRole'].includes(dim)?'role':'format';
export function mappingContext(kind:LwKind,row:Row,field:string){if(kind==='LW_005')return at(kind,row,fieldRole(kind,field)?.startsWith('Kündigungs')?'Prozess Kuendigung Ausgang':'Prozess Anmeldung Ausgang');return at(kind,row,'FXPROZESSID')||at(kind,row,'PROZESSID_AUSGEHEND')||at(kind,row,'PROZESS');}
export const roleContext=(kind:LwKind,row:Row)=>JSON.stringify([mappingContext(kind,row,'ABSENDER'),at(kind,row,kind==='LW_007'?'RICHTUNG_EINGANG':'RICHTUNG_EINGEHEND'),at(kind,row,'RICHTUNG_AUSGEHEND'),at(kind,row,kind==='LW_007'?'PRUEFIDENT_EINGANG':'KUENDIGUNG_PRUEFIDENT'),at(kind,row,kind==='LW_007'?'NAKATEGORIE':'KUENDIGUNG_KATEGORIE')]);
export const businessContext=(kind:LwKind,row:Row)=>JSON.stringify([mappingContext(kind,row,'PRUEFIDENT_EINGANG'),at(kind,row,'NAKATEGORIE'),at(kind,row,'NATRANSAKTIONSGRUND'),at(kind,row,'RICHTUNG_EINGANG')]);
type MappingIndex=Map<LwKind,Map<string,Map<string,Mapping[]>>>;
function mapped(index:MappingIndex,kind:LwKind,field:string,raw:string,day:string,context:string,domain:string){return index.get(kind)?.get(field+'\0'+domain)?.get(raw)?.find(m=>(m.context===context||!m.context)&&m.validFrom<=day&&(!m.validTo||m.validTo>=day));}
export function lwSession(mappings:Mapping[]=[],mappingRevision=0,ordered=false,observations:import('./settings').Observation[]=[]){
  checkedMappings(mappings);
  const mappingIndex:MappingIndex=new Map();for(const m of mappings.filter(m=>m.approved)){let source=mappingIndex.get(m.source);if(!source)mappingIndex.set(m.source,source=new Map());const key=m.field+'\0'+m.domain;let field=source.get(key);if(!field)source.set(key,field=new Map());const rows=field.get(m.raw)??[];rows.push(m);field.set(m.raw,rows);}
  const strings=new Map<string,string>();const intern=(value:string)=>{const known=strings.get(value);if(known!==undefined)return known;if(strings.size>=50000)strings.delete(strings.keys().next().value!);strings.set(value,value);return value;};
  const keep=new Set([...Object.values(dimensionFields).flatMap(d=>Object.values(d)),...Object.values(relationships).flatMap(r=>[r.parent,...r.children.flatMap(c=>[c.key,c.process??''])]),'TAG','DATUM','MONAT','JAHR','CRM_PROZESS','PROZESS_KUENDIGUNG_AUSGANG','STATUS_KUENDIGUNG_AUSGANG','PROZESS_KUENDIGUNG_ANTWORT','STATUS_KUENDIGUNG_ANTWORT','PROZESS_ANMELDUNG_AUSGANG','STATUS_ANMELDUNG_AUSGANG','PROZESS_ANMELDUNG_ANTWORT','STATUS_ANMELDUNG_ANTWORT','PROZESS_EINGEHEND','FXPROZESSID','FXPROZESSGRUPPENID','PROZESSGRUPPE','PROZESS_AUSGEHEND','PROZESSSTATUS_AUSGEHEND','PROZESSSTATUS_EINGEHEND','STATUS_ANTWORT','AA_STATUS_ID','AA_GEMELDETER_BEGINN','IST_KUENDIGUNG','ANTWORT_ENDE','EBD_FACHLICHES_ERGEBNIS','EBD_QUELLE','EBD_TEXTQUELLE','EBD_QUELLENPRUEFUNG','EBD_CODE_PRUEFUNG','EINGANG_PROZESSSTATUSID','CRM_STATUS_ID','K_STATUS_ID','KA_STATUS_ID','A_STATUS_ID','CRM_STATUSID','STATUSID_AUSGEHEND','STATUSID_EINGEHEND','PROZESS_STATUS','STATUS_EINGANG','PROZESS','ANTWORT_ANGELEGTAM','AA_ANGELEGTAM','KA_ANGELEGTAM','ANZAHL_REFERENZEN','ANZAHL_REFERENZMELDUNGEN','K_ANZAHL_REFERENZMELDUNGEN','A_ANZAHL_REFERENZMELDUNGEN','DQ_K_MEHRERE_REFERENZEN','DQ_A_MEHRERE_REFERENZEN','AUFTRAG_BIS_ANTWORT_STD','ANTWORTLAUFZEIT_STUNDEN','ANTWORTLAUFZEIT_STD','ANTWORT_VERSAND','AUSGANG_EXPORTAM','FRIST_UEBERSCHRITTEN','OFFENE_FRIST_UEBERSCHRITTEN']);

  type Context={entities:Map<string,Entity>;snapshotMembers:Map<string,{token:string;ids:Set<string>}>;original:Partition[];rowCount:number;excluded:number;last:string;statePool:Map<string,State>};
  const contexts=new Map<LwKind,Context>(),pending:Partition[]=[],proofParts:Partition[]=[];let reference:StatusLibrary|undefined,referenceToken='';
  const projection = new Map<LwKind, ('omit' | 'key' | 'label')[]>();
  function project(part: Partition, kind: LwKind): Partition {
    let columns = projection.get(kind);
    if (!columns) {
      const { parent, children } = relationships[kind];
      const keys = new Set([parent, ...children.map(child => child.key)]);
      columns = storageColumns(kind).map(field => {
        if (keys.has(field)) return 'key';
        if (keep.has(field) || /(WARTET|BEENDET|KLAERFALL|KRITISCH|VERWORFEN)/.test(field)) return 'label';
        return 'omit';
      });
      projection.set(kind, columns);
    }
    return { ...part, rows: part.rows.map(row => row.map((value, i) => {
      const field = columns[i];
      if (!field || field === 'omit' || value && value.length > 512) return null;
      return field === 'label' && value ? intern(value) : value;
    })) };
  }
  const knowledge=(part:Partition)=>!!part.source?.structure||part.knowledgePolicy==='IMPORT_TIME'||part.kind==='LW_002'&&!!part.knownAt&&(part.source?.dates.caseCreated?.future??0)>0;
  const knowledgeKey=(part:Partition)=>knowledge(part)?part.knownAt??part.execution:part.execution;
  const observation=(part:Partition)=>observations.findLast(o=>o.hash===part.provenanceHash&&(o.entry?o.entry===part.provenanceId:o.sourceAsOf?o.sourceAsOf===(part.source?.sourceAsOf??part.execution):false));
  const observed=(part:Partition)=>part.kind==='LW_002'&&observation(part)?.date|| (knowledge(part)&&part.knownAt?dayInBerlin(part.knownAt):part.execution);
  function consume(input:Partition){
    const kind=input.kind as LwKind,part={...project(input,kind),execution:observed(input)},key=knowledgeKey(input);
    let ctx=contexts.get(kind);if(!ctx){ctx={entities:new Map(),snapshotMembers:new Map(),original:[],rowCount:0,excluded:0,last:'',statePool:new Map()};contexts.set(kind,ctx);}if(ctx.last>key)fail('LW-Historie muss nach belegter Kenntnis sortiert verarbeitet werden.');ctx.last=key;ctx.original.push({...input,rows:[]});
    const {entities,snapshotMembers}=ctx;
    const originalColumns = part.source?.structure && new Set(part.source.structure.header);
    const sourceMappings = mappingIndex.has(kind);
    const primaryReference = new WeakMap<Row, ReturnType<typeof lookupStatus>>();
    const referenceLabels = (dimension: string, row: Row) => {
      if (kind === 'LW_002' || kind === 'LW_003') {
        if (dimension !== 'status' && dimension !== 'process' && dimension !== 'processGroup') return '';
        let status = primaryReference.get(row);
        if (reference && status === undefined) {
          status = lookupStatus(reference,at(kind,row,'FXPROZESSSTATUSID'),at(kind,row,'PROZESS_STATUS'),at(kind,row,'FXPROZESSID'));
          primaryReference.set(row,status);
        }
        if (dimension === 'status') return status?.name || at(kind,row,'PROZESS_STATUS');
        if (dimension === 'process') return status?.processName || at(kind,row,'PROZESS');
        if (dimension === 'processGroup') {
          const supplied = at(kind,row,'FXPROZESSGRUPPENID');
          if (status?.groupName && (!supplied || supplied === status.group)) return status.groupName;
          return at(kind,row,'PROZESSGRUPPE');
        }
      }
      if (kind === 'LW_005') {
        const cancellation = dimension === 'cancelStatus' || dimension === 'cancelProcess';
        const code = cancellation ? 'KA_STATUS_ID' : 'AA_STATUS_ID';
        const original = cancellation ? 'STATUS_KUENDIGUNG_ANTWORT' : 'STATUS_ANMELDUNG_ANTWORT';
        const processName = cancellation ? 'PROZESS_KUENDIGUNG_ANTWORT' : 'PROZESS_ANMELDUNG_ANTWORT';
        if (['cancelStatus','status'].includes(dimension)) {
          return lookupStatus(reference,at(kind,row,code),at(kind,row,original),at(kind,row,processName))?.name || at(kind,row,original);
        }
        if (dimension === 'process' || dimension === 'cancelProcess') {
          const outgoing = cancellation ? ['K_STATUS_ID','STATUS_KUENDIGUNG_AUSGANG','PROZESS_KUENDIGUNG_AUSGANG'] :
            ['A_STATUS_ID','STATUS_ANMELDUNG_AUSGANG','PROZESS_ANMELDUNG_AUSGANG'];
          return lookupStatus(reference,at(kind,row,outgoing[0]),at(kind,row,outgoing[1]),at(kind,row,outgoing[2]))?.processName ||
            at(kind,row,outgoing[2]);
        }
      }
      if (kind === 'LW_006') {
        if (dimension === 'status') return lookupStatus(reference,at(kind,row,'STATUSID_EINGEHEND'),
          at(kind,row,'PROZESSSTATUS_EINGEHEND'),at(kind,row,'PROZESS_EINGEHEND'))?.name || at(kind,row,'PROZESSSTATUS_EINGEHEND');
        if (dimension === 'process') return lookupStatus(reference,at(kind,row,'STATUSID_AUSGEHEND'),
          at(kind,row,'PROZESSSTATUS_AUSGEHEND'),at(kind,row,'PROZESSID_AUSGEHEND'))?.processName || at(kind,row,'PROZESS_AUSGEHEND');
      }
      if (kind === 'LW_007') {
        if (dimension === 'status') return lookupStatus(reference,at(kind,row,'ANTWORT_PROZESSSTATUSID'),at(kind,row,'STATUS_ANTWORT'))?.name ||
          at(kind,row,'STATUS_ANTWORT');
        if (dimension === 'inStatus' || dimension === 'process') {
          const resolved = lookupStatus(reference,at(kind,row,'EINGANG_PROZESSSTATUSID'),at(kind,row,'STATUS_EINGANG'),at(kind,row,'PROZESS'));
          return dimension === 'inStatus' ? resolved?.name || at(kind,row,'STATUS_EINGANG') : resolved?.processName || at(kind,row,'PROZESS');
        }
      }
      return '';
    };
    const identifiers = [relationships[kind].parent, ...relationships[kind].children.map(child => child.key)];
    const privateKeys = new WeakMap<Row, string[]>();
    const publicLabel = (label: unknown, row: Row): label is string => {
      if (!safeLabel(label)) return false;
      let keys = privateKeys.get(row);
      if (!keys) {
        keys = identifiers.map(id => at(kind,row,id).toLowerCase()).filter(Boolean);
        privateKeys.set(row, keys);
      }
      const normalized = label.trim().toLowerCase();
      return !keys.some(key => normalized === key || key.length >= 5 && normalized.includes(key));
    };
    const labelFor = (dim:string,field:string,raw:string,row:Row) => {
      const actual=kind==='LW_005'?(fieldAliases.LW_005?.[field]??field):field;
      if(originalColumns&&!originalColumns.has(actual))return unknown;
      const m=sourceMappings ? mapped(mappingIndex,kind,field,raw,part.execution,mappingContext(kind,row,field),mappingDomain(dim)) : undefined;
      if(dim==='sector'&&['Strom','Gas','Wärme'].includes(raw))return raw;
      if (m && publicLabel(m.label,row)) return m.label;
      if (part.source?.structure) {
        const label = referenceLabels(dim,row);
        if (publicLabel(label,row)) return label;
        if (['shortLabel','step','communication','tariff','version','company','operator','oldSupplier','format','reply','category',
          'reason','move','sender','recipient','senderRole','recipientRole','direction','inStatus'].includes(dim) && publicLabel(raw,row)) return raw;
      }
      return dim==='process'&&processLabels[raw] ? processLabels[raw] : unknown;
    };


    if(!knowledge(input)&&(kind==='LW_002'||kind==='LW_003')){const indices=['GPKUWECHSELID','FXPROZESSID','TAG'].map(f=>storageColumns(kind).indexOf(f));proofParts.push({...input,rows:input.rows.map(row=>storageColumns(kind).map((_,i)=>indices.includes(i)?row[i]??null:null))});}

        ctx.rowCount+=part.rows.length;
        const validRows=kind==='LW_006'?part.rows.filter(row=>at(kind,row,'KUENDIGUNG_KATEGORIE')==='E02'):part.rows;
        ctx.excluded+=part.rows.length-validRows.length;
        const graph=normalizeRelations({...part,rows:validRows}),byParent=graph.parents;
        if(kind==='LW_002'){const token=part.provenanceHash??part.knownAt??part.execution,old=snapshotMembers.get(part.execution);if(!old||old.token!==token)snapshotMembers.set(part.execution,{token,ids:new Set()});for(const id of byParent.keys())snapshotMembers.get(part.execution)!.ids.add(id);}
        for(const [id,incomingRows] of byParent){
          let rows=incomingRows;
          const entity:Entity=entities.get(id)??{children:new Map(),states:[],statusSignatures:[]};entities.set(id,entity);
          const nominal=part.source?.sourceAsOf??part.execution,olderBase=part.source?.role==='BASE'&&!!entity.latestNominal&&nominal<entity.latestNominal;
          for(const child of graph.childrenByParent.get(id)??[]){const key=JSON.stringify([child.role,child.id]),old=entity.children.get(key);if(!old)entity.children.set(key,child);else if(!olderBase){entity.children.set(key,{...child,row:storageColumns(kind).map((_,i)=>child.row[i]??old.row[i]??null)});}}
          if(olderBase&&entity.latestRows)rows=entity.latestRows;else{if(entity.latestRows?.length===1)rows=rows.map(row=>storageColumns(kind).map((_,i)=>row[i]??entity.latestRows![0][i]??null));entity.latestRows=rows;entity.latestNominal=nominal;}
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
              const label=labelFor(dim,field,raw,row);
              add(dim,label);if(dim==='status'&&raw){const process=at(kind,row,kind==='LW_005'?'ANMELDUNG_ID':kind==='LW_006'?'KUENDIGUNG_ID':'GPKUWECHSELID'),evidence=outcomes.get(process)??[];evidence.push(m);outcomes.set(process,evidence);}
            }
            const proc=at(kind,row,'FXPROZESSID');
            if(kind==='LW_002'||kind==='LW_003'){const approvedGroup=mapped(mappingIndex,kind,'FXPROZESSID',proc,part.execution,context,'workGroup');add('workGroup',fixedWorkGroups[proc]??approvedGroup?.label??unknown);}
          }
          const processField=dimensionFields[kind].process;for(const row of roleRows(processField??'')){const context=at(kind,row,'FXPROZESSID')||at(kind,row,'PROZESSID_AUSGEHEND')||at(kind,row,'Prozess Anmeldung Ausgang')||at(kind,row,'PROZESS');for(const domain of ['processFamily','team']){const classification=processField?mapped(mappingIndex,kind,processField,at(kind,row,processField),part.execution,context,domain):undefined;add(domain,classification?.label??unknown);}}for(const domain of ['processFamily','team'])if(!dims[domain])add(domain,unknown);
          for(const dimension of Object.keys(dimensionFields[kind]))if(!dims[dimension])add(dimension,unknown);
          const mappedOutcome = resolvedOutcome(outcomes);
          const isApplication = kind === 'LW_005' && childRecords.some(child => child.role === 'Anmeldeantwort') &&
            childRecords.filter(child => child.role === 'Anmeldeantwort').every(child => ['11003237','11000480'].includes(at(kind,child.row,'AA_STATUS_ID')));
          let outcome = isApplication ? 'bestätigt' : mappedOutcome;
          if (kind === 'LW_006' || kind === 'LW_007') {
            const answers = childRecords.filter(child => child.role.endsWith('antwort') && (kind === 'LW_007' || Boolean(child.process)));
            const evidence = answers.map(child => reportedMarketDecision(kind, child));
            const explicit = new Set(evidence.filter(value => value !== null));
            if (explicit.size) {
              const value = [...explicit][0];
              const mappingConflict = ['bestätigt','abgelehnt'].includes(mappedOutcome) && mappedOutcome !== value;
              outcome = explicit.size === 1 && evidence.every(item => item === value) && !mappingConflict ? value : 'ungeklärt';
            }
          }
          add('outcome',outcome);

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
          if(!entity.statusSignatures.includes(signature))entity.statusSignatures.push(intern(signature));
          const processSignature='process:'+JSON.stringify([...new Set(roleRows(dimensionFields[kind].process??'').map(row=>at(kind,row,dimensionFields[kind].process??'')))].sort()),groupSignature='group:'+JSON.stringify([dims.workGroup,[...new Set(rows.map(row=>at(kind,row,'FXPROZESSGRUPPENID')))].sort()]);for(const signature of [processSignature,groupSignature])if(!entity.statusSignatures.includes(signature))entity.statusSignatures.push(intern(signature));
          const facets:RoleFacet[]=[];
          for(const spec of relationships[kind].children){
            const fields=Object.entries(dimensionFields[kind]).filter(([,field])=>fieldRole(kind,field)===spec.role),records=childRecords.filter(c=>c.role===spec.role),grouped=new Map<string,RoleFacet>();
            for(const child of records){const childDims:Record<string,string[]>={},row=child.row,context=at(kind,row,'FXPROZESSID')||at(kind,row,'PROZESSID_AUSGEHEND')||at(kind,row,'Prozess Anmeldung Ausgang')||at(kind,row,'PROZESS');
              for(const [dimension,field]of fields)childDims[dimension]=[labelFor(dimension,field,at(kind,row,field),row)];
              if(processField&&fieldRole(kind,processField)===spec.role)for(const domain of ['processFamily','team'])childDims[domain]=[mapped(mappingIndex,kind,processField,at(kind,row,processField),part.execution,context,domain)?.label??unknown];
              const key=JSON.stringify(childDims),previous=grouped.get(key);if(previous)previous.count++;else grouped.set(key,{role:spec.role,dims:childDims,count:1});
            }
            if(!grouped.size){const missing=Object.fromEntries(fields.map(([dimension])=>[dimension,[unknown]]));if(processField&&fieldRole(kind,processField)===spec.role)for(const domain of ['processFamily','team'])missing[domain]=[unknown];facets.push({role:spec.role,dims:missing,count:0});}
            else facets.push(...grouped.values());
          }
          for(const v of Object.values(dims))v.sort();
          const one=(field:string)=>{const values=[...new Set(rows.map(r=>at(kind,r,field)).filter(Boolean))];return values.length===1?values[0]:'';};
          const dated=(text:string)=>{const value=/^\d{4}-\d{2}-\d{2}/.test(text)?text.slice(0,10):/^(\d{2})\.(\d{2})\.(\d{4})/.test(text)?text.slice(6,10)+'-'+text.slice(3,5)+'-'+text.slice(0,2):'';return calendarDate(value)?value:null;};
          const bool=(field:string)=>{const raw=one(field);try{return threeState(raw||null);}catch{conflicts++;return null;}};
          const numeric=(field:string)=>{const raw=one(field).replace(',','.');if(!raw)return null;if(/^[+-]?\d+(?:\.\d+)?$/.test(raw)&&Number.isFinite(Number(raw))&&Number(raw)>=0)return Number(raw);conflicts++;return null;};
          const latestAnswer=childRecords.filter(c=>c.role==='Anmeldeantwort'),begins=[...new Set(latestAnswer.filter(c=>['11003237','11000480'].includes(at(kind,c.row,'AA_STATUS_ID'))).map(c=>dated(at(kind,c.row,'AA_GEMELDETER_BEGINN'))).filter(Boolean))];
          let referenceMissing=0,flagConflicts=0;const system:Record<string,boolean|null>={};
          const bindings=kind==='LW_002'||kind==='LW_003'?[['FXPROZESSSTATUSID','PROZESS_STATUS','FXPROZESSID','']]:kind==='LW_005'?[['CRM_STATUS_ID','CRM_STATUS','CRM_PROZESS','CRM_'],['K_STATUS_ID','STATUS_KUENDIGUNG_AUSGANG','PROZESS_KUENDIGUNG_AUSGANG','K_'],['KA_STATUS_ID','STATUS_KUENDIGUNG_ANTWORT','PROZESS_KUENDIGUNG_ANTWORT','KA_'],['A_STATUS_ID','STATUS_ANMELDUNG_AUSGANG','PROZESS_ANMELDUNG_AUSGANG','A_'],['AA_STATUS_ID','STATUS_ANMELDUNG_ANTWORT','PROZESS_ANMELDUNG_ANTWORT','AA_']]:kind==='LW_006'?[['CRM_STATUSID','CRM_STATUS','','CRM_'],['STATUSID_AUSGEHEND','PROZESSSTATUS_AUSGEHEND','PROZESSID_AUSGEHEND','AG_'],['STATUSID_EINGEHEND','PROZESSSTATUS_EINGEHEND','PROZESS_EINGEHEND','EG_']]:[['EINGANG_PROZESSSTATUSID','STATUS_EINGANG','PROZESS','EINGANG_'],['ANTWORT_PROZESSSTATUSID','STATUS_ANTWORT','','ANTWORT_']];
          const flagAlias:Record<string,string>={wartet_auf_extern:'WARTET_EXTERN',wartet_auf_intern:'WARTET_INTERN',kritisch:'KRITISCH','Klärfall':'KLAERFALL',verworfen:'VERWORFEN',beendet_positiv:'POSITIV_BEENDET',beendet_negativ:'NEGATIV_BEENDET',beendet:'BEENDET'};
          for(const [field,name,context,prefix]of bindings){const seen=new Set<string>();for(const row of roleRows(field)){const id=at(kind,row,field),original=at(kind,row,name),process=context?at(kind,row,context):'',signature=JSON.stringify([id,original,process,flagFields.map(flag=>at(kind,row,prefix+(flagAlias[flag]??'')))]);if((!id&&!original)||seen.has(signature))continue;seen.add(signature);const resolved=lookupStatus(reference,id,original,process);if(!resolved)referenceMissing++;for(const flag of flagFields){const key=field+':'+flag,v=resolved?.flags[flag]??null,old=system[key];system[key]=old===undefined?v:old===true||v===true?true:old===null||v===null?null:false;let sourceFlag:boolean|null=null;try{sourceFlag=prefix&&flagAlias[flag]?threeState(at(kind,row,prefix+flagAlias[flag])||null):null;}catch{conflicts++;}if(sourceFlag!==null&&v!==null&&sourceFlag!==v)flagConflicts++;}}}

          const classification=(domain:string,field:string)=>mapped(mappingIndex,kind,field,one(field),part.execution,['incomingType','replyDuty'].includes(domain)?businessContext(kind,rows[0]):mappingContext(kind,rows[0],field),domain)?.label??null;
          const cancellation=kind==='LW_007'?bool('IST_KUENDIGUNG'):null,mappedType=classification('incomingType','PRUEFIDENT_EINGANG'),inputType=cancellation===true?'Kündigung':['Abmeldungsanfrage','Information','Stornierung','Sonstige'].includes(mappedType??'')?mappedType:null,duty=classification('replyDuty','PRUEFIDENT_EINGANG');
          const reportedEnd=dated(one('ANTWORT_ENDE')),finiteEnd=reportedEnd&&Number(reportedEnd.slice(0,4))<2100?reportedEnd:null;
          const partnerFields=['ABSENDER','EMPFAENGER'];const partners=partnerFields.flatMap(field=>{const role=mapped(mappingIndex,kind,field,one(field),part.execution,roleContext(kind,rows[0]),'role')?.label;return role?[{role,label:labelFor(field==='ABSENDER'?'sender':'recipient',field,one(field),rows[0])}]:[];});const recognized=partners.filter(p=>kind==='LW_006'?p.role==='Netzbetreiber':['Neuer Lieferant','Netzbetreiber'].includes(p.role));const partner=recognized.length===1?recognized[0]:null;
          const facts:Facts={partnerRole:partner?.role??null,partnerLabel:partner?.label??null,cancellation,inputType,replyDuty:duty==='Ja'?true:duty==='Nein'?false:null,reportedBegin:begins.length===1?begins[0]:null,reportedEnd,beginConfirmed:latestAnswer.length>0&&latestAnswer.every(c=>['11003237','11000480'].includes(at(kind,c.row,'AA_STATUS_ID'))),endEligible:kind==='LW_007'&&cancellation===true&&dims.outcome.includes('bestätigt')&&!!finiteEnd,referenceMissing,flagConflicts,multipleReferences:['DQ_K_MEHRERE_REFERENZEN','DQ_A_MEHRERE_REFERENZEN'].some(f=>bool(f)===true)||['ANZAHL_REFERENZEN','ANZAHL_REFERENZMELDUNGEN','K_ANZAHL_REFERENZMELDUNGEN','A_ANZAHL_REFERENZMELDUNGEN'].some(f=>(numeric(f)??0)>1),orderToAnswerHours:numeric('AUFTRAG_BIS_ANTWORT_STD'),shippingHours:one('ANTWORT_VERSAND')||one('AUSGANG_EXPORTAM')?numeric(kind==='LW_007'?'ANTWORTLAUFZEIT_STD':'ANTWORTLAUFZEIT_STUNDEN'):null,deadlineExceeded:bool(kind==='LW_007'?'OFFENE_FRIST_UEBERSCHRITTEN':'FRIST_UEBERSCHRITTEN'),system};
          if(entity.states.at(-1)?.observed===part.execution)entity.states.pop();
          const state:State={...(part.source?.structure?{facts}:{}),facets,observed:part.execution,event:created,created:kind==='LW_002'?created:null,dims,
            processes:countRole('prozess'),
            answers:countRole('antwort'),
            hasRegistration:childRecords.some(c=>c.role==='Anmeldeprozess'),conflicts,dateQuality:created?'VALID':events.length?'INVALID':'EMPTY',statusSignature:entity.statusSignatures.indexOf(signature),processSignature:entity.statusSignatures.indexOf(processSignature),groupSignature:entity.statusSignatures.indexOf(groupSignature)};const stateKey=JSON.stringify(state),shared=ctx.statePool.get(stateKey);if(shared)entity.states.push(shared);else{if(ctx.statePool.size<50000)ctx.statePool.set(stateKey,state);entity.states.push(state);}
        }

  }
  return {add(p:Partition[]){for(const part of p){if(part.kind==='REF_001'){if(ordered){const incoming=referenceFrom([part]),token=(part.provenanceHash??'')+'/'+(part.knownAt??part.execution);if(referenceToken===token&&reference&&incoming)reference={...incoming,definitions:[...reference.definitions,...incoming.definitions]};else reference=incoming;referenceToken=token;}else pending.push(part);}else if(lwTypes.includes(part.kind as LwKind)){if(ordered)consume(part);else pending.push(part);}}},finish():LwCube{
    if(!ordered){reference=referenceFrom(pending);for(const part of pending.filter(p=>p.kind!=='REF_001').sort((a,b)=>knowledgeKey(a).localeCompare(knowledgeKey(b))))consume(part);pending.length=0;}
    const sources:LwCube['sources']={};
    for(const kind of lwTypes){const ctx=contexts.get(kind);if(!ctx)continue;const {entities,snapshotMembers,rowCount,excluded,original}=ctx,history=original.map(p=>({...p,execution:observed(p)}));

      for(const [id,entity]of entities){if(kind==='LW_002')entity.states=entity.states.filter(state=>snapshotMembers.get(state.observed)?.ids.has(id));entity.states.sort((a,b)=>a.observed.localeCompare(b.observed));}
      const states: State[] = [];
      const stateIndex = new Map<string, number>(), byObject = new WeakMap<State, number>();
      const serialized = new WeakMap<State, string>();
      for (const [encoding,state] of ctx.statePool) serialized.set(state,encoding);
      const stateOrdinal = (state: State) => {
        const existing = byObject.get(state);
        if (existing !== undefined) return existing;
        const encoding = serialized.get(state) ?? JSON.stringify(state);
        let ordinal = stateIndex.get(encoding);
        if (ordinal === undefined) {
          ordinal = states.length;
          states.push(state);
          stateIndex.set(encoding,ordinal);
        }
        byObject.set(state,ordinal);
        return ordinal;
      };
      const cohorts = new Map<string,Cohort>();
      for (const entity of entities.values()) {
        if (!entity.states.length) continue;
        const ordinals = entity.states.map(stateOrdinal);
        const key = JSON.stringify(ordinals), existing = cohorts.get(key);
        if (existing) existing.count++;
        else cohorts.set(key,{count:1,states:ordinals});
      }
      const counted = [...cohorts.values()];
      sources[kind]={...(original.some(knowledge)?{provenance:{structureRevision:original.some(p=>p.source?.structure)?2:1,nominalDates:[...new Set(original.map(p=>p.source?.sourceAsOf??p.execution))].sort(),knownAt:original.map(p=>p.knownAt??'').sort().at(-1)||null,unconfirmedSnapshots:kind==='LW_002'?[...new Set(history.filter(p=>knowledge(p)&&!observation(p)).map(p=>p.execution))]:[],referenceRevision:reference?.revision??null,window:kind==='LW_002'?'SNAPSHOT' as const:original.some(p=>p.source?.structure)?'ROLLING_21_DAYS' as const:'LEGACY_NOT_PROVEN' as const}}:{}),observed:[...new Set(history.map(p=>p.execution))].sort(),states,cohorts:counted,rows:rowCount,excluded,mappingRevision,completeness:'NOT_PROVEN'};
    }
    return checkedLwCube({version:1,calculation:calculationVersion,sources,overlap:sourceOverlap(proofParts)});
  }};
}

export function checkedLwCube(value:unknown):LwCube{
  if(!isRecord(value)||!hasKeys(value,['version','calculation','sources','overlap'])||value.version!==1||!['lw-050.1','lw-050.2','lw-050.3',calculationVersion].includes(String(value.calculation))||!isRecord(value.sources))fail('Unbekannter LW-Aggregatvertrag.');
  if(!Array.isArray(value.overlap)||value.overlap.some(o=>!isRecord(o)||!hasKeys(o,['snapshot','registerAsOf','population','matched','missing','processMismatch','timeMismatch'])||!calendarDate(String(o.snapshot))||!(o.registerAsOf===null||calendarDate(String(o.registerAsOf))&&String(o.registerAsOf)<=String(o.snapshot))||![o.population,o.matched,o.missing,o.processMismatch,o.timeMismatch].every(n=>n===null||Number.isSafeInteger(n)&&Number(n)>=0)||o.registerAsOf!==null&&Number(o.matched)+Number(o.missing)+Number(o.processMismatch)+Number(o.timeMismatch)!==o.population))fail('Ungültiger quellenübergreifender Nachweis.');
  for(const [kind,s] of Object.entries(value.sources)){
    if(!lwTypes.includes(kind as LwKind)||!isRecord(s)||!hasKeys(s,['observed','states','cohorts','rows','excluded','mappingRevision','completeness',...(Object.hasOwn(s,'publicSummary')?['publicSummary']:[]),...(Object.hasOwn(s,'provenance')?['provenance']:[])])||s.completeness!=='NOT_PROVEN'||
      !Array.isArray(s.observed)||!s.observed.length||s.observed.some((d,i)=>!calendarDate(d)||i>0&&(s.observed as string[])[i-1]>=d)||
      !Array.isArray(s.states)||s.states.length>1000000||!Array.isArray(s.cohorts)||s.cohorts.length>1000000||[s.rows,s.excluded,s.mappingRevision].some(n=>!Number.isSafeInteger(n)||Number(n)<0))fail('Ungültige LW-Quelle.');
    if(s.publicSummary){checkedSummary(s.publicSummary,kind as LwKind);if(s.states.length||s.cohorts.length)fail('Öffentliche KPI-Projektion darf keine Detailkohorten enthalten.');}
    if(s.provenance){const p=s.provenance;if(!isRecord(p)||!hasKeys(p,[...(Object.hasOwn(p,'structureRevision')?['structureRevision']:[]),'nominalDates','knownAt','unconfirmedSnapshots','referenceRevision','window'])||!Array.isArray(p.nominalDates)||p.nominalDates.some(d=>typeof d!=='string'||!calendarDate(d))||!Array.isArray(p.unconfirmedSnapshots)||p.unconfirmedSnapshots.some(d=>!(s.observed as string[]).includes(d as string))||!(p.knownAt===null||typeof p.knownAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(p.knownAt))||!(p.referenceRevision===null||typeof p.referenceRevision==='string'&&/^(?:[a-f0-9]{64}|\d{4}-\d{2}-\d{2})$/.test(p.referenceRevision))||Object.hasOwn(p,'structureRevision')&&(!Number.isSafeInteger(p.structureRevision)||Number(p.structureRevision)<1||Number(p.structureRevision)>3)||!['SNAPSHOT','ROLLING_21_DAYS','LEGACY_NOT_PROVEN'].includes(String(p.window)))fail('Ungültige LW-Zeitprovenienz.');}
    for(const state of s.states){if(!isRecord(state)||!hasKeys(state,['observed','event','created','dims','processes','answers','hasRegistration','conflicts','dateQuality','statusSignature','processSignature','groupSignature',...(Object.hasOwn(state,'facts')?['facts']:[]),...(Object.hasOwn(state,'facets')?['facets']:[])])||
      !s.observed.includes(state.observed)||![state.event,state.created].every(d=>d===null||typeof d==='string'&&calendarDate(d))||!isRecord(state.dims)||
      Object.entries(state.dims).some(([d,v])=>!publicDimensions.includes(d)||value.calculation===calculationVersion&&!compatibleDimensions(kind as LwKind).includes(d)||!Array.isArray(v)||!v.length||v.some(x=>!safeLabel(x))||new Set(v).size!==v.length)||
      [state.processes,state.answers,state.conflicts,state.statusSignature,state.processSignature,state.groupSignature].some(n=>!Number.isSafeInteger(n)||Number(n)<0)||typeof state.hasRegistration!=='boolean'||!['VALID','EMPTY','INVALID','NOT_COLLECTED'].includes(String(state.dateQuality)))fail('Ungültiger oder nicht öffentlicher LW-Zustand.');
      if(state.facts){const f=state.facts;if(!isRecord(f)||!hasKeys(f,[...(Object.hasOwn(f,'partnerRole')?['partnerRole']:[]),...(Object.hasOwn(f,'partnerLabel')?['partnerLabel']:[]),'cancellation','inputType','replyDuty','reportedBegin','reportedEnd','beginConfirmed','endEligible','referenceMissing','flagConflicts','multipleReferences','orderToAnswerHours','shippingHours','deadlineExceeded','system'])||Object.hasOwn(f,'partnerRole')&&!(f.partnerRole===null||['Neuer Lieferant','Netzbetreiber','Eigene Gesellschaft'].includes(String(f.partnerRole)))||Object.hasOwn(f,'partnerLabel')&&!(f.partnerLabel===null||safeLabel(f.partnerLabel))||![f.cancellation,f.replyDuty,f.deadlineExceeded].every(v=>v===null||typeof v==='boolean')||![f.beginConfirmed,f.endEligible,f.multipleReferences].every(v=>typeof v==='boolean')||![f.reportedBegin,f.reportedEnd].every(v=>v===null||typeof v==='string'&&calendarDate(v))||!(f.inputType===null||['Kündigung','Abmeldungsanfrage','Information','Stornierung','Sonstige'].includes(String(f.inputType)))||![f.referenceMissing,f.flagConflicts].every(v=>Number.isSafeInteger(v)&&Number(v)>=0)||![f.orderToAnswerHours,f.shippingHours].every(v=>v===null||typeof v==='number'&&Number.isFinite(v))||!isRecord(f.system)||Object.entries(f.system).some(([k,v])=>!['FXPROZESSSTATUSID','CRM_STATUS_ID','K_STATUS_ID','KA_STATUS_ID','A_STATUS_ID','AA_STATUS_ID','CRM_STATUSID','STATUSID_AUSGEHEND','STATUSID_EINGEHEND','EINGANG_PROZESSSTATUSID','ANTWORT_PROZESSSTATUSID'].some(field=>flagFields.some(flag=>k===field+':'+flag))||v!==null&&typeof v!=='boolean'))fail('Ungültige oder nicht öffentliche LW-Fakten.');}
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
