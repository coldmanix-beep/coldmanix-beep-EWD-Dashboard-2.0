'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,prepare,choose,click,panel,saved,rejectCubeHydration,assertNoCubeHydration}=require('./browser-harness.cjs');
const fs=require('node:fs/promises');
const {execFileSync}=require('node:child_process');
const {seedFromFiles}=require('./browser-harness.cjs');
const scale=process.env.EWD_LP1_SCALE;
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');

test('Synthetische KA001-Freigabe verwendet den Rechnungsindex und erreicht den Viewer',{timeout:scale?(process.env.EWD_KA053_SCALE_DELTA==='1'?3600000:1800000):60000},async()=>{
  const env=await environment();
  let peakChromiumRss=0;
  const heaps=[];
  async function watchHeap(page,role){
    if(!scale)return;
    const session=await page.context().newCDPSession(page);
    const stats={role,samples:0,errors:0,usedSize:null,totalSize:null,backingStorageSize:null};
    let active=false,pending=Promise.resolve();
    const timer=setInterval(()=>{
      if(active)return;active=true;
      pending=session.send('Runtime.getHeapUsage').then(value=>{
        stats.samples++;
        for(const key of ['usedSize','totalSize','backingStorageSize'])if(typeof value[key]==='number')stats[key]=Math.max(stats[key]??0,value[key]);
      }).catch(()=>{stats.errors++;}).finally(()=>{active=false;});
    },2000);
    heaps.push({stats,async close(){clearInterval(timer);await pending;await session.detach();}});
  }
  const sampler=scale?setInterval(()=>{
    const rss=execFileSync('ps',['-eo','rss,comm'],{encoding:'utf8'}).split('\n').filter(line=>/chromium/.test(line)).reduce((sum,line)=>sum+Number(line.trim().split(/\s+/)[0])*1024,0);
    peakChromiumRss=Math.max(peakChromiumRss,rss);
  },2000):undefined;
  try{
    const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-KA053-SPILL';
    await rejectCubeHydration(context);
    const rows=Array.from({length:123},(_,i)=>values.invoice('SYN-E2E-'+i,'SYN-A-'+i,'SYN-V-'+i,'02.11.2026',{
      EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',
    }));
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await admin.evaluate(()=>{
      history.replaceState(null,'','?synthetic-ka001-spill=1');
      const send=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(task,...options){
        if(task && 'month' in task) throw new Error('Der alte Analyseworker darf im synthetischen Pfad nicht starten.');
        return send.call(this,task,...options);
      };
    });
    let expected=123;
    if(scale){
      const fixture=JSON.parse(await fs.readFile(scale,'utf8'));
      assert.equal(fixture.bytes,150036112);assert.equal(fixture.rows,456704);
      const verification=JSON.parse(await fs.readFile(require('node:path').join(process.env.EWD_P31_DIST,'Verification.json'),'utf8'));
      assert.equal(verification.sourceDirty,false,'Großlauf benötigt ein Paket aus einem sauberen Quellstand.');
      assert.equal(verification.sourceCommit,execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim());
      console.log(JSON.stringify({kind:'LP1-PROGRAM',commit:verification.sourceCommit,fingerprint:verification.calculationSourceFingerprint,fixture:fixture.sha256}));
      await prepare(admin,root,[]);await seedFromFiles(admin,root,[fixture.path]);
      expected=fixture.rows;
    }else await prepare(admin,root,[[name('KA_001','2026-12-07'),csv('KA_001',rows)]]);
    await choose(admin,root);
    await click(admin,'dashboard-root','Stammordner verbunden');
    await panel(admin,'wochenlauf');
    await watchHeap(admin,'Administration');
    const started=performance.now();
    await admin.locator('#week-run').click();
    await admin.waitForFunction(()=>/Version 1 automatisch veröffentlicht|Import angehalten/.test(document.querySelector('#status').textContent),undefined,{timeout:scale?1700000:60000}).catch(async error=>{
      console.error('Status:',await admin.locator('#status').innerText());
      console.error('Laufhinweise:',await admin.locator('#week-notes').innerText());
      throw error;
    });
    assert.match(await admin.locator('#status').innerText(),/Version 1 automatisch veröffentlicht/);
    console.log(JSON.stringify({kind:scale?'LP1-SCALE':'small',ms:performance.now()-started,expected}));
    assert.match(await admin.locator('#week-notes').innerText(),/Quellenübergreifende Verknüpfungen/);
    const snapshot=await saved(admin,root);
    const files=new Map(snapshot.results);
    const marker=JSON.parse([...files].find(([name])=>name.endsWith('.ok.json'))[1]);
    const release=JSON.parse(files.get('ka-view-'+marker.id+'.json'));
    assert.equal(release.kpi.periodBlocks.format,'ka-period-blocks-1');
    const {readPeriodGroups,queryCubeBlocks}=require('../dist/ka/test/cube-blocks.cjs');
    const reader={read:async name=>files.get(name)};
    const groups=await Array.fromAsync(readPeriodGroups(reader,release.kpi.periodBlocks));
    const year=groups.find(group=>group.period==='outputYear'&&group.prefix==='');
    assert.equal(year.values.issued,expected);
    assert.equal(year.values.contracts,scale?376245:123);
    if (scale) assert.equal(year.values.volumeCents,26717377467);
    if (!scale) {
      assert.equal(year.values.volumeCents,15187425);
      assert.equal(year.values.receivableCents,0);
      assert.equal(year.values.creditCents,0);
      assert.equal(year.values.averageCents,123475);
    }
    assert.equal(release.rows.at(-1).totals.KA_001,expected);
    if(!scale){
      assert.equal(release.rows.at(-1).deltaStock,123);
      const changes=await queryCubeBlocks(reader,release.kpi.cubeBlocks.KA_001,{from:'2026-12-07',to:'2026-12-07'},'changes');
      assert.deepEqual([changes.newIds,changes.updatedIds,changes.unchangedIds],[123,0,0]);
      for(const field of ['newInvoices','changedInvoices','amounts'])assert.equal(Object.hasOwn(release.rows.at(-1),field),false);
    }
    assert.deepEqual(Object.keys(release.kpi.series).sort(),['created','invoiceStats','output'].sort());
    if(scale){
      const daily=new Map();
      for(let index=0;index<456704;index++){
        const id=(index*65537+385053)%1000003;
        const day='2026-11-'+String(1+id%28).padStart(2,'0');
        daily.set(day,(daily.get(day)??0)+1);
      }
      assert.deepEqual(release.kpi.series.output.map(p=>({date:p.date,values:{issued:p.values.issued}})),[...daily].sort(([a],[b])=>a.localeCompare(b)).map(([date,issued])=>({date,values:{issued}})));
    }
    assert.equal(release.kpi.series.output.reduce((sum,p)=>sum+p.values.issued,0),expected);
    const viewer=await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
    await watchHeap(viewer,'Viewer');
    await choose(viewer,root);
    await click(viewer,'dashboard-root-read','Freigaben geprüft');
    await viewer.getByText(new Intl.NumberFormat('de-DE').format(expected),{exact:true}).first().waitFor({timeout:8000});
    if (scale) {
      await viewer.waitForFunction(rows=>document.querySelector('[data-measure="count"] strong')?.textContent===new Intl.NumberFormat('de-DE').format(rows),expected,{timeout:120000});
      assert.equal(await viewer.locator('[data-measure="contracts"] strong').innerText(),'376.245');
      assert.equal((await viewer.locator('[data-measure="volume"] strong').innerText()).replace(/\u00a0/g,' ').trim(),'267.173.774,67 €');
      await viewer.locator('#ka-filter-panel > summary').click();
      await viewer.locator('[data-dimension="sector"] summary').click();
      await viewer.getByLabel('Gas',{exact:true}).check();
      await viewer.waitForFunction(()=>document.querySelector('[data-measure="count"] strong')?.textContent==='152.237',undefined,{timeout:120000});
      await viewer.locator('[data-dimension="invoice"] summary').click();
      await viewer.getByLabel('Turnusrechnung',{exact:true}).check();
      // Independent oracle from the generator permutation, id%3===0 && id%4!==0.
      for(const [field,expected] of [['count','114.182'],['contracts','114.182'],['volume','66.795.089,72 €'],['median','15'],['p90','26']]){
        await viewer.waitForFunction(({field,expected})=>document.querySelector('[data-measure="'+field+'"] strong')?.textContent.replace(/\u00a0/g,' ').trim()===expected,{field,expected},{timeout:120000});
      }
      await viewer.locator('#ka-block-timeline > summary').click();
      await viewer.getByLabel('Zeitabschnitt',{exact:true}).selectOption('week');
      await viewer.waitForFunction(()=>{
        const rows=[...document.querySelectorAll('#ka-block-timeline tbody tr')].map(row=>[...row.querySelectorAll('td')].slice(0,4).map(cell=>cell.textContent.replace(/\u00a0/g,' ').trim()));
        return JSON.stringify(rows)===JSON.stringify([
          ['KW 45 / 2026','32.633','32.633','19.077.897,74 €'],
          ['KW 46 / 2026','27.176','27.176','15.894.603,65 €'],
          ['KW 47 / 2026','27.187','27.187','15.935.022,37 €'],
          ['KW 48 / 2026','27.186','27.186','15.887.565,96 €'],
        ]);
      },undefined,{timeout:120000});
    }
    if(scale && process.env.EWD_KA053_SCALE_DELTA==='1'){
      await prepare(admin,root,[[name('KA_001','2026-12-14'),csv('KA_001',[
        values.invoice('SYN-R-385053','SYN-A-CHANGED','SYN-V-NEW','26.11.2026',{
          BIS:'31.10.2026',EXPORT_TYP:'DELTA',RECHNUNGSSTATUS:'Gebucht',VERTRAGSART:'Belief_G',
          GESAMTRECHNUNG:'374,98',RESTBETRAG:'0,00',
        }),
      ])]]);
      const began=performance.now();
      await admin.locator('#week-run').click();
      await admin.waitForFunction(()=>/Version 2 automatisch veröffentlicht|Import angehalten/.test(document.querySelector('#status').textContent),undefined,{timeout:1700000});
      assert.match(await admin.locator('#status').innerText(),/Version 2 automatisch veröffentlicht/);
      console.log(JSON.stringify({kind:'LP1-SCALE-DELTA',ms:performance.now()-began}));
      await viewer.reload();await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
      for(const [field,expected] of [['count','456.704'],['contracts','376.245'],['volume','267.173.898,12 €']]){
        await viewer.waitForFunction(({field,expected})=>document.querySelector('[data-measure="'+field+'"] strong')?.textContent.replace(/ /g,' ').trim()===expected,{field,expected},{timeout:120000});
      }
      await viewer.locator('#ka-filter-panel > summary').click();
      await viewer.getByLabel('Quellstand',{exact:true}).selectOption('2026-12-07');
      await viewer.waitForFunction(()=>document.querySelector('[data-measure="volume"] strong')?.textContent.replace(/ /g,' ').trim()==='267.173.774,67 €',undefined,{timeout:120000});
      await viewer.locator('[data-dimension="sector"] summary').click();
      await viewer.getByLabel('Gas',{exact:true}).check();
      await viewer.locator('[data-dimension="invoice"] summary').click();
      await viewer.getByLabel('Turnusrechnung',{exact:true}).check();
      for(const [field,expected] of [['count','114.182'],['contracts','114.182'],['volume','66.795.089,72 €']]){
        await viewer.waitForFunction(({field,expected})=>document.querySelector('[data-measure="'+field+'"] strong')?.textContent.replace(/\u00a0/g,' ').trim()===expected,{field,expected},{timeout:120000});
      }
      await viewer.getByLabel('Quellstand',{exact:true}).selectOption('');
      for(const [field,expected] of [['count','114.181'],['contracts','114.181'],['volume','66.794.838,19 €']]){
        await viewer.waitForFunction(({field,expected})=>document.querySelector('[data-measure="'+field+'"] strong')?.textContent.replace(/\u00a0/g,' ').trim()===expected,{field,expected},{timeout:120000});
      }
    }
    if (!scale) {
      for (const cadence of ['week','month','year']) {
        await viewer.locator('#output-cadence').selectOption(cadence);
        await viewer.getByText('123',{exact:true}).first().waitFor({timeout:8000});
        const volume = viewer.locator('[data-kpi="KA-Q-OUTPUT-VOLUME"]');
        await volume.waitFor({state:'visible',timeout:8000});
        assert.match((await volume.innerText()).replace(/\u00a0/g,' '),/151\.874,25/);
      }
    }
    if(!scale){
      await prepare(admin,root,[[name('KA_001','2026-12-14'),csv('KA_001',[
        values.invoice('SYN-E2E-0','SYN-CHANGED-A','SYN-CHANGED-V','03.11.2026',{EXPORT_TYP:'DELTA',RECHNUNGSSTATUS:'Gebucht'}),
        values.invoice('SYN-NEW','SYN-A-NEW','SYN-V-NEW','03.11.2026',{EXPORT_TYP:'DELTA',RECHNUNGSSTATUS:'Gebucht'}),
      ])]]);
      await admin.locator('#week-run').click();
      await admin.waitForFunction(()=>/Version 2 automatisch veröffentlicht|Import angehalten|Quellenabdeckung/.test(document.querySelector('#status').textContent));
      assert.match(await admin.locator('#status').innerText(),/Version 2 automatisch veröffentlicht/,(await admin.locator('#week-notes').innerText()));
      const next=new Map((await saved(admin,root)).results);
      const releases=[...next].filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name)).map(([,text])=>JSON.parse(text));
      const latest=releases.sort((a,b)=>a.generation-b.generation).at(-1);
      assert.equal(latest.kpi.series.invoiceStats[0].values.invoiceStock,124);
      assert.equal(latest.rows.at(-1).deltaStock,124);
      const changes=await queryCubeBlocks({read:async name=>next.get(name)},latest.kpi.cubeBlocks.KA_001,{from:'2026-12-14',to:'2026-12-14'},'changes');
      assert.deepEqual([changes.newIds,changes.updatedIds,changes.unchangedIds],[1,1,0]);
      assert.deepEqual(latest.kpi.series.output.map(p=>p.values.issued),[122,2]);
      await viewer.reload();
      await choose(viewer,root);
      await click(viewer,'dashboard-root-read','Freigaben geprüft');
      const volume = viewer.locator('[data-kpi="KA-Q-OUTPUT-VOLUME"]');
      await volume.waitFor({state:'visible',timeout:8000});
      assert.match((await volume.innerText()).replace(/\u00a0/g,' '),/153\.109,00/);
    }
    if(scale){
      const sizes=await admin.evaluate(async root=>{
        const base=await(await navigator.storage.getDirectory()).getDirectoryHandle(root),results=await base.getDirectoryHandle('04_RELEASE');
        const reports=[];
        for await(const [name,handle] of results.entries())if(/^ka-view-[a-f0-9]{32}\.json$/.test(name)){
          const file=await handle.getFile(),release=JSON.parse(await file.text());
          const list=[];
          function collect(node){for(const blocks of Object.values(node.arrays))list.push(...blocks);if(node.history)collect(node.history);if(node.changes)collect(node.changes);}
          collect(release.kpi.cubeBlocks.KA_001.root);
          list.push(...release.kpi.periodBlocks.blocks);
          reports.push({generation:release.generation,manifestBytes:file.size,blockReferences:list.length,uniqueBlocks:new Set(list.map(block=>block.hash)).size,maxBlockBytes:Math.max(...list.map(block=>block.bytes)),indexedBytes:list.reduce((sum,block)=>sum+block.bytes,0)});
        }
        return reports.sort((a,b)=>a.generation-b.generation);
      },root);
      assert.ok(sizes.every(report=>report.maxBlockBytes<=8388608));
      console.log(JSON.stringify({kind:'LP1-BLOCKS',releases:sizes}));
    }
    await assertNoCubeHydration(context);
    assert.deepEqual(env.errors,[]);
  }finally{
    if(sampler)clearInterval(sampler);
    for(const heap of heaps)await heap.close().catch(()=>{heap.stats.errors++;});
    if(scale){
      console.log(JSON.stringify({peakChromiumRss,method:'Summe ps RSS aller Chromium-Prozesse im 2s-Intervall, geteilte Seiten mehrfach enthalten'}));
      console.log(JSON.stringify({kind:'LP1-HEAP',pages:heaps.map(heap=>heap.stats),method:'Höchste beobachtete CDP Runtime.getHeapUsage-Werte je Anwendungsseite im 2s-Intervall; keine getrennte Worker-Heap-Messung, kurze Spitzen unbekannt.'}));
    }
    await env.close();
  }
});

test('KA001 zeigt exakte Periodenwerte über Wochen, Monate und Jahreswechsel',{timeout:180000},async()=>{
  const env=await environment();
  try{
    const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-KA053-PERIODS';
    await rejectCubeHydration(context);
    // Independent oracle. Two invoices share A in 2025, two share B in January.
    const specification=[
      ['1','A','29.12.2025','28.12.2025','100,00'],
      ['2','A','31.12.2025','28.12.2025','200,00'],
      ['3','B','05.01.2026','31.12.2025','300,00'],
      ['4','B','08.01.2026','01.01.2026','400,00'],
      ['5','C','02.02.2026','24.01.2026','500,00'],
      ['6','D','09.02.2026','29.01.2026','600,00'],
    ];
    const rows=specification.map(([id,contract,day,bis,amount])=>values.invoice('SYN-P-'+id,'SYN-A-'+id,'SYN-V-'+contract,day,{
      BIS:bis,EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',GESAMTRECHNUNG:amount,RESTBETRAG:'0,00',
    }));
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await admin.evaluate(()=>{
      history.replaceState(null,'','?synthetic-ka001-spill=1');
      const send=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(task,...args){
        if(task && 'month' in task)throw Error('Alt-Analyseworker unerwartet');
        return send.call(this,task,...args);
      };
    });
    await prepare(admin,root,[[name('KA_001','2026-12-07'),csv('KA_001',rows)]]);
    await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    const stored=new Map((await saved(admin,root)).results);
    const published=[...stored].filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name)).map(([,text])=>JSON.parse(text))[0];
    const parsed=await require('../dist/ka/test/schema.cjs').parseCSV(name('KA_001','2026-12-07'),new TextEncoder().encode(csv('KA_001',rows)).buffer);
    const reference=require('../dist/ka/test/kpi.cjs').kpiSession({}, {openEnd:true,finance:require('../dist/ka/test/finance.cjs').kaFinanceV2});
    reference.add([parsed.partition]);const expectedReport=reference.finish().report;
    for(const dataset of ['output','created','invoiceStats'])assert.deepEqual(published.kpi.series[dataset],expectedReport.series[dataset],dataset);
    const viewer=await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
    await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
    const cases=[
      {cadence:'week',from:'02.02.2026',to:'08.02.2026',count:'1',contracts:'1',volume:'500,00 €',median:'9'},
      {cadence:'month',from:'01.02.2026',to:'28.02.2026',count:'2',contracts:'2',volume:'1.100,00 €',median:'10'},
      {cadence:'year',from:'01.01.2026',to:'31.12.2026',count:'4',contracts:'3',volume:'1.800,00 €',median:'8'},
      {cadence:'year',from:'01.01.2025',to:'31.12.2025',count:'2',contracts:'1',volume:'300,00 €',median:'2'},
    ];
    for(const selection of cases){
      await viewer.locator('#output-cadence').selectOption(selection.cadence);
      await viewer.locator('#from').fill(selection.from);
      await viewer.locator('#to').fill(selection.to);
      for(const field of ['count','contracts','volume','median']){
        await viewer.waitForFunction(({field,expected})=>{
          const node=document.querySelector('[data-measure="'+field+'"] strong');
          return node?.textContent.replace(/\u00a0/g,' ').trim()===expected;
        },{field,expected:selection[field]});
      }
      await viewer.locator('#ka-block-timeline > summary').click();
      await viewer.waitForFunction(({count,contracts,volume,median})=>{
        const rows=[...document.querySelectorAll('#ka-block-timeline tbody tr')];
        if(rows.length!==1)return false;
        const cells=[...rows[0].querySelectorAll('td')].map(cell=>cell.textContent.replace(/\u00a0/g,' ').trim());
        return cells[1]===count&&cells[2]===contracts&&cells[3]===volume&&cells[7]===median;
      },selection);
    }
    if(process.env.EWD_P31_SCREENSHOTS){
      await fs.mkdir(process.env.EWD_P31_SCREENSHOTS,{recursive:true});
      await viewer.locator('#ka-block-timeline').screenshot({path:require('node:path').join(process.env.EWD_P31_SCREENSHOTS,'ka001-block-periods.png'),animations:'disabled'});
    }
    for(const width of [390,768,1366]){
      await viewer.setViewportSize({width,height:900});
      await viewer.waitForFunction(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1&&
        [...document.querySelectorAll('.ka-metric')].every(card=>card.scrollWidth<=card.clientWidth+1));
    }
    await viewer.locator('#ka-block-period-comparison > summary').click();
    await viewer.getByLabel('Vergleichsart',{exact:true}).selectOption('month');
    await viewer.getByLabel('Berichtsperiode',{exact:true}).locator('option[value="2026-02-01"]').waitFor({state:'attached'});
    await viewer.getByLabel('Berichtsperiode',{exact:true}).selectOption('2026-02-01');
    await viewer.getByLabel('Vergleichsperiode',{exact:true}).selectOption('2026-01-01');
    await viewer.waitForFunction(()=>{
      const rows=[...document.querySelectorAll('#ka-block-period-comparison tbody tr')].map(row=>[...row.querySelectorAll('td')].slice(0,4).map(cell=>cell.textContent.replace(/\u00a0/g,' ').trim()));
      return [['Rechnungen','2','2','0'],['Verträge','1','2','1'],['Rechnungsvolumen','700,00 €','1.100,00 €','400,00 €'],['Median der Latenz','6','10','4']]
        .every(expected=>rows.some(actual=>JSON.stringify(actual)===JSON.stringify(expected)));
    });
    await assertNoCubeHydration(context);
    assert.deepEqual(env.errors,[]);
  }finally{await env.close();}
});

test('KA001 unterscheidet einen bestätigten Output-Nullbestand von fehlenden Daten',{timeout:90000},async()=>{
  const env=await environment();
  try{
    const context=await env.launch('de-DE'),admin=context.pages()[0],root='SYN-KA053-ZERO';
    await rejectCubeHydration(context);
    const rows=[
      values.invoice('SYN-N1','SYN-A1','SYN-V1','02.11.2026',{EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Erstellt'}),
      values.invoice('SYN-N2','SYN-A2','SYN-V2','03.11.2026',{EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Storniert'}),
      values.invoice('SYN-N3','SYN-A3','SYN-V3','15.12.2026',{EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht'}),
    ];
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await admin.evaluate(()=>{
      history.replaceState(null,'','?synthetic-ka001-spill=1');
      const send=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(task,...args){if(task&&'month' in task)throw Error('Alt-Analyseworker unerwartet');return send.call(this,task,...args);};
    });
    const file=name('KA_001','2026-12-07'),text=csv('KA_001',rows);
    await prepare(admin,root,[[file,text]]);await choose(admin,root);await click(admin,'dashboard-root','Stammordner verbunden');await panel(admin,'wochenlauf');
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');
    const stored=new Map((await saved(admin,root)).results);
    const published=[...stored].filter(([name])=>/^ka-view-[a-f0-9]{32}\.json$/.test(name)).map(([,text])=>JSON.parse(text))[0];
    const parsed=await require('../dist/ka/test/schema.cjs').parseCSV(file,new TextEncoder().encode(text).buffer);
    const reference=require('../dist/ka/test/kpi.cjs').kpiSession({}, {openEnd:true,finance:require('../dist/ka/test/finance.cjs').kaFinanceV2});
    reference.add([parsed.partition]);const expected=reference.finish().report;
    for(const dataset of ['output','created','invoiceStats'])assert.deepEqual(published.kpi.series[dataset],expected.series[dataset],dataset);
    const viewer=await context.newPage();await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
    await choose(viewer,root);await click(viewer,'dashboard-root-read','Freigaben geprüft');
    await viewer.waitForFunction(()=>document.querySelector('[data-measure="count"] strong')?.textContent==='0'&&document.querySelector('[data-measure="contracts"] strong')?.textContent==='0');
    await assertNoCubeHydration(context);assert.deepEqual(env.errors,[]);
  }finally{await env.close();}
});
