# Gezielte Konsolidierung der KA001-Tests

Technische Basis ist a21a6172c30d9567c8f80d39e6f033d90197e5a5. Die Schreibzuständigkeit wurde durch den Auftraggeber exklusiv diesem Lauf übertragen. Der unveränderte lokale Commit 287034506de6e747b958324ab60aa88a00d18673 bleibt im ursprünglichen Checkout und zusätzlich über refs/archive/ka053-local-2870345 erreichbar.

Übernommen wurden ausschließlich fachliche Browser-Testaussagen in test/ka053-spill-browser.test.cjs. Es wurden weder die lokale Tabelle noch die lokalen Varianten von computeAnalysis, checkedPeriodGroup, checkedReport oder runWeek übertragen. Die bestehenden Tests für kombinierte Filter, zwei Gruppierungsmerkmale, historische Delta-Vergleiche, segmentierte Vertragsmuster und Backup/Restore bleiben enthalten.

Die zusätzliche Fixture enthält sechs Rechnungen in vier Kalenderwochen, drei Monaten und zwei Jahren. Zwei Rechnungen teilen Vertrag A im Dezember, zwei teilen Vertrag B im Januar. Die Beträge und Leistungsenden sind im Test explizit vorgegeben. Nach Auswahl der Diagrammgranularität und des zugehörigen Datumsbereichs prüft der Browser die sichtbaren blockbasierten Kennzahlen mit exakter Gleichheit.

| Auswahl | Rechnungen | Verträge | Volumen EUR | Median Tage |
| --- | ---: | ---: | ---: | ---: |
| 02.–08.02.2026, Woche | 1 | 1 | 500,00 | 9 |
| Februar 2026, Monat | 2 | 2 | 1.100,00 | 10 |
| 2026, Jahr | 4 | 3 | 1.800,00 | 8 |
| 2025, Jahr | 2 | 1 | 300,00 | 2 |

Die Abfrage der sichtbaren Kennzahl wartet nach jeder Auswahl auf den vollständigen erwarteten Text. Die vorhandenen Remote-Tests wurden inhaltlich erhalten.

## Ausgeführte Prüfungen

TypeScript-Prüfung und Build erfolgreich. npm run test:051 bestand mit 249 Tests. Beide Browserregressionsdateien ka053-spill-browser.test.cjs und ka053-correlated-browser.test.cjs bestanden gemeinsam mit drei Testfällen. Die neue Periodenprüfung dauerte 4,9 Sekunden. Die synthetische Browserprüfung verwendet den bestehenden Loopback-Adapter und die aktive Chromium-Sandbox.

Dieser Nachweis umfasst die gezielte Testkonsolidierung. Der isolierte 150-MB-Lauf einschließlich Delta, Performance bei hoher Vertragsanzahl, vollständige Detailwidgets und der reguläre Mehrquellenpfad sind weiterhin offen.
# Fortsetzung: gefilterte Detailwerte

## WIP: gemeinsamer KA_001-/LW-/REF-Lauf

Weitere konkrete P0-Fortschrittskorrektur: Die eindeutige Rechnungsmenge darf bei DELTA nicht durch die Zeilenzahl der letzten Lieferung geteilt werden. Ihre Gesamtmenge ist bis zum Ende der Reduktion unbekannt; der Balken bleibt daher unbestimmt. Tatsächlich gezählte Datensätze werden dennoch angezeigt. Berechnungsphasen und Zähler werden jetzt im bestehenden privaten Messbeleg gespeichert. Ein leeres aktuelles Dateifeld verhindert dabei eine falsche Zuordnung zur zuletzt importierten CSV.

Der private Messbeleg erhält außerdem das unveränderte konfigurierte 6-MiB-Blattbudget sowie tatsächlich beobachtete maximale Rechnungsschlüssel und Blattzahl des ersten Rechnungsdurchlaufs. Das ist keine Behauptung über den gesamten Heap, andere Reduktionsphasen oder ungemessene Worker. Die bisherigen bereinigten Supportexporte übernehmen diese privaten Zusatzwerte nicht. Typprüfung bestanden; Browser- und Persistenzassertionen für diese Änderungen sind vorbereitet und warten auf das Ende des isolierten Großtests.

Der synthetische Entwicklungsweg berechnet nun ausschließlich die KA_001-Teillieferungen über invoiceVersions(), während die vorhandenen LW-/REF-Mechanismen anschließend im selben Wochenlauf weiterarbeiten. Das KA-Ergebnis wird in die bestehende Ergebniszusammenführung eingesetzt; moderne LW-Quellen bleiben im vorhandenen Abschnittspfad. Für eine leere Restarbeit wird kein alter Analyseworker mehr gestartet. KA-Berechnungsfehler werden für die Quelle zurückgehalten, damit gültige LW-Ergebnisse weiterlaufen können. Abbruch und Profilverletzungen bleiben gesperrt.

Dies ist weiterhin ausschließlich ein synthetischer WIP unter dem bestehenden Entwicklungsparameter. KA_003/005/006 sind in diesem Parameter noch nicht angeschlossen, der normale Produktpfad ist noch nicht umgestellt. Keine Freigabe zur Auslieferung. Typprüfung bestanden; der neue tatsächliche Misch-Browserfall ist noch nicht ausgeführt. Er prüft KA_001, LW_003, LW_005 und REF gemeinsam, Schreibfehler in beiden Richtungen, stale-Kennzeichnung und Wiederanlauf. Er wird erst nach Ende der laufenden isolierten Großmessung gestartet.

Der laufende Großtest verwendet unverändert das entpackte Programm aus 24cbd1f, ZIP SHA-256 700fbc578c406eeb37b38063d4465d58c916c83faa21f28d62b12e7210b8da24. Seine Messungen sind kein Nachweis für diesen neueren WIP. Paket-CRC und relative Paketpfade sind geprüft; alle vier kleinen Browserfälle dieses entpackten Pakets bestanden vor Beginn des Großlaufs (40.770 ms).

## Konkrete fachliche Befunde nach der Konsolidierung

Ein Vergleich der tatsächlich veröffentlichten Serien output, created und invoiceStats mit kpiSession() auf heterogenen Daten über den Jahreswechsel wies drei fehlende Berichtsfelder nach: financeRevision, backtests und mae. Ausschließlich dieser nachgewiesene Befund wurde im KA_001-Zweig von computeAnalysis() korrigiert. Da dieser Entwicklungszweig weiterhin nur KA_001 zulässt, existieren dort keine Planursprünge für Rückprüfungen: 0/null entspricht der geprüften Referenz, nicht einer behaupteten Forecastgüte. Bei der noch offenen Mehrquellenintegration muss die tatsächliche fachliche Rückprüfung erhalten bleiben.

Ein weiterer tatsächlicher Browser-Referenzfall mit zwei nicht gebuchten und einer vordatierten gebuchten Rechnung zeigte einen fehlenden Output-Nullpunkt. Der neue Pfad übernimmt nun den bestehenden Referenzvertrag: ein bestätigter Output von null am Quellstichtag bei drei erhaltenen Registerrechnungen, davon eine vordatiert. Das ist kein Nullwert für eine fehlende Quelle. checkedPeriodGroup() und windowEnd bleiben unverändert.

Nach den Korrekturen: Typprüfung, Build, 250 Kerntests und vier Browserfälle PASS (38.760 ms). Beide veröffentlichten Berichtsfälle stimmen in allen drei genannten Serien vollständig mit der bisherigen Berechnung überein. Der Großtest wurde zusätzlich für beobachtete Admin-/Viewer-Heapwerte über CDP vorbereitet. Nicht messbare Worker-Heaps und kurze Spitzen bleiben ausdrücklich unbekannt.

Der bisher fehlende operative Vergleich abgeschlossener Kalenderwochen/Monate ist ebenfalls blockweise angebunden. Alte und neue Ansicht nutzen dieselbe Kalenderbereichs- und Veränderungsberechnung aus operational.ts. Die bestehende Referenzansicht behält ihr Verhalten. Bei einer historischen Auswahl verwendet die Blockansicht denselben ausgewählten Quellstand für beide Perioden. Teilperioden bleiben ausdrücklich zu bestätigen, Prozentwerte bei Vorwert null bleiben nicht verfügbar. Wie bisher ersetzen die Vergleichsperioden nur für diesen Vergleich die darüberliegenden Zeitfilter; fachliche Filter gelten weiter gemeinsam.

Nachweis: Typprüfung, Build, 250 Kerntests und drei Browserfälle bestanden (37.573 ms). Der Kernvergleich prüft die Blockwerte gegen invoicePeriods(); die Oberfläche bestätigt unabhängig Januar/Februar mit jeweils zwei Rechnungen, einem/zwei Verträgen, 700,00/1.100,00 Euro und Median 6/10 Tagen. Die reguläre Mehrquellenintegration bleibt hiervon unberührt und weiterhin offen.

Zusätzlicher Schutz-Nachlauf: hydrateCube() setzt beim Eintritt eine feste, datenfreie Performance-Marke. In den beiden Block-Browsertests wird genau diese Marke gesperrt; ein versuchter Aufruf wird gezählt und löst einen Fehler aus. Am Ende wird der Zähler aller geöffneten Anwendungsseiten auf null geprüft. Der normale Altfreigabenpfad bleibt unverändert benutzbar. Typprüfung, Build, 250 Kerntests und drei Browserfälle bestanden mit diesem Schutz (45.428 ms gesamt).

Der anschließend vorbereitete Großtest verlangt einen sauberen, zum aktuellen Commit passenden Paketstand. Er erweitert die bisherigen Sollwerte um Gas UND Turnusrechnung, Median/P90, vier exakte Wochenwerte sowie die kombinierte aktuelle/historische DELTA-Auswahl. Manifestgrößen, Blockreferenzen und die größte tatsächliche Blockgröße werden protokolliert. Diese erweiterten Großassertionen sind vor ihrer tatsächlichen Ausführung noch offen; ältere Großnachweise werden dadurch nicht rückwirkend erweitert.

Abschließender gezielter Nachlauf: Typprüfung und Build sowie alle 250 Kerntests bestanden. Beide bestehenden Browserdateien liefen sequenziell mit drei bestandenen Fällen (37.178 ms gesamt). Geprüft sind sichtbare Hauptwerte, vollständige Gruppierungswerte, disjunkte Latenzklassen, historische Zeitverläufe, verifizierte BASE-/DELTA-Änderungsaggregate und Backup/Restore. Der Periodenfall bestätigt außerdem begrenzte Seiten-/Kachelbreiten bei 390, 768 und 1.366 Pixeln. [Tatsächliche Aufnahme](P5A_053_KA001_ZEITVERLAUF.png).

Ein zunächst ergänzter Test erwartete die privaten Felder newInvoices/changedInvoices/amounts im öffentlichen Freigabezeilenschema. Dieser Test war falsch: Das öffentliche Schema enthält diese Felder absichtlich nicht. Der korrigierte Test prüft stattdessen die veröffentlichten Änderungsblöcke und bestätigt, dass die privaten Felder nicht enthalten sind. Dafür wurden weder computeAnalysis(), checkedPeriodGroup() noch die bestehende windowEnd-Behandlung geändert.

Die folgenden Absätze beschreiben die zeitliche Entstehung der Änderungen; dort als ausstehend bezeichnete gezielte Browserregressionen sind durch diesen Nachlauf erledigt. Die reguläre Mehrquellenintegration und die übrigen Gesamtgates aus Issue #40 bleiben offen.

Der aufklappbare Zeitverlauf liest verifizierte Zellblöcke und zählt Vertragsmuster je Kalenderwoche, Monat oder Jahr. Dabei gelten dieselben kombinierten Filter und historisch gültigen Rechnungsversionen wie bei den Hauptwerten. Es entstehen lediglich begrenzte Anzeigegruppen, keine Wiederherstellung des Gesamt-Cubes. Die unabhängigen Browser-Sollwerte für unterschiedliche Perioden werden zusätzlich gegen die sichtbare Zeitverlaufstabelle geprüft. Diese neuen Browserassertionen sind bis zur tatsächlichen Ausführung noch kein bestandener Nachweis.

Die blockweise Gruppierung verwendet für jede angezeigte Gruppe den bestehenden fachlichen Aggregator. Sie erhält weiterhin die segmentübergreifende Vertragszählung und liefert zusätzlich Forderung, Guthaben, Durchschnitt, Median und P90 der Latenz. Kein vollständiger Cube wird dafür aufgebaut. Die bisherige Grenze von 20.000 Anzeigegruppen bleibt erhalten; zusätzlich werden höchstens 1.048.576 verschiedene Verteilungseinträge über alle Gruppen gehalten. Dies ist eine technische Anzeigegrenze, keine Kürzung oder Änderung fachlicher Kennzahlen. Bei Überschreitung wird die Abfrage mit einer Eingrenzungsmeldung abgebrochen. Es handelt sich nicht um eine Messung des tatsächlichen Heapverbrauchs.

Die tatsächliche blockweise Oberfläche erhält die Latenzverteilung und eine aufklappbare Tabelle zur Betrags- und Datenqualität. Beide verwenden dieselben kombinierten Filter und denselben historischen Quellstand wie die Hauptkennzahlen. Die Browserassertionen für Hauptkennzahlen warten nun auf vollständige exakte Widgettexte statt regulärer Teiltreffer.

Typprüfung, Build und 250 Kerntests bestanden. Der Referenzvergleich prüft sämtliche Gruppenwerte sowie Verteilungen über getrennte Zellblöcke, kombinierte Filter und historische Abfragen. Die Browserregression dieser Änderung steht noch aus. Der gleichzeitig laufende isolierte BASE-/DELTA-Browserfall verwendet unverändert das entpackte Programm aus 8f5f0c6 und prüft diese neueren Detailänderungen ausdrücklich nicht. Während seiner RSS-Abtastung wurde kein zweiter Browsertest gestartet; kurze Typprüfungs-/Build-/Node-Regressionen liefen auf derselben Maschine. Seine Dauer ist deshalb kein exklusiver CPU-Benchmark.


## Wiederaufnahme: Mischlauf und Fortschrittsprüfung

Auf Ausgangsstand 7156100 ergab der erste Mischtest einen fehlenden KA-Bestand an einem reinen LW-Stichtag. Der synthetische Mischpfad führt den zuletzt bekannten Rechnungsbestand nun chronologisch fort; vor dem ersten KA-Stand bleibt er unbekannt. Ein Namenskonflikt im Fortschrittstest wurde korrigiert. Typprüfung und Build bestanden; 250 Kerntests auf 7156100 bestanden. Nach der Korrektur bestanden fünf sequenzielle Browserfälle, einschließlich gemeinsamem KA_001/LW_003/LW_005/REF-Lauf, Fehlerisolation in beide Richtungen, stale-Kennzeichnung, Wiederanlauf, Fortschrittsbeleg, historischen Filtern, Nullbestand und Periodenvergleich. Der neue Pfad bleibt ausdrücklich synthetischer WIP; die übrigen KA-Quellen und die reguläre Verarbeitung sind nicht integriert.

Der isolierte Großlauf des Pakets 24cbd1f erreichte BASE-Freigabe nach 915.664 ms; nach Neustart der Umgebung existiert kein abgeschlossenes DELTA-Testprotokoll. Kein PASS für den gesamten Lauf behauptet. Der zuvor vollständig bestandene BASE-/DELTA-Lauf auf 8f5f0c6 bleibt mit seinen Grenzen im Großlaufbericht dokumentiert. T01–T12 und die Auslieferung bleiben offen.

## M1 WIP: KA-Quellstatus

Der Freigabevertrag akzeptiert optional einen geprüften KA-Quellstatus `stale` oder `missing` je KA-Quelle. Alte Freigaben ohne das Feld bleiben lesbar; andere Quellnamen und Statuswerte werden zurückgewiesen. Typprüfung, Build und der gezielte Vertragstest bestanden. Der Status wird noch nicht durch den Wochenlauf gesetzt oder im Viewer angezeigt. Keine reguläre Aktivierung oder M1-Abnahme.

Unmittelbar nächster Eingriff: In weekly.ts bei KA001-Berechnungs- oder Blockkopierfehler die zuvor freigegebenen KA001-Perioden- und Cube-Blöcke verifizieren, bei Erfolg als stale mit zugehörigem alten Quellenbeleg übernehmen, andernfalls missing markieren; Quervergleiche zurückhalten. Anschließend den normalen KA001-Pfad in admin.ts anschließen und ka053-mixed-browser.test.cjs gemäß Kommentar 7649595099 ohne Testschalter durchführen. Letzter ausgeführter Befehl: `node --test --test-name-pattern='KA-Quellstatus' test/weekly.test.cjs` nach `npm run build:ka`, PASS 1/1. Wiederaufnahme im application-core: `npm run typecheck && npm run build:ka && node --test test/weekly.test.cjs`.

## M1 WIP: regulärer Rechnungsweg und stale-Rückfall

Der Wochenlauf wählt bei KA001 ohne weitere KA-Quellen den segmentierten Rechnungsweg auch ohne URL-Parameter und ohne SYN-Präfix. Das Pilotprofil bleibt bis zum vollständigen Nachweis auf dem bisherigen Pfad. Andere KA-Quellen verbleiben bis M2–M4 auf dem bisherigen gemeinsamen Pfad; M1 ist deshalb noch nicht vollständig abgeschlossen. Der Laufbericht kennzeichnet die unvollständigen quellenübergreifenden Funktionen.

Bei KA001-Fehler im neuen Pfad prüft der Wochenlauf den vorherigen Quellenbeleg und liest Perioden- und Cube-Blöcke erneut. Nur wenn diese verfügbar sind, führt er den alten KA001-Stand samt Quellenabdeckung und den früheren Eingangsbelegen als stale fort; andernfalls wird missing ausgegeben. Der Viewer kennzeichnet stale ausdrücklich. Abhängige Werte werden nicht aus inkompatiblen Ständen übernommen. Ein anfänglicher Browserlauf scheiterte an widersprüchlicher Quellenabdeckung; der Wochenlauf übernimmt nun auch die zugehörigen alten KA-Berichtszeilen. Ein weiterer Regressionstest erwartete den entfallenen Hinweis auf den bisherigen Testschalter und wurde auf den tatsächlichen Hinweis zu offenen Verknüpfungen aktualisiert.

Typprüfung und Build bestanden. 251 Kerntests bestanden vor der letzten Hinweisänderung. Anschließend bestanden fünf Browserfälle (58.481 ms), darunter normaler Mischlauf ohne URL-Parameter mit IDs ohne SYN-Präfix, 300/350 EUR, stale-Rückfall, Quellfehler und Wiederanlauf. Kein T01/T02-PASS; weitere Pilot-, manuelle Analyse-, Altbestands- und Quellenregressionen sowie M2–M5 stehen aus. Keine Auslieferung.

## M1 WIP: Finanzdiagramm und Altregression

Die umfassendere Browserregression fand beim neuen KA001-Blockpfad das fehlende bestehende Diagramm „Forderungs- und Guthabenvolumen je Gesellschaft“. Es ist über blockweise Gruppenabfragen wieder angeschlossen. Der gezielte Browsertest mit Milliardenbeträgen, Centwerten und vier Bildschirmbreiten bestand; anschließend bestanden fünf KA001-/Mischbrowserfälle (58.088 ms). Die Diagrammgruppierung zählt derzeit auch Vertragsmitgliedschaften, obwohl das Finanzdiagramm sie nicht benötigt; die Last bei sehr vielen Verträgen muss noch gemessen und gegebenenfalls reduziert werden.

Die Altregression 0.4.7 scheiterte zunächst an einer veralteten Testnavigation. Die Testnavigation führt jetzt über Einstellungen zur tatsächlich vorhandenen KA-Validierung. Beim erneuten Lauf erreicht der Test anschließend einen ausgeblendeten und deaktivierten manuellen Veröffentlichungsbutton (`#publish`), auf den sein historischer Ablauf wartet. Letzter Befehl: `EWD_P31_MODE=loopback node --test --test-name-pattern='Update aus 0.4.6' test/profile-browser.test.cjs`, FAIL nach 30 s auf den Button. Der nächste konkrete Schritt ist, den historischen Testablauf gegen den aktuellen bewusst gestalteten Veröffentlichungsvertrag abzugleichen und die erforderliche Altbestands-/Rollbackprüfung ohne Änderung fachlicher Anforderungen auszuführen. Danach M1-Pilot-, REF-only-, Marker- und Blockintegritätsfälle vervollständigen. Die sechs weiteren geprüften 0.4.10-Browserfälle bestanden; zwei optionale Alt-/Großfälle waren mangels Umgebungsvariablen übersprungen.

## M1: historische Browserregression an 0.5.3 angepasst

Der bestehende Profiltest berücksichtigt nun `EWD_TEST_PROGRAM=0.5.2` und `0.5.3` beim automatischen Wochenlauf. Ohne bereitgestelltes Vorgängerpaket erwartet er nach dem Einfrieren die tatsächlich nächste Version 2; mit Vorgängerpaket bleibt die erwartete Version 3. Die Testbezeichnung weist beide Fälle getrennt aus. Die fachlichen Assertions für sechs Boards, kombinierte Filter, Historie, Freeze und Wiederanlauf bleiben erhalten.

`EWD_TEST_PROGRAM=0.5.3 EWD_P31_MODE=loopback node --test --test-name-pattern='Aktuelle Version:' test/profile-browser.test.cjs` bestand (1/1; 21.839 ms). Es war kein Vorgängerpaket konfiguriert: Dies ist kein Altversions-Update-/Rollbacknachweis. Ein erster Versuch erwartete fälschlich Version 3 und zeigte tatsächlich Version 2; die Versionsannahme wurde korrigiert und der gesamte Test erneut ausgeführt.

## M1: Pilot- und REF-Regression

Der bestehende Pilot-Browserfall wurde an die aktuelle Navigation und die aktuelle KA-Filteroberfläche angepasst. Er prüft weiterhin mit synthetischen Testkopien den lokalen Referenzabgleich, die Ablehnung des privaten Datenordners im Viewer, den erlaubten Ergebnisordner, die Filterwirkung sowie den Ausschluss privater Labels und von Exportknöpfen. `EWD_TEST_PROGRAM=0.5.3 EWD_P41_BROWSER=1 EWD_P31_MODE=loopback node --test --test-name-pattern='geschütztes Pilotprofil' test/usability-browser.test.cjs` bestand 1/1 (5.434 ms). Ein früherer Aufruf ohne EWD_P41_BROWSER war übersprungen; die nachfolgenden Starts zeigten veraltete Navigations- und Widgetselektoren, die auf die tatsächlich vorhandene Oberfläche übertragen wurden. Pilot verwendet weiterhin den bisherigen Berechnungspfad.

Der vorhandene kombinierte Browserfall bestätigte REF-only ohne Fachmarker, anschließend gemeinsamen KA-/LW-/REF-Import und zwölf Ansichten: `EWD_TEST_PROGRAM=0.5.3 EWD_P31_MODE=loopback node --test --test-name-pattern='gemeinsamer KA/LW/REF-Import' test/lw051-browser.test.cjs`, 1/1 PASS (21.160 ms). Keine Behauptung einer externen Firmenrechner- oder Echtdatenprüfung.

## M1: Marker und Integrität

Der bestehende reguläre Misch-Browserfall prüft nun zusätzlich, dass nach dem gezielt ausgelösten KA001-Blockschreibfehler sämtliche zuvor veröffentlichten Ergebnisdateien einschließlich Marker bytegleich erhalten bleiben. `EWD_P31_MODE=loopback node --test test/ka053-mixed-browser.test.cjs` bestand 1/1; der Fall überprüft weiterhin stale-Anzeige, Rückfall, Wiederanlauf und die LW-Quellen.

Gezielter Kernlauf `node --test --test-name-pattern='Profilwechsel|Leerer Marker|geprüfte Quarantäne|Beschädigter LW-Block|KA-Berechnungsfehler|Fehlender KA-Ergebnisblock|REF65|KA-Quellstatus' test/weekly.test.cjs`: 9/9 PASS. Die Fälle decken manipulierte Marker, Quarantäne, Fehlblöcke, Quellenstatus und REF-only ab. Dies ersetzt keinen vollständigen T08–T12-Nachweis.

## M2 WIP: gemeinsame Snapshot-Maße

Die bisher in cubeSession enthaltenen unabhängigen Maße für KA_003 und KA_006 (Bestand, Sperr-/Fehlerstatus sowie Alters- und Überfälligkeitsverteilung) werden nun durch denselben `addSnapshotMeasures`-Schritt berechnet. Der vorhandene produktive Cube-Aufruf verwendet ihn; quellenübergreifende Nachweise und Identitätsmitgliedschaften bleiben im bisherigen Ablauf. Typprüfung, Build und der vollständige Kernlauf `npm run test:051` bestanden (251/251). Dies ist keine segmentierte Quellenintegration und kein M2-Abnahmenachweis.

Nächster Programmeingriff: Snapshot-Datensätze aus `KaLedger.parts()` anhand derselben vollständigen Zellmerkmale in begrenzte private Partitionen schreiben und unter Erhalt der exakten Entitäts- und Vertragsmitgliedschaften unmittelbar an `stageCubeStreams()` anbinden. Vor einer regulären Aktivierung sind Bestandsbewegungen, Fehlergleichheit und historische Buchungsnachweise über alle Blöcke exakt zu erhalten. M1 ist weiterhin offen: manueller KA001-Analyseweg und geschütztes Pilotprofil nutzen noch den alten Berechnungskern. Letzter Testbefehl: `npm run typecheck && npm run build:ka && npm run test:051`, PASS.

## M2 WIP: bereitgestellte Entitätsintegration

Das vom Auftraggeber bereitgestellte ZIP `KA053_Entitaetsintegration.zip` enthält einen portablen Entitätskern und einen ausdrücklich noch nicht im Gesamtprojekt geprüften Snapshot-Adapter. Beide Quellteile sind übernommen, kompilieren im Projekt und sind ausschließlich Entwicklungsstand. Der Node-Dateisortierer aus dem Paket liegt nur unter `test/`, nicht in der Offline-Anwendung. Neue Blockabfragen unterstützen historische Bewegungen und Lebenszykluswerte; fehlende Buchungsnachweise bleiben bei unvollständiger Grundlage nicht verfügbar. Der Snapshot-Writer prüft vor Rückgabe zusätzlich die Entitätsgewichte je Stichtag gegen die geschriebenen Zellbestände und lehnt doppelte Stichtagspositionen ab.

Tatsächlich ausgeführt: `npm run typecheck`, `npm run build:ka`, `npm run test:051` (251/251 PASS); `node --max-old-space-size=64 --test --test-concurrency=1 test/ka053-entity-reference.test.cjs` (5/5 PASS; Node-Testadapter, 4.000 Entitäten/12.000 Beobachtungen, 4.214 ms, beobachtete Prozess-RSS 127.172 KiB); `node --test test/ka053-snapshot-ledger.test.cjs` (1/1 PASS). Letzter Test verwendet echte KaLedger.parts()-Abschnitte, drei synthetische KA003-Stichtage, geprüfte Ergebnisblöcke, Vergleich der Bestands- und Bewegungswerte gegen cubeSession(), Filter, fehlenden Entity-Block und Prüfung auf private Schlüssel in Ergebnisdateien. Er ist ein Node-Integrationsfall, kein Browser- oder Großlastnachweis.

Noch offen: neue Quellen an Wochenlauf und Viewer anschließen; sämtliche Snapshot-Serien, Fehler-/Statusansichten, vollständige Bewegung und verträgliche quellenübergreifende Buchungsnachweise erhalten; Integrität aller Lese-/Backup-/Rollbackwege prüfen. KA006 benötigt denselben Referenzvergleich und integrierten Browsernachweis. M1 und M3–M5 bleiben offen. Keine Aktivierung des unvollständigen Writers in der regulären Anwendung und keine Auslieferung.

## M2 WIP: versionierte Snapshot-Blöcke und Viewer

Neue Snapshot-Indizes verwenden `ka-snapshot-segments-1`, damit sie eindeutig von älteren Cube-Indizes unterschieden werden. Vor Veröffentlichung validiert `verifyCubeBlocks()` zusätzlich die Entitätsgewichte pro beobachtetem Stichtag; fehlende Muster oder doppelte Positionen blockieren die Freigabe. `hydrateCube()` lehnt das neue Format ab. Alte Indizes behalten ihr bisheriges Format und ihre Lesepfade.

Die neue, noch unvollständige Snapshot-Ansicht liest Werte und Bestandsbewegungen blockweise. Sie zeigt Bestand, Verträge, Alter, Sperre beziehungsweise Fehlerstatus sowie Zugänge, Abgänge, Wiederkehrer und Fehler-/Status-/Textänderungen. Quellenübergreifende Buchungsnachweise sind ausdrücklich als nicht verfügbar gekennzeichnet. Die zahlreichen weiteren bisherigen KA003-Ansichten, Detailwidgets und Gruppen sind noch nicht übertragen; der neue Writer ist deshalb weiterhin nicht mit dem regulären Wochenlauf verbunden.

Tatsächliche Prüfung: Typprüfung und Build PASS, `node --test test/ka053-snapshot-ledger.test.cjs` PASS, `npm run test:051` 251/251 PASS. `EWD_P31_MODE=loopback node --test test/ka053-snapshot-view-browser.test.cjs` PASS: echte Ledgerabschnitte und Ergebnisblöcke werden im bestehenden Veröffentlichungsmodul direkt freigegeben und im Browser angezeigt. Die Fixture bestätigt drei Stichtage, Verträge, Filter, Zu-/Abgänge, Textänderungen und sperrt vollständige Hydrierung. Dieser Test überspringt den Wochenlauf und ist kein vollständiger M2- oder Liefernachweis.

Nächster Eingriff: vorhandene vollständige KA003-Fachansichten und Reihen aus `snapshotSeries` auf begrenzte Abfragen übertragen, kompatible Quellstatus-/Belegbehandlung im Wochenlauf implementieren und erst dann den Writer im regulären Pfad aktivieren; anschließend dieselbe Kette mit echten Eingangsdateien und Fehlerfällen im Browser durchlaufen. KA006, M1-Rest und M3–M5 bleiben offen. Keine Produktivfreigabe.

## M2 WIP: fachliche Eingangsmerkmale

Gemäß Issue-Kommentar 7651331597 werden additive Merkmale direkt aus den privaten Ledgerzeilen erfasst, bevor die vereinheitlichten Cube-Dimensionen entstehen: gültiger Planmonat oder fehlend/ungültig, ursprüngliche Rechnungsart, fehlender Vertrag, Altersabweichung sowie bei KA006 fehlender Auftrag. Der bestehende KA003-Referenzreducer nutzt dieselbe Zeilenregel für Planqualität, Rechnungsart und Altersabweichung. Der Snapshot-Writer bietet einen zeilenweisen Empfänger; dieser muss bei einem Schreib- oder Integritätsfehler seine nur temporär erfassten Aggregate verwerfen. Es werden hierdurch noch keine neuen öffentlichen Daten oder vollständigen Reihen veröffentlicht.

Typprüfung und Build sowie `npm run test:051` bestanden (251/251). `node --test test/ka053-snapshot-ledger.test.cjs` bestand 3/3, darunter KA003-Daten mit fehlendem und ungültigem Planmonat, JVA und Turnusrechnung, 28/29 Tagen, fehlendem Vertrag und abweichendem Alterswert sowie KA006 mit fehlendem Auftrag/Vertrag; die additiven Ergebnisse werden mit `snapshotSeries()` verglichen. Dies ist ein Node-/Ledgernachweis, kein Wochenlauf- oder Browsernachweis.

Nächster konkreter Eingriff: vorhandene Übergangsreducer für die private Entitätshistorie ergänzen, insbesondere das frühere 28/29-Tage-Risikosegment pro tatsächlichem Vorgang sowie KA006-Statusmatrix und Fehlergruppenübergänge; die bisherige `snapshotSeries`-/`errorBreakdown`-Logik als Referenz verwenden. Erst nach fachlichem Referenz- und Datenschutznachweis die Tages-/Wochenaggregate mit verifizierten Quellenbelegen in den regulären Wochenlauf und die vollständigen Ansichten einbinden. M2, M1-Rest und M3–M5 bleiben offen; keine technische Auslieferung.

## Liefermodus: gemeinsamer Schnelllauf und LW-Prüfung

Ein sauberes internes Entwicklungspaket wurde auf Programmcommit f330e4a9080ca83a038e81fdad2789017119d4c7 gebaut und entpackt: Voll-ZIP SHA-256 `aa97e0912890ed7bf3b0725ceb400e946c2e9b9adf3fba502a7a4def0161d497`, `sourceDirty=false`, CRC und relative ZIP-Pfade geprüft. Es ist kein Abnahmekandidat.

Der unabhängig gestartete Browserfall `EWD_TEST_PROGRAM=0.5.3 EWD_P31_MODE=loopback EWD_P31_DIST=/tmp/ka053-delivery-mode EWD_LW052_MIXED_ROWS=66000 node --test --test-name-pattern='Vier große LW-Quellen' test/lw052-mixed-volume-browser.test.cjs` bestand auf diesem Paket. Er las 125.454.837 Bytes, je 66.000 Vorgänge in vier LW-Quellen und je 8.250 Folgebeobachtungen für drei Register. Erste Freigabe 202.071 ms, gesamte Testarbeit 279.184 ms. Die geprüften öffentlichen Projektionen enthielten null Kohorten. Dies ist weder T03 noch T04 noch ein Gesamtfreigabenachweis; einzelne notwendige Mindestdateigrößen waren nicht nachgewiesen. Es wurde kein exklusiver Prozessspeicher protokolliert.

`npm run test:053:quick` führt Typprüfung, Build, 251 Kerntests, acht Entity-/Ledgerfälle und sechs sequenzielle Browserfälle aus; jeder Schritt gibt den tatsächlichen Fehlercode weiter. Der Entwicklungsarbeitsbaum war bei der ersten Ausführung geändert (`sourceDirty=true`); alle diese Schritte bestanden. Bei übergebenem Paketpfad verlangt der Schnelllauf übereinstimmenden sauberen Quellcommit und Paketbeleg. Das führende 0.5.3-Misch-Gate ist separat im bestehenden LW051-Browsertest über `EWD_053_INTEGRATION=1` aktiviert: Es sperrt den bisherigen KA-Analyseworker und vollständige Hydrierung und verlangt reale Ergebnisse aller vier KA-Quellen. Der erste Entwurf prüfte nur sichtbare Ansichten und lieferte deshalb fälschlich PASS, obwohl KA fehlte. Nach Ergänzung der tatsächlichen Quellassertionen ergibt die Wiederholung auf f330e4a **FAIL: KA_001 nicht veröffentlicht**. Keine vollständige Integration behauptet.

Der vorhandene Vierquellentest kann mit `EWD_LW053_GATE=1 EWD_LW052_MIXED_ROWS=300000` die Dateimindestgrößen für LW005 (150.000.000 Byte) und LW006 (60.000.000 Byte) vor dem Browserimport erzwingen; die tatsächlichen BASE-Größen werden ausgegeben. Die Zeitlimits des Lasttesttreibers sind für diesen expliziten großen Lauf angepasst, nicht die Anwendungslimits. Die tatsächliche Ausführung und sämtliche weiteren Pflichtbedingungen sind noch offen. Nächster Schritt: sauberes Entwicklungspaket auf dem neuen Commit bauen, diesen isolierten Vierquellen-Großtest ausführen und parallel unabhängige KA-Integration ohne zweiten Browserlauf fortsetzen. T01–T12 bleiben offen.

## Liefermodus: Wiederaufnahme und T05-Testprofil

Der Vierquellen-Großtest wurde auf dem sauberen Paket von Commit `086cf5995e3fd7f80ecee13c05166be2699dc677` gestartet (Voll-ZIP SHA-256 `80374f0e9be05dc727a849cb2cf75caa6dd08eec3f88128dec0f60efa0aea4f2`). Die tatsächlich erzeugten BASE-Dateien haben 300.000 Datensätze je Quelle und folgende Größen: LW002 94.750.264, LW005 172.127.991, LW006 121.002.387, LW007 129.251.592 Byte. Der vollständige Testausgang muss anhand `/tmp/ka053-lw-300k-086.log` geprüft werden; die Dateigrößen allein sind kein PASS. Befehl im Ordner `application-core`:

```sh
EWD_TEST_PROGRAM=0.5.3 EWD_P31_MODE=loopback EWD_P31_DIST=/tmp/ka053-086-testpackage EWD_LW053_GATE=1 EWD_LW052_MIXED_ROWS=300000 node --test --test-name-pattern='Vier große LW-Quellen' test/lw052-mixed-volume-browser.test.cjs
```

Das vollständige Misch-Gate verlangt ergänzend sichtbare KA-Sollwerte für die vier Ansichten; da es zuvor bereits an der fehlenden KA001-Quellfreigabe abbrach, sind diese neuen Assertions im Mischlauf noch nicht erreicht. T05 verlangt nun explizit mindestens 2.500.000.000 Byte und drei Millionen Datensätze in einer einzigen Datei. Das optionale Generatorprofil verwendet unterschiedliche synthetische Prozess- und Partnerbeschreibungen. `node --test test/lw053-t05-fixture.test.cjs` bestand mit 4.096 Datensätzen und tatsächlichem Importparser; die Dateigröße der Stichprobe ist nur eine Hochrechnung, kein Großlastnachweis. Ein vollständiger T05-Browserlauf und die erneute Prüfung aller späteren Commits stehen aus.

Die nächste funktionale Änderung bleibt der reguläre, quellenweise KA-Wochenlauf einschließlich aller bestehenden Reihen, Widgets und fachlichen Abhängigkeiten; die aktuelle gemeinsame `holdKa()`-Behandlung und der Altworker im Mischbetrieb sind noch nicht ersetzt. Danach das echte Integrations-Gate und die paketbezogenen T01–T12 vollständig wiederholen. Keine Auslieferung oder Produktivfreigabe.

## WIP: getrennte Blockprüfung im Wochenlauf

Der Wochenlauf prüft bei mehreren segmentierten KA-Quellen deren Ergebnisblöcke einzeln. Scheitert ein Quellblock oder der KA001-Periodenblock, wird diese Quelle als `missing` markiert und aus Quellenbeleg und Abdeckung entfernt. Erfolgreich geprüfte Quellenblöcke und LW-Ergebnisse bleiben erhalten. Quellübergreifende Reihen werden vorsorglich zurückgehalten; nur die unabhängigen KA001-Reihen bleiben bei erfolgreich bestätigtem Rechnungsblock verfügbar. Der bisherige konservative Pfad für nicht unabhängig segmentierte Altberichte bleibt erhalten. Dies ist ein WIP-Fortschritt und keine vollständige Quellenisolation für den Berechnungsfehler des gemeinsamen Altworkers.

Ausgeführt: `npm run typecheck`, `npm run build:ka`, drei gezielte Wochenlaufprüfungen einschließlich beschädigtem KA003-Block, und `npm run test:051` (252/252 PASS; vor anschließendem äquivalentem Ersatz einer linearen Datumssuche durch eine Map). Der frühere 300.000er-LW-Lauf wurde beim Umgebungswechsel beendet; es liegt kein Testabschluss oder Exitstatus vor, daher nicht nachgewiesen. Der führende Mehrquellen-Browsernachweis und die Produktintegration in `admin.ts` bleiben offen. Kein Entwicklungspaket freigeben, bevor das gemeinsame Integrations-Gate bestanden ist.

Bei beschädigtem segmentiertem Quellergebnis wird zusätzlich ein vorheriges Quellenresultat samt Quellstichtag nur nach erneuter Prüfung der Ergebnisblöcke und des privaten Eingangsbelegs als `stale` übernommen. Für KA001 müssen auch die früheren Periodenblöcke bestätigt werden. Der neue Eingangsbeleg übernimmt bei Rückfall ausschließlich die geprüften alten Eingänge der betroffenen Quelle; Beziehungen zwischen unterschiedlichen Ständen bleiben zurückgehalten. Test: `npm run build:ka && node --test --test-name-pattern='Beschädigter segmentierter KA003-Block|Beschädigter KA003-Block erhält' test/weekly.test.cjs`, 2/2 PASS. Der bestehende Browserfall `EWD_TEST_PROGRAM=0.5.3 EWD_P31_MODE=loopback node --test test/ka053-mixed-browser.test.cjs` bestand 1/1; er prüft KA001 mit LW/REF und ersetzt nicht das vollständige KA-Mehrquellengate. Chromium startete in der eingeschränkten Ausführungsumgebung zunächst wegen des SUID-Sandbox-Helfers nicht; der erfolgreiche Lauf erfolgte mit unveränderter Chromium-Sandbox außerhalb dieser Einschränkung.

Die getrennte Blockprüfung umfasst auch Berichte mit einem segmentierten KA-Quellergebnis und weiteren unabhängigen Inline-Cubes. Widersprüchliche doppelte Quellrepräsentationen bleiben auf dem bisherigen konservativen Prüfpfad. Typprüfung, Build und vier gezielte Wochenlaufprüfungen bestanden. Der vollständige Kernlauf auf Commit `44fc4c8` bestand 253/253; die zusätzliche Inline-Fallprüfung wurde anschließend separat ausgeführt. Die reguläre Mehrquellenberechnung in `admin.ts` und das umfassende Browsergate sind weiterhin nicht umgesetzt; es wurde kein Paket als geprüft ausgegeben.
