'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {inspectGeo,commitGeo,geoHistory}=require('../dist/ka/test/geo.cjs');
const {geoLayers,protectGeo,checkedGeo}=require('../dist/ka/test/geo-results.cjs');
const {fullBackup,fullRestore}=require('../dist/ka/test/full-backup.cjs');
const meta={slot:'GEO_001',day:'2026-01-01',license:'Test',credit:'Test',fields:'',format:'GeoNames DE',crs:'EPSG:4326'};
const source=Buffer.from(['01234\tNord','01235\tMitte','01235\tSüd','01236\tWest','01236\tWest'].map((s,i)=>'DE\t'+s+'\t\t\t\t\t\t\t51\t'+(10+i)+'\t4').join('\n'));
function store(){
 const files=new Map();
 return {files,async names(){return [...files.keys()]},async read(n){return files.get(n)},async create(n,s){assert.ok(!files.has(n));files.set(n,s)}};
}
test('GEO register: DE, exact mapping, CRS, metadata, unsafe path, CRC and bounds',async()=>{
 const bkg={...meta,slot:'GEO_003',format:'BKG CSV',fields:'Land;PLZ;Ort;Lon;Lat'};
 const csv=Buffer.from('Land;PLZ;Ort;Lon;Lat\nAT;00000;Ort;10;50\nDE;01234;Ort;10,2;50,4');
 const a=await inspectGeo(bkg,csv);
 assert.equal(a.excluded,1);assert.deepEqual(a.points,[{zip:'01234',town:'Ort',x:10.2,y:50.4}]);
 await assert.rejects(inspectGeo({...bkg,fields:'Land;PLZ;Ort;Lat;Lon'},csv),/WGS84/);
 for(const m of [{license:''},{slot:'GEO_005'},{slot:'GEO_006'},{day:'2026-02-31'},{crs:'EPSG:3857'}])await assert.rejects(inspectGeo({...meta,...m},source));
 const gis={...meta,format:'GISCO GeoJSON',slot:'GEO_002',fields:'country;zip;name'};
 const data={type:'FeatureCollection',features:[{type:'Feature',properties:{country:'DE',zip:'01234',name:'Ort'},geometry:{type:'Point',coordinates:[10.2,50.4]}}]};
 assert.deepEqual((await inspectGeo(gis,Buffer.from(JSON.stringify(data)))).points,a.points);
 data.crs={properties:{name:'EPSG:3035'}};
 await assert.rejects(inspectGeo(gis,Buffer.from(JSON.stringify(data))),/CRS/);
 const ld={...meta,slot:'GEO_004',format:'JSON-LD',crs:'—'};
 assert.equal((await inspectGeo(ld,Buffer.from('{"@context":"urn:test","@type":"Dataset"}'))).points.length,0);
 await assert.rejects(inspectGeo(ld,Buffer.from('{}')),/Metadaten/);
 const zip=(name,mode)=>execFileSync('python3',['-c','import zipfile,io,sys\nb=io.BytesIO()\nwith zipfile.ZipFile(b,"w",int(sys.argv[2])) as f: f.writestr(sys.argv[1],sys.stdin.buffer.read())\nsys.stdout.buffer.write(b.getvalue())',name,String(mode)],{input:source});
 for(const mode of [0,8])assert.equal((await inspectGeo(meta,zip('DE.txt',mode))).points.length,5);
 await assert.rejects(inspectGeo(meta,zip('../DE.txt',8)),/Pfad/);
 const broken=zip('DE.txt',0);broken[40]^=1;await assert.rejects(inspectGeo(meta,broken),/Prüfsumme/);
 const huge=zip('DE.txt',8);huge.writeUInt32LE(34000000,22);await assert.rejects(inspectGeo(meta,huge),/Größe/);
});
test('M039 and M049 preserve distinct denominators, ambiguity and suppression',async()=>{
 const ref=await inspectGeo(meta,source);
 const order={id:'LW-M015',value:12,dimensions:{regions:{'["01234"," NORD "]':3,'["01234",null]':2,'["01235",null]':1,'["01235","Süd"]':1,'["01236","West"]':1,'["01234","Anders"]':1,'["01237","Ort"]':1,Unbekannt:1,Konflikt:1}}};
 const ends={id:'LW-M022',value:4,dimensions:{regions:{'["01234","Nord"]':3,'["01235","Süd"]':1}}};
 const raw=geoLayers([order,ends],ref);
 assert.deepEqual(raw.orders.quality,{exact:4,postal:2,ambiguous:2,missing:2,conflict:1,invalid:1});
 assert.deepEqual(raw.ends.cells.map(c=>c.n),[3,1]);assert.equal(raw.starts,null);
 assert.throws(()=>protectGeo(raw,ref,1,1,'TEST'));
 const safe=protectGeo(raw,ref,1,3,'TEST');
 assert.equal(safe.orders.quality,null);assert.deepEqual(safe.orders.cells.map(c=>c.n),[5]);
 assert.equal(safe.ends.cells.length,0);assert.doesNotMatch(JSON.stringify(safe),/Süd|Anders|West/);
 for(const change of [{n:1},{id:'private'},{point:{...ref.points[0],street:'private'}}]){
  const copy=structuredClone(safe);Object.assign(copy.orders.cells[0],change);assert.throws(()=>checkedGeo(copy));
 }
});
test('GEO archive: stale preview, manual correction, rollback, restore and corruption',async()=>{
 const s=store(),b=store(),t=store();
 const save=async(prev,data)=>commitGeo(s,prev,{meta,data,sha:(await inspectGeo(meta,data)).sha});
 const one=await save('',source);
 await assert.rejects(save('',source),/geändert/);await assert.rejects(save(one.latest,source),/aktiv/);
 const two=await save(one.latest,Buffer.from(source.toString().replace('Nord','Ost')));
 assert.equal(two.active.get(meta.slot).source.points[0].town,'Ost');
 await commitGeo(s,two.latest,one.latest);
 await fullBackup(s,undefined,b,'0.6.0-beta.3');await fullRestore(b,t);
 const h=await geoHistory(t);assert.equal(h.entries.length,3);assert.equal(h.active.get(meta.slot).source.points[0].town,'Nord');
 t.files.set(one.latest,'{}');await assert.rejects(geoHistory(t));await assert.rejects(fullBackup(t,undefined,store(),'0.6.0-beta.3'));
});
test('GEO starts suppress small complements even when both layers pass separately',async()=>{
 const ref=await inspectGeo(meta,source);
 const layer=(id,n)=>({id,value:n,dimensions:{regions:{'["01234","Nord"]':n}}});
 const report=n=>protectGeo(geoLayers([layer('LW-M015',7),layer('LW-M027',n)],ref),ref,1,3,'TEST');
 assert.equal(report(6).starts,null);
 assert.equal(report(7).starts.total,7);
 assert.equal(report(4).starts.total,4);
 const tampered=report(7);
 tampered.starts.total=tampered.starts.quality.exact=tampered.starts.cells[0].n=6;
 assert.throws(()=>checkedGeo(tampered),/Differenz/);
});
