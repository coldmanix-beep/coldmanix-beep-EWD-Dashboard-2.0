'use strict';
// Cross-check actual browser DOM export against existing registry contracts.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),rendered=JSON.parse(fs.readFileSync(path.join(root,'docs/P5A_052_GERENDERTE_REGISTRY.json'))),catalog=JSON.parse(fs.readFileSync(path.join(root,'docs/P5A_052_KPI_WIDGET_KATALOG.json')));
assert.equal(rendered.version,'0.5.2');assert.equal(rendered.rendered.length,12);
const lw=new Map(),ka=[];
for(const board of rendered.rendered){
 if(['overview','output','booking','backlog','forecast','projection'].includes(board.area)){
  assert.ok(board.widgets.length>0,board.area);for(const w of board.widgets){assert.ok(w.id.startsWith('KA-VIEW-'+board.area+'-'));assert.equal(w.binding,'KA-CUBE/'+board.area);assert.ok(['KA','KA_001','KA_003','KA_005','KA_006'].includes(w.source));ka.push(w);}
 }else for(const w of board.widgets)if(/^LW\d+-W\d+$/.test(w.id)){if(lw.has(w.id))assert.deepEqual(lw.get(w.id),w);lw.set(w.id,w);}
}
assert.equal(catalog.definitions.length,78);assert.equal(lw.size,78);
for(const x of catalog.definitions){const actual=lw.get(x.widget.id);assert.ok(actual,x.widget.id);assert.equal(actual.binding,x.id);assert.equal(actual.source,x.source);assert.equal(x.proof.actual,x.proof.expected);}
console.log(JSON.stringify({version:'0.5.2',proof:'actual-browser-DOM-plus-existing-contracts',views:12,lwBindings:78,kaPanels:ka.length,kaStableViewIds:new Set(ka.map(w=>w.id)).size,missingBindings:[],note:'KA-Panels verwenden den bestehenden Cube-Bereichsvertrag. Keine Behauptung, dass historische specification_seed-Widgets neu implementiert wurden.'},null,2));
