import type { Report } from '../ka/kpi';
import { queryCube } from '../ka/cube';
import { evaluateKpi, lwKpis, report001 } from './registry';
import type { Query } from './query';
// Binding resolver only. Calculations are the same query operators used by boards.
export function reportValues(report:Report,q:Query,releaseId:string){
 return {definition:report001.id,revision:report001.revision,releaseId,filters:q.filters??{},asOf:q.asOf??null,comparison:q.before??null,
  values:report001.bindings.map(binding=>{
   if(binding.future)return {...binding,value:null,reason:'P6 gesperrt / Quelle nicht geliefert'};
   const definition=lwKpis.find(k=>k.id===binding.kpi);
   if(definition){const source=report.lw?.sources[definition.source];return {...binding,...(report.lw?evaluateKpi(report.lw,definition,q,releaseId):{value:null,reason:'Quelle fehlt'}),sourceAsOf:source?.observed.at(-1)??null,mappingVersion:source?.mappingRevision??null,calculation:report.lw?.calculation??null,coverage:source?.completeness??null};}
   const kind=binding.source as 'KA_001'|'KA_003'|'KA_006',source=report.cube?.sources[kind],day=q.asOf??source?.observed.at(-1);
   const query=kind==='KA_001'?{filters:q.filters,from:q.from??day?.slice(0,4)+'-01-01',to:q.to??day}:{filters:q.filters,from:day,to:day};
   return {...binding,value:source?queryCube(source,query).count:null,reason:source?null:'Quelle fehlt',sourceAsOf:source?.observed.at(-1)??null,calculation:report.cube?.profile??null,coverage:source?.coverage?.completeness??null};
  })};
}
