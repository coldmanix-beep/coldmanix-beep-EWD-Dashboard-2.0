'use strict';
// Same CP1252-compatible synthetic rows for the Node and Admin paths.
module.exports=function makeRow(p){
 const cols=p.revisions[0].columns;
 const dayFor=id=>'2026-'+String(1+id%12).padStart(2,'0')+'-'+String(1+id%28).padStart(2,'0');
 // Every 22nd record repeats its preceding key and identical head fields.
 function row(id,status=id%2?'101':'102',processId='11'){
  const values=cols.map(c=>c===p.key?String(id).padStart(12,'0'):c===p.creationField?dayFor(id):c==='FXPROZESSSTATUSID'?status:c==='FXPROZESSID'?processId:c==='FXPROZESSGRUPPENID'?'10':c==='SPARTE'?'Strom':c==='KURZBEZEICHNUNG'?'"Töst;\r\nText '+('X'.repeat(320))+'"':'TEST-WERT-000000');
  return values.join(';')+'\r\n';
 }
 return row;
};
