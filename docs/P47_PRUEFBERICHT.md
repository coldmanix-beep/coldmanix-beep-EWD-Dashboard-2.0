# Technischer Prüfbericht · EWD Dashboard 0.4.7

Prüftag: 04.12.2026 (Europe/Berlin). Ausschließlich synthetische Daten. Fortsetzung von PR #24 auf `p4/ka-board-optimization`; Ausgangskopf `24cd232343ae5e0319247403478250fef4958c3a`. Keine Änderung an main, kein Merge, keine Produktivfreigabe. P5 bleibt gesperrt.

## Geprüfte Änderung

Gemeinsames wirksames Fachprofil, Finanzdefinition 2, öffentliche exakte Filtergrundlage, dynamische genehmigte Kategorien, mehrere Dimensionen und zwei Gruppierungen. Alle sechs KA-Bereiche wurden integriert. Bestandsbewegungen, Lifecycle, Quellenkontext, endliche gewichtete Terminplanung und Prognose-Freeze erhalten bzw. ergänzt. Original-Widget-IDs und gespeicherte Layouts bleiben über die Registry-Ansicht erreichbar. Alte Releases und private Altregeln werden nicht geändert.

## Automatisierte Nachweise

- TypeScript-Prüfung und gebündelter Offline-Build erfolgreich.
- 62 Node-Anwendungstests: P2-Kern, vier Adapter, Historie, 69-MiB-BASE, geteilte Sicherung/Restore, Quellenunabhängigkeit, KPI-/Business-/Kalender-/Layoutlogik, Marker/Manipulation/Rollback, Batchmessungen, unabhängige Finance-v2-, Filter-/Distinct-/Quantil-/Gewichts-/Lifecycle- und Negativtests.
- 6 Technical-Lab-Kerntests. P1-, P2- und P3-Browserprüfungen sind separat protokolliert.
- 14 bestehende KA-Browserabläufe mit allen Entwicklungsflags aktiv: Import, echte Fortschrittsmessung, 2/10/30-MB-Dateien, Abbruch/Wiederanlauf, Altbestand, manuelles Paket, Vollsicherung/Restore ohne CSV, Layoutdesigner, Freigabe/Rollback, Update, Pilotprofil, Archiv, Finance und Fehler-/Statusbewegungen, Freeze und quellenunabhängiger Import.
- Neue gemeinsame Browserprüfung: 0.4.6-Stammordner importieren/archivieren, neue Programmversion verbinden, bei leerem Eingang neu berechnen/veröffentlichen, Altpartitionen und Freigaben bytegleich vergleichen, unveränderte Wiederholung, Finance-v2-Sollwerte, Filterinteraktionen, zwei Gruppen, alle sechs Boards, tatsächlicher Freeze-Beleg, alte Version öffnen, keine externen Runtime-Anfragen und keine JavaScript-Seitenfehler.
- Separater großer Browserfall mit 156 Wochen / 156.000 Snapshot-Zeilen: geprüftes Freigabepaket öffnen, Bestand 1.000 / Distinct-Verträge 600, kombinierte Darstellung und Filter-Sollwert 125, tatsächliche Latenz bis zum zweiten Renderframe messen.

Die abschließenden Rohprotokolle stehen in P47_TESTPROTOKOLL.txt, die Messreihen-Zusammenfassungen in den drei P47_*PERFORMANCE.json-Dateien. Die gemeinsame neue Browserprüfung wird zusätzlich aus dem entpackten Lieferpaket ausgeführt; das Paketprotokoll nennt diesen Lauf ausdrücklich.

## Methode und Grenzen

Linux, Node 24, Chromium mit aktivierter Browser-Sandbox, offline gebündelte ECharts. Browser-Tests verwenden ausschließlich einen Loopback-Testhost, blockieren externe Requests und ersetzen den nativen Ordnerdialog durch browserverwaltete synthetische Testordner (OPFS). Das ist kein Windows-/SMB-/file://-Nachweis. Der direkte Dateistart wurde in dieser Cloud bereits durch deren Richtlinie blockiert; es wurde keine Browser-Sicherheitsvorgabe umgangen.

Die 14 historischen Oberflächenabläufe testen ausdrücklich die erhaltene Registry-Layoutansicht. Die neuen Ansichten werden davon getrennt durch die gemeinsame 0.4.7-Prüfung getestet. Veraltete Testannahmen zu manueller Finance-v1-Bestätigung wurden an die bereits erteilte Fachentscheidung angepasst: bestätigtes aktives Profil statt wirkungsloser Eingaben, historischer Bestand bleibt geschützt. Ein anfänglicher P2-Versionstest fand eine ungewollte Änderung der separat erhaltenen P2-Startseitenversion nach Paketversionserhöhung; der P2-Build liest jetzt wieder seine tatsächliche eigene Vertragsversion. Der Nachtest ist separat im Protokoll erkennbar.

24 tatsächliche Aufnahmen aller sechs Bereiche: 1366×768 und 1920×1080 bei 100 % sowie CSS-Layoutskalierung 125 %. Letztere prüft den Platzbedarf im gerenderten Browser, ist keine behauptete native Windows-Zoomabnahme. Kennzahlen sind ohne aufgeklappte Filter unmittelbar sichtbar. Vertiefende Tabellen/QS sind aufklappbar, Diagramme werden tatsächlich gerendert.

## Performance-REDTEAM

Der erste große Browserfall benötigte rund 1,35 s p95 pro Filterwechsel und verfehlte das Ziel. Ursache war die mehrfache vollständige Bestandsabfrage je historischem Stichtag, obwohl die Verlaufskurve nur additive Objektanzahlen benötigt. Gemeinsame exakte Verlaufsaggregation, selektiver Abfragecache und erst bei Öffnung berechnete Detailgruppen beseitigen diese Arbeit. Die abschließenden Werte, Browser-/Hostbedingungen und Stichprobenzahlen sind ausschließlich den tatsächlich erzeugten JSON-Messberichten zu entnehmen. Keine Laufzeitgarantie für Firmenhardware oder größere Datenbestände.

Die neue öffentliche Drei-Jahres-Grundlage ist größer als 8 MiB. Die Grenze wurde für Erzeuger, Ordnerreader, manuelles Paket und Prüfung des gesamten JSON-Paketumschlags auf 64 MiB vereinheitlicht. Oberhalb dieser Grenze wird vor Schreiben des Markers gestoppt. Es wird nichts gekürzt und kein genauer Wert durch eine Näherung ersetzt. Zusätzlich gelten Stichtags-/Zell-/Mustergrenzen. Private Historie bleibt partitioniert; kein neues ungeprüftes Komplettkopie-Modell für Langzeithistorie.

## Sicherheit, Update und Wiederherstellung

Neue Releases enthalten nur erlaubte Gruppendimensionen, Summen, Häufigkeiten und gezählte Mitgliedschaftsmuster ohne Quell-IDs oder ID-Hashes. Sensible Originalfehler bleiben privat. Validatoren weisen unbekannte Felder, falsche Kohorten und unzulässige Labels ab. Die Pilottrennung und eingeschränkten Exporte bleiben erhalten. Die Begrenzung ist keine automatische betriebliche Datenschutzfreigabe; kleine Aggregatgruppen sind intern zu beurteilen.

Das Updatepaket enthält Programme und Anleitung, keine Daten-/Archiv-/Sicherungsdateien. Vollsicherung vor dem Update und Rückfall auf das alte Programmpaket bleiben verpflichtende betriebliche Schritte. Der neue Profilbeleg gehört zur vollständigen Sicherung. Bestehende Regeln, eingefrorene Prognosen, historische Partitionen und Freigaben werden nicht überschrieben.

## Offene externe Abnahmen und Daten-/Regelgrenzen

Windows Edge/Chrome file://, nativer Ordnerdialog, Firmen-SMB mit realen Verbindungsabbrüchen, ACL, zehn unabhängige Leser, nativer Browserzoom sowie lokaler Echtdatenvergleich sind nicht durch Cloud-Tests erledigt. Frühere Anwender-Rückmeldungen bleiben in PROJECT_STATUS.md getrennt dokumentiert und sind keine neu reproduzierten automatisierten Ergebnisse.

Zuständigkeit fehlt in KA_003. Eine zusätzliche Geldkennzahl ungebuchter KA_006-Rechnungen hat keine bestätigte Definition. Mehrmonatiges empirisches Restlaufzeit-/Intervallmodell bleibt gesonderter Folgeauftrag. Diese Einzelgrenzen sind in der Matrix benannt und verhindern die übrigen nutzbaren Bereiche nicht. Einige alte öffentliche Releases enthalten keinen Finanzbasisnamen; deren alte gemeinsame Basissemantik wird ausdrücklich von v2 unterschieden, der konkrete Name bleibt im privaten Altregelbeleg.

## Tatsächlicher Abschlusslauf aus dem ZIP

Beide neuen Paket-Browsertests bestanden, 0 übersprungen, 0 fehlgeschlagen. Der Offline-Link aus START_HIER.html zur achtstufigen Anwenderprüfung wurde im gebauten Paket zusätzlich geöffnet und geprüft. Der Updatefall enthält zusätzlich zwei Beobachtungen innerhalb einer ISO-Woche und prüft das sichtbare Zurücksetzen eines Tages, der nicht zum gewählten Wochenmodus passt.

| Gemessener Fall | Ergebnis | Stichprobe |
|---|---:|---:|
| Kleine Ansicht, kaltes Öffnen | 382.4 ms | 1 |
| Kleine Ansicht, Filter p95 | 106.6 ms | 30 |
| Drei Jahre, kaltes Öffnen | 1290.2 ms | 1 |
| Drei Jahre, warmer Boardwechsel p95 | 311.5 ms | 6 |
| Drei Jahre, Filterwechsel p95 | 227.7 ms | 24 |
| Engine, kombinierte Abfrage p95 | 44.0 ms | 60 |
| Großes geprüftes Paket | 23113748 Byte | 156 Wochen / 156.000 Zeilen |

Die getesteten Programmdateien im entpackten Paket und im abschließenden ZIP werden byteweise über SHA-256 verglichen. Berichte, Messdateien und neue Aufnahmen werden danach mit denselben Programmen erneut reproduzierbar verpackt. Die nachgelagerte ZIP-Gesamtprüfsumme steht außerhalb des ZIP; keine selbstreferenzielle Prüfsumme im Bericht.

## Technische Reproduktion (nur Entwicklungsumgebung)

Node 24, Python 3 und vorhandenes Chromium. Diese Schritte sind keine Voraussetzung für die Anwenderprüfung. Die produktive HTML-Anwendung benötigt keine Installation, keinen Server und keine Netzwerkbibliothek.

Im Repositoryordner `application-core`:

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build:ka
node --test test/core.test.cjs test/ka-core.test.cjs test/p4-business.test.cjs test/p4-reference.test.cjs test/usability-core.test.cjs test/weekly.test.cjs test/profile-finance.test.cjs test/cube.test.cjs
npm run benchmark:p47
node scripts/catalog-profile.cjs
npm run package:ka
```

Für die gemeinsame neue Browserprüfung 0.4.6 in einen separaten synthetischen Testpfad entpacken. `EWD_P4_PREVIOUS` muss auf dessen Paketwurzel zeigen. `EWD_P31_DIST` kann auf die Paketwurzel des entpackten 0.4.7-ZIP zeigen. Der Benchmark erzeugt das große synthetische Paket unter `/tmp/ewd47-large-package.json`.

```sh
EWD_P31_MODE=loopback EWD_P4_PREVIOUS=/tmp/ewd47-old046 EWD_P47_LARGE=1 npm run test:p47:browser
```

Die vollständige ältere KA-Browserregression aktiviert `EWD_P4_BROWSER`, `EWD_P4_FINAL`, `EWD_P41_BROWSER`, `EWD_P42_BROWSER`, `EWD_P43_BROWSER`, `EWD_P44_BROWSER`, `EWD_P45_BROWSER`, `EWD_P46_BROWSER` jeweils mit `1` und `EWD_P47_REGISTRY=1`. `EWD_P30_DIST` zeigt auf das separat entpackte 0.3.0-Referenzpaket. Ausgeführt wird `node --test test/usability-browser.test.cjs`. Die neuen Standardansichten werden unabhängig davon durch `profile-browser.test.cjs` geprüft. P1 verwendet `EWD_LAB_TEST_MODE=loopback`, P2 `EWD_P2_MODE=loopback`, P3 `EWD_P3_MODE=loopback`. Keine ausgeschaltete Browser-Sandbox verwenden.
