import { fail, hasKeys, isRecord } from '../contracts';
import { calendarDate } from '../export-contract';
import { safeLabel } from './model';
export const geoSources=[
 {id:'GEONAMES-DE',name:'GeoNames Deutschland',license:'CC BY 4.0 – Stand und Attribution lokal prüfen',type:'Punkte'},
 {id:'BKG-VG250',name:'BKG VG250',license:'Lizenz des konkreten Datenstands lokal prüfen',type:'Verwaltungsgrenzen'},
 {id:'EUROSTAT-GISCO',name:'Eurostat GISCO',license:'Nutzungsbedingungen des konkreten Datenstands lokal prüfen',type:'PLZ-Punkte / Metadaten'},
 {id:'OSM',name:'OpenStreetMap',license:'ODbL – Attribution und Weitergabepflichten prüfen',type:'Referenzdaten'},
] as const;
export type GeoPoint={postcode:string;place:string;municipality:string;district:string;state:string;longitude:number;latitude:number};
export type GeoReference={schema:'ewd-geo-reference-1';source:string;version:string;date:string;license:string;attribution:string;approved:boolean;points:GeoPoint[]};
export function checkedGeo(value:unknown):GeoReference{
 if(!isRecord(value)||!hasKeys(value,['schema','source','version','date','license','attribution','approved','points'])||value.schema!=='ewd-geo-reference-1'||
   !geoSources.some(s=>s.id===value.source)||!safeLabel(value.version)||!calendarDate(String(value.date))||!safeLabel(value.license)||!safeLabel(value.attribution)||typeof value.approved!=='boolean'||!Array.isArray(value.points)||value.points.length>200000)fail('Georeferenz: Quelle, Version, Lizenz, Attribution und Punkte prüfen.');
 for(const p of value.points)if(!isRecord(p)||!hasKeys(p,['postcode','place','municipality','district','state','longitude','latitude'])||!/^\d{5}$/.test(String(p.postcode))||['place','municipality','district','state'].some(k=>!safeLabel(p[k]))||typeof p.longitude!=='number'||typeof p.latitude!=='number'||!Number.isFinite(p.longitude)||!Number.isFinite(p.latitude)||Math.abs(p.longitude)>180||Math.abs(p.latitude)>90)fail('Ungültiger Referenzpunkt; PLZ muss fünfstelliger Text sein.');
 return value as GeoReference;
}
export function locate(reference:GeoReference,postcode:string,place:string){
 if(!reference.approved)return {state:'NOT_APPROVED',point:null} as const;
 const match=reference.points.filter(p=>p.postcode===postcode&&p.place.normalize('NFKC').toLocaleLowerCase('de')===place.trim().normalize('NFKC').toLocaleLowerCase('de'));
 const unique=[...new Map(match.map(p=>[JSON.stringify(p),p])).values()];return unique.length===1?{state:'MATCHED',point:unique[0]} as const:{state:unique.length?'AMBIGUOUS':'MISSING',point:null} as const;
}
export function pointMap(points:{longitude:number;latitude:number;count:number;label:string}[],attribution:string){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 800 500');svg.setAttribute('role','img');svg.setAttribute('aria-label','Offline-Punktkarte. '+attribution);svg.style.width='100%';
 for(const p of points){const point=document.createElementNS(ns,'circle');point.setAttribute('cx',String(40+(p.longitude+180)/360*720));point.setAttribute('cy',String(40+(90-p.latitude)/180*400));point.setAttribute('r',String(Math.min(24,3+Math.sqrt(p.count))));point.setAttribute('fill','#548826');const title=document.createElementNS(ns,'title');title.textContent=p.label+' · '+p.count.toLocaleString('de-DE');point.append(title);svg.append(point);}return svg;
}
