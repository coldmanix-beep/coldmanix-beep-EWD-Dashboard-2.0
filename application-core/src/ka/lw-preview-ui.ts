/** A private preview in the existing Import Center, not a second import engine. */
import { byId, element, table } from '../ui';
import { bytes, date, number } from '../locale';
import { previewDeliveryGroups, type LwPreview } from './lw-preview';
import {readLwHistory} from './lw-history';
import {lwBaseRegistry} from './lw-base';
import {lwArchiveStates} from './lw-archive';
import {lwProfiles} from '../export-contract';
import type {FileReader} from '../contracts';
import {userError} from '../ui';
export type LwPreviewItem={name:string; result?:LwPreview; error?:string; stage?:string};
export async function renderLwStage(folder?:FileReader){
 const host=byId('lw-stage-history'),inventory=byId('lw-base-inventory'),history=byId('lw-history-inventory');for(const node of [host,inventory,history])node.replaceChildren();
 if(!folder){for(const node of [host,inventory,history])node.append(element('p','Kein privater Datenordner verbunden.'));return;}
 try{const r=await lwBaseRegistry(folder),archive=await lwArchiveStates(folder,r.entries),byStage=new Map(r.entries.map(e=>[e.receipt.id,e.manifest]));
  const state=(id:string)=>{const m=byStage.get(id);return !m?'Privat bereitgestellt':r.active.get(m.source)?.stageId===id?'Neueste Beobachtung':r.base.get(m.source)?.stageId===id?'Letzter BASE-Stand':'Früherer Lieferstand';};
  const arch=(id:string)=>archive.get(id)==='archived'?'Entfernung belegt':archive.get(id)==='copy-only'?'Archivkopie belegt':'Noch nicht belegt';
  const deliveries=[...r.staged.receipts].sort((a,b)=>a.preview.source.localeCompare(b.preview.source)||b.preview.asOf.localeCompare(a.preview.asOf));
  host.append(element('p',number(r.staged.receipts.length)+' gespeicherte Bereitstellungen; '+number(r.entries.length)+' normalisierte Lieferstände; '+number(r.staged.orphanParts+r.orphanParts)+' unbestätigte Teilobjekte. Keine LW-Anwenderfreigabe.'));
  const stageTable=element('div','','table-scroll');host.append(stageTable);
  table(stageTable,['Quelle','Quelltag','Lieferrolle','Zeilen','Haupt-IDs','Dateigröße','Datenstatus','Archivbeleg'],deliveries.map(x=>[x.preview.source,date(x.preview.asOf),x.preview.role,number(x.preview.readRows),number(x.preview.distinctParents),bytes(x.preview.bytes),state(x.id),arch(x.id)]),'Noch keine LW-Bereitstellungen.');
  inventory.append(element('p','LW-Datenhaltung · '+number(r.active.size)+' Quellen mit bestätigter Übernahme. Umfang bezieht sich auf den jeweiligen Quellstand; Vollständigkeit des Lieferzeitraums nicht belegt. Archivbelege sind historische Nachweise, keine aktuelle Prüfung des Archivordners.'));
  const inventoryRows=lwProfiles.flatMap(profile=>{
   const records=deliveries.filter(x=>x.preview.source===profile.id);
   if(!records.length)return [[profile.id,'—','—','Keine Bereitstellung','—','—','—','—','—','—','—']];
   return records.map(x=>{const p=x.preview,d=p.dateRoles.created;return[p.source+' / '+p.revision,date(p.asOf),p.role==='BASE'?'BASE':'Laufend',state(x.id),date(d?.first)+' – '+date(d?.last),number(p.readRows),number(p.distinctParents),number(p.relations.reduce((n,k)=>n+k.links,0)),p.referenceVersion?number(p.status.reduce((n,k)=>n+k.unknown+k.conflict+k.noReference,0))+' nicht zugeordnet':'Keine REF-Version',p.geo.collected?number(p.geo.conflicting)+' Konflikte / '+number(p.geo.withoutValidPair)+' ohne Paar':'Nicht erhoben',arch(x.id)];});
  });
  const baseTable=element('div','','table-scroll');inventory.append(baseTable);
  table(baseTable,['Quelle / Revision','Quelltag','Lieferrolle','Datenstatus','Anlagezeitraum','Zeilen','Haupt-IDs','Beziehungen (je Rolle summiert)','REF-Hinweise','GEO-Hinweise','Archivbeleg'],inventoryRows,'Noch keine LW-Datenbestände.');
  const h=await readLwHistory(folder,r);history.append(element('p','Aktuelle Sicht: LW_002 = letzte Beobachtung des Bestands; andere Quellen = deduplizierte bekannte Vorgänge und Beziehungen aller bestätigten Lieferungen. Eine fehlende ID ist kein Erledigungsbeweis. Unterschiedliche Kopfstatus-IDs zwischen Beobachtungen belegen keinen tatsächlichen Ereigniszeitpunkt.'));
  const hTable=element('div','','table-scroll');history.append(hTable);
  table(hTable,['Quelle','Strategie','Beobachtung von – bis','BASE / laufend','Aktuell bekannte Haupt-IDs','Historisch beobachtete Haupt-IDs','Haupt-ID-Beobachtungen','Beziehungen aktuell','Kopfstatus-ID geändert / gleich / nicht vergleichbar','Anlagezeitkonflikte'],lwProfiles.map(p=>{const s=h.summaries.get(p.id);return s?[p.id,p.mode==='SNAPSHOT'?'Letzter Bestand':'Register ohne Löschung',date(s.firstObservation)+' – '+date(s.lastObservation),number(s.baseDeliveries)+' / '+number(s.regularDeliveries),number(s.currentParents),number(s.historicalParents),number(s.parentObservations),number(Object.values(s.currentRelations).reduce((a,b)=>a+b,0)),number(s.parentStatusChanges)+' / '+number(s.parentStatusUnchanged)+' / '+number(s.parentStatusNotComparable),number(s.creationConflicts)]:[p.id,r.active.has(p.id)?'Historienabgleich offen':'Keine Übernahme','—','—','—','—','—','—','—','—'];}),'Keine bestätigte Historie.');
  for(const s of h.summaries.values()){const box=element('details');box.append(element('summary',s.source+' · Anlagezeitraum der aktuellen Sicht'));const t=element('div','','table-scroll');box.append(t);table(t,['Anlagemonat','Eindeutige Haupt-IDs'],Object.entries(s.createdMonths).map(([m,n])=>[m==='unknown'?'Ungeklärt':m.slice(5)+'.'+m.slice(0,4),number(n)]),'Keine Vorgänge.');history.append(box);}

 }catch(e){for(const node of [host,inventory,history])node.append(element('p','LW-Register nicht lesbar: '+userError(e)));}
}
export function renderLwPreview(items:LwPreviewItem[]){
 const host=byId('lw-preview-results');host.replaceChildren();
 if(!items.length){host.append(element('p','Keine LW-Dateien geprüft.','small'));return;}
 const groups=previewDeliveryGroups(items.flatMap(item=>item.result?[item.result]:[]));
 if(groups.length){
  host.append(element('h3','Gleiche Quelle und gleicher Stichtag in dieser Auswahl'));
  const summary=element('div','','table-scroll');host.append(summary);
  table(summary,['Quelle','Stichtag','Dateien','Verschiedene Originalhashes','Bewertung'],groups.map(g=>[g.source,date(g.asOf),number(g.count),number(g.distinctHashes),g.state]),'Keine Konflikte.');
  host.append(element('p','Nur diese Auswahl verglichen, kein Abgleich mit gespeicherter Historie. Eine Auswahl allein ändert keinen Stand.','small'));
 }
 for(const item of items){
  const box=element('details');box.open=true;box.append(element('summary',item.name+' · '+(item.error?'Nicht geprüft':item.result?.warnings.length?'Geprüft mit Hinweisen':'Struktur geprüft')));
  if(item.error){box.append(element('p',item.error));host.append(box);continue;}
  if(item.stage)box.append(element('p','Bereitstellung: '+item.stage));
  const r=item.result!;
  box.append(element('p',r.source+' · '+r.role+' · Quellstichtag '+date(r.asOf)+' · Revision '+r.revision+' ('+r.columns+' Spalten) · '+r.encoding+' · '+bytes(r.bytes)));
  box.append(element('p','Originalhash (privat): '+r.sha256+' · Vollständigkeit nicht belegt. Keine fachliche Freigabe.','small'));
  const summary=element('div','','table-scroll');box.append(summary);
  table(summary,['Prüfung','Anzahl'],[['Logische CSV-Datensätze',number(r.readRows)],['Eindeutige Haupt-IDs',number(r.distinctParents)],['Weitere Zeilen mit gleicher Haupt-ID',number(r.repeatedParentRows)],['Haupt-IDs mit widersprüchlichen Kopffeldern',number(r.conflictingParents)],['GEO-Kandidaten eindeutig (nur PLZ/Ort)',number(r.geo.unique)],['GEO-Kandidaten widersprüchlich',number(r.geo.conflicting)],['Haupt-IDs ohne gültiges PLZ-/Ort-Paar',number(r.geo.withoutValidPair)],['Zeilen mit unvollständigem/ungültigem GEO-Paar',number(r.geo.invalidPairRows)]],'Keine Daten.');
  if(r.scope){
   box.append(element('h3','Fachlicher Geltungsbereich · '+r.scope.field+' (eindeutige Haupt-IDs)'));
   const scope=element('div','','table-scroll');box.append(scope);
   table(scope,['Gruppe','Anzahl'],[[r.source==='LW_006'?'E02-Abmeldeaufträge':'IST_KUENDIGUNG = 1',number(r.scope.eligible)],['Andere',number(r.scope.other)],['Unbekannt/fehlend',number(r.scope.unknown)],['Widersprüchlich',number(r.scope.conflicting)]],'Keine Daten.');
  }
  box.append(element('h3','Zeiten (je CSV-Zeile)'));
  const dates=element('div','','table-scroll');box.append(dates);
  table(dates,['Zeitrolle','Von','Bis','Gültig','Fehlt','Ungültig','Nach Quelltag'],Object.entries(r.dateRoles).map(([k,a])=>[k,date(a.first),date(a.last),number(a.valid),number(a.missing),number(a.invalid),number(a.future)]),'Keine Zeitfelder.');
  box.append(element('h3','REF_001 – '+(r.referenceVersion?'geprüfte Version '+r.referenceVersion:'kein aktiver Referenzstand')));
  const states=element('div','','table-scroll');box.append(states);
  table(states,['Statusfeld (je Zeile)','Zuordnung','Fehlt','Nicht erhoben','Ohne Referenz','Unbekannt','Konflikt'],r.status.map(s=>[s.field,number(s.matched),number(s.missing),number(s.notCollected),number(s.noReference),number(s.unknown),number(s.conflict)]),'Keine Statusfelder.');
  const links=element('div','','table-scroll');box.append(element('h3','Beziehungen (eindeutig je Haupt-/Ausgangs-/Kind-ID)'),links);
  table(links,['Feld','Beziehungen','Zeilen ohne gültigen Ausgang','Zeilen mit ungültiger ID'],r.relations.map(a=>[a.field,number(a.links),number(a.missingParentRows),number(a.invalidIdRows)]),'Keine Kindbeziehungen im Profil.');
  if(r.warnings.length){const ul=element('ul');for(const w of r.warnings)ul.append(element('li',w));box.append(ul);}
  host.append(box);
 }
}
