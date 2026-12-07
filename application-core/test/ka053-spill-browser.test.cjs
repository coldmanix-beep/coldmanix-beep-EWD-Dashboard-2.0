'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,prepare,choose,click,panel,saved}=require('./browser-harness.cjs');
const fs=require('node:fs/promises');
const {seedFromFiles}=require('./browser-harness.cjs');
const scale=process.env.EWD_LP1_SCALE;
const {csv,name,values}=require('../scripts/fixtures-ka.cjs');

test('Synthetische KA001-Freigabe verwendet den Rechnungsindex und erreicht den Viewer',{timeout:scale?1800000:60000},async()=>{
  const env=await environment();
  try{
    const context=await env.launch('de-DE'), admin=context.pages()[0], root='SYN-KA053-SPILL';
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
      await prepare(admin,root,[]);await seedFromFiles(admin,root,[fixture.path]);
      expected=fixture.rows;
    }else await prepare(admin,root,[[name('KA_001','2026-12-07'),csv('KA_001',rows)]]);
    await choose(admin,root);
    await click(admin,'dashboard-root','Stammordner verbunden');
    await panel(admin,'wochenlauf');
    const started=performance.now();
    await admin.locator('#week-run').click();
    await admin.waitForFunction(()=>/Version 1 automatisch veröffentlicht|Import angehalten/.test(document.querySelector('#status').textContent),undefined,{timeout:scale?1700000:30000});
    assert.match(await admin.locator('#status').innerText(),/Version 1 automatisch veröffentlicht/);
    console.log(JSON.stringify({kind:scale?'LP1-SCALE':'small',ms:performance.now()-started,expected}));
    assert.match(await admin.locator('#week-notes').innerText(),/Synthetische Entwicklungsfreigabe/);
    const snapshot=await saved(admin,root);
    const files=new Map(snapshot.results);
    const marker=JSON.parse([...files].find(([name])=>name.endsWith('.ok.json'))[1]);
    const release=JSON.parse(files.get('ka-view-'+marker.id+'.json'));
    assert.equal(release.rows.at(-1).totals.KA_001,expected);
    assert.deepEqual(Object.keys(release.kpi.series),['invoiceStats','output']);
    assert.equal(release.kpi.series.output.reduce((sum,p)=>sum+p.values.issued,0),expected);
    const viewer=await context.newPage();
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#output'));
    await choose(viewer,root);
    await click(viewer,'dashboard-root-read','Freigaben geprüft');
    await viewer.getByText(new Intl.NumberFormat('de-DE').format(expected),{exact:true}).first().waitFor({timeout:8000});
    assert.deepEqual(env.errors,[]);
  }finally{await env.close();}
});
