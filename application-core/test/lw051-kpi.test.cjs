const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),{join}=require('node:path');
const out=n=>require('../dist/ka/test/'+n+'.cjs'),{parseCSV,identity}=out('schema'),{lwSession,mappingContext,businessContext,roleContext}=out('lw-model'),{lwKpis,evaluateKpi}=out('lw-registry'),{sourceRows,fixtures}=require('../scripts/fixtures-lw051.cjs');
async function golden(){const parts=[],observations=[],mappings=[];let id=0;const map=(source,field,raw,context,domain,label,outcome='ungeklärt')=>{if(mappings.some(m=>m.source===source&&m.field===field&&m.raw===raw&&m.context===context&&m.domain===domain))return;mappings.push({id:'MAP-SYN-'+(++id),revision:1,source,field,raw,context,domain,label,outcome,approved:true,validFrom:'0001-01-01',validTo:null,rank:null});};
for(const [name,text]of Object.entries(fixtures())){const p=await parseCSV(name,new TextEncoder().encode(text).buffer),nominal=identity(name).execution,date=new Date(nominal+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+2);parts.push({...p.partition,knownAt:date.toISOString(),provenanceHash:p.hash});if(p.partition.kind==='LW_002')observations.push({sourceAsOf:nominal,hash:p.hash,date:nominal,reason:'Synthetischer geprüfter Snapshot',at:date.toISOString()});}
map('LW_003','FXPROZESSSTATUSID','SYN-FX','11000473','status','Synthetisch fachlich offen','offen');map('LW_003','FXPROZESSSTATUSID','SYN-FX-TECH','11000457','status','Synthetisch fachlich offen','offen');map('LW_005','Status Anmeldung Antwort','SYN-ANS','','status','Synthetisch abgelehnt','abgelehnt');map('LW_006','STATUSID_EINGEHEND','SYN-ANS','SYN-P6','status','Synthetisch abgelehnt','abgelehnt');map('LW_007','ANTWORT_PROZESSSTATUSID','SYN-ANS','Synthetischer Eingang','status','Synthetisch bestätigt','bestätigt');
for(const r of sourceRows('LW_006')){const {toStorage,finalFor}=out('lw-structures'),row=toStorage('LW_006',finalFor('LW_006'),finalFor('LW_006').map(f=>r[f]??null));map('LW_006','ABSENDER',r.ABSENDER,roleContext('LW_006',row),'role','Netzbetreiber');}
for(const [i,r]of sourceRows('LW_007').entries()){const {toStorage,finalFor}=out('lw-structures'),row=toStorage('LW_007',finalFor('LW_007'),finalFor('LW_007').map(f=>r[f]??null));if(i>=3)map('LW_007','PRUEFIDENT_EINGANG',r.PRUEFIDENT_EINGANG,businessContext('LW_007',row),'incomingType',i===3?'Abmeldungsanfrage':i===4?'Information':'Stornierung');if(i===3||i===4)map('LW_007','PRUEFIDENT_EINGANG',r.PRUEFIDENT_EINGANG,businessContext('LW_007',row),'replyDuty','Ja');if(i<4)map('LW_007','ABSENDER',r.ABSENDER,roleContext('LW_007',row),'role',i<3?'Neuer Lieferant':'Netzbetreiber');}
const s=lwSession(mappings,1,false,observations);s.add(parts);return {cube:s.finish(),parts,mappings,observations};}
// Independently counted synthetic main populations, answers, ages and declared test rules.
// These approvals are developer test assumptions, never production default mappings.
const expected={LW2:[6,5,1,0,0,0,6,0,29,29,0,0,0,6],LW3:[6,6,-1,6,6,6,6,6,6,6,6,0,6,null],LW5:[8,6,2,2,2,0,0,4,25,1,1,2,8,8,8,8,6,null],LW6:[6,6,0,4,0,2,0,6,6,6,6,0,null,null],LW7:[6,3,1,1,1,4,0,1,1,2,3,1,6,6,6,0,null,1]};
let ready=golden();
for(const definition of lwKpis)test('0.5.1 unabhängiger Sollwert '+definition.id+' · '+definition.label,async()=>{const {cube}=await ready,value=evaluateKpi(cube,definition,{},'SYN-RELEASE'),key=definition.id.split('-')[0],index=Number(definition.id.slice(-2))-1;assert.equal(value.value,expected[key][index],definition.id+' '+JSON.stringify(value));assert.equal(value.object,definition.source==='LW_005'||definition.source==='LW_006'?'Auftrag':'Vorgang');assert.ok(value.timeRole);if(value.value===null)assert.ok(value.reason);if(definition.id==='LW5-K09')assert.equal(value.denominator,8);if(value.groups)assert.ok(value.groups.every(g=>Number.isSafeInteger(g.count)));});
test('0.5.1 Referenz-Sollmatrix und Prüfprofil sind vollständig, ohne Produktionsstandardregeln',async()=>{const {cube,mappings}=await ready;assert.equal(lwKpis.length,78);assert.equal(Object.values(expected).flat().length,78);const proofs=lwKpis.map(k=>({id:k.id,widget:k.id.replace('-K','-W'),source:k.source,expected:expected[k.id.split('-')[0]][Number(k.id.slice(-2))-1],actual:evaluateKpi(cube,k,{},'SYN-RELEASE').value,ruleScope:'Ausschließlich explizites synthetisches Prüfprofil; keine Betriebsstandardregel'}));await fs.writeFile(join(__dirname,'../../docs/P5A_051_KPI_SOLLWERTE.json'),JSON.stringify({version:'0.5.1',syntheticOnly:true,mappingScope:'Diese technischen Testfreigaben sind keine produktiven Fachentscheidungen und werden nicht automatisch geladen.',mappings,proofs},null,2));});
module.exports={golden,expected};

test('Alle 78 bestehenden Sollwerte bleiben auf disjunkten LW-Ergebnisblöcken exakt', async () => {
  const { cube } = await ready;
  const { sliceKpis } = out('lw-sliced-kpis');
  const results = new Map();
  for (const [kind, source] of Object.entries(cube.sources)) {
    const reducer = sliceKpis(kind, {});
    for (let i = 0; i < source.cohorts.length; i += 2) {
      reducer.add({ ...source, cohorts: source.cohorts.slice(i, i + 2) });
    }
    results.set(kind, reducer.finish());
  }
  for (const definition of lwKpis) {
    const [key, number] = definition.id.split('-K');
    const actual = results.get(definition.source).value(definition);
    assert.equal(actual, expected[key][Number(number) - 1], definition.id);
  }
});
