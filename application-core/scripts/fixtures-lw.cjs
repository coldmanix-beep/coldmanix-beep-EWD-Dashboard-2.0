// Synthetische Daten, exakte Legacy-Header aus dem zentralen Exportvertrag.
const {exportContracts}=require('../dist/ka/test/export-contract.cjs');
const kinds=['LW_002','LW_003','LW_005','LW_006','LW_007'];
const quote=s=>/[;"\r\n]/.test(String(s??''))?'"'+String(s??'').replaceAll('"','""')+'"':String(s??'');
const csv=(kind,rows)=>exportContracts[kind].columns.join(';')+'\r\n'+rows.map(row=>exportContracts[kind].columns.map(k=>quote(row[k])).join(';')).join('\r\n')+'\r\n';
const name=(kind,day,base=false)=>exportContracts[kind].exportName+'_'+(base?'BASE_':'')+day+'.csv';
function row(kind,id,changes={}){return {TAG:kind==='LW_002'||kind==='LW_003'?'01.12.2026':'1',MONAT:'12',JAHR:'2026',DATUM:'01.12.2026',ANGELEGTAM:'01.12.2026 10:30:00',GPKUWECHSELID:id,CRMAUFTRAGSID:id,SPARTE:'Strom',FXPROZESSID:'11000473',FXPROZESSSTATUSID:'SYN-STATUS-A',PROZESS_STATUS:'Synthetischer Status A',PROZESS:'Synthetischer Prozess',FXPROZESSGRUPPENID:'SYN-GRUPPE',PROZESSGRUPPE:'Synthetische Gruppe',KUENDIGUNG_KATEGORIE:'E02',ANZAHL:'1',TARIF:'Synthetischer Tarif',VERTRAGSVERSION:'SYN-V1',LIEFERANT:'Synthetische Gesellschaft',KUENDIGUNG_ID:kind==='LW_005'||kind==='LW_006'?'SYN-K-'+id:'',ANMELDUNG_ID:kind==='LW_005'?'SYN-A-'+id:'',ANTWORT_ID:kind==='LW_006'||kind==='LW_007'?'SYN-R-'+id:'',...changes};}
function fixtures(){const result={};for(const kind of kinds)for(const [i,day]of ['2026-12-07','2026-12-14','2026-12-21'].entries()){
 let rows=Array.from({length:6},(_,n)=>row(kind,'SYN-'+kind+'-'+(n+i),{FXPROZESSID:n===0?'11000457':n===1?'11000475':n===2?'SYN-UNBEKANNT':'11000473',SPARTE:n%2?'Gas':'Strom'}));
 if(kind==='LW_005')rows.push({...rows[0],ANMELDUNG_ANTWORT_ID:'SYN-ANTWORT-EINS','Status Anmeldung Antwort':'Synthetische Antwort A'},{...rows[0],ANMELDUNG_ANTWORT_ID:'SYN-ANTWORT-ZWEI','Status Anmeldung Antwort':'Synthetische Antwort B'});
 result['Sammelimport/'+name(kind,day,i===0)]=csv(kind,rows);
 }return result;}
module.exports={kinds,csv,name,row,fixtures};
