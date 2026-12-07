import { fail, hasKeys, isRecord } from '../contracts';
import type { LwKind } from './headers';
export const publicPolicy = 'lw-fixed-kpi-1';
export const privacyReason = 'Diese Detailauswertung ist aus Datenschutzgründen nicht veröffentlicht. Feste KPI-Gesamtwerte bleiben exakt; Kombinationen, freie Zeitfilter und Differenzabfragen sind nicht verfügbar.';
export const publicTotalKeys=['referenceMissing','flagConflicts','unclear','decided','confirmationDecided','max','olderShare'] as const;
export type PublicSummary = {totals:Record<typeof publicTotalKeys[number],number|null>; policy: typeof publicPolicy; comparison: string | null; metrics: Record<string,number|null>; withoutComparison: Record<string,number|null>; sectors: Record<string,number> };
const lengths: Record<LwKind,number>={LW_002:14,LW_003:14,LW_005:18,LW_006:14,LW_007:18};
export function checkedSummary(value:unknown,kind:LwKind):PublicSummary {
 const keys=Array.from({length:lengths[kind]},(_,i)=>'LW'+Number(kind.slice(3))+'-K'+String(i+1).padStart(2,'0'));
 if(!isRecord(value)||!hasKeys(value,['policy','comparison','metrics','withoutComparison','sectors','totals'])||value.policy!==publicPolicy||!(value.comparison===null||typeof value.comparison==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.comparison))||![value.metrics,value.withoutComparison].every(m=>isRecord(m)&&hasKeys(m,keys)&&Object.values(m).every(v=>v===null||typeof v==='number'&&Number.isFinite(v)))||!isRecord(value.totals)||!hasKeys(value.totals,publicTotalKeys)||Object.values(value.totals).some(v=>v!==null&&(typeof v!=='number'||!Number.isFinite(v)))||!isRecord(value.sectors)||Object.entries(value.sectors).some(([s,n])=>!['Strom','Gas','Dienstleistung','Andere / nicht belegt'].includes(s)||!Number.isSafeInteger(n)||Number(n)<2))fail('Ungültige datenschutzbegrenzte LW-Ergebnisprojektion.');
 const countKey='LW'+Number(kind.slice(3))+'-K01',counts=Object.values(value.sectors as Record<string,number>);if(counts.length&&counts.reduce((a,b)=>a+b,0)!==(value.metrics as Record<string,number>)[countKey])fail('Öffentliche Spartenmengen widersprechen der Gesamtmenge.');
 return value as PublicSummary;
}
export function summaryMetric(summary:PublicSummary,kind:LwKind,id:string,latest:string,q:import('./query').Query):number|null {
 if(Object.keys(q).some(k=>!['asOf','before','from','to','filters','compareMode'].includes(k))||q.from||q.to||q.asOf&&q.asOf!==latest)return null;
 const filters=Object.entries(q.filters??{}).filter(([,v])=>v?.length);
 if(filters.length){if(filters.length!==1||filters[0][0]!=='sector'||id!=='LW'+Number(kind.slice(3))+'-K01')return null;const counts=[...new Set(filters[0][1])].map(s=>summary.sectors[s]);return counts.length&&counts.every(n=>n!==undefined)?counts.reduce((a,b)=>a+b,0):null;}
 if(q.before&&q.before!==summary.comparison)return null;
 return (q.before?summary.metrics:summary.withoutComparison)[id]??null;
}
