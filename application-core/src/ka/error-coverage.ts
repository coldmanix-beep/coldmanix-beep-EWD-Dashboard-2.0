import { classifyErrors, errorCatalogVersion } from './error-catalog';
import { classifyErrors as priorClassifier } from './error-catalog-v1';
import { cell, rowKey, type Partition } from './schema';
export function errorCoverageSession() {
 const objects=new Map<string,{day:string;state:string;empty:boolean;multiple:boolean}>(),observations:Record<string,number>={},messages:Record<string,number>={},codes:Record<string,number>={},previous:Record<string,number>={};
 return {add(part:Partition){if(part.kind!=='KA_003'&&part.kind!=='KA_006')return;for(const row of part.rows){const raw=cell(part.kind,row,part.kind==='KA_003'?'Fehlergrund':'FEHLERGRUND')??'',result=classifyErrors(part.kind,raw),old=priorClassifier(part.kind,raw),key=part.kind+'|'+rowKey(part.kind,row);
 const object={day:part.execution,state:result.state,empty:result.state==='empty',multiple:result.codes.length>1};if(!objects.has(key)||objects.get(key)!.day<=part.execution)objects.set(key,object);
 observations[part.kind+' · '+result.state]=(observations[part.kind+' · '+result.state]??0)+1;previous[part.kind+' · '+old.state]=(previous[part.kind+' · '+old.state]??0)+1;
 for(const message of result.messages)messages[message.state]=(messages[message.state]??0)+1;
 for(const code of result.codes)codes[code]=(codes[code]??0)+1;
 }},finish(){const unique:Record<string,number>={};for(const [id,obj]of objects){const key=id.slice(0,6)+' · '+obj.state;unique[key]=(unique[key]??0)+1;if(obj.multiple)unique[id.slice(0,6)+' · Mehrfachfehler']=(unique[id.slice(0,6)+' · Mehrfachfehler']??0)+1;}
 const known=Object.values(messages).reduce((a,b)=>a+b,0);return {version:1,catalog:errorCatalogVersion,reference:'RC3.6.2: versionierte Erkennungsregeln nicht verfügbar; vollständige historische Wiederherstellung nicht nachgewiesen. Lokaler fachlicher Referenzabgleich erforderlich.',objectObservations:observations,uniqueObjectsLatest:unique,totalUnique:objects.size,messages,messageCount:known,fullyRecognizedMessages:messages.known??0,codes,previousCatalogFields:previous,note:'Nenner Meldungen und eindeutige Objekte getrennt. Detailzeilen eines belegten Artikelblocks sind keine eigenen Fehlermeldungen. Historische Objektbeobachtungen werden nicht als zusätzliche eindeutige Fälle gezählt. Keine Rohtexte oder IDs enthalten; betriebliche Zahlen trotzdem ausschließlich geschützt lokal halten.'};}}
}
