const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const {lwProfiles}=require('../dist/ka/test/export-contract.cjs');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',chromiumSandbox:true});
try{const p=await browser.newPage({offline:true});p.on('pageerror',console.error);await p.goto(require('url').pathToFileURL(process.cwd()+'/EWD-LW-Praxistest-04.html').href);
const files=lwProfiles.map(x=>{const cols=x.revisions[0].columns;return {name:x.exportName+'_BASE_2026-12-01.csv',mimeType:'text/csv',buffer:Buffer.from([cols.join(';'),...['Strom','Gas'].map((s,i)=>cols.map(c=>c===x.key?'000'+(i+1):c===x.creationField?(x.dateFormat==='ISO'?'2026-01-01':'01.01.2026 12:34:56'):c==='SPARTE'?s:c==='CRM_KATEGORIE'?'E02':c==='IST_KUENDIGUNG'?'1':'').join(';'))].join('\r\n')+'\r\n')}})
await p.setInputFiles('#files',files);await p.click('#start');await p.waitForFunction(()=>!document.querySelector('#start').disabled);console.log(await p.innerText('#msg'));assert.deepEqual(await p.locator('strong').allTextContents(),Array(5).fill('2'));
await p.selectOption('#sector','Gas');await p.click('#filter');await p.waitForFunction(()=>!document.querySelector('#start').disabled);assert.deepEqual(await p.locator('strong').allTextContents(),Array(5).fill('1'));await p.click('#reset');await p.waitForLoadState();assert.equal(await p.locator('strong').count(),0);console.log('PASS');
}finally{await browser.close()}})()
