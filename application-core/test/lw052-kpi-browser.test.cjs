'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { golden, expected } = require('./lw052-kpi-fixture.cjs');
const { environment, prepare, choose, click } = require('./browser-harness.cjs');
const { analysisSession } = require('../dist/ka/test/analysis.cjs');
const { makeDraft, publish } = require('../dist/ka/test/publication.cjs');
const { copySlices, sliceName } = require('../dist/ka/test/lw-sliced-history.cjs');

const fmt = new Intl.NumberFormat('de-DE',{minimumFractionDigits:0,maximumFractionDigits:2});
const sha = value => createHash('sha256').update(value).digest('hex');

test('Alle 78 gebundenen Widgets im echten Viewer zeigen unabhängige Sollwerte oder explizit n/a', {timeout:180_000}, async () => {
  const { cube } = await golden();
  const files = new Map(), slicedLw = [];
  for (const [source, original] of Object.entries(cube.sources)) {
    const { states, cohorts, ...metadata } = original;
    const slices = [];
    for (let offset=0;offset<cohorts.length;offset+=2) {
      const body = JSON.stringify({ ...original, rows:offset === 0 ? original.rows : 0,
        excluded:offset === 0 ? original.excluded : 0, cohorts:cohorts.slice(offset,offset+2) });
      const hash=sha(body);
      files.set(sliceName(hash),body);
      slices.push({hash,bytes:Buffer.byteLength(body)});
    }
    slicedLw.push({source,metadata,slices});
  }
  const audit = analysisSession('2026-11');
  audit.add([{kind:'LW_003',execution:'2026-11-30',rows:[]}]);
  const privateFiles=new Map(files);files.clear();const privateFolder={names:async()=>[...privateFiles.keys()],read:async name=>privateFiles.get(name)};
  const folder = { names:async()=>[...files.keys()], read:async name=>files.get(name),
    create:async (name,body)=> { assert.ok(!files.has(name)); files.set(name,body); } };
  await publish(folder,{...makeDraft(audit.finish(),'wide',{version:1,series:{}}),slicedLw:await Promise.all(slicedLw.map(index=>copySlices(privateFolder,folder,index)))});
  const env = await environment();
  try {
    const context = await env.launch('de-DE'), viewer = context.pages()[0], root = 'SYN-052-WIDGETS';
    await viewer.goto(env.url('04_RELEASE/Dashboard.html#wechsel'));
    await prepare(viewer,root,[]);
    await viewer.evaluate(async ({root,files})=>{
      const base = await (await navigator.storage.getDirectory()).getDirectoryHandle(root);
      const results = await base.getDirectoryHandle('04_RELEASE');
      for (const [name,text] of files) {
        const writer = await (await results.getFileHandle(name,{create:true})).createWritable();
        await writer.write(text);
        await writer.close();
      }
    },{root,files:[...files]});
    await choose(viewer,root);
    await click(viewer,'dashboard-root-read','Freigaben geprüft');
    let ready = 0, unavailable=0;
    for (const [board,values] of Object.entries(expected)) {
      const route = 'lw-00' + board.at(-1);
      await viewer.locator('#board nav a[href="#' + route + '"]').click();
      const last = board + '-K' + String(values.length).padStart(2,'0');
      try {
        await viewer.locator('#board [data-binding="' + last + '"] .lw-kpi-value').waitFor({state:'visible'});
      } catch (error) {
        throw new Error(`${last} auf ${new URL(viewer.url()).hash}: ${await viewer.locator('#board').innerText()}`, { cause: error });
      }
      assert.equal(await viewer.locator('#board [data-binding]').count(),values.length);
      for (const [index,value] of values.entries()) {
        const binding=board+'-K'+String(index+1).padStart(2,'0');
        const card=viewer.locator('[data-binding="'+binding+'"]');
        assert.ok(await card.locator('h3').isVisible(), binding + ' Titel');
        const text=await card.locator('.lw-kpi-value').innerText();
        if (value === null) {
          assert.equal(text,'Nicht verfügbar',binding);
          assert.match(await card.innerText(),/zurückgestellt|Entwicklungsstufe|Lieferende/,binding);
          unavailable++;
        }
        else { assert.equal(text.replace(/^Gefilterte Hauptobjekte: /,''),fmt.format(value),binding); ready++; }
      }
      for (const width of [1366,1920]) for (const zoom of [1,1.25]) {
        await viewer.setViewportSize({width,height:900});
        const layout = await viewer.evaluate(async zoom => {
          document.body.style.zoom=String(zoom);
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          return {pageOverflows:document.documentElement.scrollWidth>document.documentElement.clientWidth+2,
            clipped:[...document.querySelectorAll('#board .lw-kpi-value')].filter(cell=>cell.scrollWidth>cell.clientWidth+2).length};
        },zoom);
        assert.deepEqual(layout,{pageOverflows:false,clipped:0},`${board}, Breite ${width}, Zoom ${zoom}`);
      }
      await viewer.locator('body').evaluate(body=>{body.style.zoom='1';});
    }
    assert.equal(ready,73);
    assert.equal(unavailable,5);
    await viewer.locator('#board nav a[href="#lw-003"]').click();
    const population = viewer.locator('[data-binding="LW3-K01"] .lw-kpi-value');
    await population.waitFor();
    await viewer.getByText('Fachfilter öffnen', { exact:true }).click();
    await viewer.locator('summary').filter({ hasText:/^Sparte ·/ }).click();
    await viewer.getByLabel('Gas', { exact:true }).check();
    await viewer.waitForFunction(()=>document.querySelector('[data-binding="LW3-K01"] .lw-kpi-value')?.textContent==='3');
    assert.ok(await viewer.getByLabel('Gas', { exact:true }).isChecked());
    assert.ok(await viewer.getByLabel('Strom', { exact:true }).isVisible());
    await viewer.getByRole('button',{name:'Filter zurücksetzen',exact:true}).click();
    await viewer.waitForFunction(()=>document.querySelector('[data-binding="LW3-K01"] .lw-kpi-value')?.textContent==='6');
    await viewer.getByLabel('Vergleichsstand',{exact:true}).selectOption('');
    await viewer.waitForFunction(()=>document.querySelector('[data-binding="LW3-K12"] .lw-kpi-value')?.textContent==='Nicht verfügbar');
    assert.equal(await population.innerText(),'6');
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
  } finally { await env.close(); }
});
