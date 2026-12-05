'use strict';
// Synthetic register close to the existing 96-MiB boundary. No production input.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{performance}=require('node:perf_hooks');
const out=name=>require('../dist/ka/test/'+name+'.cjs');
const{parseCSV,cell}=out('schema'),{KaLedger}=out('ledger'),{fullBackup,fullRestore}=out('full-backup'),{kpiSession}=out('kpi'),{publish}=out('publication'),{calculate}=out('analysis'),{makeDraft}=out('publication'),{queryCube,groupCube}=out('cube');
const{csv,values}=require('./fixtures-ka.cjs'),{baseName}=require('./fixtures-base.cjs');
async function folder(root){await fs.mkdir(root,{recursive:true});return{names:()=>fs.readdir(root),read:name=>fs.readFile(path.join(root,name),'utf8'),create:async(name,text)=>{await fs.writeFile(path.join(root,name),text,{flag:'wx'});}};}
(async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'ewd048-base-volume-')),rowsCount=25000;
 const short=Array.from({length:rowsCount},(_,i)=>{
  const day=new Date(Date.UTC(2018,0,1+i%2922)),date=String(day.getUTCDate()).padStart(2,'0')+'.'+String(day.getUTCMonth()+1).padStart(2,'0')+'.'+day.getUTCFullYear();
  const iso=/^KW (\d{2}) \/ (\d{4})$/.exec(out('locale').isoWeek(day.toISOString().slice(0,10)));
  return values.invoice('SYN-R'+i,'SYN-A'+i,'SYN-V'+(i%12000),date,{JAHR:iso[2],KALENDERWOCHE:iso[1],EXPORT_TYP:'BASE',RECHNUNGSSTATUS:'Gebucht',BIS:date,ANGELEGTAM:date+' 09:00:00',GESAMTRECHNUNG:'100,00',RESTBETRAG:'-40,00',VERTRAGSART:i%2?'Belief_G':'Belief_S',LIEFERANT:'Beispielgesellschaft '+(i%6),VERTRAGSVERSION:'Version '+(i%5),EXPORT_GRUND:''});
 });
 const approximate=Buffer.byteLength(csv('KA_001',short)),padding=Math.floor((94*1024**2-approximate)/rowsCount);
 const sourceText=csv('KA_001',short.map(row=>({...row,EXPORT_GRUND:'S'.repeat(padding)})));let input=new TextEncoder().encode(sourceText).buffer;
 if(input.byteLength<=90*1024**2||input.byteLength>=96*1024**2)throw Error('Benchmarkklasse außerhalb des vorgesehenen Bereichs');
 const start=performance.now(),parsed=await parseCSV(baseName('KA_001','2026-11-30'),input),parsedAt=performance.now();
 const workspace=await folder(path.join(root,'data')),results=await folder(path.join(root,'results')),ledger=await new KaLedger(workspace).open();
 const stored=await ledger.import(parsed,false),storedAt=performance.now();
 const s=kpiSession();s.add([await ledger.load(stored.entry)]);const{report}=s.finish(),calculatedAt=performance.now();
 const draft=makeDraft(calculate([parsed.partition],'2026-11'),'compact',report),released=await publish(results,draft),publishedAt=performance.now();
 const backup=await folder(path.join(root,'backup'));await fullBackup(workspace,results,backup,'0.4.8');const savedAt=performance.now();
 const restored=await folder(path.join(root,'restored')),restoredResults=await folder(path.join(root,'restored-results'));await fullRestore(backup,restored,restoredResults);const restoredAt=performance.now();
 const reopened=await new KaLedger(restored).open();if((await reopened.load(reopened.active()[0])).rows.length!==rowsCount)throw Error('Wiederhergestellte Zeilen falsch');
 const again=await ledger.import(parsed,false);if(again.state!=='duplicate')throw Error('Wiederanlauf nicht idempotent');
 const times=[],cube=report.cube.sources.KA_001;
 for(let i=0;i<30;i++){const t=performance.now(),q={from:'2023-01-01',to:'2025-12-31',filters:{company:['Beispielgesellschaft '+i%6]}};queryCube(cube,q);groupCube(cube,q,['company','version']);times.push(performance.now()-t);}times.sort((a,b)=>a-b);
 const bytes=async dir=>(await fs.readdir(dir)).reduce(async(sum,name)=>(await sum)+(await fs.stat(path.join(dir,name))).size,Promise.resolve(0));
 const result={program:process.env.EWD_TEST_PROGRAM??'0.4.8',synthetic:true,environment:{node:process.version,platform:process.platform},rows:rowsCount,inputBytes:input.byteLength,
  parseMs:parsedAt-start,persistMs:storedAt-parsedAt,calculateMs:calculatedAt-storedAt,publishMs:publishedAt-calculatedAt,backupMs:savedAt-publishedAt,restoreMs:restoredAt-savedAt,
  partitionBytes:stored.entry.storedBytes,historyBytes:await bytes(path.join(root,'data')),resultsBytes:await bytes(path.join(root,'results')),releaseBytes:Buffer.byteLength(JSON.stringify(released)),backupBytes:await bytes(path.join(root,'backup')),
  maxRssBytes:process.resourceUsage().maxRSS*1024,filter:{samples:times.length,medianMs:times[15],p95Ms:times[28]},verified:{restoredRows:rowsCount,idempotent:true,originalCsvNotRequired:true},coverage:parsed.partition.source.dates};
 await fs.writeFile(path.join(__dirname,'../../docs/'+(process.env.EWD_REPORT_PREFIX??'P48')+'_BASE_PERFORMANCE.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));await fs.rm(root,{recursive:true,force:true});
})().catch(error=>{console.error(error);process.exitCode=1;});
