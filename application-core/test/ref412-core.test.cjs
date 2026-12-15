const test=require('node:test'),assert=require('node:assert/strict');
const lib=n=>require('../dist/ka/test/'+n+'.cjs'),ref=lib('ref001');
const folder=()=>{const files=new Map();return {names:async()=>[...files.keys()],read:async k=>files.get(k),create:async(k,v)=>{assert.ok(!files.has(k));files.set(k,v)}}};
const row='3;SYN;Kurz;Key;2;Prozess;1;Gruppe;7;Tabelle;True;False;True;False;False;True;False;False;False;False';
const head='ProzessStatus_ID;Prozess-Status_FS;Kurzbezeichnung;Identkey;Prozess_ID;Prozess;ProzessGruppen_ID;Prozess-Gruppe;Tabellen-ID;Tabelle;'+ref.flags.join(';');
const parse=(body,header=head)=>ref.parseRef(new TextEncoder().encode(header+'\n'+body).buffer);
test('Dubletten, fehlende Spalten, ungültige Kennzeichen',()=>{
 assert.throws(()=>parse(row+'\n'+row),/Doppelte/);assert.throws(()=>parse(row,head.replace('Identkey','X')),/Fehlende/);assert.throws(()=>parse(row.replace('True','X')),/Kennzeichen/);
});
test('Versionierung und Auflösung',async()=>{
 const data=folder(),rows=parse(row).rows;assert.ok(await ref.saveRef(data,rows,''));let file=(await ref.versions(data))[0];
 const {index}=await ref.readRef(data,file);assert.deepEqual(ref.resolveStatus(index,'3','2','1').row.flags,['Anfangsstatus','wartet_auf_extern','Klärfall']);
 assert.equal(ref.resolveStatus(index,'3','9').state,'Konflikt');assert.equal(ref.resolveStatus(index,'45').state,'unbekannt');assert.equal(ref.resolveStatus(index,'').state,'fehlt');
 assert.equal(await ref.saveRef(data,rows,file),false);await assert.rejects(ref.saveRef(data,rows,''));assert.ok(await ref.saveRef(data,parse(row.replace('Kurz','Neu')).rows,file));assert.equal((await ref.versions(data)).length,2);
});
test('Vollsicherung mit KA und Referenz',async()=>{
 const {csv,name,values}=require('../scripts/fixtures-ka.cjs'),{fullBackup,fullRestore}=lib('full-backup');
 const data=folder(),backup=folder(),restore=folder(),ledger=await new (lib('ledger').KaLedger)(data).open();
 await ledger.import(await lib('schema').parseCSV(name('KA_003','2026-12-01'),new TextEncoder().encode(csv('KA_003',[values.order('SYN-A','SYN-B')])).buffer),false);
 await ref.saveRef(data,parse(row).rows,'');await fullBackup(data,undefined,backup,'0.4.12');await fullRestore(backup,restore);
 assert.deepEqual((await ref.readRef(restore,(await ref.versions(restore))[0])).rows,parse(row).rows);
});
