'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment, prepare, choose, click, panel } = require('./browser-harness.cjs');
const { csv, name, row } = require('../scripts/fixtures-lw051.cjs');
const { files: ka } = require('../scripts/fixtures-profile.cjs');

const loopback = process.env.EWD_P31_MODE === 'loopback';

test('Zehn Leser bleiben am freigegebenen Stand und ein zweiter Schreiber wird ausgeschlossen', { timeout: 240_000, skip: !loopback }, async () => {
  const env = await environment();
  try {
    const context = await env.launch('de-DE'), admin = context.pages()[0], root = 'SYN-052-WRITER';
    await admin.goto(env.url('01_ADMIN/Admin.html'));
    await prepare(admin,root,ka);
    await choose(admin,root);
    await click(admin,'dashboard-root','Stammordner verbunden');
    await panel(admin,'wochenlauf');
    await admin.locator('#archive-exclusive').check();
    await click(admin,'week-run','Version 1 automatisch veröffentlicht');

    await context.addInitScript(() => {
      if (!location.pathname.endsWith('/Dashboard.html')) return;
      const get = FileSystemDirectoryHandle.prototype.getDirectoryHandle;
      window.privateAccess = [];
      FileSystemDirectoryHandle.prototype.getDirectoryHandle = function(name,options) {
        if (['02_IMPORT','03_DATA','06_ARCHIV','07_BACKUP'].includes(name)) {
          window.privateAccess.push(name);
          throw new DOMException('Privater Bereich', 'NotAllowedError');
        }
        return get.call(this,name,options);
      };
    });
    const viewers = await Promise.all(Array.from({length:10},async () => {
      const page = await context.newPage();
      await page.goto(env.url('04_RELEASE/Dashboard.html#ka'));
      await choose(page,root);
      await click(page,'dashboard-root-read','Freigaben geprüft');
      assert.match(await page.locator('#active').textContent(),/Version 1/);
      assert.equal(await page.evaluate(()=>window.pickMode),'read');
      assert.deepEqual(await page.evaluate(()=>window.privateAccess),[]);
      return page;
    }));

    const other = await context.newPage();
    await other.goto(env.url('01_ADMIN/Admin.html'));
    await other.evaluate(() => new Promise(resolve => {
      void navigator.locks.request('ewd-ka-write:03_DATA', () => new Promise(release => {
        window.unlock = release;
        resolve();
      }));
    }));
    await prepare(admin,root,[[name('LW_003','2026-12-07',true),csv('LW_003',[row('LW_003',0)])]]);
    await click(admin,'week-run','Ein anderes Fenster bearbeitet diesen Arbeitsstand');
    await other.evaluate(()=>window.unlock());
    await click(admin,'week-run','Version 2 automatisch veröffentlicht');
    for (const page of viewers) {
      assert.match(await page.locator('#active').textContent(),/Version 1/);
      assert.deepEqual(await page.evaluate(()=>window.privateAccess),[]);
    }
    await click(viewers[0],'refresh','Neue Freigabe verfügbar');
    const chosen = await viewers[0].locator('#versions option').filter({ hasText: 'Version 2' }).getAttribute('value');
    await viewers[0].locator('#versions').selectOption(chosen);
    await click(viewers[0],'switch','Gewählte Version angezeigt');
    assert.match(await viewers[0].locator('#active').textContent(),/Version 2/);

    await admin.setViewportSize({width:1366,height:768});
    await admin.locator('body').evaluate(body=>{body.style.zoom='1.25'});
    await admin.locator('a[href="#tarifmapping"]').focus();
    await admin.keyboard.press('Enter');
    await admin.locator('#tarifmapping h1').waitFor();
    assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth+2),true);
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
  } finally { await env.close(); }
});

test('Entpackte Programme starten offline über file:// ohne zusätzliche Laufzeitrequests', { timeout: 60_000, skip: loopback }, async () => {
  const env = await environment();
  try {
    const context = await env.launch('de-DE'), page = context.pages()[0];
    assert.match(env.url('START_HIER.html'),/^file:\/\//);
    await page.goto(env.url('START_HIER.html'));
    assert.match(await page.locator('h1').textContent(), /0\.5\.2/);
    await page.goto(env.url('01_ADMIN/Admin.html'));
    await page.locator('#cockpit h1').waitFor();
    await page.goto(env.url('04_RELEASE/Dashboard.html'));
    assert.match(await page.locator('#active').textContent(),/Noch keine Freigabe geöffnet/);
    assert.deepEqual(env.errors,[]);
    assert.deepEqual(env.external,[]);
  } finally { await env.close(); }
});
