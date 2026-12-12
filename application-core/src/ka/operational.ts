import { groupCube, queryCube, histogram, countsByDateDimension, type Query, type SourceCube } from './cube';
import { percentChange } from './comparisons';
import { week } from './analysis';
import { plusDays, shiftMonth } from './planning';
export const periodEnd=(start:string,grain:'week'|'month')=>grain==='week'?plusDays(start,6):plusDays(shiftMonth(start.slice(0,7),1)+'-01',-1);
export function completedPeriod(cutoff:string,grain:'week'|'month') { const current=grain==='week'?week(cutoff):cutoff.slice(0,7)+'-01';return periodEnd(current,grain)<=cutoff?current:grain==='week'?plusDays(current,-7):shiftMonth(current.slice(0,7),-1)+'-01'; }
export function invoicePeriodRange(cutoff:string,grain:'week'|'month',selected='',comparison='',partial=false) {
 const from=selected||(completedPeriod(cutoff,grain)),end=periodEnd(from,grain),to=partial&&end>cutoff?cutoff:end;
 const beforeFrom=comparison||(grain==='week'?plusDays(from,-7):shiftMonth(from.slice(0,7),-1)+'-01');const normalEnd=periodEnd(beforeFrom,grain),days=Math.round((Date.parse(to)-Date.parse(from))/86400000);
 const beforeTo=partial?[plusDays(beforeFrom,days),normalEnd].sort()[0]:normalEnd;
 if(end>cutoff&&!partial||to<from||beforeTo>=from)return null;
 return {from,to,beforeFrom,beforeTo,cutoff,partial:to<end};
}
export function invoicePeriodValues(range:NonNullable<ReturnType<typeof invoicePeriodRange>>,current:ReturnType<typeof queryCube>,previous:ReturnType<typeof queryCube>) {
 return {...range,current,previous,changes:['count','contracts','volume','average','mean','median','p90'].map(field=>{const a=(previous as unknown as Record<string,number|null>)[field],b=(current as unknown as Record<string,number|null>)[field];return {field,before:a,after:b,net:a===null||b===null?null:b-a,percent:a===null||b===null?null:percentChange(a,b)};}),coverage:'Gelieferte bekannte Rechnungen; lückenlose Vollständigkeit beider Perioden ist nicht bestätigt.'};
}
export function invoicePeriods(source:SourceCube,query:Query,grain:'week'|'month',selected='',comparison='',partial=false) {
 const range=invoicePeriodRange(source.observed.at(-1)!,grain,selected,comparison,partial);
 if(!range)return null;
 const q={filters:query.filters},current=queryCube(source,{...q,from:range.from,to:range.to}),previous=queryCube(source,{...q,from:range.beforeFrom,to:range.beforeTo});
 return invoicePeriodValues(range,current,previous);
}
export function latencyClasses(source:SourceCube,query:Query) { const hist=histogram(source,query,'lag').filter(([d])=>d>=0),valid=hist.reduce((n,[,c])=>n+c,0);return [[0,30],[31,60],[61,90],[91,Infinity]].map(([lo,hi])=>{const count=hist.reduce((n,[d,c])=>n+(d>=lo&&d<=hi?c:0),0);return {label:hi===Infinity?'Über 90 Tage':lo+'–'+hi+' Tage',count,share:valid?count*100/valid:null};}); }
const forecastStatuses=new WeakMap<SourceCube,string[]>();
export function forecastFilter(source:SourceCube,query:Query):Query|null{if(!Object.hasOwn(source.cells[0]?.dims??{},'status'))return null;let statuses=forecastStatuses.get(source);if(!statuses){statuses=[...new Set(source.cells.map(c=>c.dims.status))].filter(s=>/prognose/i.test(s));forecastStatuses.set(source,statuses);}const selected=query.filters?.status;const values=selected?.length?statuses.filter(s=>selected.includes(s)):statuses;return values.length?{...query,filters:{...query.filters,status:values}}:null;}
export function dimensionComparison(source:SourceCube,query:Query,dimension:string,before:string|undefined,current:string) {
 const previous=before?groupCube(source,{...query,from:before,to:before},[dimension]):[],now=groupCube(source,{...query,from:current,to:current},[dimension]);
 const forecast=forecastFilter(source,query),forecastBefore=forecast&&before?countsByDateDimension(source,{...forecast,from:before,to:before},dimension):new Map<string,Map<string,number>>(),forecastNow=forecast?countsByDateDimension(source,{...forecast,from:current,to:current},dimension):new Map<string,Map<string,number>>();
 return [...new Set([...previous,...now].map(r=>r.dims[dimension]))].map(label=>{const a=previous.find(r=>r.dims[dimension]===label)?.values,b=now.find(r=>r.dims[dimension]===label)?.values;const left=before?a?.count??0:null,right=b?.count??0;const forecastNet=before?(forecastNow.get(label)?.get(current)??0)-(forecastBefore.get(label)?.get(before)??0):null;return {label,before:left,current:right,net:left===null?null:right-left,forecastNet,operationalNet:left===null?null:right-left-(forecastNet??0)};});
}
export const deltaColor=(value:number|null,category='')=>value===null||value===0||/prognose/i.test(category)?'#80756f':value>0?'#bb3526':'#44751b';
