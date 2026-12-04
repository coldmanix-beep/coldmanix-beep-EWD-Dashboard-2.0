# Entwicklung 0.4.8 · Issue #25

Ausgangskopf PR #24: `050e48bdc7e198c5c3c146ea9de386c2cfcd5f0d`. Eigenständiger Folgebranch `p4/base-import-contract`; keine Zusammenführung, kein Main-Eingriff. Alte 0.4.7-Programme, Pakete, Berichte und Screenshots werden nicht ersetzt.

## Entscheidungen

1. `src/export-contract.ts` ist die gemeinsame versionierte Adaptergrenze. Bestehende Spalten, Validierungen, Partitionen und fachliche Berechnung bleiben in der vorhandenen Pipeline. Zukunftsfähigkeiten Ereignishistorie und Mehrstichtags-Snapshot sind explizite Vertragsfähigkeiten mit Pflichtfeldern; ihre Laufzeitverarbeitung ist gesperrt, bis fachlicher Auftrag und geprüfte Erweiterung vorliegen.
2. Quell-/BASE-Stichtag, tatsächlicher Importzeitpunkt und fachliche Datumsrollen bleiben getrennt. Es gibt keinen gelieferten technischen Ausführungszeitpunkt: ausdrücklich unbekannt, kein erfundener Zeitstempel. Min/Max und Vordatierungen werden gemessen, Vollständigkeit niemals aus Datumsgrenzen abgeleitet. As-of berücksichtigt nur bis dahin deklarierte Quellstände, nicht künftig nachgelieferte Datumsinhalte. Später eingelesene Historie ist eine retrospektive Rekonstruktion; tatsächliche damalige Kenntnis und eingefrorene Prognosen bleiben getrennt.
3. Append-only: neue Ledgertransaktionen Revision 2 und optionale private Partitionsherkunft; alte Revision 1 bleibt unverändert lesbar. Neue öffentliche Cube-Version 3 enthält ausschließlich geprüfte aggregierte Abdeckung. Version 2 bleibt unverändert lesbar. Keine CSV-Namen, IDs oder Einzelrechnungen im öffentlichen Herkunftsnachweis. Ein Exportbericht enthält nur freigegebene Herkunftsteile; Originalnamen bleiben privat.
4. Kein BASE-Reset: bestehende datierte Upserts entscheiden je Rechnungs-ID. Snapshots und gewichtete Pläne bleiben echte Beobachtungen, keine künstliche Historie oder Planaddition. Korrekturen bleiben ausdrücklich bestätigungspflichtig.
5. Der CSV-Parser verwendet Zeichenbereichs-Slices statt feldweiser Zeichenverkettung. Quote-/CRLF-/Feld-/Zeilengrenzen bleiben getestet. Anlass war ein tatsächlich gemessener hoher Speicherbedarf bei einem gepolsterten synthetischen BASE nahe 96 MiB. Schutzgrenzen bleiben erhalten; keine unbegrenzte Skalierbarkeit.
6. Eine Überschreitung der 192-MiB-Normalisierungsgrenze ist eine verständliche Dateiablehnung; Quellen bleiben erhalten, andere gültige Dateien dürfen weiterlaufen. Systemische Integritätsfehler stoppen weiterhin die Veröffentlichung.
7. Gemeinsame Kachelschrift: ResizeObserver passt Zahlen an die tatsächliche Breite an, mit lesbarer Untergrenze und anschließendem Umbruch. Keine Ellipse, keine abgeschnittenen Zahlen. Beschriftungen dürfen umbrechen. Tabellenüberschriften der Importliste bleiben im normalen Dokumentfluss, damit sie Detailschalter beim Scrollen nicht überdecken. Kein UI-Neustart und keine KPI-Änderung.

## Reproduzieren für technische Verantwortliche

Node.js 24, Python 3, vorhandenes Chromium und die festgeschriebenen npm-Abhängigkeiten verwenden. Anwender benötigen diese Werkzeuge nicht. `npm ci --ignore-scripts`, `npm run typecheck`, `npm run build`, `npm run build:ka` im Ordner `application-core`. Die vollständigen ausgeführten Prüfgruppen und Testumgebungsvariablen stehen in `P48_TESTPROTOKOLL.txt`. Fixtures entstehen durch `node scripts/fixtures-base.cjs`. `npm run package:ka` erstellt deterministische Voll-/Updatearchive mit internen und externen Prüfsummen. Kein Server im ausgelieferten Betrieb; der Loopback-Testhost dient ausschließlich den Cloud-Browsertests.

## Sicheres Update

Beide Browserbereiche schließen. Mit alter Version zuerst Daten UND Ergebnisse segmentiert in einen separaten Sicherungsordner sichern, Integrität bestätigen; Originalarchiv zusätzlich separat sichern. Update nur als Programmkopie anwenden: weder 02_IMPORT, 03_DATA, 06_ARCHIV noch 07_BACKUP ersetzen. Alte Releases bleiben erhalten. Programm 0.4.8 erzeugt beim ersten Berechnen aggregierte Abdeckung in Cube 3. Älteres Programm 0.4.7 darf diese neue Revision nicht ungeprüft verwenden: für Rückfall altes Programm UND passenden vollständigen Sicherungsstand in einem separaten Ordner wiederherstellen. Nicht einzelne Marker mischen. Die Offline-Seite UPDATE.html erklärt diesen Weg ohne Kommandozeile.

Keine produktiven Quellen in Cloud/GitHub. Ein kontrollierter Echtdatenpilot findet ausschließlich im intern freigegebenen Firmenbereich statt. Betriebliche Rechte, Speicherwahl, Kapazität und Produktivfreigabe sind nicht durch synthetische Messungen entschieden. P5 bleibt gesperrt.
