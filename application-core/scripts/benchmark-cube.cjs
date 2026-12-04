'use strict';
const {performance}=require('node:perf_hooks');
const {cubeSession,queryCube,groupCube,movementCube}=require('../dist/ka/test/cube.cjs');
const {parseCSV}=require('../dist/ka/test/schema.cjs');
const {csv,name,values}=require('./fixtures-ka.cjs');
const fs=require('node:fs');
(async()=>{
 const session=cubeSession(),start=performance.now();let raw=0;const weeks=156,contracts=1000;
 for(let w=0;w<weeks;w++){
  const day=new Date(Date.UTC(2026,0,5+w*7)).toISOString().slice(0,10);
  const rows=Array.from({length:contracts},(_,i)=>values.order('PRIVATE-A'+((i+w*7)%1500),'PRIVATE-V'+(i%600),{Gesellschaft:'Gesellschaft '+(i%8),Sparte:['Strom','Gas','Dienstleistung'][i%3],VertragVersion:'Version '+(i%7),Rechnungsart:i%2?'JVA':'SR',Fehlergrund:i%5?'':'Private Befund',Abrechnungssperre:i%4?'Nein':'Ja',Abrechnungsdatum:'01.01.2026','Überfällig Am':'02.01.2026'}));
  const text=csv('KA_003',rows);raw+=Buffer.byteLength(text);const p=await parseCSV(name('KA_003',day),new TextEncoder().encode(text).buffer);session.add([p.partition]);
 }
 const cube=session.finish(),source=cube.sources.KA_003,buildMs=performance.now()-start,times=[];
 for(let i=0;i<60;i++){const t=performance.now();const q={from:source.observed.at(-1),to:source.observed.at(-1),filters:{company:['Gesellschaft '+(i%8)],sector:['Strom','Gas']}};queryCube(source,q);groupCube(source,q,['company','version']);movementCube(source,q,source.observed[0],source.observed.at(-1));times.push(performance.now()-t);}
 times.sort((a,b)=>a-b);const result={program:process.env.EWD_TEST_PROGRAM ?? '0.4.7',environment:{node:process.version,platform:process.platform},synthetic:true,weeks,rows:contracts*weeks,inputBytes:raw,buildMs,cells:source.cells.length,contractCohorts:source.contracts.length,entityCohorts:source.entities.length,releaseBytes:Buffer.byteLength(JSON.stringify(cube)),query:{count:times.length,medianMs:times[30],p95Ms:times[Math.ceil(times.length*.95)-1]},rssBytes:process.memoryUsage().rss};
 const rows=source.observed.map(date=>({date,totals:{KA_001:null,KA_003:1000,KA_005:null,KA_006:null},forecast:null,...Object.fromEntries(['deltaStock','matched001','matched006','multi','contractConflicts','unknownContract','dateChecks','invoiceMatches','invoiceConflicts','invoiceUnassigned','ageChecks'].map(key=>[key,null]))}));
 const built=await require('../dist/ka/test/publication.cjs').prepare({month:'2028-12',layout:'compact',rows,kpi:{version:2,profile:cube.profile,cube,series:{}}},1);
 fs.writeFileSync((process.env.EWD_LARGE_PACKAGE ?? '/tmp/ewd47-large-package.json'),JSON.stringify({format:'ewd-ka-view-package-1',marker:built.marker,payload:built.payload}));
 fs.writeFileSync(require('node:path').join(__dirname,'../../docs/' + (process.env.EWD_REPORT_PREFIX ?? 'P47') + '_PERFORMANCE.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
