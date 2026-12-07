const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),{join}=require('node:path');
const out=n=>require('../dist/ka/test/'+n+'.cjs'),{lwKpis,evaluateKpi}=out('lw-registry');
const { golden, expected } = require('./lw052-kpi-fixture.cjs');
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
