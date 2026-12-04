'use strict';
const{values,csv,name}=require('./fixtures-ka.cjs');
const baseName=(kind,day)=>name(kind,day).replace('_'+day,'_BASE_'+day);
const invoice=(id,contract,total,rest,date,mode='BASE',category='Forderung')=>values.invoice(id,'SYN-A'+id,contract,date,{RECHNUNGSSTATUS:'Gebucht',EXPORT_TYP:mode,GESAMTRECHNUNG:total,RESTBETRAG:rest,'Gutschrift/Forderung':category,VERTRAGSART:'Belief_S',LIEFERANT:'Beispielgesellschaft',RECHNUNGSART:'JVA',BIS:'01.01.2019'});
const baseRows=[invoice('SYN-R1','SYN-V1','100,00','-40,00','01.01.2020'),invoice('SYN-R2','SYN-V2','50,00','10,00','01.01.2025','BASE','Guthaben'),invoice('SYN-FUTURE','SYN-V3','300,00','0,00','01.01.2030')];
const deltas=[invoice('SYN-R1','SYN-V1','120,00','-45,00','01.01.2020','DELTA'),invoice('SYN-R3','SYN-V1','30,00','-12,00','01.12.2026','DELTA')];
const order=id=>values.order(id,'SYN-V'+id,{Sparte:'Strom',Gesellschaft:'Beispielgesellschaft',Abrechnungsdatum:'01.01.2028','Überfällig Am':'02.01.2028',Rechnungsart:'JVA',Abrechnungsmonat:'2028-01'});
const booking=(id,status)=>({...values.invoice(id,'SYN-A'+id,'SYN-V'+id,'01.01.2028'),EXPORT_TYP:'SNAPSHOT',RECHNUNGSSTATUS:status,FEHLERGRUND:''});
const bases={KA_001:baseRows,KA_003:[order('A'),order('B')],KA_005:[values.forecast(7,'zum Monatsende',{VERTRAGSART:'Belief_S',VERTRAGSENDE:'31.12.4999'})],KA_006:[booking('A','Prognose')]};
const current={KA_001:deltas,KA_003:[order('B'),order('C')],KA_005:[values.forecast(10,'zum Monatsende',{VERTRAGSART:'Belief_G',VERTRAGSENDE:'31.12.4999'})],KA_006:[booking('A','Buchungsdaten fehlerhaft'),booking('C','Prognose')]};
const folders={
 BASE:Object.entries(bases).map(([kind,rows])=>[baseName(kind,'2028-01-03'),csv(kind,rows)]),
 Laufend:Object.entries(current).map(([kind,rows])=>[name(kind,'2028-01-10'),csv(kind,rows)]),
 Weiterer_Stand:Object.entries(current).filter(([kind])=>kind!=='KA_001').map(([kind,rows])=>[name(kind,'2028-01-17'),csv(kind,rows)]),
 Spaeter_BASE:[[baseName('KA_001','2028-02-01'),csv('KA_001',[invoice('SYN-R1','SYN-V1','130,00','-46,00','01.01.2020')])]],
 Verspaetet_BASE:[[baseName('KA_001','2027-12-01'),csv('KA_001',[invoice('SYN-R1','SYN-V1','90,00','-35,00','01.01.2020'),invoice('SYN-R0','SYN-V0','20,00','-4,00','01.01.2019')])]],
 Konflikt:[[baseName('KA_001','2028-01-03'),csv('KA_001',baseRows.map(r=>r.RECHNUNGSID==='SYN-R2'?{...r,GESAMTRECHNUNG:'55,00'}:r))]],
 Fehler:[[baseName('KA_001','2028-01-24'),csv('KA_001',deltas)],[name('KA_003','2028-01-03').replace('_2028-01-03','_BASE'),csv('KA_003',bases.KA_003)]],
 Legacy_BASE:[[name('KA_001','2028-01-03'),csv('KA_001',baseRows)]],
};
module.exports={folders,baseName,baseRows,deltas};
if(require.main===module){const fs=require('node:fs'),path=require('node:path');for(const[dir,files]of Object.entries(folders)){const root=path.join(__dirname,'../fixtures/ka/Exportvertrag-048',dir);fs.mkdirSync(root,{recursive:true});for(const[n,text]of files)fs.writeFileSync(path.join(root,n),text);}}
