'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const out=name=>require('../dist/ka/test/'+name+'.cjs');
const {parseCSV}=out('schema'),{cubeSession,queryCube,groupCube,availableCube,movementCube,checkedCube,safeLabel}=out('cube');
const {classifyErrors,errorCatalog,emptyError,unknownError,blockedError}=out('error-catalog'),{categoryCompare,invoiceColor}=out('categories');
const {comparisonDay,outputComparison,planComparison,percentChange}=out('comparisons');
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');
const part=async(kind,day,rows)=>(await parseCSV(name(kind,day),new TextEncoder().encode(csv(kind,rows)).buffer)).partition;
const make=async inputs=>{const session=cubeSession();for(const p of await Promise.all(inputs))session.add([p]);return session.finish();};
const inv=(id,date,extra={})=>values.invoice(id,'SYN-A'+id,'SYN-V',date,{EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',VERTRAGSART:'Belief_S',RECHNUNGSART:'JVA',BIS:'01.01.2028',JAHR:'2028',KALENDERWOCHE:'01',GESAMTRECHNUNG:'100,00',RESTBETRAG:'-40,00',...extra});
const {KaLedger,encodePartition}=out('ledger'),{runWeek,defaultWeekPolicy}=out('weekly'),{kpiSession}=out('kpi'),{calculate}=out('analysis'),{publish,releases}=out('publication');
const memory = (options = {}) => {
  const files = new Map();
  return { files, async names() { return [...files.keys()]; },
    async read(name) { if (!files.has(name)) throw new Error('Datei fehlt'); return files.get(name); },
    async create(name, text) {
      if (files.has(name)) throw new Error('Datei vorhanden');
      if (options.beforeWrite) await options.beforeWrite(name, text, files);
      files.set(name, text);
    } };
};
const source = entries => entries.map(([name, text]) => ({
  file: new File([text], name, { lastModified: 1 }),
  async reread() { return new File([text], name, { lastModified: 1 }); },
}));
async function setup(options = {}) {
  const workspace = memory(), results = memory(options), ledger = await new KaLedger(workspace).open();
  const controller = new AbortController();
  const api = { workspace, results, ledger, scope: null, policy: defaultWeekPolicy, layout: 'wide', design: { revision: 0, boards: {} }, staffPlans: [],
    signal: controller.signal, progress() {}, async assertConfiguration() {},
    async parse(file, progress) {
      const parsed = await parseCSV(file.name, await file.arrayBuffer(), progress);
      return { parsed, payload: await encodePartition(parsed.partition) };
    },
    async analyze(cutoff) {
      const parts = [];
      for (const entry of ledger.active()) parts.push(await ledger.load(entry));
      const session = kpiSession({}, { asOf: cutoff });
      const byDay = new Map();
      for (const part of parts) {
        const row = byDay.get(part.execution) ?? [];
        row.push(part);
        byDay.set(part.execution, row);
      }
      for (const group of byDay.values()) session.add(group);
      return { audit: calculate(parts, cutoff.slice(0, 7)), kpi: session.finish() };
    },
  };
  return { ...api, controller, run: (entries, props = {}) => runWeek({ ...api, files: source(entries), ...props }) };
}


test('Fehlerkatalog: alle bestätigten Familien, sichere Normalisierung und kein unbestätigter FirstSale-Code',()=>{
 for(const rule of errorCatalog)for(const alias of rule.aliases){const result=classifyErrors(rule.kind,rule.mode==='heading'?alias+': synthetische Details 42\r\nZP SYN-123':alias);assert.ok(result.codes.includes(rule.code),alias);assert.ok(result.labels.includes(rule.label));assert.match(rule.code,/^EWD-KA_/);}
 assert.equal(classifyErrors('KA_003','Eigener Tarif <> Zähler').labels[0],'Eigener Tarif ≠ Zähler');assert.equal(safeLabel('Eigener Tarif <> Zähler'),false);
 assert.equal(classifyErrors('KA_003','SYN unbekannt').state,'unknown');assert.deepEqual(classifyErrors('KA_006','  ').labels,[emptyError]);
 assert.equal(classifyErrors('KA_006','MSB-Artikel: SYN Liste # Messstellenbetrieb # Position 4').state,'partial');
 assert.equal(classifyErrors('KA_006','Unbekannte Familie # Artikelnummer 4711 # Mengen 4 Stromsteuer fehlt').state,'unknown');
});
test('Mehrfachfehler: Dubletten im Block, dynamische Details und eindeutige Vereinigungsmenge statt additive Gruppen',async()=>{
 const a=inv('SYN-R1','03.01.2028',{EXPORT_TYP:'SNAPSHOT',FEHLERGRUND:'Stromsteuer fehlt: SYN Detail 14 # keine Wirkarbeit: SYN Detail 99 # Stromsteuer fehlt: 42'});
 const b=inv('SYN-R2','03.01.2028',{EXPORT_TYP:'SNAPSHOT',FEHLERGRUND:'Stromsteuer fehlt: SYN Detail 21'}),c=inv('SYN-R3','03.01.2028',{EXPORT_TYP:'SNAPSHOT',FEHLERGRUND:'keine Wirkarbeit: SYN Detail 22'});
 const cube=await make([part('KA_006','2028-01-03',[a,b,c])]),source=cube.sources.KA_006;
 const q={from:'2028-01-03',to:'2028-01-03',filters:{error:['Stromsteuer fehlt','Wirkarbeit fehlt'],sector:['Strom']}};
 assert.equal(queryCube(source,q).count,3);assert.equal(queryCube(source,q).contracts,1);
 const groups=groupCube(source,q,['error']);assert.deepEqual(groups.map(r=>r.values.count),[2,2]);assert.equal(groups.reduce((sum,r)=>sum+r.values.count,0),4);
 const only={...q,filters:{...q.filters,error:['Stromsteuer fehlt']}};assert.equal(queryCube(source,only).count,2);assert.equal(groupCube(source,only,['error']).length,1);assert.equal(groupCube(source,only,['company'])[0].values.count,2);
 assert.doesNotMatch(JSON.stringify(cube),/SYN-R|SYN-V|Detail|4711/);assert.equal(cube.version,4);assert.deepEqual(checkedCube(JSON.parse(JSON.stringify(cube))),cube);
});
test('Fehlerbewegung je ID: Codezugang/-wegfall, Quellzugang und reine Textänderung getrennt und bilanziert',async()=>{
 const a=inv('SYN-R1','03.01.2028',{EXPORT_TYP:'SNAPSHOT',FEHLERGRUND:'Stromsteuer fehlt: SYN 1'}),b=inv('SYN-R2','03.01.2028',{EXPORT_TYP:'SNAPSHOT',FEHLERGRUND:'keine Wirkarbeit: SYN 2'});
 const cube=await make([part('KA_006','2028-01-03',[a,b]),part('KA_006','2028-01-10',[{...a,FEHLERGRUND:'Stromsteuer fehlt: SYN 999 # keine Wirkarbeit: SYN 99'},{...b,FEHLERGRUND:'keine Wirkarbeit: SYN 44'},inv('SYN-R3','10.01.2028',{EXPORT_TYP:'SNAPSHOT',FEHLERGRUND:'Stromsteuer fehlt: 1'})])]),source=cube.sources.KA_006;
 const all=movementCube(source,{},'2028-01-03','2028-01-10');assert.equal(all.errorChanges,1);assert.equal(all.rawTextChanges,2);assert.equal(all.newIds,1);assert.equal(all.removedIds,0);
 const group=movementCube(source,{filters:{error:['Wirkarbeit fehlt']}},'2028-01-03','2028-01-10');assert.equal(group.filterIn,1);assert.equal(group.newIds,0);assert.equal(group.after,group.before+group.newIds+group.filterIn-group.removedIds-group.filterOut);
});
test('KA_003 bleibt eine bestätigte Kategorie pro Auftrag, unbekannt ist weder leer noch Sonstige',async()=>{
 const cube=await make([part('KA_003','2028-01-03',[values.order('SYN-A1','SYN-V',{Fehlergrund:'fehlende Messwerte'}),values.order('SYN-A2','SYN-V',{Fehlergrund:'Sonstige'}),values.order('SYN-A3','SYN-V',{Fehlergrund:'SYN geheim @intern'}),values.order('SYN-A4','SYN-V')])]);
 const s=cube.sources.KA_003;assert.equal(queryCube(s).count,4);assert.deepEqual(availableCube(s,{},'error').sort(),['Messwerte fehlen','Sonstige',blockedError,emptyError].sort());assert.doesNotMatch(JSON.stringify(cube),/@intern|geheim/);
});
test('4999 ist aktiv innerhalb Laufzeit und niemals Schlussrechnungspotenzial, endliche Enden separat gewichtet auch ohne reguläre FRIST',async()=>{
 const plan=(weight,frist,start,end)=>values.forecast(weight,frist,{VERTRAGSBEGINN:start,VERTRAGSENDE:end,VERTRAGSART:'Belief_S'});
 const cube=await make([part('KA_005','2028-01-03',[plan(7,'zum Monatsende','01.01.2020','31.12.4999'),plan(3,'31.12.','01.01.2020','31.12.4999'),plan(5,'unendlich','01.01.2020','31.12.4999'),plan(11,'unendlich','01.01.2020','15.02.2028'),plan(13,'zum Monatsende','01.03.2028','31.12.4999'),plan(2,'15.02.','01.01.2020','15.02.2028'),plan(17,'31.12.','01.01.2020','31.12.2027')])]);
 const source=cube.sources.KA_005,q={origin:'2028-01-03',from:'2028-01-01',to:'2028-12-31'},v=queryCube(source,q);
 assert.equal(v.activeWeight,28);assert.equal(v.termination,13);assert.equal(v.invalidRule,16);assert.equal(queryCube(source,{...q,from:'2028-02-01',to:'2028-02-29'}).termination,13);assert.equal(queryCube(source,{...q,from:'2028-02-01',to:'2028-02-29'}).activeWeight,28);
 const legacy=JSON.parse(JSON.stringify(cube));legacy.version=3;delete legacy.sources.KA_005.planning;for(const c of legacy.sources.KA_005.cells){delete c.sums.termination;delete c.sums.activeWeight;}const old=checkedCube(legacy);assert.equal(queryCube(old.sources.KA_005,q).termination,null);assert.equal(queryCube(old.sources.KA_005,q).activeWeight,null);
 assert.equal(v.monthly,7*12+13*10);assert.equal(v.annual,5);assert.equal(v.count,7*12+13*10+5);assert.equal(groupCube(source,q,['meter']).reduce((n,r)=>n+r.values.termination,0),13);
});
test('Historisches Register hält Korrekturen und damalige Kenntnis getrennt, nie Look-ahead oder DELTA-Abgang',async()=>{
 const cube=await make([part('KA_001','2028-01-03',[inv('SYN-R1','02.01.2028'),inv('SYN-R2','03.01.2028')]),part('KA_001','2028-01-10',[inv('SYN-R1','02.01.2028',{EXPORT_TYP:'DELTA',GESAMTRECHNUNG:'150,00'}),inv('SYN-R3','09.01.2028',{EXPORT_TYP:'DELTA'})])]);const s=cube.sources.KA_001;
 assert.equal(queryCube(s).count,3);assert.equal(queryCube(s).volume,35000);
 assert.equal(queryCube(s.history,{origin:'2028-01-03'}).volume,20000);assert.equal(queryCube(s.history,{origin:'2028-01-10'}).volume,35000);
 assert.equal(queryCube(s.history,{origin:'2028-01-03'}).contracts,1);assert.equal(queryCube(s.changes,{from:'2028-01-10',to:'2028-01-10'}).newIds,1);assert.equal(queryCube(s.changes,{from:'2028-01-10',to:'2028-01-10'}).updatedIds,1);
 const pair=outputComparison(s,{},'week','2028-01-10');assert.ok(pair.partial);assert.equal(pair.currentKnowledge,'2028-01-10');assert.equal(pair.beforeKnowledge,'2028-01-03');
 assert.doesNotMatch(JSON.stringify(s.history),/SYN-R|SYN-V/);
});
test('Vergleichssteuerung respektiert ISO-Jahreswechsel, Monatslücken und Nullnenner',()=>{
 const observed=['2027-12-27','2028-01-03','2028-01-10','2028-03-06'];
 assert.equal(comparisonDay(observed,'2028-01-03','week'),'2027-12-27');assert.equal(comparisonDay(observed,'2028-03-06','month'),null);assert.equal(comparisonDay(observed,'2028-03-06','previous'),'2028-01-10');assert.equal(comparisonDay(observed,'2028-01-10','custom','2028-01-10'),null);assert.equal(percentChange(0,4),null);assert.equal(percentChange(4,2),-50);
});
test('Gewichteter Planvergleich benutzt einen gemeinsamen Horizont und addiert keine Planstände',async()=>{
 const cube=await make([part('KA_005','2028-01-03',[values.forecast(7,'zum Monatsende',{VERTRAGSENDE:'31.12.4999'})]),part('KA_005','2028-01-10',[values.forecast(9,'zum Monatsende',{VERTRAGSENDE:'31.12.4999'})])]);
 const pair=planComparison(cube.sources.KA_005,{from:'2028-02-01',to:'2028-03-31'},'2028-01-10','previous');assert.equal(pair.previous.count,14);assert.equal(pair.now.count,18);assert.equal(pair.previous.weight,7);assert.equal(pair.now.weight,9);
});
test('Sortierung, Rechnungsartenfarben und keine Turnus-Neuklassifikation nach Laufzeit',async()=>{
 assert.deepEqual(['Über 90 Tage','8–30 Tage','Datum fehlt','0–7 Tage','61–90 Tage','31–60 Tage'].sort((a,b)=>categoryCompare('age',a,b)),['0–7 Tage','8–30 Tage','31–60 Tage','61–90 Tage','Über 90 Tage','Datum fehlt']);
 assert.deepEqual(['Januar 2028','Dezember 2027'].sort((a,b)=>categoryCompare('auto',a,b)),['Dezember 2027','Januar 2028']);assert.equal(invoiceColor('Turnusrechnung'),'#548826');assert.equal(invoiceColor('Schlussrechnung'),'#f39325');
 const cube=await make([part('KA_001','2028-01-10',[inv('SYN-R1','03.01.2028',{VON:'01.01.2028',BIS:'02.01.2028',VERTRAGSVERSION:'Monatlicher Tarif'}),inv('SYN-R2','03.01.2028',{RECHNUNGSART:'SR'})])]);assert.deepEqual(availableCube(cube.sources.KA_001,{},'invoice'),['Turnusrechnung','Schlussrechnung']);
});
test('Korrektur durch dieselbe Engine: konkreter Hash und Vorgänger, sichere Ablehnung einer geänderten Auswahl',async()=>{
 const state=await setup();const first=[name('KA_001','2028-01-03'),csv('KA_001',[inv('SYN-R1','02.01.2028')])];const initial=await state.run([first]);assert.equal(initial.released,1);
 const changed=[first[0],csv('KA_001',[inv('SYN-R1','02.01.2028',{GESAMTRECHNUNG:'200,00'})])];const preview=await parseCSV(changed[0],new TextEncoder().encode(changed[1]).buffer);const prior=state.ledger.active()[0];
 const denied=await state.run([changed],{correction:{name:changed[0],kind:'KA_001',execution:'2028-01-03',hash:preview.hash,previous:'not-the-predecessor'}});assert.equal(denied.status,'BLOCK');assert.equal(state.ledger.entries.length,1);
 const accepted=await state.run([changed],{correction:{name:changed[0],kind:'KA_001',execution:'2028-01-03',hash:preview.hash,previous:prior.id}});assert.equal(accepted.released,2);assert.equal(accepted.batch.results[0].state,'Korrektur übernommen');assert.equal(state.ledger.entries.length,2);
 const a=[name('KA_001','2028-01-17'),csv('KA_001',[inv('SYN-R4','16.01.2028',{EXPORT_TYP:'DELTA'})])],b=[a[0].replace('.csv',' (1).csv'),csv('KA_001',[inv('SYN-R5','16.01.2028',{EXPORT_TYP:'DELTA'})])],pa=await parseCSV(a[0],new TextEncoder().encode(a[1]).buffer);
 const selected=await state.run([a,b],{correction:{name:a[0],kind:'KA_001',execution:'2028-01-17',hash:pa.hash,previous:null}});assert.equal(selected.released,3);assert.equal(selected.batch.results.filter(r=>r.state==='Konflikt').length,1);assert.equal(state.ledger.entries.length,3);
});
test('Rückfall sperrt leere Wiederveröffentlichung bis zur ausdrücklichen dokumentierten Auflösung',async()=>{
 const state=await setup();await state.run([[name('KA_001','2028-01-03'),csv('KA_001',[inv('SYN-R1','02.01.2028')])]]);await state.run([[name('KA_001','2028-01-10'),csv('KA_001',[inv('SYN-R2','09.01.2028',{EXPORT_TYP:'DELTA'})])]]);
 const list=await releases(state.results),earlier=list.versions.at(-1),{id,at,generation,schema,rollbackOf,...draft}=earlier;await publish(state.results,draft,false,id);
 const denied=await state.run([]);assert.equal(denied.status,'BLOCK');assert.match(denied.notes.join(' '),/Rückfall/);
 const allowed=await state.run([],{rollbackResolution:'Synthetische Datenkorrektur geprüft'});assert.equal(allowed.released,4);assert.notEqual(allowed.status,'BLOCK');assert.ok((await state.workspace.names()).some(n=>n.startsWith('ka-week-review-')));
});
