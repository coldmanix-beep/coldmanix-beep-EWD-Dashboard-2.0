'use strict';
const { values, csv, name } = require('./fixtures-ka.cjs');
const dates=['2028-01-03','2028-01-10','2028-01-17'];
const invoices=Array.from({length:18},(_,i)=>values.invoice('PRIVATE-R'+i,'PRIVATE-A'+i,'PRIVATE-V'+(i%7),(i%2?'09':'03')+'.01.2028',{
  BIS:'01.01.2028',RECHNUNGSSTATUS:'Gebucht',EXPORT_TYP:'BASE',RECHNUNGSART:i%2?'SR':'JVA',
  LIEFERANT:'Beispielgesellschaft '+(i%6+1),VERTRAGSART:i%2?'Belief_G':'Belief_S',VERTRAGSVERSION:'Vertragsstand '+(i%5+1),
  GESAMTRECHNUNG:'100,00',RESTBETRAG:i%2?'10,00':'-40,00','Gutschrift/Forderung':i%2?'Guthaben':'Forderung'
}));
const files=[];
for(const [i,day] of dates.entries()){
  if(i===1)files.push([name('KA_001',day),csv('KA_001',invoices)]);
  files.push([name('KA_003',day),csv('KA_003',Array.from({length:12},(_,j)=>values.order('PRIVATE-A'+(j+i),'PRIVATE-V'+((j+i)%7),{Gesellschaft:'Beispielgesellschaft '+((j+i)%6+1),Sparte:j%3===0?'Dienstleistung':j%2?'Gas':'Strom',VertragVersion:'Vertragsstand '+(j%5+1),Rechnungsart:j%2?'JVA':'SR',Fehlergrund:j%3===0?'Synthetische Messwerte fehlen':'',Abrechnungsdatum:'01.01.2028','Überfällig Am':'02.01.2028',Abrechnungsmonat:j%2?'2028-01':'2027-12',Abrechnungssperre:j%4===0?'Ja':'Nein'})))]);
  files.push([name('KA_006',day),csv('KA_006',Array.from({length:6},(_,j)=>({...invoices[j+i],RECHNUNGSSTATUS:['Buchungsdaten fehlerhaft','geprüft hat Fehler','Prognose','Entwurf','für Buchung','Buchungsdaten vorbereitet'][(j+i)%6],FEHLERGRUND:j%2?'Synthetische Prüfsperre':''})))]);
  files.push([name('KA_005',day),csv('KA_005',[
    values.forecast(7,'zum Monatsende',{VERTRAGSART:'Belief_S',VERTRAGSENDE:'31.12.4999'}),
    values.forecast(3,'FIX zum 31.03.',{VERTRAGSART:'Belief_G',VERTRAGSENDE:'31.12.4999'}),
    values.forecast(4,'SA zum 31.03.',{VERTRAGSART:'Belief_G',VERTRAGSENDE:'31.12.4999'}),values.forecast(5,'unendlich')
  ])]);
}
module.exports={files,invoices,dates};
if(require.main===module){const fs=require('node:fs'),path=require('node:path');const folder=path.join(__dirname,'../fixtures/ka/Fachprofil-047');fs.mkdirSync(folder,{recursive:true});for(const [name,text]of files)fs.writeFileSync(path.join(folder,name),text);}
