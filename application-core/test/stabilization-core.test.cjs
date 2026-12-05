'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {completedPeriod,invoicePeriods,latencyClasses,dimensionComparison,deltaColor}=require('../dist/ka/test/operational.cjs');
const {axisScale}=require('../dist/ka/test/axis-format.cjs');const {classifyErrors,errorCatalog}=require('../dist/ka/test/error-catalog.cjs');
const {errorCoverageSession}=require('../dist/ka/test/error-coverage.cjs');
const {cubeSession,queryCube}=require('../dist/ka/test/cube.cjs');const {parseCSV}=require('../dist/ka/test/schema.cjs');
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');
const inv=(id,order,contract,detail)=>{const d=detail.RECHNUNGSDATUM??'03.01.2028';return values.invoice(id,order,contract,d,{RECHNUNGSSTATUS:'Gebucht',...detail,ANGELEGTAM:(detail.ANGELEGTAM??d)+' 09:00:00'});};
const unposted=(id,order,contract,detail)=>inv(id,order,contract,{RECHNUNGSSTATUS:detail.STATUS??'Buchungsdaten fehlerhaft',LIEFERANT:detail.GESELLSCHAFT??'SYN-Firma',EXPORT_TYP:'SNAPSHOT',...detail});
const parse=async(kind,day,rows)=> (await parseCSV(name(kind,day),new TextEncoder().encode(csv(kind,rows)).buffer)).partition;
const cube=parts=>{const s=cubeSession();s.add(parts);return s.finish();};
test('Abgeschlossene Perioden am Sonntag, Monatsende und ISO-Jahreswechsel, ohne Rechnerdatum',()=>{
 assert.equal(completedPeriod('2028-01-03','week'),'2027-12-27');assert.equal(completedPeriod('2028-01-02','week'),'2027-12-27');assert.equal(completedPeriod('2028-01-01','week'),'2027-12-20');
 assert.equal(completedPeriod('2028-01-31','month'),'2028-01-01');assert.equal(completedPeriod('2028-02-01','month'),'2028-01-01');assert.equal(completedPeriod('2028-01-01','month'),'2027-12-01');
});
test('Aktuell bekanntes BASE-Register und DELTA-Korrektur vergleichen Rechnungsdatum, gleiche Filter und exakte Verträge',async()=>{
 const p=await parse('KA_001','2028-01-10',[
 inv('R1','A1','V1',{RECHNUNGSDATUM:'21.12.2027',ANGELEGTAM:'20.12.2027',BIS:'20.12.2027',GESAMTRECHNUNG:'100,00',EXPORT_TYP:'BASE'}),
 inv('R2','A2','V1',{RECHNUNGSDATUM:'28.12.2027',ANGELEGTAM:'27.12.2027',BIS:'20.12.2027',GESAMTRECHNUNG:'200,00',EXPORT_TYP:'BASE'}),
 inv('R3','A3','V2',{RECHNUNGSDATUM:'04.01.2028',ANGELEGTAM:'03.01.2028',BIS:'02.01.2028',GESAMTRECHNUNG:'300,00',EXPORT_TYP:'BASE'})]);
 const delta=await parse('KA_001','2028-01-11',[inv('R2','A2','V1',{RECHNUNGSDATUM:'28.12.2027',ANGELEGTAM:'27.12.2027',BIS:'20.12.2027',GESAMTRECHNUNG:'250,00',EXPORT_TYP:'DELTA'})]);const s=cube([p,delta]).sources.KA_001,r=invoicePeriods(s,{},'week');assert.equal(r.from,'2028-01-03');assert.equal(r.to,'2028-01-09');assert.equal(r.beforeFrom,'2027-12-27');assert.equal(r.previous.count,1);assert.equal(r.current.count,1);assert.equal(r.current.volume,30000);assert.equal(r.previous.volume,25000);assert.equal(r.current.contracts,1);assert.equal(r.changes.find(x=>x.field==='volume').net,5000);
 assert.equal(invoicePeriods(s,{},'week','2028-01-10'),null);const partial=invoicePeriods(s,{},'week','2028-01-10','',true);assert.equal(partial.partial,true);assert.equal(partial.beforeTo,'2028-01-04');assert.match(r.coverage,/nicht bestätigt/);
});
test('Latenzklassen 0/30/31/60/61/90/91 disjunkt; fehlende/negative nie als Klasse oder Null-Latenz',async()=>{
 const end='2028-04-10',toDE=d=>d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4);
 const rows=[0,30,31,60,61,90,91].map((lag,i)=>inv('R'+i,'A'+i,'V'+i,{RECHNUNGSDATUM:toDE(end),ANGELEGTAM:toDE(end),BIS:toDE(new Date(Date.parse(end)-lag*864e5).toISOString().slice(0,10)),EXPORT_TYP:'BASE'}));
 rows.push(inv('MISS','AM','VM',{RECHNUNGSDATUM:toDE(end),ANGELEGTAM:toDE(end),BIS:'',EXPORT_TYP:'BASE'}),inv('NEG','AN','VN',{RECHNUNGSDATUM:toDE(end),ANGELEGTAM:toDE(end),BIS:'11.04.2028',EXPORT_TYP:'BASE'}));
 const s=cube([await parse('KA_001',end,rows)]).sources.KA_001,r=latencyClasses(s,{});assert.deepEqual(r.map(x=>x.count),[2,2,2,1]);assert.equal(r.reduce((n,x)=>n+x.count,0),7);assert.equal(queryCube(s,{}).validLag,7);assert.ok(Math.abs(r.reduce((n,x)=>n+x.share,0)-100)<1e-8);
});
test('Vergleich erhält vorperiod-only Kategorien, exakten Saldo, Prognose neutral, fehlenden Stand nicht Null',async()=>{
 const a=await parse('KA_006','2028-01-03',[unposted('R1','A1','V1',{STATUS:'Fehlerhaft',GESELLSCHAFT:'Alt'}),unposted('R2','A2','V2',{STATUS:'Prognose',GESELLSCHAFT:'Beide'})]);
 const b=await parse('KA_006','2028-01-10',[unposted('R1','A1','V1',{STATUS:'Prognose',GESELLSCHAFT:'Neu'}),unposted('R2','A2','V2',{STATUS:'Prognose',GESELLSCHAFT:'Beide'})]);
 const s=cube([a,b]).sources.KA_006,r=dimensionComparison(s,{},'company','2028-01-03','2028-01-10');assert.equal(r.find(x=>x.label==='Alt').net,-1);assert.equal(r.find(x=>x.label==='Neu').net,1);assert.equal(r.find(x=>x.label==='Neu').forecastNet,1);assert.equal(r.find(x=>x.label==='Neu').operationalNet,0);assert.ok(dimensionComparison(s,{},'company',undefined,'2028-01-10').every(x=>x.before===null));assert.equal(deltaColor(12,'Prognoserechnung'),'#80756f');assert.equal(deltaColor(0),'#80756f');assert.equal(deltaColor(1),'#bb3526');
});
test('Fehlerregeln: bestätigte Präfixe, Wortfolge, Artikelblöcke, teilweise unbekannt und negative Kontrolle',()=>{
 assert.equal(classifyErrors('KA_003','TK: Wandlerfaktor fehlt').state,'known');assert.equal(classifyErrors('KA_003','TK - Wandlerfaktor fehlt').state,'known');assert.equal(classifyErrors('KA_006','KWKG/Offshore/StromNEV').state,'known');assert.equal(classifyErrors('KA_006','Artikel Netznutzung AP/GP').state,'known');assert.equal(classifyErrors('KA_006','TK: Rechnungsteile passen nicht zu MSB-Artikeln: synthetischer Hinweis').state,'known');
 const multi=classifyErrors('KA_006','Stromsteuer fehlt # Wirkarbeit fehlt # Stromsteuer fehlt');assert.equal(multi.codes.length,2);assert.equal(multi.state,'known');
 const partial=classifyErrors('KA_006','Stromsteuer fehlt # Bisher unbekannte Meldung');assert.equal(partial.state,'partial');assert.equal(partial.messages.length,2);assert.equal(classifyErrors('KA_006','Stromsteuer fehlt. Unbekannte andere Meldung').state,'partial');
 assert.equal(classifyErrors('KA_003','Beliebiger Hinweis auf fehlende Messwerte').state,'unknown');assert.equal(classifyErrors('KA_006','Andere Meldung enthält Wirkarbeit fehlt').state,'unknown');assert.equal(classifyErrors('KA_006','').state,'empty');
 assert.equal(classifyErrors('KA_006','MSB-Artikel passen nicht zu Rechnungsteilen # Artikelnummer 123456789 # Menge: 4').state,'known');
 for(const rule of errorCatalog)for(const alias of rule.aliases)assert.equal(classifyErrors(rule.kind,alias).state,'known',alias);
});
test('Lokale Abdeckung unterscheidet Meldungen und eindeutige Objekte über Historie, keine privaten ID/Originale im Summenbericht',async()=>{
 const session=errorCoverageSession();session.add(await parse('KA_006','2028-01-03',[unposted('PRIVATE-1','A1','V1',{FEHLERGRUND:'Stromsteuer fehlt # Unbekannte synthetische Meldung'})]));session.add(await parse('KA_006','2028-01-10',[unposted('PRIVATE-1','A1','V1',{FEHLERGRUND:'Stromsteuer fehlt # Wirkarbeit fehlt'})]));const r=session.finish();assert.equal(r.totalUnique,1);assert.equal(r.objectObservations['KA_006 · partial'],1);assert.equal(r.uniqueObjectsLatest['KA_006 · known'],1);assert.equal(r.messageCount,4);assert.equal(r.fullyRecognizedMessages,3);assert.ok(!JSON.stringify(r).includes('PRIVATE-1'));assert.match(r.reference,/nicht verfügbar/);
});
test('Geldachsen skalieren Cent getrennt vom exakten Wert, negative Milliarden und kleine Werte bleiben unterscheidbar',()=>{
 const small=axisScale([0,100,200],'EUR');assert.equal(small.name,'€');assert.notEqual(small.formatter(100),small.formatter(200));const big=axisScale([-345678901234,100000000000],'EUR');assert.equal(big.name,'Mrd. €');assert.equal(big.divisor,100000000000);assert.match(big.formatter(-300000000000),/-3/);assert.equal(axisScale([1e6],'Anzahl').name,'Mio. Anzahl');
});

test('Abbruch/Fehler in Speicherung, Register, Kontrolllesen und Freigabe: Wiederanlauf erhält genau einen gültigen Stand',async()=>{
 const {KaLedger}=require('../dist/ka/test/ledger.cjs'),{publish,releases,makeDraft}=require('../dist/ka/test/publication.cjs'),{runWeek,defaultWeekPolicy}=require('../dist/ka/test/weekly.cjs');
 const {analysisSession}=require('../dist/ka/test/analysis.cjs'),{kpiSession}=require('../dist/ka/test/kpi.cjs');
 const file=new File([csv('KA_003',[values.order('RESTART-A','RESTART-V',{Fehlergrund:'Messwerte fehlen'})])],name('KA_003','2028-01-03'));
 for(const boundary of ['partition-create','partition-read','index-create','index-read','release-data','release-marker']){
  const data=new Map(),output=new Map();let armed=true;
  const memory=map=>({names:async()=>[...map.keys()],read:async n=>{if(!map.has(n))throw Error('missing');return map.get(n);},create:async(n,t)=>{assert.ok(!map.has(n));map.set(n,t);}}),base=memory(data),results=memory(output);
  const workspace={...base,read:async n=>{const value=await base.read(n);if(armed&&((boundary==='partition-read'&&n.startsWith('ka-part-'))||(boundary==='index-read'&&n.startsWith('ka-index-')))){armed=false;throw new DOMException('Kontrolllesen unterbrochen','NotReadableError');}return value;},create:async(n,t)=>{await base.create(n,t);if(armed&&((boundary==='partition-create'&&n.startsWith('ka-part-'))||(boundary==='index-create'&&n.startsWith('ka-index-')))){armed=false;throw new DOMException('Schreiben/Close unterbrochen','NotReadableError');}}};
  const write=results.create;results.create=async(n,t)=>{await write(n,t);if(armed&&((boundary==='release-data'&&n.startsWith('ka-view-')&&!n.endsWith('.ok.json'))||(boundary==='release-marker'&&n.endsWith('.ok.json')))){armed=false;throw new DOMException('Veröffentlichung unterbrochen','NotReadableError');}};
  const execute=async()=>{const ledger=await new KaLedger(workspace).open();return runWeek({ledger,workspace,results,scope:null,policy:defaultWeekPolicy,files:[{file,reread:async()=>file}],layout:'compact',design:{revision:0,boards:{}},staffPlans:[],signal:new AbortController().signal,parse:async f=>{const parsed=await parseCSV(f.name,await f.arrayBuffer());return{parsed,payload:await require('../dist/ka/test/ledger.cjs').encodePartition(parsed.partition)};},analyze:async()=>{const a=analysisSession('2028-01',''),k=kpiSession();for(const e of ledger.active()){const part=await ledger.load(e);a.add([part]);k.add([part]);}return{audit:a.finish(),kpi:k.finish()};},assertConfiguration:async()=>{},progress:()=>{}});};
  const first=await execute();assert.equal(armed,false,boundary+' exercised');const after=new KaLedger(workspace);await after.open();assert.ok(after.entries.length<=1);const retry=await execute();assert.notEqual(retry.status,'BLOCK',boundary+' '+retry.notes.join(' '));assert.equal((await new KaLedger(workspace).open()).entries.length,1);const scan=await releases(results);assert.ok(scan.versions.length>=1);assert.equal(scan.conflict,false);assert.equal(scan.versions[0].rows.at(-1).totals.KA_003,1);
 }
});
