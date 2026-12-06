import type { LwKind } from './headers';
import { query, group, movements, population, registerPeriods, unsupportedDimensions, type Query } from './query';
import { type LwCube } from './model';
export const lwBoards=[
  {id:'wechsel',label:'Lieferantenwechsel – Übersicht',source:null},
  {id:'lw-002',label:'Versorgerwechsel – Klärfälle',source:'LW_002'},
  {id:'lw-003',label:'Versorgerwechsel – Prozessaufkommen',source:'LW_003'},
  {id:'lw-005',label:'Neukundengewinnung',source:'LW_005'},
  {id:'lw-006',label:'Kündigungen CRM',source:'LW_006'},
  {id:'lw-007',label:'Eingehende Kündigungen',source:'LW_007'},
] as const;
export const overviewBindings:Record<LwKind,string[]>={
 LW_002:['LW2-K01','LW2-K02','LW2-K03','LW2-K04','LW2-K05','LW2-K06'],
 LW_003:['LW3-K01','LW3-K03','LW3-K12'],
 LW_005:['LW5-K01','LW5-K04','LW5-K05','LW5-K06','LW5-K08','LW5-K10','LW5-K11'],
 LW_006:['LW6-K01','LW6-K03','LW6-K04','LW6-K05','LW6-K06'],
 LW_007:['LW7-K01','LW7-K02','LW7-K03','LW7-K06','LW7-K07','LW7-K08','LW7-K10'],
};
export const drilldownFilters=(method:string):Record<string,string[]>=>method==='operational'?{workGroup:['Operativ']}:method==='technical'?{workGroup:['Technisch']}:method==='confirmed'?{outcome:['bestätigt']}:method==='rejected'?{outcome:['abgelehnt']}:method==='open'?{outcome:['offen']}:method==='unclear'?{outcome:['ungeklärt']}:{};
export type KpiDefinition={id:string;label:string;source:LwKind;object:'Vorgang'|'Auftrag';unit:string;method:string;timeRole:string;dependency:string|null;details?:string[];revision:1;direction:'neutral'|'backlog';definition:string};
const catalogs:Record<LwKind,[string,string,string?][]>={
 LW_002:[['Gesamtbestand','count'],['Operativer Bestand','operational'],['Technischer Bestand','technical'],['Zugänge','incoming'],['Abgänge – kein Erledigungsbeweis','outgoing'],['Nettobewegung','net'],['Verblieben','retained'],['Wiederkehrer','reentry'],['Durchschnittliches Vorgangsalter','mean'],['Median / Maximum des Vorgangsalters','median'],['Altbestand über 90 Tage','older'],['Beobachtete Statuswechsel','status'],['Prozess- und Gruppenwechsel','process'],['Datenclearing aktiv / passiv','group:process']],
 LW_003:[['Vorgänge im aktuellen Register','count'],['Aufkommen Tag / Woche / Monat','group:day'],['Vergleich abgeschlossener Perioden','period'],['Sparten','group:sector'],['Prozessstatus','group:status'],['Prozessgruppen','group:processGroup'],['Fachliche Ergebnisse','group:outcome','DATA-06'],['Prüfident / Kommunikation / Prozessschritt','group:format'],['Kategorie / Transaktionsgrund','group:category'],['Antwortstatus','group:reply'],['Marktpartner / Rollen / Richtung','group:sender'],['Beobachtete Statusänderungen','status'],['Spitzen / Wochentage','group:weekday'],['Rechnerischer Bearbeitungsbedarf','unavailable','DATA-08']],
 LW_005:[['Eindeutige Aufträge','count'],['Mit Anmeldeprozess','withRegistration'],['Ohne Anmeldeprozessnachweis','withoutRegistration'],['Bestätigte Anmeldungen','confirmed','DATA-02 / DATA-06'],['Abgelehnte Anmeldungen','rejected','DATA-06'],['Offene Anmeldungen','open','DATA-06'],['Technische Ergebnisse','technicalOutcome','DATA-06'],['Ungeklärte Ergebnisse','unclear'],['Bestätigungsquote mit explizitem Nenner','confirmationRatio','DATA-02 / DATA-06'],['Gemeldeter Lieferbeginn erreicht','beginReached'],['Gemeldeter Lieferbeginn zukünftig','beginFuture'],['Lieferbeginnplanung Woche / Monat','group:reportedBeginMonth'],['Tarif / Produkt / Produktfamilie','group:tariff'],['Bisheriger Lieferant / Netzbetreiber','group:oldSupplier'],['Auftragskohorten / Auftragseingang','group:month'],['Umzugsart / Transaktionsgrund','group:move'],['Kündigungs- und Anmeldeantworten','answers'],['Regionale Verteilung','unavailable','DATA-02 / DATA-07']],
 LW_006:[['CRM-Kündigungsaufträge E02','count'],['Kündigungsprozesse','processes'],['Bestätigte Ergebnisse','confirmed','DATA-06'],['Abgelehnte Ergebnisse','rejected','DATA-06'],['Offene Ergebnisse','open','DATA-06'],['Technische / ungeklärte Ergebnisse','technicalUnclear'],['Ergebnisquoten mit Nenner','confirmationRatio','DATA-06'],['Gesellschaft / Sparte','group:sector'],['Netzbetreiber nach Rollenregel','unavailable','DATA-06'],['Transaktions- / Antwortgründe','group:reason'],['Aufkommen Woche / Monat','group:week'],['Beobachtete Statusänderungen','status'],['Regionale Verteilung','unavailable','DATA-03 / DATA-07'],['Gemeldetes Lieferende','unavailable','DATA-03']],
 LW_007:[['Eindeutige Eingänge','count'],['Echte Kündigungen','cancellations'],['Abmeldungsanfragen','requests','FACHREGEL Eingangstyp'],['Informationen','information','FACHREGEL Eingangstyp'],['Stornos / weitere Eingänge','otherInputs','FACHREGEL Eingangstyp'],['Bestätigte Ergebnisse','confirmed','DATA-06'],['Abgelehnte Ergebnisse','rejected','DATA-06'],['Antwortpflichtig ohne Nachweis','replyMissing','FACHREGEL Antwortpflicht'],['Anfrageergebnisse','unavailable','DATA-04 / DATA-06'],['Ungeklärte / technische Ergebnisse','unclear'],['Kündigungen nach neuem Lieferanten','unavailable','DATA-04 / DATA-06'],['Anfragen nach Netzbetreiber','unavailable','DATA-04 / DATA-06'],['Gesellschaft / Sparte / Kategorie / Grund','group:sector'],['Prüfident / Antwortcodes','group:format'],['Aufkommen Woche / Monat','group:week'],['Beobachtete Statusentwicklung','status'],['Regionale Verteilung','unavailable','DATA-04 / DATA-07'],['Bestätigtes Lieferende','endEligible','FACHREGEL Marktzustimmung']],
};
export const lwKpis:KpiDefinition[]=Object.entries(catalogs).flatMap(([kind,items])=>items.map(([label,method,dependency],i)=>({
 id:'LW'+Number(kind.slice(3))+'-K'+String(i+1).padStart(2,'0'),label,source:kind as LwKind,object:kind==='LW_005'||kind==='LW_006'?'Auftrag':'Vorgang',unit:['mean','median'].includes(method)?'Tage':method==='confirmationRatio'?'Prozent':'Anzahl',method,timeRole:kind==='LW_002'?'Beobachteter Stichtag':kind==='LW_003'?'TAG – Vorgangsentstehung':'DATUM – Auftrag / Eingang',dependency:dependency??null,revision:1,details:method==='confirmationRatio'?['confirmationDecided','decided','unclear','open']:kind==='LW_002'?i===9?['max']:i===10?['olderShare']:i===5?['percent']:i===12?['group']:[]:[],direction:kind==='LW_002'&&['count','operational','older','incoming','net'].includes(method)?'backlog':'neutral',
 definition:method.startsWith('group:')?'Eindeutige Hauptobjekte je tatsächlich passender Kategorie; Mehrfachzuordnungen sind überlappend und dürfen nicht addiert werden.':method==='answers'?'Eindeutige typisierte Antworten je Hauptobjekt; keine Vervielfachung der Auftragsmenge.':kind==='LW_002'?'Eindeutige Vorgänge am tatsächlich beobachteten Stichtag. Alter ab TAG, Abgänge sind kein Erledigungsbeweis.':'Eindeutige Hauptobjekte aus dem bis zum Quellstand bekannten Register; fehlende IDs einer Folgelieferung löschen nichts.',
})));
export const lwWidgets=lwKpis.map(k=>({id:k.id.replace('-K','-W'),kpi:k.id,board:lwBoards.find(b=>b.source===k.source)!.id,type:k.method.startsWith('group:')?'distribution':k.method==='period'?'period':'metric',minWidth:k.method.startsWith('group:')?360:200,span:k.method.startsWith('group:')?6:3,revision:1}));
export function kpiValue(cube:LwCube,definition:KpiDefinition,q:Query){
 const source=cube.sources[definition.source];if(unsupportedDimensions(definition.source,q).length)return {value:null,reason:'Die Quelle unterstützt einen ausgewählten Fachfilter nicht.'};if(!source)return {value:null,reason:'Quelle fehlt'};
 const classified=population(source,definition.source,q).some(x=>x.state.dims.outcome?.some(v=>v!=='ungeklärt'));
 const structural=population(source,definition.source,q).some(x=>x.state.facts);const domainReady=definition.method==='requests'||definition.method==='information'||definition.method==='otherInputs'?population(source,definition.source,q).some(x=>x.state.facts?.inputType&&x.state.facts.inputType!=='Kündigung'):definition.method==='replyMissing'?population(source,definition.source,q).some(x=>x.state.facts?.replyDuty!==null&&x.state.facts?.replyDuty!==undefined):definition.method==='endEligible'?classified:false;
 if(definition.dependency&&!domainReady&&!(structural&&definition.source==='LW_005'&&definition.method==='confirmed')&&!(classified&&['confirmed','rejected','open','technicalOutcome','confirmationRatio','group:outcome'].includes(definition.method)))return {value:null,reason:definition.dependency.includes('DATA-07')?'Geomapping ausdrücklich nächste Entwicklungsstufe':definition.dependency==='DATA-03'?'Lieferende für LW_006 nicht beauftragt':definition.dependency+' – fachliche Zuordnung nicht bestätigt; Exportstruktur liegt vor'};
 const values=query(source,definition.source,q),movement=movements(source,definition.source,q);
 if(definition.method.startsWith('group:'))return {value:values.count,reason:'Hauptobjekte je Gruppe; überlappende Gruppen nicht addieren.'};
 if(definition.method==='period')return {value:registerPeriods(source,definition.source,q,'week')?.net??null,reason:null};
 if(definition.method==='confirmationRatio')return {value:values.confirmationAll,reason:'Nenner: alle gefilterten Aufträge. Offene und ungeklärte Aufträge enthalten.'};
 if(definition.method in values)return {value:values[definition.method],reason:null};
 if(movement&&definition.method in movement)return {value:(movement as unknown as Record<string,number|null>)[definition.method],reason:null};
 return {value:null,reason:'Für diese Kennzahl ist eine passende Vergleichsgrundlage erforderlich.'};
}
export const report001={id:'REPORT-001',revision:1,label:'EWD – Fachübergreifender Statusvergleich',calculation:'existing-kpi-only',
 sections:['Management Summary','KPI-Veränderungen','Fachbereichsentwicklung','Rückstands- und Arbeitsmengen','Auffälligkeiten','Qualität und fehlende Quellen','Handlungsbedarf','Quellstände und Definitionen'],
 bindings:[{kpi:'KA-W001',source:'KA_001',future:false},{kpi:'KA-W040',source:'KA_006',future:false},{kpi:'KA-W020',source:'KA_003',future:false},...['LW2-K01','LW3-K01','LW5-K01','LW5-K04','LW6-K01','LW7-K02'].map(kpi=>({kpi,source:lwKpis.find(k=>k.id===kpi)!.source,future:false})),{kpi:'EWD-CONTACT',source:'EWD_001',future:true}],
 requiredContext:['asOf','filters','comparison','releaseId','calculationVersion','mappingVersion','coverage'],heterogeneousTotals:false};

export function evaluateKpi(cube:LwCube,definition:KpiDefinition,q:Query,releaseId:string){
 const source=cube.sources[definition.source],asOf=q.asOf??source?.observed.at(-1),result=kpiValue(cube,definition,q),values=source&&!unsupportedDimensions(definition.source,q).length?query(source,definition.source,q):null;
 const before=q.before&&source?.observed.includes(q.before)?kpiValue(cube,definition,{...q,asOf:q.before,before:undefined}).value:null;
 const delta=result.value===null||before===null?null:result.value-before;
 return {id:definition.id,label:definition.label,object:definition.object,unit:definition.unit,definition:definition.definition,source:definition.source,timeRole:definition.timeRole,
  sourceAsOf:asOf??null,period:{from:q.from??null,to:q.to??null},comparisonAsOf:q.before??null,value:result.value,denominator:definition.method==='confirmationRatio'?values?.count??null:null,before,delta,relativeDelta:delta===null||!before?null:delta/before*100,
  coverage:source?.completeness??null,quality:values?{conflicts:values.conflicts,unassigned:values.unassigned,unclassified:values.unclear}:null,filters:q.filters??{},direction:definition.direction,mappingVersion:source?.mappingRevision??null,calculationVersion:cube.calculation,releaseId,scenario:'ACTUAL',reason:result.reason,
  groups:source&&definition.method.startsWith('group:')&&result.value!==null?group(source,definition.source,q,definition.method.slice(6)):null};
}
