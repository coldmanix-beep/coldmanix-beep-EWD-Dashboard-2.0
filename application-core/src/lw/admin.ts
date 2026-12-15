import { referenceTimestamp } from '../export-contract';
import { fieldAliases } from './structures';
import { activeReference, statusDefinitions, flagFields } from './status-library';
import { element, options, download } from '../ui';
import { adminTable as table } from '../ka/admin-table';
import { date, time, number } from '../locale';
import type { FileWriter } from '../contracts';
import { fail, newId } from '../contracts';
import type { KaLedger } from '../ka/ledger';
import { cell, localDate } from '../ka/schema';
import { readSettings, saveSettings, productCatalog, type Topic } from './settings';
import { lwTypes, type LwKind } from './headers';
import { dimensionFields, mappingDomains, mappingDomain, mappingContext, roleContext, businessContext, type Mapping } from './model';
import { lwBoards, lwKpis, lwWidgets, report001 } from './registry';
import { geoSources, checkedGeo, pointMap } from './geo';
type Context={workspace:FileWriter;ledger:KaLedger};
type Register=(id:string,label:string,work:()=>Promise<string>)=>void;
type Hosts = Record<'technical' | 'tariff' | 'reference' | 'geo' | 'topics', HTMLElement>;
export function mountPlatform(hosts:Hosts,context:()=>Context,register:Register){
 const section=(title:string,host=hosts.technical)=>{const s=element('section','','card');s.append(element('h2',title));host.append(s);return s;};
 const tab=(parent:HTMLElement,headers:string[],rows:(string|number)[][])=>{const box=element('div','','table-scroll');table(box,headers,rows,'Keine Einträge.');parent.append(box);};
 const sources=section('Quellen und tatsächlich verfügbare Boards');tab(sources,['Ansicht','Quelle','Status'],lwBoards.map(b=>[b.label,b.source??'LW – quellenübergreifend','Registriert; fachliche Datenabhängigkeiten je Kennzahl']));
 const catalog=section('LW-KPI- und Widget-Katalog');tab(catalog,['KPI','Bezeichnung','Zählobjekt','Zeitrolle','Berechnung','Abhängigkeit'],lwKpis.map(k=>[k.id,k.label,k.object,k.timeRole,k.definition,k.dependency??'Bestätigter Legacy-Vertrag']));
 const widgets=element('details');widgets.append(element('summary','Widget- und Layoutvertrag'));tab(widgets,['Widget','KPI','Ansicht','Typ','Mindestbreite / Spanne'],lwWidgets.map(w=>[w.id,w.kpi,w.board,w.type,w.minWidth+' px / '+w.span]));catalog.append(widgets);
 const reference=element('details','','card');
 reference.id='reference-details';
 reference.append(element('summary','FirstSale-Prozessstatusbibliothek (REF_001)'),element('p',
  'Legen Sie Prozess-Status_JJJJMMTT_HHMMSS.csv in 02_IMPORT ab und wählen Sie „Import starten – prüfen und veröffentlichen“. Der Import erkennt REF_001 automatisch. Öffnen Sie hier die private Versionsprüfung. Systemflags und fachliche Marktergebnisse werden getrennt ausgewertet.'));
 hosts.reference.append(reference);
 const openRef=element('button','Statusbibliothek öffnen');openRef.id='lw-reference-open';const versions=element('select');versions.id='lw-reference-version';versions.setAttribute('aria-label','Referenzversion');const refInfo=element('p'),refTable=element('div'),refActive=element('p');
 const useRef=element('button','Geprüfte Version aktivieren');useRef.id='lw-reference-activate';
 const autoRef=element('button','Neueste geprüfte Version automatisch verwenden');autoRef.id='lw-reference-auto';
 reference.append(openRef,refActive,versions,useRef,autoRef,refInfo,refTable);
 const showRef=async()=>{const {ledger}=context(),entry=ledger.entries.find(e=>e.id===versions.value);refInfo.textContent='Noch keine Systemreferenz importiert.';if(!entry){table(refTable,['Status-ID','Originalname','Prozess-ID','Prozessgruppe','Tabelle',...flagFields],[],'Noch keine Systemreferenz importiert.');return;}
 const defs:ReturnType<typeof statusDefinitions>=[];
 const processes=new Set<string>(),groups=new Set<string>();let count=0;
 for await(const p of ledger.parts(entry))for(const definition of statusDefinitions(p.partition.rows)){
  count++;
  if(definition.process)processes.add(definition.process);
  if(definition.group)groups.add(definition.group);
  if(defs.length<200)defs.push(definition);
 }
 refInfo.textContent='Version aus Import '+time(entry.importedAt)+' · '+number(count)+' Statusdefinitionen · '+number(processes.size)+' Prozesse · '+number(groups.size)+' Prozessgruppen'+(count>defs.length?' · Vorschau der ersten 200 Statusdefinitionen':'')+' · Original-SHA-256 '+entry.hash;table(refTable,['Status-ID','Originalname','Prozess-ID','Prozessgruppe','Tabelle',...flagFields],defs.map(s=>[s.id,s.name,s.process??'Unbekannt',s.group??'Unbekannt',s.table??'Unbekannt',...flagFields.map(f=>s.flags[f]===null?'Unbekannt':s.flags[f]?'Ja':'Nein')]),'Noch keine Systemreferenz importiert.');};
 const refLabel=(entry:import('../ka/ledger').Entry)=> (referenceTimestamp(entry.source?.originalName)??entry.execution) +
  ' · Import '+time(entry.importedAt)+' · '+entry.hash.slice(0,12);
 const showActive=async()=>{
  const {workspace,ledger}=context(),settings=await readSettings(workspace);
  const selected=activeReference(ledger.entries,settings.value.referencePin);
  refActive.textContent=selected?'Aktiv: '+refLabel(selected)+(settings.value.referencePin?' · ausgewählt':' · automatisch'):'Noch keine aktive Systemreferenz.';
  return selected;
 };
 register('lw-reference-open','Systemreferenz prüfen',async()=>{
  const refs=context().ledger.entries.filter(e=>e.kind==='REF_001');
  const selected=await showActive();
  options(versions,refs.map(e=>[e.id,refLabel(e)]),selected?.id??'');
  await showRef();
  return refs.length?'Statusbibliothek geöffnet.':'REF_001 fehlt. Grundimport bleibt verfügbar.';
 });
 register(useRef.id,'Systemreferenz aktivieren',async()=>{
  const {workspace,ledger}=context(),candidate=ledger.entries.find(e=>e.kind==='REF_001'&&e.id===versions.value);
  if(!candidate) return fail('Wählen Sie zuerst eine prüfbare Referenzversion aus.');
  await ledger.assertUnchanged();
  await ledger.verify(candidate);
  const current=await readSettings(workspace);
  await saveSettings(workspace,{...current.value,referencePin:{entry:candidate.id,hash:candidate.hash,at:new Date().toISOString()}},current.names);
  await showActive();
  return 'Referenzrevision aktiviert. Berechnung aus gespeicherten Daten fortsetzen.';
 });
 register(autoRef.id,'Automatische Referenzwahl',async()=>{
  const {workspace,ledger}=context(),current=await readSettings(workspace),candidate=activeReference(ledger.entries);
  await ledger.assertUnchanged();
  if(candidate)await ledger.verify(candidate);
  await saveSettings(workspace,{...current.value,referencePin:null},current.names);
  await showActive();
  return 'Die neueste geprüfte Referenzrevision wird automatisch verwendet.';
 });
 versions.onchange=()=>{showRef().catch(()=>{refInfo.textContent='Referenzprüfung fehlgeschlagen. Datenordner und Sicherung prüfen.';});};
 const observe=section('LW_002 – tatsächlichen Beobachtungstag bestätigen');observe.append(element('p','Nur einen lokal belegten vollständigen Snapshot bestätigen. Das nominale Dateidatum allein ist kein Nachweis. Ohne Bestätigung bleibt der aktuelle Bestand verfügbar; historische Bewegungen und Trends bleiben gesperrt.'));
 const scanObservations=element('button','Snapshots zur Prüfung laden');scanObservations.id='lw-observations-open';const snapshot=element('select');snapshot.id='lw-observation-source';const observationDate=element('input');observationDate.id='lw-observation-date';observationDate.placeholder='TT.MM.JJJJ';const reason=element('input');reason.id='lw-observation-reason';const confirm=element('input');confirm.type='checkbox';confirm.id='lw-observation-confirm';const observeConfirmLabel=element('label','Tatsächlichen Beobachtungstag aus lokalem Nachweis geprüft');observeConfirmLabel.append(confirm);const saveObservation=element('button','Beobachtungstag mit Prüfbeleg speichern');saveObservation.id='lw-observation-save';observe.append(scanObservations,snapshot,element('p','Belegtes Datum (TT.MM.JJJJ)'),observationDate,element('p','Nachweis / Begründung ohne vertrauliche Daten'),reason,observeConfirmLabel,saveObservation);
 register('lw-observations-open','Snapshotnachweise laden',async()=>{options(snapshot,context().ledger.active().filter(e=>e.kind==='LW_002').map(e=>[e.id,'Nominal '+date(e.execution)+' · Import '+time(e.importedAt)+' · '+number(e.rows)+' Zeilen']));return 'Snapshots geladen.';});
 register('lw-observation-save','Beobachtungstag bestätigen',async()=>{const {workspace,ledger}=context();await ledger.assertUnchanged();const match=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(observationDate.value);if(!confirm.checked||!match||!reason.value.trim()||!ledger.active().some(e=>e.kind==='LW_002'&&e.id===snapshot.value))fail('Bitte Snapshot wählen, belegtes Datum und Begründung eintragen und die Prüfung bestätigen.');const selected=ledger.active().find(e=>e.id===snapshot.value)!;const current=await readSettings(workspace);await saveSettings(workspace,{...current.value,observations:[...current.value.observations??[],{entry:selected.id,sourceAsOf:selected.execution,hash:selected.hash,date:match[3]+'-'+match[2]+'-'+match[1],reason:reason.value.trim(),at:new Date().toISOString()}]},current.names);confirm.checked=false;return 'Beobachtungstag mit Prüfbeleg gespeichert. Importlauf ohne neue CSV zur Neuberechnung starten.';});
 const tariffDomains=new Set<string>(['tariff','version','product','productFamily']);
 const mountMappings=(tariff:boolean)=>{
 const allowedDomain=(name:string)=>tariffDomains.has(name)===tariff;
 const maps=section(tariff?'Tarife und Produkte zuordnen':'Technische Fachregeln',tariff?hosts.tariff:hosts.technical);maps.append(element('p','Neue Werte werden zunächst als Prüfkandidaten angezeigt. Prüfen Sie die fachliche Bedeutung lokal. Geben Sie nur sichere Kategorienamen frei, niemals Kundenkennungen oder Originalmeldungen. Ohne Freigabe bleiben die Werte nicht zugeordnet.'));
 const scan=element('button','Mappingkandidaten aus Historie ermitteln');scan.id='lw-mapping-scan'+(tariff?'-tariff':'');maps.append(scan);
 const candidate=element('select');candidate.id='lw-candidate'+(tariff?'-tariff':'');const cl=element('label','Prüfkandidat');cl.append(candidate);maps.append(cl);
 const label=element('input');label.id='lw-map-label'+(tariff?'-tariff':'');const ll=element('label','Freigegebener öffentlicher Kategoriename');ll.append(label);maps.append(ll);
 const domain=element('select');const domainLabels:Record<string,string>={company:'Gesellschaft',sector:'Sparte',tariff:'Tarif',product:'Produkt',productFamily:'Produktfamilie',version:'Vertragsversion',process:'Prozess',processGroup:'Prozessgruppe',processFamily:'Prozessfamilie',workGroup:'Arbeitsgruppe – nur bestätigte Zuordnung',status:'Status',category:'Kategorie',reason:'Transaktionsgrund',reply:'Antwortcode',format:'Prüfident / Format',marketPartner:'Marktpartner',direction:'Richtung',role:'Rolle',team:'Fachteam',incomingType:'Eingangsart – Bestätigung erforderlich',replyDuty:'Antwortpflicht – Bestätigung erforderlich'};options(domain,mappingDomains.filter(allowedDomain).map(d=>[d,domainLabels[d]??d]));const dl=element('label','Katalog');dl.append(domain);maps.append(dl);
 const outcome=element('select');options(outcome,['ungeklärt','offen','bestätigt','abgelehnt','technisch'].map(v=>[v,v]));const ol=element('label','Fachliches Ergebnis (nur bestätigte Statusregel)');ol.append(outcome);if(!tariff)maps.append(ol);
 const rank=element('input');rank.type='number';rank.min='0';rank.step='1';const rankLabel=element('label','Fachlich bestätigter Rang (sonst leer lassen)');rankLabel.append(rank);if(!tariff)maps.append(rankLabel);const rankOrder=element('select');options(rankOrder,[['','Keine bestätigte Rangfolge'],['ASC','Kleinere Rangzahl entscheidet'],['DESC','Größere Rangzahl entscheidet']]);const orderLabel=element('label','Nur bestätigte Prioritätsrichtung innerhalb desselben Prozesses');orderLabel.append(rankOrder);if(!tariff)maps.append(orderLabel);
 const validFrom=element('input'),validTo=element('input');for(const [label,control]of [['Gültig ab – leer für alle vorhandenen Beobachtungen',validFrom],['Gültig bis – leer für unbefristet',validTo]] as const){control.placeholder='TT.MM.JJJJ';const holder=element('label',label);holder.append(control);maps.append(holder);}
 const confirmation=element('input');confirmation.type='checkbox';const confirmLabel=element('label','Fachlich lokal geprüft und für diesen Prozesskontext freigegeben');confirmLabel.append(confirmation);maps.append(confirmLabel);
 const save=element('button','Zuordnung versioniert speichern');save.id='lw-mapping-save'+(tariff?'-tariff':'');maps.append(save);const mappingList=element('div');maps.append(mappingList);
 const candidates:{source:LwKind;field:string;raw:string;context:string;domain:string}[]=[];
 register(scan.id,'LW-Mappingkandidaten prüfen',async()=>{const {workspace,ledger}=context();await ledger.assertUnchanged();const set=new Set<string>();candidates.length=0;
  for(const entry of ledger.active().filter(e=>lwTypes.includes(e.kind as LwKind)))for await(const {partition:part} of ledger.parts(entry)){const kind=part.kind as LwKind;for(const row of part.rows){
   for(const [d,field]of Object.entries(dimensionFields[kind])){const raw=cell(kind,row,field);if(!raw||!allowedDomain(mappingDomain(d)))continue;const item={source:kind,field,raw,context:mappingContext(kind,row,field),domain:mappingDomain(d)};const key=JSON.stringify(item);if(!set.has(key)){set.add(key);candidates.push(item);}}
   if(!tariff&&kind==='LW_007')for(const domain of ['incomingType','replyDuty']){const field='PRUEFIDENT_EINGANG',raw=cell(kind,row,field);if(raw){const item={source:kind,field,raw,context:businessContext(kind,row),domain},key=JSON.stringify(item);if(!set.has(key)){set.add(key);candidates.push(item);}}}
   if(!tariff&&(kind==='LW_006'||kind==='LW_007'))for(const field of ['ABSENDER','EMPFAENGER']){const raw=cell(kind,row,field);if(raw){const item={source:kind,field,raw,context:roleContext(kind,row),domain:'role'},key=JSON.stringify(item);if(!set.has(key)){set.add(key);candidates.push(item);}}}
   if(tariff&&kind==='LW_005'){const item={source:kind,field:'$product',raw:JSON.stringify(['TARIF','VERTRAGSVERSION','LIEFERANT','SPARTE'].map(f=>cell(kind,row,f))),context:'',domain:'product'};if(!set.has(JSON.stringify(item))){set.add(JSON.stringify(item));candidates.push(item);}}
  }}await ledger.assertUnchanged();options(candidate,candidates.map((c,i)=>[String(i),c.source+' · '+(domainLabels[c.domain]??c.domain)+' · '+(c.source==='LW_005'?(fieldAliases.LW_005?.[c.field]??c.field):c.field)+' · '+c.raw+' · Kontext '+(c.context||'nicht geliefert')]));candidate.onchange=()=>{domain.value=candidates[Number(candidate.value)]?.domain??'';label.value='';confirmation.checked=false;rank.value='';rankOrder.value='';validFrom.value='';validTo.value='';};candidate.onchange(new Event('change'));
  const saved=await readSettings(workspace);mappingList.replaceChildren();tab(mappingList,['ID','Quelle','Katalog','Feld','Kategorie','Freigabe','Revision'],saved.value.mappings.filter(m=>allowedDomain(m.domain)).map(m=>[m.id,m.source,m.domain,m.field,m.label,m.approved?'Bestätigt':'Entwurf',m.revision]));if(tariff)tab(mappingList,['Produkt-ID','Anzeigename','Produktfamilie','Originaltarif','Vertragsversion','Gesellschaft','Sparte','Freigabe'],productCatalog(saved.value).map(p=>[p.id,p.label,p.family??'Nicht zugeordnet',String(p.tariff??''),String(p.contractVersion??''),String(p.company??''),String(p.sector??''),p.approved?'Bestätigt':'Entwurf']));return number(candidates.length)+' eindeutige lokale Prüfkandidaten. Originalwerte bleiben privat.';
 });
 register(save.id,'LW-Zuordnung speichern',async()=>{if(!confirmation.checked)fail('Bestätigen Sie zuerst den lokalen fachlichen Abgleich.');const c=candidates[Number(candidate.value)];if(!c||!allowedDomain(domain.value))fail('Bitte einen passenden Prüfkandidaten und Katalog auswählen.');if(['role','incomingType','replyDuty'].includes(domain.value)&&c.domain!==domain.value)fail('Bitte den passenden Rollen-/Eingangsart-/Antwortpflicht-Prüfkandidaten wählen, damit der bestätigte Kontext erhalten bleibt.');const allowed=domain.value==='incomingType'?['Abmeldungsanfrage','Information','Stornierung','Sonstige']:domain.value==='replyDuty'?['Ja','Nein']:domain.value==='role'&&['ABSENDER','EMPFAENGER'].includes(c.field)?['Neuer Lieferant','Netzbetreiber','Eigene Gesellschaft']:null;if(allowed&&!allowed.includes(label.value.trim()))fail('Bitte eine dieser bestätigbaren Kategorien eintragen: '+allowed.join(', ')+'.');const {workspace}=context(),saved=await readSettings(workspace);
  const from=validFrom.value.trim()?localDate(validFrom.value.trim()):'0001-01-01',to=validTo.value.trim()?localDate(validTo.value.trim()):null;if(!from||validTo.value.trim()&&!to)fail('Gültigkeit bitte im Format TT.MM.JJJJ angeben.');
  const old=saved.value.mappings.find(m=>m.source===c.source&&m.field===c.field&&m.raw===c.raw&&m.context===c.context&&m.domain===domain.value&&m.validFrom===from);
  const m:Mapping={...c,id:old?.id??'MAP-'+newId(),revision:(old?.revision??0)+1,domain:domain.value,label:label.value.trim(),outcome:outcome.value as Mapping['outcome'],validFrom:from,validTo:to,approved:true,rank:rank.value===''?null:rank.valueAsNumber,...(rankOrder.value?{rankOrder:rankOrder.value as 'ASC'|'DESC'}:{})};
  await saveSettings(workspace,{...saved.value,mappings:[...saved.value.mappings.filter(m=>m.id!==old?.id),m]},saved.names);confirmation.checked=false;return 'Zuordnung gespeichert. Der nächste unveränderte Ordnerlauf berechnet aus der Historie neu. Frühere Freigaben bleiben unverändert.';
 });
 };
 mountMappings(true);
 mountMappings(false);
 const geo=section('Georeferenzen und Kartenverwaltung',hosts.geo);tab(geo,['Referenzquelle','Datentyp','Lizenzprüfung','Stand'],geoSources.map(s=>[s.name,s.type,s.license,'DATA-07: kein freigegebener Bestand mitgeliefert']));geo.append(element('p','Die strukturellen PLZ-/Ort-Felder sind geliefert. Geomapping und Fachkarten sind ausdrücklich nächste Entwicklungsstufe. Vorhandene Referenzgrundlagen bleiben erhalten. Es gibt keine Online-Geocodierung und keine externen Kartenkacheln.'));
 const file=element('input');file.type='file';file.accept='.json';file.id='lw-geo-file';const fl=element('label','Lokal freigegebene Georeferenz (ewd-geo-reference-1)');fl.append(file);geo.append(fl);const geoSave=element('button','Georeferenz prüfen und übernehmen');geoSave.id='lw-geo-import';geo.append(geoSave);const map=element('div');geo.append(map);
 register(geoSave.id,'Georeferenz übernehmen',async()=>{const f=file.files?.[0];if(!f||f.size>32*1024*1024)fail('Eine Referenzdatei bis 32 MiB auswählen.');const ref=checkedGeo(JSON.parse(await f.text()));if(!ref.approved)fail('Der Referenzbestand ist nicht freigegeben.');const {workspace}=context(),saved=await readSettings(workspace);await saveSettings(workspace,{...saved.value,geo:ref},saved.names);map.replaceChildren(pointMap(ref.points.map(p=>({...p,count:1,label:p.place})),ref.attribution));return 'Georeferenz gespeichert: '+ref.source+' / '+ref.version+' / '+date(ref.date)+'. Fachkarten bleiben zurückgestellt.';});
 const topics=section('Versionierter Themenspeicher',hosts.topics);topics.append(element('p','Acht vorbereitete Daten- und Regelverträge. Keine vollständigen Zukunftsfunktionen und kein automatischer Phasenübergang.'));
 const load=element('button','Themenspeicher öffnen');load.id='lw-topic-open';topics.append(load);const list=element('select');list.id='lw-topic';topics.append(list);const owner=element('input'),note=element('textarea'),priority=element('select');owner.id='lw-topic-owner';note.id='lw-topic-note';options(priority,['niedrig','normal','hoch'].map(v=>[v,v]));for(const [text,input]of [['Verantwortung',owner],['Priorität',priority],['Entscheidung / Klärung',note]] as const){const l=element('label',text);l.append(input);topics.append(l);}const topicDetails=element('div');topics.append(topicDetails);const topicSave=element('button','Themenänderung versioniert speichern');topicSave.id='lw-topic-save';topics.append(topicSave);let current:Topic[]=[];
 register(load.id,'Themenspeicher öffnen',async()=>{current=(await readSettings(context().workspace)).value.topics;options(list,current.map(t=>[t.id,t.id+' – '+t.label]));list.onchange=()=>{const t=current.find(t=>t.id===list.value)!;owner.value=t.owner;priority.value=t.priority;topicDetails.replaceChildren(element('p',t.fields.join(' · ')),element('p',t.requirements),element('p',t.decisions.join(' · ')),element('p','Version '+t.version+' · '+t.approval));};list.onchange(new Event('change'));return 'Themenverträge geöffnet.';});
 register(topicSave.id,'Themenänderung speichern',async()=>{if(!note.value.trim())fail('Eine nachvollziehbare Entscheidung oder Klärung eingeben.');const {workspace}=context(),saved=await readSettings(workspace),t=saved.value.topics.find(t=>t.id===list.value);if(!t)fail('Themenspeicher zuerst öffnen.');const changed:Topic={...t,owner:owner.value.trim(),priority:priority.value as Topic['priority'],version:t.version+1,decisions:[...t.decisions,note.value.trim()],history:[...t.history,{at:new Date().toISOString(),note:note.value.trim()}]};await saveSettings(workspace,{...saved.value,topics:saved.value.topics.map(x=>x.id===t.id?changed:x)},saved.names);note.value='';return 'Themenrevision gespeichert. Keine Entwicklungsfreigabe ausgelöst.';});
 const report=section('REPORT-001 – gemeinsamer Berichtsvertrag');report.append(element('p','Vorlage mit identischen KPI-Bindungen und getrennten Zählobjekten. Kontaktzuweisungen sind ausdrücklich eine zukünftige, nicht aktive Bindung.'));const exportButton=element('button','Berichtsdefinition herunterladen');exportButton.onclick=()=>download('REPORT-001.json',JSON.stringify(report001,null,2));report.append(exportButton);
}
