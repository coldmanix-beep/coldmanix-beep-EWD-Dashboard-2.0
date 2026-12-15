'use strict';
// One process at a time: fail immediately and preserve the true subprocess exit code.
const {spawnSync,execFileSync}=require('node:child_process');
const {mkdtempSync,readFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const git=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dirty=execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim();
console.log(JSON.stringify({kind:'053-quick',commit:git,sourceDirty:Boolean(dirty),browserMode:process.env.EWD_P31_MODE??'project-default',packageDir:process.env.EWD_P31_DIST??null}));
if(process.env.EWD_P31_DIST){
 const verification=JSON.parse(readFileSync(join(process.env.EWD_P31_DIST,'Verification.json'),'utf8'));
 if(verification.sourceCommit!==git||verification.sourceDirty||dirty){
   console.error('Das entpackte Testpaket und der saubere Quellcommit müssen übereinstimmen.');process.exit(1);
 }
 console.log(JSON.stringify({kind:'package',sourceCommit:verification.sourceCommit,calculationSourceFingerprint:verification.calculationSourceFingerprint}));
}
const evidenceDir=mkdtempSync(join(tmpdir(),'ewd-053-quick-'));
console.log(JSON.stringify({kind:'evidence',directory:evidenceDir}));
const steps=[
 ['npm',['run','typecheck']],['npm',['run','build:ka']],['npm',['run','test:051']],
 [process.execPath,['--test','--test-concurrency=1','test/ka053-entity-reference.test.cjs','test/ka053-snapshot-ledger.test.cjs','test/ka053-plan-ledger.test.cjs','test/lw053-t05-fixture.test.cjs']],
 [process.execPath,['--test','--test-concurrency=1','test/ka053-mixed-browser.test.cjs','test/ka053-correlated-browser.test.cjs','test/ka053-spill-browser.test.cjs','test/ka053-snapshot-view-browser.test.cjs']],
 [process.execPath,['--test','--test-concurrency=1','test/ka053-partial-source-browser.test.cjs','test/lw051-browser.test.cjs','test/lw053-history-browser.test.cjs'],{EWD_053_INTEGRATION:'1',EWD_TEST_PROGRAM:'0.5.3',EWD_P51_REGISTRY_OUTPUT:join(evidenceDir,'rendered-registry.json')}],
];
for(const [command,args,extraEnv] of steps){
 console.log(JSON.stringify({kind:'step',command,args}));
 const result=spawnSync(command,args,{stdio:'inherit',env:{...process.env,...extraEnv}});
 if(result.error){console.error(result.error);process.exit(1);}
 if(result.status!==0){console.error(JSON.stringify({kind:'failed',status:result.status,signal:result.signal}));process.exit(result.status??1);}
}
console.log(JSON.stringify({kind:'complete',result:'PASS',commit:git,sourceDirty:Boolean(dirty)}));
