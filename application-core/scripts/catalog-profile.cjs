'use strict';
const fs=require('node:fs'),path=require('node:path');
const {profile,profileColumns,labels}=require('../dist/ka/test/cube.cjs');
const {registry,availability,cubeWidgetGroups}=require('../dist/ka/test/widget-config.cjs');
const {kpis}=require('../dist/ka/test/kpi.cjs');
const widgets=Object.values(registry).map(widget=>({...widget,definition:kpis[widget.id]??null,sharedPopulation:cubeWidgetGroups[widget.id]??null,qualification:availability(widget.id)??null}));
const doc={program:'0.4.7',profile,sourceFields:profileColumns,dimensions:labels,combination:'AND across dimensions; OR within selection; two independent grouping dimensions',publicContract:'Report 2; no source IDs, ID hashes, original rows or unapproved error texts',widgets};
fs.writeFileSync(path.join(__dirname,'../../docs/P47_KATALOG.json'),JSON.stringify(doc,null,2)+'\n');
const original=widgets.filter(w=>/^KA-W\d{3}$/.test(w.id));
const rows=original.map(w=>{
 let status=w.definition||w.sharedPopulation?'Implementiert':'Nicht berechenbar';
 if(w.id==='KA-W031')status='Datenquelle fehlt: keine Zuständigkeit in KA_003';
 else if(w.id==='KA-W049')status='Fachregel offen: Betrag ungebuchter KA_006-Rechnungen';
 else if(w.id==='KA-W075')status='Beobachtete Abgänge implementiert; Restlaufzeitmodell gesonderter Folgeauftrag';
 else if(['KA-W026','KA-W027','KA-W045'].includes(w.id))status='Implementiert; sensible Originalkategorien lokal freigeben';
 const proof=w.sharedPopulation?'cube.test.cjs + profile-browser.test.cjs; Registry-Integration':'p4-business / p4-reference + usability-browser.test.cjs';
 return'| '+[w.id,w.title.replaceAll('|','/'),w.sources.join(', '),status,proof].join(' | ')+' |';
});
fs.writeFileSync(path.join(__dirname,'../../docs/P47_WIDGET_ABDECKUNG.md'),'# Erhalt der 65 registrierten KA-Widgets · 0.4.7\n\nStabile IDs, vorhandene Layouts und historische Freigaben bleiben erhalten. Die neuen Fachansichten verwenden gemeinsame, exakte Populationen und dynamische Gruppen. Das gespeicherte Registry-Layout ist aus jedem Quellboard erreichbar. Die unten benannten Testdateien sind Integrations-/Methodennachweise, keine Behauptung einer separaten Fachanwenderabnahme jedes Widgets. Fehlende Daten und gesonderte Folgefunktionen werden ausdrücklich nicht als fertige Kennzahlen gezählt.\n\n| ID | Name | Quellen | Abdeckung / Grenze | Nachweis |\n|---|---|---|---|---|\n'+rows.join('\n')+'\n\nDie bestätigten KA_001-Beträge, Belief_S/G, Gesellschaft/Lieferant, Version und Ableseart benötigen keine erneute Fachfreigabe. Alte Katalogvorbehalte dazu wurden entfernt. Alle zusätzlichen registrierten Qualitätsbausteine stehen vollständig in P47_KATALOG.json.\n');
