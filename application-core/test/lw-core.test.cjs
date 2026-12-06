const {test}=require('node:test'),assert=require('node:assert/strict');
const out=n=>require('../dist/ka/test/'+n+'.cjs');
const {parseCSV,sourceTypes,fieldAvailability}=out('schema'),{lwSession,checkedLwCube,checkedMappings}=out('lw-model'),{query,group,movements,ageBand}=out('lw-query');
const {kinds,csv,name,row}=require('../scripts/fixtures-lw.cjs');
const legacyParse=require('./legacy050-parser.cjs').parseCSV;
// Legacy66 fixtures represent already normalized, archived data; new CSV acceptance is tested separately.
const parse=async(k,d,rows,base=false)=>(await (k==='LW_005'?legacyParse:parseCSV)(name(k,d,base),new TextEncoder().encode(csv(k,rows)).buffer));
const cube=parts=>{const s=lwSession();s.add(parts);return s.finish();};
const memory=()=>{const files=new Map();return {files,names:async()=>[...files.keys()],read:async n=>{assert.ok(files.has(n),n);return files.get(n);},create:async(n,t)=>{assert.ok(!files.has(n),n);files.set(n,t);}};};
test('Lesbare Legacy-Verträge (LW005 archivierte Daten separat): datierte Namen, führende Nullen, BOM/Quotes, falsche Header und fehlender Hauptschlüssel',async()=>{
 for(const k of kinds.filter(k=>k!=='LW_005')){const id='000123456789012345678901234';const r=row(k,id,{PROZESS:'Synthetisch; mit "Zitat"'}),p=await parse(k,'2026-12-07',[r],true);assert.equal(p.partition.source.role,'BASE');assert.equal(p.readRows,1);assert.ok(p.partition.rows.flat().includes(id));
 const bom=await parseCSV(name(k,'2026-12-07'),new TextEncoder().encode('\ufeff'+csv(k,[r])).buffer);assert.equal(bom.encoding,'UTF-8 mit BOM');
 await assert.rejects(parseCSV(name(k,'2026-12-07'),new TextEncoder().encode(csv(k,[r]).replace(/^\w+/,'UNBEKANNT')).buffer),/Kopfzeile/);
 await assert.rejects(parse(k,'2026-12-07',[{...r,GPKUWECHSELID:'',CRMAUFTRAGSID:''}]),/Schlüssel fehlt/);
 }
 assert.equal(sourceTypes.length,10);
});
test('Mehrfachantworten ohne Auftragsvervielfachung; Kindrollen getrennt, kein Phantom bei fehlender ID',async()=>{
 const k='LW_005',a=row(k,'SYN-ORDER',{KUENDIGUNG_ANTWORT_ID:'SYN-ONE',ANMELDUNG_ANTWORT_ID:'SYN-ONE'});
 const p=await parse(k,'2026-12-07',[a,{...a,ANMELDUNG_ANTWORT_ID:'SYN-TWO'},a]);assert.equal(p.duplicates,1);
 const c=cube([p.partition]),s=c.sources[k],v=query(s,k);assert.equal(v.count,1);assert.equal(v.processes,2);assert.equal(v.answers,3);assert.equal(v.withRegistration,1);
 assert.equal(query(cube([(await parse(k,'2026-12-07',[row(k,'SYN-X')])).partition]).sources[k],k).answers,0);
 const serialized=JSON.stringify(c);assert.ok(!serialized.includes('SYN-ORDER'));assert.ok(!serialized.includes('SYN-ONE'));assert.ok(!serialized.includes('Synthetischer Tarif'));
});
test('Ältere späte BASE überschreibt keine neuere Kenntnis; leere Registerlieferung löscht nichts',async()=>{
 const k='LW_003',old=(await parse(k,'2026-12-01',[row(k,'SYN-1',{SPARTE:'Gas'})],true)).partition,latest=(await parse(k,'2026-12-14',[row(k,'SYN-1',{SPARTE:'Strom'}),row(k,'SYN-2')])).partition,empty=(await parse(k,'2026-12-21',[])).partition;
 const s=cube([latest,old,empty]).sources[k];assert.equal(query(s,k).count,2);assert.equal(query(s,k,{filters:{sector:['Gas']}}).count,0);assert.equal(query(s,k,{asOf:'2026-12-01',filters:{sector:['Gas']}}).count,1);
});
test('Snapshotbilanz, Wiederkehr, Filterwechsel und unbekannte Prozesse; fehlende Woche ist keine Null',async()=>{
 const k='LW_002',a=(await parse(k,'2026-12-07',[row(k,'SYN-A'),row(k,'SYN-B')])).partition,b=(await parse(k,'2026-12-14',[row(k,'SYN-B',{SPARTE:'Gas'}),row(k,'SYN-C',{FXPROZESSID:'11000457'})])).partition,c=(await parse(k,'2026-12-28',[row(k,'SYN-A'),row(k,'SYN-B',{SPARTE:'Gas'}),row(k,'SYN-C',{FXPROZESSID:'SYN-OTHER'})])).partition;
 const s=cube([a,b,c]).sources[k],m=movements(s,k,{});assert.deepEqual([m.before,m.incoming,m.outgoing,m.current,m.reentry],[2,1,0,3,1]);assert.equal(m.before+m.incoming-m.outgoing,m.current);assert.equal(m.process,1);assert.equal(m.group,1);
 const f=movements(s,k,{asOf:'2026-12-14',before:'2026-12-07',filters:{sector:['Strom']}});assert.equal(f.outgoing,2);assert.equal(f.filterOut,1);assert.equal(f.sourceOutgoing,1);assert.equal(query(s,k).unassigned,1);assert.equal(query(s,k).technical,0);
 assert.equal(movements(s,k,{asOf:'2026-12-07'}),null);
});
test('Altersgrenzen, negative/fehlende Werte, gewichteter Median; keine Mittelung von Medianen',async()=>{
 const k='LW_002',day='2026-12-28',ages=[0,7,8,14,15,30,31,60,61,90,91,-1];const de=d=>d.slice(8)+'.'+d.slice(5,7)+'.'+d.slice(0,4);
 const rows=ages.map((a,i)=>row(k,'SYN-AGE-'+i,{TAG:de(new Date(Date.parse(day)-a*864e5).toISOString().slice(0,10))}));rows.push(row(k,'SYN-MISSING',{TAG:''}));const s=cube([(await parse(k,day,rows)).partition]).sources[k],v=query(s,k);
 assert.equal(v.count,13);assert.equal(v.median,30);assert.equal(v.max,91);assert.equal(v.negativeAge,1);assert.equal(v.missingAge,1);assert.deepEqual(group(s,k,{},'age').map(x=>[x.labels[0],x.count]),[['0–7',2],['8–14',2],['15–30',2],['31–60',2],['61–90',2],['>90',1],['Datum fehlt',1],['Negatives Alter',1]]);
});
test('E02 ausschließlich; LW007 zählt Vorgänge statt CRM-Aufträge; fehlende End-/Geo-/Anmeldestatusfelder bleiben nicht erhoben',async()=>{
 const a=(await parse('LW_006','2026-12-07',[row('LW_006','SYN-A'),row('LW_006','SYN-B',{KUENDIGUNG_KATEGORIE:'E99'})])).partition;
 const b=(await parse('LW_007','2026-12-07',[row('LW_007','SYN-V1',{CRMAUFTRAGSID:'SYN-SAME'}),row('LW_007','SYN-V2',{CRMAUFTRAGSID:'SYN-SAME'})])).partition;
 const c=cube([a,b]);assert.equal(query(c.sources.LW_006,'LW_006').count,1);assert.equal(c.sources.LW_006.excluded,1);assert.equal(query(c.sources.LW_007,'LW_007').count,2);
 const {lwKpis,kpiValue}=out('lw-registry');for(const id of ['LW5-K10','LW6-K14','LW7-K02'])assert.equal(kpiValue(c,lwKpis.find(k=>k.id===id),{}).value,null);
 const {fieldAvailability}=out('lw-model');assert.equal(fieldAvailability(['A'],[''],'B'),'NOT_COLLECTED');assert.equal(fieldAvailability(['A'],[''],'A'),'EMPTY');assert.equal(fieldAvailability(['A'],['x'],'A',()=>false),'INVALID');
});
test('Manipulierte öffentliche Aggregate/IDs und Mappingkonflikte werden abgelehnt',async()=>{
 const c=cube([(await parse('LW_003','2026-12-07',[row('LW_003','SYN-X')])).partition]);const bad=structuredClone(c);bad.sources.LW_003.states[0].dims.privateId=['000123456789'];assert.throws(()=>checkedLwCube(bad),/öffentlicher/);
 const m={id:'MAP-A',revision:1,domain:'status',source:'LW_003',field:'FXPROZESSSTATUSID',raw:'SYN-X',context:'',label:'Bestätigt',outcome:'bestätigt',validFrom:'2026-01-01',validTo:null,approved:true,rank:null};assert.throws(()=>checkedMappings([m,{...m,id:'MAP-B'}]),/überschneiden/);
});
test('Gemeinsamer Ledger: Dublette, anderer Tag, Korrektur, Neuberechnung ohne Original, komplette Sicherung/Restore und Freigabe',async()=>{
 const {KaLedger}=out('ledger'),{fullBackup,fullRestore}=out('full-backup'),{analysisSession}=out('analysis'),{kpiSession}=out('kpi'),{makeDraft,publish,releases}=out('publication');
 const data=memory(),results=memory(),ledger=await new KaLedger(data).open();
 for(const k of kinds)await ledger.import(await parse(k,'2026-12-07',[row(k,'SYN-'+k)]));
 const a=analysisSession('2026-12'),kp=kpiSession();const parts=[];for(const e of ledger.active())parts.push(await ledger.load(e));a.add(parts);kp.add(parts);const calculation=kp.finish();const released=await publish(results,makeDraft(a.finish(),'wide',calculation.report));assert.ok(released);assert.equal(Object.keys(released.kpi.lw.sources).length,5);
 const backup=memory();await fullBackup(data,results,backup,'0.5.0');const restored=memory(),restoredResults=memory();await fullRestore(backup,restored,restoredResults);assert.equal((await new KaLedger(restored).open()).entries.length,5);assert.equal((await releases(restoredResults)).versions.length,1);
});
test('Geo-Referenzen: führende Null, Ort, Mehrdeutigkeit und Freigabe, keine Geocoding-Anfrage',()=>{
 const {checkedGeo,locate}=out('lw-geo');const p={postcode:'01234',place:'Synthetischer Ort',municipality:'Synthetische Gemeinde',district:'Synthetischer Kreis',state:'Synthetisches Land',longitude:13,latitude:51};const r=checkedGeo({schema:'ewd-geo-reference-1',source:'GEONAMES-DE',version:'SYN-v1',date:'2026-12-05',license:'Synthetische Testreferenz',attribution:'Synthetische Testdaten',approved:true,points:[p]});assert.equal(locate(r,'01234','Synthetischer Ort').state,'MATCHED');assert.equal(locate(r,'1234','Synthetischer Ort').state,'MISSING');assert.equal(locate({...r,points:[p,{...p,longitude:14}]},p.postcode,p.place).state,'AMBIGUOUS');assert.equal(locate({...r,approved:false},p.postcode,p.place).state,'NOT_APPROVED');
});
test('Versionierte Mappings, Themen, Reportbindungen und registrierte Layouts bleiben prüfbar',async()=>{
 const {readSettings,saveSettings}=out('lw-settings'),{reportValues}=out('lw-report'),{registeredLwLayouts,checkedLayout}=out('platform-registry'),{lwKpis,lwWidgets}=out('lw-registry');
 const store=memory(),initial=await readSettings(store);assert.equal(initial.value.topics.length,8);const saved=await saveSettings(store,initial.value,initial.names);assert.equal(saved.revision,1);assert.equal(saved.mappingRevision,0);const next=await readSettings(store);assert.equal(next.value.revision,1);await assert.rejects(saveSettings(store,saved,[]),/geändert/);
 for(const layout of registeredLwLayouts)checkedLayout(layout);assert.equal(new Set(lwWidgets.map(w=>w.id)).size,lwWidgets.length);assert.equal(lwKpis.length,lwWidgets.length);
 const k=out('kpi').kpiSession();k.add([(await parse('LW_003','2026-12-07',[row('LW_003','SYN-A')])).partition]);const report=k.finish().report,rv=reportValues(report,{},'synthetic-release');assert.equal(rv.values.find(v=>v.kpi==='LW3-K01').value,1);assert.equal(rv.values.find(v=>v.future).value,null);assert.ok(!JSON.stringify(rv).includes('SYN-A'));
});
test('Typisierte Beziehungen und zeitkompatibler Quellnachweis: keine Verbindung bloß gleichlautender fremder IDs',async()=>{
 const {normalizeRelations,sourceOverlap}=out('lw-relations'),k='LW_005';const part=(await parse(k,'2026-12-07',[row(k,'SYN-P',{KUENDIGUNG_ID:'SYN-SAME',ANMELDUNG_ID:'SYN-SAME',KUENDIGUNG_ANTWORT_ID:'SYN-SAME',ANMELDUNG_ANTWORT_ID:'SYN-SAME'})])).partition;const graph=normalizeRelations(part);assert.equal(graph.parents.size,1);assert.equal(graph.children.size,4);
 const a=(await parse('LW_002','2026-12-14',[row('LW_002','SYN-V'),row('LW_002','SYN-MISSING')])).partition,b=(await parse('LW_003','2026-12-07',[row('LW_003','SYN-V')])).partition;const r=sourceOverlap([a,b])[0];assert.equal(r.matched,1);assert.equal(r.missing,1);assert.equal(r.registerAsOf,'2026-12-07');assert.equal(sourceOverlap([a])[0].matched,null);
});
test('Abgeschlossene Registerperioden über ISO-Jahreswechsel, identische Filter und Nullnenner',async()=>{
 const {registerPeriods}=out('lw-query'),k='LW_003',p=(await parse(k,'2027-01-11',[row(k,'SYN-OLD',{TAG:'31.12.2026'}),row(k,'SYN-NEW',{TAG:'04.01.2027'})])).partition,s=cube([p]).sources[k],r=registerPeriods(s,k,{},'week');assert.equal(r.from,'2027-01-04');assert.equal(r.to,'2027-01-10');assert.equal(r.beforeFrom,'2026-12-28');assert.equal(r.current,1);assert.equal(r.before,1);assert.equal(r.net,0);assert.equal(registerPeriods(s,k,{},'week','2027-01-11'),null);
});
async function routine(data,results,files,extra={}){
 const {KaLedger,encodePartition}=out('ledger'),{runWeek,defaultWeekPolicy}=out('weekly'),{analysisSession}=out('analysis'),{kpiSession}=out('kpi'),ledger=await new KaLedger(data).open();
 return runWeek({ledger,workspace:data,results,scope:null,policy:defaultWeekPolicy,files:files.map(file=>({file,reread:async()=>file})),layout:'wide',design:{revision:0,boards:{}},staffPlans:[],signal:new AbortController().signal,
 parse:async file=>{const parsed=await parseCSV(file.name,await file.arrayBuffer());return {parsed,payload:await encodePartition(parsed.partition)};},
 analyze:async()=>{const a=analysisSession('2026-12'),k=kpiSession(),days=new Map();for(const e of ledger.active()){const part=await ledger.load(e),list=days.get(e.execution)??[];list.push(part);days.set(e.execution,list);}for(const parts of days.values()){a.add(parts);k.add(parts);}return {audit:a.finish(),kpi:k.finish()};},assertConfiguration:async()=>{},progress:()=>{},...extra});
}
const file=(kind,day,rows,base=false)=>new File([csv(kind,rows)],name(kind,day,base));
test('Ein führender Wochenlauf: gültige LW neben fehlerhafter Quelle, Dublette, anderer Tag, späte BASE und gezielte Korrektur',async()=>{
 const data=memory(),results=memory(),k='LW_003',good=file(k,'2026-12-14',[row(k,'SYN-P')]),bad=new File(['FALSCH;HEADER\n'],name('LW_005','2026-12-14'));
 const first=await routine(data,results,[bad,good]);assert.equal(first.released,1);assert.equal(first.batch.results.filter(r=>r.state==='Fehler').length,1);const again=await routine(data,results,[good]);assert.equal(again.released,1);
 const second=await routine(data,results,[file(k,'2026-12-21',[row(k,'SYN-P')])]);assert.equal(second.released,2);
 const late=await routine(data,results,[file(k,'2026-12-07',[row(k,'SYN-OLD')],true)]);assert.equal(late.released,3);let ledger=await new (out('ledger').KaLedger)(data).open();assert.equal(ledger.entries.length,3);
 const corrected=file(k,'2026-12-21',[row(k,'SYN-P',{SPARTE:'Gas'})]),conflict=await routine(data,results,[corrected]);assert.equal(conflict.released,3);const previous=ledger.active().find(e=>e.execution==='2026-12-21'),parsed=await parseCSV(corrected.name,await corrected.arrayBuffer());
 const correction=await routine(data,results,[corrected],{correction:{name:corrected.name,kind:k,execution:'2026-12-21',hash:parsed.hash,previous:previous.id}});assert.equal(correction.released,4);ledger=await new (out('ledger').KaLedger)(data).open();assert.equal(ledger.entries.length,4);assert.equal((await out('publication').releases(results)).versions[0].kpi.lw.sources[k].observed.length,3);
});
test('Freigegebene Legacy-Statusregel wirkt nur im passenden Prozesskontext; widersprüchliche Mehrfachantwort bleibt ungeklärt',async()=>{
 const k='LW_005',a=row(k,'SYN-ORDER',{ANMELDUNG_ANTWORT_ID:'SYN-R1','Status Anmeldung Antwort':'SYN-POS','Prozess Anmeldung Ausgang':'SYN-PROCESS'}),b={...a,ANMELDUNG_ANTWORT_ID:'SYN-R2','Status Anmeldung Antwort':'SYN-NEG'};
 const m=(id,raw,outcome)=>({id,revision:1,domain:'status',source:k,field:'Status Anmeldung Antwort',raw,context:'SYN-PROCESS',label:outcome,outcome,validFrom:'2026-01-01',validTo:null,approved:true,rank:null});
 const session=lwSession([m('MAP-POS','SYN-POS','bestätigt'),m('MAP-NEG','SYN-NEG','abgelehnt')],2);session.add([(await parse(k,'2026-12-07',[a,b])).partition]);const s=session.finish().sources[k];assert.equal(query(s,k).confirmed,0);assert.equal(query(s,k).unclear,1);assert.equal(query(s,k).answers,2);
 const single=lwSession([m('MAP-POS','SYN-POS','bestätigt')],1);single.add([(await parse(k,'2026-12-07',[a])).partition]);assert.equal(query(single.finish().sources[k],k).confirmed,1);
});
test('LW-Wiederanlauf an sechs tatsächlichen Persistenzgrenzen erhält letzte Freigabe und dedupliziert',async()=>{
 for(const boundary of ['partition-create','partition-read','index-create','index-read','release-data','release-marker']){
  const data=memory(),results=memory();let armed=true;
  const workspace={...data,read:async n=>{const value=await data.read(n);if(armed&&((boundary==='partition-read'&&n.startsWith('ka-part-'))||(boundary==='index-read'&&n.startsWith('ka-index-')))){armed=false;throw new DOMException('Synthetisch unterbrochen','NotReadableError');}return value;},create:async(n,t)=>{await data.create(n,t);if(armed&&((boundary==='partition-create'&&n.startsWith('ka-part-'))||(boundary==='index-create'&&n.startsWith('ka-index-')))){armed=false;throw new DOMException('Synthetisch unterbrochen','NotReadableError');}}};
  const target={...results,create:async(n,t)=>{await results.create(n,t);if(armed&&((boundary==='release-data'&&n.startsWith('ka-view-')&&!n.endsWith('.ok.json'))||(boundary==='release-marker'&&n.endsWith('.ok.json')))){armed=false;throw new DOMException('Synthetisch unterbrochen','NotReadableError');}}};
  const f=file('LW_003','2026-12-07',[row('LW_003','SYN-RECOVERY')]);await routine(workspace,target,[f]);assert.equal(armed,false,boundary);const retry=await routine(workspace,target,[f]);assert.notEqual(retry.status,'BLOCK',boundary+' '+retry.notes.join(';'));const ledger=await new (out('ledger').KaLedger)(workspace).open();assert.equal(ledger.entries.length,1);const versions=await out('publication').releases(target);assert.ok(versions.versions.length>=1);assert.equal(query(versions.versions[0].kpi.lw.sources.LW_003,'LW_003').count,1);
 }
});
test('Vorperiod-only Kategorien, exakte OR/AND-Filter und Registerkorrekturen behalten eindeutige Hauptobjekte',async()=>{
 const {compareGroups}=out('lw-query'),k='LW_002',a=(await parse(k,'2026-12-07',[row(k,'SYN-A',{SPARTE:'Gas'})])).partition,b=(await parse(k,'2026-12-14',[row(k,'SYN-B',{SPARTE:'Strom'})])).partition,s=cube([a,b]).sources[k],r=compareGroups(s,k,{},'sector');assert.deepEqual(r.map(x=>[x.label,x.before,x.current,x.net]),[['Gas',1,0,-1],['Strom',0,1,1]]);assert.equal(query(s,k,{filters:{sector:['Gas','Strom'],workGroup:['Operativ']}}).count,1);assert.equal(query(s,k,{filters:{sector:['Gas'],workGroup:['Technisch']}}).count,0);
});
test('Ein später LW-Stand verdrängt weder KA-Quellstand noch Forecast und Bestandsprognose',async()=>{
 const {files}=require('../scripts/fixtures-profile.cjs'),{kpiSession}=out('kpi'),parts=[];for(const [n,s]of files)parts.push((await parseCSV(n,new TextEncoder().encode(s).buffer)).partition);parts.sort((a,b)=>a.execution.localeCompare(b.execution));
 const before=kpiSession(),after=kpiSession();for(const p of parts){before.add([p]);after.add([p]);}after.add([(await parse('LW_003','2035-12-17',[row('LW_003','SYN-LATER')])).partition]);const a=before.finish().report,b=after.finish().report;assert.deepEqual(b.series,a.series);assert.deepEqual(b.cube,a.cube);assert.ok(b.lw.sources.LW_003);
});
test('Quoten verwenden zwei explizite Nenner, Null ist nicht verfügbare Quote, Median/Perzentile keine Teilgruppenmittel',()=>{
 const {ratio,mean,quantile}=out('kpi-operators');assert.equal(ratio(0,0),null);assert.equal(ratio(2,8),25);assert.equal(mean([[1,2],[9,1]]),11/3);assert.equal(quantile([[1,2],[9,1]],.5),1);assert.equal(quantile([[1,1],[9,1]],.5),5);
 const empty={observed:['2026-12-07'],states:[],cohorts:[],rows:0,excluded:0,mappingRevision:0,completeness:'NOT_PROVEN'};assert.equal(query(empty,'LW_005').confirmationAll,null);assert.equal(query(empty,'LW_005').confirmationDecided,null);
});
test('Internierte Zustandspools deduplizieren verlustfrei; manipulierte Referenzen und Reihenfolgen sind gesperrt',async()=>{
 const p=(await parse('LW_002','2026-12-07',[row('LW_002','SYN-ONE'),row('LW_002','SYN-TWO')])).partition,c=cube([p]),s=c.sources.LW_002;assert.equal(checkedLwCube({...c,calculation:'lw-050.1'}).calculation,'lw-050.1');assert.equal(s.states.length,1);assert.equal(s.cohorts.length,1);assert.equal(s.cohorts[0].count,2);assert.equal(query(s,'LW_002').count,2);
 const bad=structuredClone(c);bad.sources.LW_002.cohorts[0].states=[100];assert.throws(()=>checkedLwCube(bad),/Zustandsreferenz/);const order=structuredClone(c);order.sources.LW_002.cohorts[0].states=[0,0];assert.throws(()=>checkedLwCube(order),/Zustandsfolge/);
});
test('Einpassiger Snapshottrend entspricht unabhängigen Bestandsabfragen einschließlich echter Null und Filtern',async()=>{
 const {observedTrend}=out('lw-query'),k='LW_002',parts=[];for(const [day,rows]of [['2026-12-07',[row(k,'SYN-A'),row(k,'SYN-B',{SPARTE:'Gas',FXPROZESSID:'11000457'})]],['2026-12-14',[]],['2026-12-21',[row(k,'SYN-B',{SPARTE:'Gas'})]]])parts.push((await parse(k,day,rows)).partition);const s=cube(parts).sources[k];for(const q of [{},{filters:{sector:['Gas']}}]){const trend=observedTrend(s,q);for(const p of trend){const reference=query(s,k,{...q,asOf:p.date});assert.equal(p.count,reference.count);assert.equal(p.operational,reference.operational);assert.equal(p.technical,reference.technical);}assert.equal(trend[1].count,0);}
});
test('Nur explizit freigegebene Rangrichtung im selben Prozess entscheidet; Gleichstand/fehlende Richtung bleiben ungeklärt',()=>{
 const {resolvedOutcome}=out('lw-model'),base={approved:true,outcome:'bestätigt',rank:1,rankOrder:'DESC'},other={approved:true,outcome:'abgelehnt',rank:2,rankOrder:'DESC'};
 assert.equal(resolvedOutcome(new Map([['SYN-P',[base,other]]])),'abgelehnt');assert.equal(resolvedOutcome(new Map([['SYN-P',[{...base,rankOrder:'ASC'},{...other,rankOrder:'ASC'}]]])),'bestätigt');assert.equal(resolvedOutcome(new Map([['SYN-P',[{...base,rankOrder:undefined},other]]])),'ungeklärt');assert.equal(resolvedOutcome(new Map([['SYN-P',[base,{...other,rank:1}]]])),'ungeklärt');assert.equal(resolvedOutcome(new Map([['',[base]]])),'ungeklärt');assert.equal(resolvedOutcome(new Map([['SYN-P',[{...base,approved:false}]]])),'ungeklärt');
});
test('Gemeinsamer KPI-Ergebnisvertrag enthält Quelle, Zeit, Zählobjekt, Qualität, Vergleich und Versionsbindung',async()=>{
 const {lwKpis,evaluateKpi}=out('lw-registry'),k='LW_002',c=cube([(await parse(k,'2026-12-07',[row(k,'SYN-A')])).partition,(await parse(k,'2026-12-14',[row(k,'SYN-A'),row(k,'SYN-B')])).partition]),v=evaluateKpi(c,lwKpis.find(k=>k.id==='LW2-K01'),{before:'2026-12-07'},'synthetic-release');assert.equal(v.value,2);assert.equal(v.before,1);assert.equal(v.delta,1);assert.equal(v.relativeDelta,100);assert.equal(v.coverage,'NOT_PROVEN');assert.equal(v.releaseId,'synthetic-release');assert.equal(v.object,'Vorgang');assert.equal(v.scenario,'ACTUAL');assert.ok(v.calculationVersion);assert.ok(v.quality);
});
test('Teilkorrektur derselben Antwort aktualisiert die Kindidentität trotz anderer Antwortkombinationen; keine alten Schattenstatus',async()=>{
 const k='LW_005',a=row(k,'SYN-P',{ANMELDUNG_ANTWORT_ID:'SYN-R',KUENDIGUNG_ANTWORT_ID:'SYN-K1','Status Anmeldung Antwort':'SYN-ALT'}),b={...a,KUENDIGUNG_ANTWORT_ID:'SYN-K2'},corrected={...a,'Status Anmeldung Antwort':'SYN-NEU'};
 const mapping=(raw,outcome,id)=>({id,revision:1,domain:'status',source:k,field:'Status Anmeldung Antwort',raw,context:'',label:outcome,outcome,validFrom:'2026-01-01',validTo:null,approved:true,rank:null});
 const s=lwSession([mapping('SYN-ALT','abgelehnt','MAP-OLD'),mapping('SYN-NEU','bestätigt','MAP-NEW')],1);s.add([(await parse(k,'2026-12-07',[a,b])).partition,(await parse(k,'2026-12-14',[corrected])).partition]);const source=s.finish().sources[k];assert.equal(query(source,k).confirmed,1);assert.equal(query(source,k).unclear,0);assert.equal(query(source,k).answers,3);assert.equal(query(source,k,{asOf:'2026-12-07'}).rejected,1);
});
test('Widersprüchliche Attribute derselben typisierten Antwort innerhalb einer Datei sperren diese Datei vor Persistenz',async()=>{
 const k='LW_005',a=row(k,'SYN-P',{ANMELDUNG_ANTWORT_ID:'SYN-R',KUENDIGUNG_ANTWORT_ID:'SYN-K1','Status Anmeldung Antwort':'SYN-A'}),b={...a,KUENDIGUNG_ANTWORT_ID:'SYN-K2','Status Anmeldung Antwort':'SYN-B'};await assert.rejects(parse(k,'2026-12-07',[a,b]),/Widersprüchliche Attribute derselben Anmeldeantwort/);
 const good={...b,'Status Anmeldung Antwort':'SYN-A',EBD_ANMELDUNG_ANTWORTGRUND:'Synthetische private QS-Variante'};const p=await parse(k,'2026-12-07',[a,good]);assert.equal(p.readRows,2);assert.equal(query(cube([p.partition]).sources[k],k).count,1);
});
test('Antwortfilter und zweidimensionale Gruppierung bleiben auf derselben Antwort korreliert, ohne Cartesian-Phantomkombinationen',async()=>{
 const k='LW_005',a=row(k,'SYN-P',{ANMELDUNG_ANTWORT_ID:'SYN-R1','Status Anmeldung Antwort':'SYN-SA',ANMELDUNG_ANTWORT_STATUS:'SYN-CX'}),b={...a,ANMELDUNG_ANTWORT_ID:'SYN-R2','Status Anmeldung Antwort':'SYN-SB',ANMELDUNG_ANTWORT_STATUS:'SYN-CY'};
 const m=(id,field,raw,label,domain)=>({id,revision:1,domain,source:k,field,raw,context:'',label,outcome:'ungeklärt',validFrom:'2026-01-01',validTo:null,approved:true,rank:null});
 const session=lwSession([m('MAP-SA','Status Anmeldung Antwort','SYN-SA','Status A','status'),m('MAP-SB','Status Anmeldung Antwort','SYN-SB','Status B','status'),m('MAP-CX','ANMELDUNG_ANTWORT_STATUS','SYN-CX','Code X','reply'),m('MAP-CY','ANMELDUNG_ANTWORT_STATUS','SYN-CY','Code Y','reply')],1);session.add([(await parse(k,'2026-12-07',[a,b])).partition]);const c=session.finish(),s=c.sources[k];
 assert.equal(query(s,k,{filters:{status:['Status A'],reply:['Code Y']}}).count,0);assert.equal(query(s,k,{filters:{status:['Status A','Status B'],reply:['Code Y']}}).count,1);assert.equal(query(s,k,{filters:{status:['Status A']}}).answers,1);
 assert.deepEqual(group(s,k,{filters:{status:['Status A']}},'reply').map(r=>r.labels[0]),['Code X']);assert.deepEqual(group(s,k,{},'status','reply').map(r=>r.labels),[['Status A','Code X'],['Status B','Code Y']]);assert.ok(!JSON.stringify(c).includes('SYN-R1'));
 const old=structuredClone(c);old.calculation='lw-050.2';for(const state of old.sources[k].states)delete state.facets;checkedLwCube(old);assert.equal(query(old.sources[k],k,{filters:{status:['Status A']}}).answers,null);assert.throws(()=>query(old.sources[k],k,{filters:{status:['Status A'],reply:['Code Y']}}),/historische Freigabe/);
});
test('Manipulierte korrelierte Kindfilter oder dazu widersprüchliche Nachweismengen werden vor Veröffentlichung abgelehnt',async()=>{
 const c=cube([(await parse('LW_005','2026-12-07',[row('LW_005','SYN-P',{ANMELDUNG_ANTWORT_ID:'SYN-A'})])).partition]),bad=structuredClone(c);bad.sources.LW_005.states[0].facets[0].dims.privateId=['SYN-PRIVATE'];assert.throws(()=>checkedLwCube(bad),/Kindfilter/);const count=structuredClone(c);count.sources.LW_005.states[0].answers++;assert.throws(()=>checkedLwCube(count),/Nachweismengen/);
});
