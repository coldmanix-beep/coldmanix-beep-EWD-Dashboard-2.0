import { finalHeaders, permittedHeaders, structureRevision } from './lw/structures';
import type { LwKind } from './lw/headers';
import { legacyHeaders } from './lw/headers';
import { fail, hasKeys, isRecord } from './contracts';

const invoiceTail = 'GESAMTSUMME;GESAMTSTEUERN;GESAMTRECHNUNG;RESTBETRAG;VERTRAGSID;VERTRAG;VERTRAGSVERSION;VERTRAGSART;VERTRAGSBEGINN;VERTRAGSENDE;LIEFERANT;Gutschrift/Forderung;RECHNUNGSART;EXPORT_GRUND;LATENZ_RECHNUNG_TAGE;LATENZ_NACH_ANLAGE_TAGE;EXPORT_TYP';
const invoice = 'RECHNUNGSID;ABRAUFTRAGID;RECHNUNG;RECHNUNGSDATUM;RECHNUNGSSTATUS;VON;BIS';
const definitions = {
  REF_001:{ label: 'FirstSale-Prozessstatus',prefix:'PROZESSSTATUS',mode:'DELTA_UPSERT',key:'ProzessStatus_ID',columns:finalHeaders.REF_001},
  KA_001: { label: 'Rechnungsoutput', prefix: 'RECHNUNGSOUTPUT', mode: 'DELTA_UPSERT', key: 'RECHNUNGSID',
    columns: ('ANGELEGTAM;JAHR;KALENDERWOCHE;' + invoice + ';' + invoiceTail).split(';') },
  KA_003: { label: 'Überfällige Abrechnungsaufträge', prefix: 'UEBERFAELLIGE_ABRECHNUNGSAUFTRAEGE', mode: 'SNAPSHOT', key: 'AbrechnungID',
    columns: 'VertragFS;VertragID;VertragBeginn;VertragEnde;VertragVersion;Gesellschaft;Sparte;AbrechnungID;Rechnungsart;Abrechnungsmonat;Abrechnungsdatum;Überfällig Am;Überfällig IN Wochen;Abrechnungssperre;Fehlergrund;Überfälligkeit IN Tagen;Überfällig in Monaten'.split(';') },
  KA_005: { label: 'Abrechnungsforecast', prefix: 'ABRECHNUNGSFORECAST', mode: 'WEIGHTED_SNAPSHOT', key: null,
    columns: 'ANZAHL_VERTRAEGE;VERTRAGSBEGINN;VERTRAGSENDE;VERTRAGSART;VERTRAGSVERSION;FRIST;ABLESEART'.split(';') },
  KA_006: { label: 'Nicht gebuchte Rechnungen', prefix: 'RECHNUNGSOUTPUT_NICHT_GEBUCHT', mode: 'SNAPSHOT', key: 'RECHNUNGSID',
    columns: ('ANGELEGTAM;ANGELEGT_JAHR;ANGELEGT_KW;' + invoice + ';FEHLERGRUND;' + invoiceTail).split(';') },
  LW_002: { label: 'Klärfälle im Versorgerwechsel', prefix: 'VERSORGERWECHSEL_KLAERFAELLE', mode: 'SNAPSHOT', key: 'GPKUWECHSELID', columns: legacyHeaders.LW_002 },
  LW_003: { label: 'Versorgerwechsel', prefix: 'VERSORGERWECHSEL', mode: 'DELTA_UPSERT', key: 'GPKUWECHSELID', columns: legacyHeaders.LW_003 },
  LW_005: { label: 'Neukundengewinnung', prefix: 'NEUKUNDENGEWINNUNG', mode: 'DELTA_UPSERT', key: 'CRMAUFTRAGSID', columns: legacyHeaders.LW_005 },
  LW_006: { label: 'Kündigungen im CRM', prefix: 'KUENDIGUNGEN_CRM', mode: 'DELTA_UPSERT', key: 'CRMAUFTRAGSID', columns: legacyHeaders.LW_006 },
  LW_007: { label: 'Eingehende Kündigungen', prefix: 'EINGEHENDE_KUENDIGUNGEN', mode: 'DELTA_UPSERT', key: 'GPKUWECHSELID', columns: legacyHeaders.LW_007 },
} as const;


const backlogLegacy = definitions.KA_003.columns;
export const backlogDeadline = 'Endrechnungsfrist/Turnus';
export const backlogHeader = [...backlogLegacy.slice(0, 4), backlogDeadline, ...backlogLegacy.slice(4)];
// Append the new field in storage so every historical column index stays valid.
export const backlogStorage = [...backlogLegacy, backlogDeadline];

export const contactAssignmentContract = {
  source: 'EWD_001', mode: 'SNAPSHOT', key: 'KONTAKTID',
  headers: [
    ['Anzahl', 'Fachbereich', 'ältester Vorgang', 'Prio', 'KONTAKTID'],
    ['ANZAHL', 'Fachbereich', 'THEMENBEREICH', 'ältester Vorgang', 'Prio', 'KONTAKTID'],
  ],
} as const;

export function sameHeader(header: readonly string[], expected: readonly string[]) {
  return header.length === expected.length && expected.every((field, i) => field === header[i]);
}

export const exportContractVersion = 'ewd-export-1' as const;
export const boardFamilies = ['KA', 'LW', 'MAKO', 'SDK', 'FM', 'NA', 'DA', 'SYSTEM'] as const;
export type ImportStrategy = 'DELTA_UPSERT' | 'SNAPSHOT' | 'WEIGHTED_SNAPSHOT' | 'EVENT_HISTORY' | 'MULTI_SNAPSHOT';
export type ExportContract = {
  id: string; board: typeof boardFamilies[number]; revision: number; exportName: string;
  prefix: string; mode: ImportStrategy; key: string | null; keyColumns: readonly string[]; columns: readonly string[];
  dateRoles: Record<string, string>; exportTypeColumn: string | null; exportTypes: readonly string[];
  maxBytes: number|null; maxRows: number; observationField: string | null; eventTimeField: string | null;
  base: 'REGISTER_NO_DELETE' | 'ONE_OBSERVATION' | 'EXPLICIT_OBSERVATIONS' | 'EXPLICIT_EVENTS';
};
const roles = {
  REF_001:{},
  KA_001: { invoice: 'RECHNUNGSDATUM', created: 'ANGELEGTAM', serviceStart: 'VON', serviceEnd: 'BIS' },
  KA_003: { order: 'Abrechnungsdatum', due: 'Überfällig Am', planMonth: 'Abrechnungsmonat' },
  KA_005: { contractStart: 'VERTRAGSBEGINN', contractEnd: 'VERTRAGSENDE' },
  KA_006: { invoice: 'RECHNUNGSDATUM', created: 'ANGELEGTAM', serviceStart: 'VON', serviceEnd: 'BIS' },
  LW_002: { caseCreated: 'TAG' }, LW_003: { event: 'TAG' }, LW_005: { order: 'DATUM' }, LW_006: { order: 'DATUM', created: 'ANGELEGTAM' }, LW_007: { received: 'DATUM', created: 'ANGELEGTAM' },
};
// Future boards add only reviewed contracts here. No future business strategies
// or schemas are inferred from a board name. The existing CSV engine is reused.
export const exportContracts = Object.fromEntries(Object.entries(definitions).map(([id, definition]) => [id, {
  ...definition, id, board: id==='REF_001'?'SYSTEM':id.startsWith('LW_') ? 'LW' : 'KA', revision: 1, exportName: id + '_' + definition.prefix,
  keyColumns: definition.key ? [definition.key] : definition.columns.slice(1),
  dateRoles: roles[id as keyof typeof roles], exportTypeColumn: (definition.columns as readonly string[]).includes('EXPORT_TYP') ? 'EXPORT_TYP' : null,
  exportTypes: id === 'KA_001' ? ['BASE', 'DELTA'] : id === 'KA_006' ? ['SNAPSHOT'] : [],
  maxBytes: id.startsWith('LW_')||id==='REF_001'?null:(id === 'KA_001' ? 96 : 64) * 1024 * 1024, maxRows: 1_000_000,
  observationField: null, eventTimeField: null, base: definition.mode === 'DELTA_UPSERT' ? 'REGISTER_NO_DELETE' : 'ONE_OBSERVATION',
}])) as unknown as { [K in keyof typeof definitions]: typeof definitions[K] & ExportContract };

export type ActiveSource = keyof typeof exportContracts;
export function headerRevisions(kind: ActiveSource): readonly (readonly string[])[] {
  if (kind.startsWith('LW_')) return permittedHeaders(kind as LwKind);
  if (kind === 'KA_003') return [backlogHeader, definitions.KA_003.columns];
  return [exportContracts[kind].columns];
}

export function headerRevisionNumber(kind: ActiveSource, header: readonly string[]) {
  if (kind.startsWith('LW_')) return structureRevision(kind as LwKind,header);
  return kind === 'KA_003' && sameHeader(header,backlogHeader) ? 2 : exportContracts[kind].revision;
}

export function filenamePatterns(kind: ActiveSource) {
  const pattern = exportContracts[kind].exportName + '_[BASE_]JJJJ-MM-TT.csv';
  if (kind === 'REF_001') return ['Prozess-Status_JJJJMMTT_HHmmss.csv', pattern,
    'REF_001_[BASE_]JJJJ-MM-TT.csv', 'REF_001_PROZESS_STATUS_[BASE_]JJJJ-MM-TT.csv'];
  if (kind === 'LW_003') return [pattern, exportContracts[kind].exportName + '_BASE_JJJJ-MM-TT_PARTnn_OFnn.csv'];
  return [pattern];
}
export function filenameDiagnostic(name: string) {
  const upper = name.toUpperCase();
  if (upper.startsWith('EWD_001')) return 'EWD_001 ist dokumentiert. Der Import ist noch nicht freigeschaltet.';
  const kind = upper.startsWith('PROZESS-STATUS') ? 'REF_001' :
    (Object.keys(exportContracts) as ActiveSource[]).find(id => upper.startsWith(id));
  return kind ? kind + ': Dateiname oder Datum ungültig. Muster: ' + filenamePatterns(kind).join(' oder ') + '.'
    : 'Dateiname nicht erkannt. Vergleichen Sie Export-ID und Dateiname mit „Unterstützte Importprofile“.';
}
export function sourceRole(kind: ActiveSource, base: boolean) {
  if (kind === 'REF_001') return 'Referenz';
  if (base) return 'BASE-Ausgangsstand';
  if (exportContracts[kind].mode !== 'DELTA_UPSERT') return 'Snapshot';
  return kind === 'KA_001' ? 'Laufende Lieferung · BASE/Delta laut Inhalt' : 'Delta';
}
export function sourceStrategy(kind: ActiveSource) {
  if (kind === 'REF_001') return 'Systemreferenz · versionieren';
  const mode = exportContracts[kind].mode;
  if (kind.startsWith('LW_') && mode === 'DELTA_UPSERT') return 'Historisches Vorgangsregister · ergänzen/aktualisieren';
  return strategyLabels[mode];
}

export function validateExportContract(contract: ExportContract) {
  if (!boardFamilies.includes(contract.board) || !/^[A-Z][A-Z0-9_]+$/.test(contract.id) ||
      !contract.exportName.startsWith(contract.id + '_') || !/^[A-Z0-9_]+$/.test(contract.exportName) ||
      !Number.isSafeInteger(contract.revision) || contract.revision < 1 ||
      !['DELTA_UPSERT', 'SNAPSHOT', 'WEIGHTED_SNAPSHOT', 'EVENT_HISTORY', 'MULTI_SNAPSHOT'].includes(contract.mode) ||
      !contract.columns.length || new Set(contract.columns).size !== contract.columns.length ||
      !contract.keyColumns.length || contract.keyColumns.some(key => !contract.columns.includes(key)) ||
      !(contract.maxBytes===null&&(contract.board==='LW'||contract.board==='SYSTEM')||typeof contract.maxBytes==='number'&&Number.isSafeInteger(contract.maxBytes)&&contract.maxBytes>=1) || !Number.isSafeInteger(contract.maxRows) || contract.maxRows < 1 ||
      Object.values(contract.dateRoles).some(field => !contract.columns.includes(field)) ||
      contract.mode === 'MULTI_SNAPSHOT' && (!contract.observationField || !contract.columns.includes(contract.observationField) || !contract.keyColumns.includes(contract.observationField) || contract.base !== 'EXPLICIT_OBSERVATIONS') ||
      contract.mode === 'EVENT_HISTORY' && (!contract.eventTimeField || !contract.columns.includes(contract.eventTimeField) || contract.base !== 'EXPLICIT_EVENTS')) {
    fail('Der Exportvertrag benötigt bestätigte Schlüssel, Zeitfelder, Strategie und Schutzgrenzen.');
  }
  return contract;
}
export function calendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
export function basePartIdentity(name: string) {
  const match = /^LW_003_VERSORGERWECHSEL_BASE_(\d{4}-\d{2}-\d{2})_PART(\d{1,3})_OF(\d{1,3})(?: ?\(\d+\))?\.csv$/i.exec(name);
  if (!match || !calendarDate(match[1])) return null;
  const part = Number(match[2]), total = Number(match[3]);
  if (total < 2 || total > 200 || part < 1 || part > total) return null;
  return { execution: match[1], part, total };
}

export function referenceTimestamp(name: string | null | undefined) {
  const match = /^Prozess-Status_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})(?: ?\(\d+\))?\.csv$/i.exec(name ?? '');
  if (!match) return null;
  const day = match[1] + '-' + match[2] + '-' + match[3];
  if (!calendarDate(day) || Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6]) > 59) return null;
  return day + 'T' + match[4] + ':' + match[5] + ':' + match[6];
}

export function sameReferenceVersion(left: string | null | undefined, right: string | null | undefined) {
  const a = referenceTimestamp(left), b = referenceTimestamp(right);
  return a === null || b === null || a === b;
}

export function identifyExport(name: string, catalog: Record<string, ExportContract> = exportContracts) {
  const multipart = basePartIdentity(name);
  if (multipart && catalog.LW_003) {
    return { id: 'LW_003', asOf: multipart.execution, filenameRole: 'BASE' as const, contract: catalog.LW_003 };
  }
  const normalized=name.replace(/_\s+(?=(?:BASE_)?\d{4}-\d{2}-\d{2})/gi,'_').replace(/\s+(?=_(?:BASE_)?\d{4}-\d{2}-\d{2}|\.csv$)/gi,'').replace(/\s+(?=\(\d+\)\.csv$)/gi,' ');
  if(catalog.REF_001){const alias=/^REF_001(?:_PROZESS_STATUS)?_(BASE_)?(\d{4}-\d{2}-\d{2})(?: ?\(\d+\))?\.csv$/i.exec(normalized);if(alias&&calendarDate(alias[2]))return {id:'REF_001',asOf:alias[2],filenameRole:alias[1]?'BASE' as const:'REGULAR' as const,contract:catalog.REF_001};}
  const timestamp = referenceTimestamp(normalized);
  if (timestamp && catalog.REF_001) return { id: 'REF_001', asOf: timestamp.slice(0, 10), filenameRole: 'REGULAR' as const, contract: catalog.REF_001 };
  for (const contract of Object.values(catalog)) {
    validateExportContract(contract);
    const match = new RegExp('^' + contract.exportName + '_(BASE_)?(\\d{4}-\\d{2}-\\d{2})(?: ?\\(\\d+\\))?\\.csv$', 'i').exec(normalized);
    if (match && calendarDate(match[2])) return { id: contract.id, asOf: match[2], filenameRole: match[1] ? 'BASE' as const : 'REGULAR' as const, contract };
  }
  return null;
}
export type DateRange = { first: string | null; last: string | null; values: number; missing: number; invalid: number; future: number; unit: 'day' | 'month' };
export type Delivery = { version: 1; contract: typeof exportContractVersion; adapter: string; revision: number;
  originalName: string | null; filenameRole: 'BASE' | 'REGULAR' | null; role: 'BASE' | 'REGULAR' | 'LEGACY_BASE' | 'LEGACY_UNCLASSIFIED';
  sourceAsOf: string; baseAsOf: string | null; technicalExecutedAt: null;
  content: 'BASE' | 'DELTA' | 'SNAPSHOT' | 'EMPTY' | 'LEGACY_UNKNOWN';
  groupAssignment?:{asOf:string;reason:string;at:string};dates: Record<string, DateRange>; completeness: 'NOT_PROVEN'; structure?:{revision:number;header:string[]} };
export function describeDelivery(contract: ExportContract, sourceAsOf: string, rows: readonly (readonly (string | null)[])[], originalName: string | null = null): Delivery {
  const identity = originalName ? identifyExport(originalName, { [contract.id]: contract }) : null;
  if (!calendarDate(sourceAsOf) || originalName && (!identity || identity.asOf !== sourceAsOf)) fail('Der Quellstichtag passt nicht zum Exportvertrag.');
  const at = (row: readonly (string | null)[], field: string) => row[contract.columns.indexOf(field)]?.trim() ?? '';
  const values = contract.exportTypeColumn ? new Set(rows.map(row => at(row, contract.exportTypeColumn!).toUpperCase())) : new Set<string>();
  if (contract.mode === 'DELTA_UPSERT' && values.has('BASE') && values.has('DELTA')) fail('BASE und DELTA sind in derselben Datei gemischt. Lassen Sie den Export getrennt erstellen.');
  if (identity?.filenameRole === 'BASE' && contract.exportTypeColumn && [...values].some(value => !contract.exportTypes.includes(value) || contract.mode === 'DELTA_UPSERT' && value !== 'BASE')) fail('BASE-Dateiname und EXPORT_TYP widersprechen sich. Prüfen Sie die Anlieferung; Originaldatei nicht umbenennen.');
  const content = !rows.length ? 'EMPTY' : !contract.exportTypeColumn && contract.mode === 'DELTA_UPSERT' ? identity?.filenameRole === 'BASE' ? 'BASE' : 'DELTA' : !contract.exportTypeColumn && ['SNAPSHOT', 'WEIGHTED_SNAPSHOT'].includes(contract.mode) ? 'SNAPSHOT' : values.size === 1 && values.has('BASE') ? 'BASE' : values.size === 1 && values.has('DELTA') ? 'DELTA' : values.size === 1 && values.has('SNAPSHOT') ? 'SNAPSHOT' : 'LEGACY_UNKNOWN';
  const role = identity?.filenameRole === 'BASE' ? 'BASE' : contract.mode === 'DELTA_UPSERT' && content === 'BASE' ? 'LEGACY_BASE' : contract.exportTypeColumn && content === 'LEGACY_UNKNOWN' ? 'LEGACY_UNCLASSIFIED' : 'REGULAR';
  const dates: Delivery['dates'] = {};
  for (const [role, field] of Object.entries(contract.dateRoles)) {
    const unit = role === 'planMonth' ? 'month' : 'day';
    const range: DateRange = { first: null, last: null, values: 0, missing: 0, invalid: 0, future: 0, unit };
    for (const row of rows) {
      const raw = at(row, field), value = unit === 'month' ? raw.replace('.', '-') : raw.slice(0, 10);
      if (!raw) { range.missing++; continue; }
      if (!(unit === 'month' ? /^\d{4}-\d{2}$/.test(value) && calendarDate(value + '-01') : calendarDate(value))) { range.invalid++; continue; }
      range.values++; if (value > sourceAsOf.slice(0, unit === 'month' ? 7 : 10)) range.future++;
      if (!range.first || value < range.first) range.first = value;
      if (!range.last || value > range.last) range.last = value;
    }
    dates[role] = range;
  }
  return { version: 1, contract: exportContractVersion, adapter: contract.id, revision: contract.revision,
    originalName, filenameRole: identity?.filenameRole ?? null, role, sourceAsOf,
    baseAsOf: role === 'BASE' || role === 'LEGACY_BASE' ? sourceAsOf : null,
    technicalExecutedAt: null, content, dates, completeness: 'NOT_PROVEN' };
}
export function checkedDelivery(value: unknown, contract: ExportContract, asOf: string): Delivery {
  if (!isRecord(value) || !hasKeys(value, ['version', 'contract', 'adapter', 'revision', 'originalName', 'filenameRole', 'role', 'sourceAsOf', 'baseAsOf', 'technicalExecutedAt', 'content', 'dates', 'completeness',...(Object.hasOwn(value,'structure')?['structure']:[]),...(Object.hasOwn(value,'groupAssignment')?['groupAssignment']:[])]) ||
    value.version !== 1 || value.contract !== exportContractVersion || value.adapter !== contract.id || value.revision !== contract.revision || value.sourceAsOf !== asOf || !calendarDate(asOf) ||
    !(value.originalName === null || typeof value.originalName === 'string' && value.originalName.length <= 512 && !/[\/\\]/.test(value.originalName)) ||
    !['BASE', 'REGULAR', null].includes(value.filenameRole as string | null) || !['BASE','REGULAR','LEGACY_BASE','LEGACY_UNCLASSIFIED'].includes(String(value.role)) ||
    value.baseAsOf !== (value.role === 'BASE' || value.role === 'LEGACY_BASE' ? asOf : null) || value.technicalExecutedAt !== null ||
    !['BASE','DELTA','SNAPSHOT','EMPTY','LEGACY_UNKNOWN'].includes(String(value.content)) || value.completeness !== 'NOT_PROVEN' || !isRecord(value.dates) || !hasKeys(value.dates, Object.keys(contract.dateRoles))) fail('Der gespeicherte Exportbeleg ist ungültig.');
  if(value.groupAssignment){const g=value.groupAssignment;if(contract.id!=='LW_003'||value.originalName!==null||value.filenameRole!==null||value.role!=='BASE'||!isRecord(g)||!hasKeys(g,['asOf','reason','at'])||g.asOf!==asOf||typeof g.reason!=='string'||g.reason.trim().length<8||g.reason.length>2000||typeof g.at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(g.at))fail('Ungültiger geprüfter BASE-Gruppenstichtag.');}
  if(value.structure && contract.id==='KA_003'){
    const st=value.structure;
    if(!isRecord(st)||!hasKeys(st,['revision','header'])||st.revision!==2||!Array.isArray(st.header)||!sameHeader(st.header,backlogHeader))fail('Der KA_003-Strukturbeleg ist ungültig.');
  } else if(value.structure){const st=value.structure;if(!contract.id.startsWith('LW_')||!isRecord(st)||!hasKeys(st,['revision','header'])||!Array.isArray(st.header))fail('Der Strukturbeleg ist ungültig.');const header=st.header as string[];if(!permittedHeaders(contract.id as LwKind).some(h=>h.length===header.length&&new Set(header).size===h.length&&h.every(c=>header.includes(c)))||st.revision!==structureRevision(contract.id as LwKind,header))fail('Der Strukturbeleg ist ungültig.');}
  if (value.originalName) {
    const identified = identifyExport(String(value.originalName), { [contract.id]: contract });
    if (!identified || identified.asOf !== asOf || identified.filenameRole !== value.filenameRole) fail('Dateiname und gespeicherter Exportbeleg widersprechen sich.');
  } else if (value.filenameRole !== null) fail('Ein Altbeleg darf keine unbewiesene Dateinamensrolle behaupten.');
  if (value.role === 'BASE' && value.filenameRole !== 'BASE' && !value.groupAssignment || value.filenameRole === 'BASE' && value.role !== 'BASE' || value.role === 'LEGACY_BASE' && (value.content !== 'BASE' || value.filenameRole === 'BASE') || value.role === 'BASE' && contract.exportTypeColumn && value.content !== 'EMPTY' && value.content !== (contract.mode === 'DELTA_UPSERT' ? 'BASE' : 'SNAPSHOT')) fail('Lieferrolle und Exportinhalt widersprechen sich.');
  for (const [role, range] of Object.entries(value.dates)) {
    if (!isRecord(range) || !hasKeys(range, ['first','last','values','missing','invalid','future','unit']) || range.unit !== (role === 'planMonth' ? 'month' : 'day') ||
      [range.values,range.missing,range.invalid,range.future].some(n => typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) || Number(range.future) > Number(range.values) ||
      !(range.first === null && range.last === null && range.values === 0 || typeof range.first === 'string' && typeof range.last === 'string' && range.first <= range.last && Number(range.values) > 0 &&
        calendarDate(range.unit === 'month' ? range.first + '-01' : range.first) && calendarDate(range.unit === 'month' ? range.last + '-01' : range.last))) fail('Die gespeicherte Datumsabdeckung ist ungültig.');
  }
  return value as Delivery;
}
export const strategyLabels: Record<ImportStrategy, string> = { DELTA_UPSERT: 'Rechnungsregister · ergänzen/aktualisieren', SNAPSHOT: 'Vollständiger Bestandsstand', WEIGHTED_SNAPSHOT: 'Gewichteter Planstand', EVENT_HISTORY: 'Ereignishistorie', MULTI_SNAPSHOT: 'Historische Mehrstichtags-Snapshots' };
export const deliveryLabels: Record<Delivery['role'], string> = { BASE: 'BASE-Ausgangsstand', REGULAR: 'Laufende Lieferung', LEGACY_BASE: 'BASE im bisherigen Dateinamen', LEGACY_UNCLASSIFIED: 'Altlieferung · Typ nicht gesichert' };

export type PublicCoverage = { contract: typeof exportContractVersion; revision: number; strategy: ImportStrategy;
  baseDates: string[]; legacyBaseDates: string[]; regularDates: string[]; unknownDates: string[];
  groupAssignment?:{asOf:string;reason:string;at:string};dates: Record<string, DateRange>; completeness: 'NOT_PROVEN'; reconstructed: boolean };
export function summarizeDeliveries(contract: ExportContract, deliveries: Delivery[]): PublicCoverage {
  const dates: Delivery['dates'] = {};
  for (const role of Object.keys(contract.dateRoles)) {
    const ranges = deliveries.map(d => d.dates[role]);
    const first = ranges.flatMap(r => r.first ? [r.first] : []).sort()[0] ?? null;
    const last = ranges.flatMap(r => r.last ? [r.last] : []).sort().at(-1) ?? null;
    dates[role] = { first, last, unit: role === 'planMonth' ? 'month' : 'day',
      values: ranges.reduce((sum, r) => sum + r.values, 0), missing: ranges.reduce((sum, r) => sum + r.missing, 0),
      invalid: ranges.reduce((sum, r) => sum + r.invalid, 0), future: ranges.reduce((sum, r) => sum + r.future, 0) };
  }
  const days = (role: Delivery['role']) => [...new Set(deliveries.filter(d => d.role === role).map(d => d.sourceAsOf))].sort();
  return { contract: exportContractVersion, revision: contract.revision, strategy: contract.mode,
    baseDates: days('BASE'), legacyBaseDates: days('LEGACY_BASE'), regularDates: days('REGULAR'), unknownDates: days('LEGACY_UNCLASSIFIED'),
    dates, completeness: 'NOT_PROVEN', reconstructed: contract.mode === 'DELTA_UPSERT' };
}
export function checkedPublicCoverage(value: unknown, contract: ExportContract, observed: string[]): PublicCoverage {
  if (!isRecord(value) || !hasKeys(value, ['contract','revision','strategy','baseDates','legacyBaseDates','regularDates','unknownDates','dates','completeness','reconstructed']) ||
    value.contract !== exportContractVersion || value.revision !== contract.revision || value.strategy !== contract.mode ||
    value.completeness !== 'NOT_PROVEN' || value.reconstructed !== (contract.mode === 'DELTA_UPSERT')) fail('Die veröffentlichte Exportabdeckung ist ungültig.');
  const seen = new Set<string>();
  for (const field of ['baseDates','legacyBaseDates','regularDates','unknownDates']) {
    const list = value[field];
    if (!Array.isArray(list) || list.some((day, i, all) => typeof day !== 'string' || !observed.includes(day) || i > 0 && day <= all[i - 1] || seen.has(day))) fail('Die Abdeckung enthält einen nicht beobachteten Stichtag.');
    list.forEach(day => seen.add(day));
  }
  if (seen.size !== observed.length) fail('Die Abdeckung lässt beobachtete Quellen aus.');
  // Reuse the same bounded date-range validator, without ever allowing a file
  // name, source key or arbitrary text in the public coverage contract.
  checkedDelivery({ version: 1, contract: exportContractVersion, adapter: contract.id, revision: contract.revision,
    originalName: null, filenameRole: null, role: 'REGULAR', sourceAsOf: observed.at(-1), baseAsOf: null,
    technicalExecutedAt: null, content: 'EMPTY', dates: value.dates, completeness: value.completeness }, contract, observed.at(-1)!);
  return value as PublicCoverage;
}
