const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const out=n=>require('../dist/ka/test/'+n+'.cjs'),{finalHeaders,headers003,headers007Base}=out('lw-structures'),{parseCSV,cell}=out('schema'),{exportContracts}=out('export-contract'),{KaLedger}=out('ledger'),{parseFile,hashFile}=out('csv-stream'),{threeState,statusDefinitions}=out('lw-status-library');
const headers=k=>k==='LW_003'?headers003:finalHeaders[k],name=(k,d='2026-12-07',base=false)=>exportContracts[k].exportName+'_'+(base?'BASE_':'')+d+'.csv',q=v=>/[;"\r\n]/.test(v??'')?'"'+v.replaceAll('"','""')+'"':v??'',csv=(k,rows,h=headers(k))=>h.join(';')+'\r\n'+rows.map(r=>h.map(f=>q(r[f])).join(';')).join('\r\n')+'\r\n';
const row=(k,id,extra={})=>({...{TAG:k==='LW_002'||k==='LW_003'?'01.12.2026':'1',DATUM:'01.12.2026',GPKUWECHSELID:id,CRMAUFTRAGSID:id,ProzessStatus_ID:id,SPARTE:'Strom',KUENDIGUNG_KATEGORIE:'E02'},...extra});
const memory=()=>{const files=new Map();return {files,names:async()=>[...files.keys()],read:async n=>{assert.ok(files.has(n),n);return files.get(n);},create:async(n,t)=>{assert.ok(!files.has(n),n);files.set(n,t);}};};
const parse=(k,rows,h=headers(k),d='2026-12-07',base=false)=>parseCSV(name(k,d,base),new TextEncoder().encode(csv(k,rows,h)).buffer);
test('Finale fünf Header, feldnamengesteuerte Reihenfolge und verpflichtender LW007-BASE93',async()=>{assert.deepEqual(['LW_002','LW_003','LW_005','LW_006','LW_007'].map(k=>headers(k).length),[20,20,175,133,94]);for(const k of ['LW_002','LW_003','LW_005','LW_006','LW_007']){const p=await parse(k,[row(k,'000123456789012345678901')],[...headers(k)].reverse());assert.equal(cell(k,p.partition.rows[0],exportContracts[k].key),'000123456789012345678901');assert.equal(p.partition.source.structure.revision,2);}const base=await parse('LW_007',[row('LW_007','SYN-BASE')],headers007Base,'2026-12-07',true);assert.equal(base.partition.source.structure.revision,3);await assert.rejects(parse('LW_005',[row('LW_005','SYN')],exportContracts.LW_005.columns),/Kopfzeile/);});
test('REF65: eindeutige Statusidentität, exakte Flags, leere Werte unbekannt und redundante FK-Widersprüche',async()=>{assert.equal(headers('REF_001').length,65);assert.deepEqual(['','0','False','-1','1','True'].map(threeState),[null,false,false,true,true,true]);const r=row('REF_001','SYN-STATUS',{Prozess_ID:'SYN-P','FX_ProzessDef:FXProzessID':'SYN-P',beendet:'0',wartet_auf_extern:'-1'});const p=await parseCSV('Prozess-Status_20261207_120000.csv',new TextEncoder().encode(csv('REF_001',[r])).buffer),ref=statusDefinitions(p.partition.rows)[0];assert.equal(ref.flags.beendet,false);assert.equal(ref.flags.wartet_auf_extern,true);assert.equal(ref.flags.kritisch,null);await assert.rejects(parse('REF_001',[{...r,'FX_ProzessDef:FXProzessID':'SYN-OTHER'}]),/Fremdschlüssel/);await assert.rejects(parse('REF_001',[{...r,beendet:'vielleicht'}]),/Systemflag/);});
test('Inkrementelle SHA-256 und Abschnittsledger: Quotes/UTF8, begrenzte Segmente, atomare Übernahme/Restore',async()=>{const rows=Array.from({length:400},(_,i)=>row('LW_003','SYN-'+i,{PROZESS:'Synthetisch; "ÄÖ"\r\n'+'.'.repeat(6500)})),text=csv('LW_003',rows),file=new File([text],name('LW_003')),folder=memory(),ledger=await new KaLedger(folder).open();assert.ok(file.size>2*1024*1024);assert.equal(await hashFile(file),crypto.createHash('sha256').update(text).digest('hex'));const phases=[];const result=await parseFile(file,(t,s)=>ledger.stage(t,s),(phase,done,total)=>phases.push([phase,done,total]));assert.ok(result.parsed.segments.length>1);assert.equal(ledger.entries.length,0);assert.equal(result.parsed.storedRows,400);await ledger.import(result.parsed,false,result.payload);assert.equal(ledger.entries.length,1);const loaded=await ledger.load(ledger.entries[0]);assert.equal(loaded.rows.length,400);assert.equal(cell('LW_003',loaded.rows[399],'GPKUWECHSELID'),'SYN-399');assert.equal((await ledger.import(result.parsed,false,result.payload)).state,'duplicate');const target=await new KaLedger(memory()).open();await target.restore(await ledger.backup());assert.equal((await target.load(target.entries[0])).rows.length,400);assert.ok(phases.some(([p,d,t])=>p==='Original prüfen'&&d===t));});
test('Gleich datierter LW007 BASE93 + Teilfenster94 erhält beide Herkunftsbelege und die Population',async()=>{const folder=memory(),ledger=await new KaLedger(folder).open();for(const [h,rows,base]of [[headers007Base,[row('LW_007','SYN-OLD'),row('LW_007','SYN-CURRENT')],true],[headers('LW_007'),[row('LW_007','SYN-CURRENT',{ANTWORT_ID:'SYN-ANSWER'})],false]]){const file=new File([csv('LW_007',rows,h)],name('LW_007','2026-12-07',base)),res=await parseFile(file,(t,s)=>ledger.stage(t,s));await ledger.import(res.parsed,false,res.payload);}assert.equal(ledger.active().length,2);assert.equal(new Set(ledger.active().map(e=>e.hash)).size,2);assert.deepEqual(ledger.active().map(e=>e.source.structure.revision),[3,2]);});
module.exports={out,headers,name,csv,row,parse,memory};
const cube=parts=>{const s=out('lw-model').lwSession();s.add(parts);return s.finish();},query=out('lw-query').query;
const known=(p,at)=>({...p,knownAt:at+'T12:00:00.000Z'});
test('21-Tage-Register: Kenntnis statt Fensterrückdatierung, spätere Antwort und älterer BASE ohne Populationsverlust',async()=>{const k='LW_007',base=known((await parse(k,[row(k,'SYN-OUTSIDE'),row(k,'SYN-RECENT')],headers007Base,'2026-12-07',true)).partition,'2026-12-09'),later=known((await parse(k,[row(k,'SYN-RECENT',{ANTWORT_ID:'SYN-A',ANTWORT_PROZESSSTATUSID:'SYN-STATUS'})],headers(k),'2026-12-07')).partition,'2026-12-16');let c=cube([later,base]);assert.equal(query(c.sources[k],k).count,2);assert.equal(query(c.sources[k],k).answers,1);assert.equal(query(c.sources[k],k,{asOf:'2026-12-09'}).answers,0);assert.deepEqual(c.sources[k].observed,['2026-12-09','2026-12-16']);assert.equal(c.sources[k].provenance.window,'ROLLING_21_DAYS');const after=known((await parse(k,[row(k,'SYN-RECENT',{ANTWORT_ID:'SYN-A'})])).partition,'2026-12-23');c=cube([base,later,after]);assert.equal(query(c.sources[k],k).count,2);assert.equal(query(c.sources[k],k).answers,1);});
test('Unbestätigter LW002-Stichtag: Bestand erhalten, später angelegte Vorgänge sichtbar, keine künstliche Trendhistorie',async()=>{const k='LW_002',a=known((await parse(k,[row(k,'SYN-A')])).partition,'2026-12-09'),b=known((await parse(k,[row(k,'SYN-B',{TAG:'10.12.2026'})])).partition,'2026-12-16');const s=cube([a,b]).sources[k];assert.equal(query(s,k).count,1);assert.equal(out('lw-query').movements(s,k,{}),null);assert.deepEqual(out('lw-query').observedTrend(s,{}),[]);assert.deepEqual(s.provenance.unconfirmedSnapshots,['2026-12-09','2026-12-16']);});
test('Statusbibliothek: technisches Positiv nicht Marktzustimmung, Flagkonflikt sichtbar; bestätigte AA-Regel und Lieferbeginn',async()=>{const ref=(await parse('REF_001',[row('REF_001','SYN-TECH',{beendet_positiv:'True',Prozess_ID:'SYN-P','Prozess-Status_FS':'Technisch positiv'})])).partition;const six=known((await parse('LW_006',[row('LW_006','SYN-ORDER',{CRM_STATUSID:'SYN-TECH',CRM_POSITIV_BEENDET:'0'})])).partition,'2026-12-09'),five=known((await parse('LW_005',[row('LW_005','SYN-ONE',{ANMELDUNG_ID:'SYN-PROC',ANMELDUNG_ANTWORT_ID:'SYN-AA',AA_STATUS_ID:'11003237',AA_GEMELDETER_BEGINN:'01.01.2027'})])).partition,'2026-12-09');const c=cube([ref,six,five]);assert.equal(query(c.sources.LW_006,'LW_006').confirmed,0);assert.equal(query(c.sources.LW_006,'LW_006').flagConflicts,1);assert.equal(query(c.sources.LW_005,'LW_005').confirmed,1);assert.equal(query(c.sources.LW_005,'LW_005').beginFuture,1);assert.equal(query(c.sources.LW_005,'LW_005').beginReached,0);assert.ok(!JSON.stringify(c).includes('SYN-TECH'));});
test('LW007 Geo-Fanout behält Kandidaten privat ohne Kern-Fanout; Kernkonflikt sperrt Datei',async()=>{const k='LW_007',r=row(k,'SYN-CASE',{ANTWORT_ID:'SYN-ANSWER',IST_KUENDIGUNG:'1',MAKO_PLZ:'01067',MAKO_ORT:'Synthetischer Ort A'}),p=(await parse(k,[r,{...r,MAKO_PLZ:'01069',MAKO_ORT:'Synthetischer Ort B'},r])).partition,c=cube([p]);assert.equal(p.rows.length,2);assert.equal(query(c.sources[k],k).count,1);assert.equal(query(c.sources[k],k).answers,1);assert.equal(query(c.sources[k],k).cancellations,1);assert.ok(!JSON.stringify(c).includes('01067'));await assert.rejects(parse(k,[r,{...r,MAKO_PLZ:'01069',ANTWORT_STATUS:'SYN-CONFLICT'}]),/Widersprüchliche/);});
test('Fortlaufende Abschnittsberechnung entspricht Stapelberechnung; Rohfilter auf Kindrolle bleiben korreliert',async()=>{const parts=[];for(const [id,direction]of [['SYN-A','IN'],['SYN-B','OUT']])parts.push(known((await parse('LW_006',[row('LW_006',id,{KUENDIGUNG_ID:id+'-K',ANTWORT_ID:id+'-A',RICHTUNG_EINGEHEND:direction})])).partition,'2026-12-09'));const batch=cube(parts),ordered=out('lw-model').lwSession([],0,true);parts.forEach(p=>ordered.add([p]));assert.deepEqual(ordered.finish(),batch);assert.equal(query(batch.sources.LW_006,'LW_006',{filters:{direction:['IN']}}).count,1);});
test('Lokaler Beobachtungsnachweis bindet Originalhash und schaltet nur belegte Snapshotvergleiche frei',async()=>{const parts=[known((await parse('LW_002',[row('LW_002','SYN-A'),row('LW_002','SYN-B')])).partition,'2026-12-09'),known((await parse('LW_002',[row('LW_002','SYN-B'),row('LW_002','SYN-C')])).partition,'2026-12-16')].map((p,i)=>({...p,provenanceHash:String(i+1).repeat(64)}));const observations=parts.map((p,i)=>({sourceAsOf:p.source.sourceAsOf,hash:p.provenanceHash,date:i?'2026-12-14':'2026-12-07',reason:'Synthetischer lokal geprüfter Beobachtungsnachweis',at:p.knownAt})),s=out('lw-model').lwSession([],0,false,observations);s.add(parts);const source=s.finish().sources.LW_002,m=out('lw-query').movements(source,'LW_002',{});assert.deepEqual(source.provenance.unconfirmedSnapshots,[]);assert.deepEqual(source.observed,['2026-12-07','2026-12-14']);assert.deepEqual([m.before,m.current,m.incoming,m.outgoing,m.net],[2,2,1,1,0]);});
test('Native Uploadsuffixe, Alt-Leerzeichen und REF-Namenskonvention behalten eindeutige Quellenidentität',async()=>{const {identity}=out('schema');for(const n of ['LW_007_EINGEHENDE_KUENDIGUNGEN_ 2026-12-07.csv','LW_007_EINGEHENDE_KUENDIGUNGEN _BASE_2026-12-07 (1).csv','LW_007_EINGEHENDE_KUENDIGUNGEN_2026-12-07(2).csv'])assert.equal(identity(n)?.kind,'LW_007',n);for(const n of ['Prozess-Status_20261207_120000.csv','REF_001_2026-12-07.csv','REF_001_PROZESS_STATUS_2026-12-07.csv','REF_001_PROZESSSTATUS_2026-12-07.csv'])assert.equal(identity(n)?.kind,'REF_001',n);});
test('Windows1252-Abschnittsimport und Abbruch vor Indexaktivierung erhalten Original und alten Stand',async()=>{const k='LW_003',text=csv(k,[row(k,'SYN-ENC',{SPARTE:'Wärme',PROZESS:'Synthetische Wärme; "Zitat"\r\nzweite Zeile'})]),file=new File([Buffer.from(text,'latin1')],name(k)),folder=memory(),ledger=await new KaLedger(folder).open(),res=await parseFile(file,(t,s)=>ledger.stage(t,s));assert.equal(res.parsed.encoding,'Windows-1252');await ledger.import(res.parsed,false,res.payload);assert.equal(cell(k,(await ledger.load(ledger.entries[0])).rows[0],'SPARTE'),'Wärme');const bytesBefore=await file.arrayBuffer();await assert.rejects(parseFile(new File([csv(k,[row(k,'SYN-NEW')])],name(k,'2026-12-14')),async()=>{throw new DOMException('Abbruch','AbortError');}),{name:'AbortError'});assert.equal((await new KaLedger(folder).open()).entries.length,1);assert.deepEqual(await file.arrayBuffer(),bytesBefore);});
test('Vollsicherung ignoriert nicht aktivierte verwaiste Programmabschnitte, ohne sie oder Originale zu löschen',async()=>{const folder=memory(),ledger=await new KaLedger(folder).open(),file=new File([csv('LW_003',[row('LW_003','SYN-BACKUP')])],name('LW_003')),p=await parseFile(file,(t,s)=>ledger.stage(t,s));await ledger.import(p.parsed,false,p.payload);const orphan='ka-part-'+'f'.repeat(64)+'.json';folder.files.set(orphan,'unvollständig');const target=memory();await out('full-backup').fullBackup(folder,undefined,target,'0.5.1');assert.ok(folder.files.has(orphan));assert.ok(![...target.files.keys()].some(n=>n.includes(orphan)));const restored=memory();await out('full-backup').fullRestore(target,restored);assert.equal((await new KaLedger(restored).open()).entries.length,1);});
test('Quellvertrag unterscheidet fehlende Spalte, leeren Wert, ungültige Daten und deutsche Zahlen/Zeitstempel',async()=>{const p=(await parse('LW_005',[row('LW_005','SYN-TYPES',{AUFTRAG_BIS_ANTWORT_STD:'1.234,5',AA_GEMELDETER_BEGINN:'2027-01-01',CRM_ANGELEGTAM:'2026-11-01 10:30:00'})])).partition,{availability}=out('schema'),r=p.rows[0];assert.equal(cell('LW_005',r,'AUFTRAG_BIS_ANTWORT_STD'),'1234.5');assert.equal(cell('LW_005',r,'CRM_ANGELEGTAM'),'2026-11-01T10:30:00');assert.equal(availability(p,r,'AA_GEMELDETER_BEGINN'), 'VALID');assert.equal(availability(p,r,'A_VERSAND'),'EMPTY');assert.equal(availability(p,r,'UNBEKANNT'),'NOT_COLLECTED');assert.equal(availability(p,r,'AA_GEMELDETER_BEGINN',()=>false),'INVALID');});
test('Negative belegte Dauern bleiben QS-Fehler statt Mittelwert; explizite Mehrfachreferenzflags bleiben sichtbar',async()=>{const p=known((await parse('LW_005',[row('LW_005','SYN-NEGATIVE',{AUFTRAG_BIS_ANTWORT_STD:'-12,5',DQ_A_MEHRERE_REFERENZEN:'True'})])).partition,'2026-12-09'),s=cube([p]).sources.LW_005,q=query(s,'LW_005');assert.equal(q.orderToAnswerHours,null);assert.equal(q.multipleReferences,1);assert.ok(q.conflicts>0);assert.equal(cell('LW_005',p.rows[0],'AUFTRAG_BIS_ANTWORT_STD'),'-12.5');});

test('LW003: vollständig gequotete Kopfzeile und fehlerhafte Felder in späterem Abschnitt bleiben ungültig', async () => {
  const fullHeader = headers003.join(';');
  const basename = name('LW_003', '2026-12-07', true);
  await assert.rejects(parseFile(new File(['"' + fullHeader + '";;\r\n'], basename), async () => {}),
    /Zeile 1:.*Erwartet: 19 oder 20 Felder; erkannt: 3/);

  const firstRows = Array.from({length: 80}, (_, i) =>
    row('LW_003', 'SYN-WRAPPED-' + i, { PROZESS: 'Zeile im Feld\r\n' + '.'.repeat(30_000) }));
  const wrapped = '"' + headers003.map(key => row('LW_003','SYN-BROKEN')[key] ?? '').join(';') + '";;\r\n';
  const file = new File([csv('LW_003', firstRows), wrapped], basename);
  let staged = 0;
  await assert.rejects(parseFile(file, async () => { staged++; }),
    /Zeile 162:.*Erwartet: 20; erkannt: 3/);
  assert.ok(staged > 0);
});

test('Statussuche wahrt Mehrdeutigkeit, Kontext und neueren Referenzstichtag bei Nachlieferung', async () => {
  const { lookupStatus, referenceFrom } = out('lw-status-library');
  const r = (id, name) => row('REF_001', id, { 'Prozess-Status_FS': name, Prozess_ID: 'SYN-PROC' });
  const a = r('SYN-REF-A', 'Synthetischer Status');
  const b = r('SYN-REF-B', 'Synthetischer Status');
  await assert.rejects(parse('REF_001', [a, a]), /eindeutige ProzessStatus_ID/);
  const recent = { ...(await parse('REF_001', [a, b], headers('REF_001'), '2026-12-07')).partition, knownAt: '2026-12-07T10:00:00.000Z' };
  const late = { ...(await parse('REF_001', [r('SYN-REF-ALTE', 'Alt')], headers('REF_001'), '2026-12-06')).partition, knownAt: '2026-12-08T10:00:00.000Z' };
  const library = referenceFrom([recent, late]);
  assert.equal(library.revision, '2026-12-07');
  assert.equal(lookupStatus(library, 'SYN-REF-A', '', 'SYN-PROC').id, 'SYN-REF-A');
  assert.equal(lookupStatus(library, 'SYN-REF-A', '', 'SYN-ANDERER-PROZESS'), null);
  assert.equal(lookupStatus(library, '', 'Synthetischer Status', 'SYN-PROC'), null);
});

test('Zeitbericht enthält weder Dateinamen noch Daten- und Geschäftsvolumen', () => {
  const { supportTiming } = out('io-metrics');
  const summary = supportTiming({
    version: 1, program: '0.5.1', id: 'SYN-RUN', status: 'BLOCK', ms: 23.45, heartbeatMaxMs: null,
    currentFile: 'SYN-PRIVAT.csv', note: 'SYN-PRIVAT', files: 90000, processed: 90000,
    phases: [{ phase: 'SYN-PRIVAT', rows: 90000, readBytes: 80300 }],
  });
  assert.deepEqual(summary, {
    schemaVersion: 2, programVersion: '0.5.1', status: 'BLOCK', failureClass: 'BLOCKED',
    durationMs: 23, maxHeartbeatDelayMs: null, displayElapsedMs: null,
    phases: [{code:'OTHER',startOffsetMs:null,endOffsetMs:null,lastConfirmedOffsetMs:null,status:null,
      durationMs:null,ioElapsedMs:null,maxIoMs:null,workerElapsedMs:null,progressUnit:null}],
    measurement: 'Zeitmessung der Anwendung im Browser; keine Speichermessung',
  });
  assert.doesNotMatch(JSON.stringify(summary), /SYN-|90000|80300/);
});

test('Dateibasierter LW003-Schlüsselabgleich dedupliziert Abschnitte exakt und prüft Konflikte', async () => {
  const fs = require('node:fs/promises');
  const { tmpdir } = require('node:os');
  const { join } = require('node:path');
  const { scratch } = require('./fs-scratch.cjs');
  const target = await fs.mkdtemp(join(tmpdir(), 'ewd-spill-test-'));
  try {
    const k = 'LW_003';
    const original = row(k, 'SYN-RERUN', { PROZESS: 'Synthetischer Vorgang' });
    const filler = Array.from({ length: 95 }, (_, i) => row(k, 'SYN-' + i, { PROZESS: 'ä'.repeat(25_000) }));
    const store = await new KaLedger(memory()).open();
    const makeFile = last => new File([csv(k, [original, ...filler, last])], name(k));
    const valid = await parseFile(makeFile(original), (text, segment) => store.stage(text, segment),
      undefined, undefined, scratch(target));
    assert.deepEqual(await fs.readdir(target), []);
    assert.ok(valid.parsed.segments.length > 1);
    assert.equal(valid.parsed.readRows, 97);
    assert.equal(valid.parsed.storedRows, 96);
    assert.equal(valid.parsed.duplicates, 1);
    const imported = await store.import(valid.parsed, false, valid.payload);
    await store.verify(imported.entry);

    await assert.rejects(parseFile(makeFile({ ...original, SPARTE: 'Gas' }), async () => {},
      undefined, undefined, scratch(target)), /Widersprüchliche Kernattribute/);
    assert.equal(store.active().length, 1);
    assert.deepEqual(await fs.readdir(target), []);
  } finally { await fs.rm(target, { recursive: true, force: true }); }
});

test('Nur bestätigte EBD-Antworten begründen eine Marktentscheidung ohne manuelles Mapping', async () => {
  const values = {
    IST_KUENDIGUNG: '1', ANTWORT_ID: 'SYN-A1', ANTWORT_ENDE: '01.02.2027',
    EBD_TEXTQUELLE: 'Synthetische Prüfquelle', EBD_FACHLICHES_ERGEBNIS: 'ZUSTIMMUNG',
    EBD_QUELLENPRUEFUNG: 'BESTÄTIGT', EBD_CODE_PRUEFUNG: 'BESTÄTIGT',
  };
  const make = async rows => {
    const input = known((await parse('LW_007', rows)).partition, '2026-12-09');
    return query(cube([input]).sources.LW_007,'LW_007');
  };
  const agreed = await make([row('LW_007','SYN-ORDER',values)]);
  assert.equal(agreed.confirmed, 1);
  assert.equal(agreed.endEligible, 1);
  const unsure = await make([row('LW_007','SYN-ORDER',{...values, EBD_CODE_PRUEFUNG:'offen'})]);
  assert.equal(unsure.confirmed, 0);
  assert.equal(unsure.endEligible, 0);
  const conflict = await make([row('LW_007','SYN-ORDER',values),
    row('LW_007','SYN-ORDER',{...values, ANTWORT_ID:'SYN-A2', EBD_FACHLICHES_ERGEBNIS:'ABLEHNUNG'})]);
  assert.equal(conflict.confirmed, 0);
  assert.equal(conflict.unclear, 1);
});

test('Ein in einem sichtbaren Originalfeld wiederholter privater Hauptschlüssel wird nicht offengelegt', async () => {
  const id = 'SYN-VERTRAULICH-HAUPTOBJEKT';
  const parsed = await parse('LW_003',[row('LW_003',id,{ SENDER:'Marktpartner ' + id, KURZBEZEICHNUNG:id })]);
  const result = cube([known(parsed.partition,'2026-12-09')]);
  assert.ok(!JSON.stringify(result).includes(id));
  assert.equal(query(result.sources.LW_003,'LW_003').count,1);
  const short = await parse('LW_003',[row('LW_003','XY7',{SENDER:'xy7',KURZBEZEICHNUNG:'XY7'})]);
  const shortResult = cube([known(short.partition,'2026-12-09')]);
  assert.doesNotMatch(JSON.stringify(shortResult), /\bxy7\b/i);
  assert.equal(query(shortResult.sources.LW_003,'LW_003').count,1);
});

test('REF65 erkennt widersprüchliche Gruppenbezüge auch zwischen geprüften CSV-Abschnitten', async () => {
  const rows = Array.from({length:92}, (_, i) => row('REF_001','SYN-STATUS-' + i,{
    Prozess_ID:'SYN-PROZESS', 'Prozess':'Synthetischer Prozess',
    ProzessGruppen_ID:i===91?'SYN-GRUPPE-B':'SYN-GRUPPE-A',
    'Kurzbezeichnung':'.'.repeat(26000),
  }));
  const file = new File([csv('REF_001',rows)],'Prozess-Status_20261207_120000.csv');
  assert.ok(file.size > 2 * 1024 * 1024);
  await assert.rejects(parseFile(file,async()=>{}), /Widersprüchliche Prozess-, Gruppen- oder Tabellenzuordnung/);
});

test('Kombinierte synthetische Fachquellen nutzen passende REF-Rollen und geprüfte EBD-Antworten', async () => {
  const fs = require('node:fs/promises');
  const { join } = require('node:path');
  const { tmpdir } = require('node:os');
  const { generateMixed } = require('../scripts/fixtures-lw052-mixed.cjs');
  const { companionSources } = require('../scripts/fixtures-lw052-volume.cjs');
  const target = await fs.mkdtemp(join(tmpdir(),'ewd-linked-reference-'));
  try {
    const { files } = await generateMixed(target,18,{matchedReference:true});
    const ref = companionSources().find(([name])=>name.startsWith('Prozess-Status_'));
    const decode = async (name,text,day)=>known((await parseCSV(name,new TextEncoder().encode(text).buffer)).partition,day);
    const parts = [await decode(...ref,'2026-12-07')];
    for (const name of files) {
      const readback=await fs.readFile(join(target,name),'utf8');
      parts.push(await decode(name,readback,name.includes('_BASE_')?'2026-11-17':'2026-11-24'));
    }
    const report=cube(parts);
    for (const source of ['LW_006','LW_007']) {
      const values=query(report.sources[source],source);
      assert.equal(values.count,18,source);
      assert.equal(values.confirmed,6,source);
      assert.equal(values.rejected,6,source);
      assert.equal(values.unclear,6,source);
      assert.equal(values.referenceMissing,0,source);
    }
    assert.ok(report.sources.LW_002.states.some(state=>state.dims.processGroup.includes('Synthetische Fachgruppe LW_002')));
  } finally { await fs.rm(target,{recursive:true,force:true}); }
});
