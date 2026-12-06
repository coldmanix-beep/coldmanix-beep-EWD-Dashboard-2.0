# Prüfstand zu Issue #38

Die Live-Spitze von PR #37 und `p5a/lieferantenwechsel-051` war `370fc33cecbe28e1b763f72785ace1c1c0b7b485`. `main` stand auf `fe4650437a1ce8ba7dff98ff57a43aa62373a9e4`. Issue #38 enthielt die Entwicklungsfreigabe. Unter den offenen PRs, veröffentlichten Branches und Kommentaren zu #38 fand sich keine konkurrierende 0.5.2-Arbeit. Der Folgebranch basiert auf der Spitze von PR #37.

## G01 · Reproduktion an 0.5.1

`node application-core/scripts/reproduce-052-baseline.cjs <gebauter-0.5.1-Checkout>/application-core` führt die gezielten Reproduktionen mit der angegebenen Baseline aus. Der Checkout benötigt `npm ci` und `npm run build:ka`.

- Synthetischer LW_003-BASE mit 1.000.001 logischen Zeilen und 43.889.199 Byte. Der Originalparser brach beim letzten Abschnitt ab. 20 Abschnitte mit 955.785 Zeilen wurden vorläufig gespeichert. Der aktive Ledger blieb leer. Spitzen-RSS des Node-Versuchs mit im Speicher erzeugter Datei und Speicheradapter betrug 1.482.473.472 Byte. Der Wert umfasst Fixture und Testadapter.
- Der tatsächliche Ordnerleser verweigerte synthetische Dateimetadaten mit 67.108.865 Byte (Ergebnisrolle) und 201.326.593 Byte (privater Arbeitsbestand) jeweils mit „Die gewählte Datei ist zu groß.“ Der Test musste kein Byte des Inhalts lesen. Der konkrete Auslöser des lokalen Fehlers ohne LW_003 und der genaue Ort des lokalen Browser-OOM sind unbekannt.
- Der Ausgangscode hält neben dem 2-MiB-CSV-Leseblock einen globalen Identitätsindex. Spätere LW-Phasen halten Objekt-, Kindes- und Zustandsregister sowie die gesamte veröffentlichbare Repräsentation. Entwurfsversiegelung, Veröffentlichung und Rückleseprüfung serialisieren bzw. laden das gesamte Ergebnis. Diese Codebefunde sind noch kein gemessenes vollständiges Browser-Speicherprofil.

## Erster Folgeschritt · Diagnose und Wiederanlauf

Der gemeinsame Ordnerleser benennt bei einer Größenverletzung die Datei, Dateirolle, Istgröße und Grenze. Der Wochenlauf übernimmt den Größenbefund aus der Versionsprüfung. Die Grenzen bleiben wirksam. Im Import Center startet „Aus gespeicherten Daten neu berechnen und veröffentlichen“ denselben Wochenlauf mit leerem Eingang. Der Lauf prüft weiterhin Ordnerrollen, unveränderte Konfiguration, Datenstand und Marker. Dateibezogene Bestätigungen verwenden den geprüften Originalhash einer aktiven Revision. Gespeicherte Eingänge bei fehlender Markerbestätigung erscheinen als „Gespeichert · Freigabe offen“.

- Typprüfung, beide Builds und 208 Kernfälle bestanden unter Node 24.22.3. Der erweiterte Markertest öffnet das private Ledger erneut, veröffentlicht mit leerem Eingang und überprüft die idempotente Wiederholung.
- Zwei kleine Chromium-Regressionen mit OPFS und Schleifenhost bestanden unter Chromium 156.0.8078.79. Der Chromium-Prozess benötigte den Befehlsmodus außerhalb der verschachtelten Befehls-Sandbox. Seine eigene Browser-Sandbox blieb aktiv. Die kleinen Regressionen ersetzen keine der vorgeschriebenen Großprüfungen.

## Zweiter Folgeschritt · Referenz, Navigation, Versionsscan

- Das Import Center erklärt den Dateinamen der FirstSale-Statusbibliothek und bietet die private Versionsprüfung mit Status-, Prozess- und Gruppenzahlen. Ein reiner REF-Import speichert und prüft die Referenz ohne Fachrelease. Doppelte Status-IDs werden beim Eingang abgewiesen. Die indizierte Suche wertet nur eindeutige ID- oder Namens-/Kontexttreffer aus. Gleichdatierte Änderungen unterliegen weiterhin dem bestehenden Korrekturpfad.
- Die Navigation trennt Steuerung, Konfiguration und System. Tarife, Vertragsversionen, Produkte und Produktfamilien haben eine eigene Oberfläche. Vorhandene Fachregeln bleiben im bisherigen versionierten Speicher und über die technische Fachprüfung erreichbar. Geodaten und Themen bleiben erreichbar.
- Die LW_003-CSV-Diagnose zählt physische Zeilen auch nach Abschnittswechseln und zeigt die erwartete und erkannte Feldzahl. Äußerlich gequotete Zeilen werden abgewiesen.
- Programmversion und Berichtsschema werden getrennt geführt. Der bereinigte Zeitbericht umfasst Ergebnis und Laufzeit, ohne Dateinamen, Hinweise mit Rohtext und Fachmengen. Der private Prüfbeleg bleibt erhalten.
- Der Scan alter Freigaben prüft weiterhin pro Marker SHA-256, Schema, Versionsnummer und Dateinamen. Die Versionsliste enthält nur Metadaten. Admin, Backup und Viewer behalten beim Scan höchstens die eine gezielt benötigte Freigabe zusätzlich zum gerade geprüften Inhalt. Alle Freigabedateien des Altformats bleiben unverändert. Speicher und I/O des einzelnen monolithischen Altformats bleiben begrenzt durch die bestehenden Dateigrenzen.

## Datenprofil für die Großprüfung

Erzeugung aus `application-core` mit `node scripts/fixtures-lw052-volume.cjs <leerer-Testordner>/LW_003_VERSORGERWECHSEL_BASE_2026-12-07.csv`. Digitale Prüfsumme getrennt mit `sha256sum` kontrollieren. Seed 385052. 3.000.000 eindeutige synthetische GPKUWECHSELID, 1.448.584.050 Byte, SHA-256 `04e374939197b8702bc88f51d9db6b276cf3b54657e0b412917d78091d21160e`. Strom 999.881, Gas 1.000.062, Wärme 1.000.057. 2.189.025 verschiedene Kombinationen aus Tag, Sender, Status und Sparte. 374.903 fehlende Antwortstatus und 150.293 fehlende Kommunikationsangaben. Diese Fixture deckt LW_003 und dessen 20-Feld-Vertrag ab. Mehrfachantworten in LW_005/006/007 und REF-/KA-Mischlast erfordern eigene Großfixtures.

## Ausgeführte Regressionen und offene REDTEAM-Nachweise

- `npm run typecheck`, `npm run build`, `npm run build:ka` und `npm run test:051` bestanden. Die Kernsuite enthält 212 ausgeführte Fälle, ohne Fehler oder Skip.
- `EWD_P31_MODE=loopback node --test test/lw051-browser.test.cjs test/stabilization-browser.test.cjs` führte zwölf Fälle erfolgreich aus. Der vom Harness ohne Altentpackung übersprungene Versionswechsel wurde nach Entpacken des unveränderten 0.4.9-Pakets mit `EWD_P4_PREVIOUS` und `--test-name-pattern='0.4.9→0.4.10'` einzeln nachgeholt und bestanden. Insgesamt 13 verschiedene Browserfälle. Kleintest mit vier LW-Quellen vor und nach fehlerhaftem LW_003 zeigt je nach Quelle 6/8/6/6 Hauptobjekte, Overview und die vier sichtbaren Fachboards. Der Browserharness nutzt Chromium 156.0.8078.79, aktive Browser-Sandbox, Linux, Loopback und OPFS.
- Der native Großversuch mit obiger Fixture setzte die Datei mit `fs.openAsBlob` und dem normalen `parseFile`-/Ledger-Staging ein. Der Lauf scheiterte nach 228 rückgelesenen Abschnitten mit 999.328 vorläufig geschriebenen Zeilen und rund 75,8 s an der Millionengrenze. Neueröffnung bestätigte null aktive Importe. Der gemessene Prozess-Spitzen-RSS betrug 1.386.225.664 Byte, einschließlich Node und Staging. Der Wert ist kein Peak des Browsers oder der nachfolgenden Phasen. [Rohmessung](P5A_052_GROSSIMPORT_ABBRUCH.json).
- Bei absichtlich fehlerhafter Kopfzeile und zusätzlicher äußerer Quoting-Ebene bleibt die Eingabe ungültig. Der Test eines Fehlers nach einem Abschnittswechsel bestätigt Zeile 162 einschließlich interner Zeilenumbrüche. Das Staging wird nicht als aktive Revision ausgegeben.
- Der Marker-Unterbrechungstest lässt Version 1 gültig. Nach erneut geöffnetem Ledger und leerem Eingang entsteht Version 2 genau einmal. Eine beschädigte alte Ergebnisdatei bleibt bei der Versionsauswahl ausgeschlossen. Die Versionsliste enthält keine vollständigen KPI-/Freeze-Objekte.
- Weiterhin mögliche Engstellen nach dem Import sind Historienregister, Kohorten, Filtermaterialisierung und vollständige Ergebnisserialisierung. Der native Großversuch endet vor diesen Phasen. Offen bleiben insbesondere die Prüfung privater Merkmalskombinationen im segmentierten öffentlichen Format, der Neustart zwischen Multipart-Lieferungen und Schema-/ACL-Wechsel während der Veröffentlichung.

## Anforderungsstand

| ID | Stand im Folgebranch |
| --- | --- |
| P052-01 | Offen. Der vorhandene Abschnittsparser hat weiterhin die kumulative Zeilengrenze und einen globalen Schlüsselindex. |
| P052-02 | CSV-Diagnose umgesetzt. Dateiübergreifende BASE-Gruppen, Revisionen und Aktivierung fehlen. |
| P052-03 | Offen. Der Befund zu globalen Historien- und Kohortenregistern bleibt bestehen. |
| P052-04 | Sequentieller Altversionsscan mit Metadatenliste. Segmentiertes Entwurfs-, Freigabe- und Viewerformat fehlt. |
| P052-05 | Keine neue Veröffentlichung privater Felder oder Umstellung veröffentlichten Bestands. Vollständiger Datenschutz-, Integritäts-, Migrations- und Restore-Nachweis für die Zielarchitektur offen. |
| P052-06 | Explizite Neuberechnung ohne Eingang. Datei- und Releasezustand werden getrennt. Vollständige dauerhafte Zustandsmaschine und Fehlerprüfung fehlen. |
| P052-07 | Gültige Kleineingänge können bereits gemeinsam freigeben. Isolierte Berechnungs- und Freigabegenerationen je Quelle fehlen. |
| P052-08 | Größenfehler benennen Datei und Grenzwerte. Programmschema und privater Bericht getrennt vom bereinigten Zeitbericht. Vollständiges Ressourcenprofil offen. |
| P052-09 | Separater REF-only-Ablauf im Import Center. Vollständige Intraday-Revisionsführung, aktive Versionswahl und Abdeckungsprüfung offen. |
| P052-10 | Indizierte eindeutige Referenzprüfung. Vollständiger Nachweis zu Prozessgruppen und fachlichen Marktergebnissen offen. |
| P052-11 | Bestehende Register und sichtbare Kleinfall-Ansichten geprüft. Vollständige neue KPI-/Widget-Abnahme offen. |
| P052-12 | Gruppierte Navigation und Wege zu den vorhandenen Funktionen umgesetzt. Vollständige Desktop-, Zoom- und Tastaturabnahme offen. |
| P052-13 | Kompakte Referenzprüfung ins Import Center verschoben. |
| P052-14 | Eigene Tarif-/Produktoberfläche, vorhandene Fachregeln separat zugänglich. Fachregelbestand bleibt im bestehenden Speicher. |
| P052-15 | Baseline-Reproduktionen und Teilregressionen liegen vor. Vollständige REDTEAM- und Browserabnahme fehlen. |

## Freigabegates

| Gate | Stand |
| --- | --- |
| G01 | PASS für die gezielten Baseline-Reproduktionen. Die konkrete lokale auslösende Datei ist unbekannt. |
| G02 | FAIL. Kumulative Zeilengrenze im Folgebranch weiterhin wirksam. |
| G03 | BLOCKED. Atomare Multipart-BASE-Gruppen fehlen. |
| G04 | BLOCKED für das volle Gate. REF-only und Referenzkontext im Kleinfall geprüft. |
| G05 | BLOCKED für das volle Gate. Die geforderte hohe Kardinalität ohne LW_003 ist ungetestet. |
| G06 | BLOCKED. Segmentierter Freigabevertrag und Mischlast fehlen. |
| G07 | BLOCKED für das volle Gate. Teilnachweis für Schreibgrenzen, Markerausfall und leeren Wiederanlauf. |
| G08 | BLOCKED für das volle Gate. Browser-Kleinlast und bestehende KPI-Kerntests ersetzen keine vollständige Browserprüfung aller fachlichen Interaktionen. |
| G09 | BLOCKED für das volle Gate. Vollständige Zielmigration und passender Rollback fehlen. |
| G10 | BLOCKED. Kein vollständiger Großlauf aus einem Liefer-ZIP. |
| G11 | BLOCKED für das volle Gate. Kleinfall in Chromium mit OPFS, kein Windows-/SMB-/ACL- oder vollständiger Mehrlesernachweis. |

Dieser Zwischenstand ist kein technisches Lieferpaket. Es gibt keine Freigabe zur lokalen Echtdatenabnahme oder zum Produktiveinsatz.

## Fortsetzung nach erneuter Agent-00-Prüfung

Der Folgebranch ersetzt beim LW-/REF-Ordnerimport den globalen Parserindex durch SHA-geprüfte temporäre Dateien. Die native Prüfung der beiden Eingangsgrößen wurde erfolgreich mit aktivierter Ledger-Revision nach erneutem Öffnen ausgeführt.

| Fixture | Eingangsgröße | Persistierte Abschnitte | Native Laufzeit inklusive Ledger und Wiederöffnung | Node-Spitzen-RSS |
| --- | ---: | ---: | ---: | ---: |
| 1.000.001 Zeilen | 482.858.489 Byte | 254 | 91,378 s | 376.291.328 Byte |
| 3.000.000 Zeilen | 1.448.584.050 Byte | 762 | 306,820 s | 390.844.416 Byte |

Belege stehen in `P5A_052_GRENZFALL_LEDGER.json` und `P5A_052_GROSSIMPORT_LEDGER.json`. Befehl aus `application-core`: `node scripts/verify-lw052-intake.cjs <synthetische-Datei> <erwartete-Zeilen> [<erwarteter-Originalhash>]`. Der 1.000.001-Fall verwendet die Kopfzeile und die ersten 1.000.001 Zeilen der reproduzierbaren synthetischen Datei.

Das segmentierte Browserergebnis für 66.000 Vorgänge hatte 256 Blöcke. Der größte Block war 532.701 Byte, das Manifest 25.029 Byte. Gesamtmenge 66.000 und Gas-Filterwert 21.901 wurden im Anwenderwidget geprüft. Messung aus der Entwicklungsversion vor Kompression und späterer Anpassung der Partitionsgröße. Der Browser-Großversuch mit diesem frühen Build erreichte die Berechnung und überschritt das 15-Minuten-Limit. Ein entpacktes Testpaket wird separat geprüft.

G03 enthält jetzt getestete atomare Aktivierung von drei Teilen, Deduplikation, Korrektur, Neustart und Viewer-Kleinfall. Umfangreiche Fälle zu widersprüchlichem Stichtag, schlecht verteilten großen Gruppen und Korrektur auf dem Netzlaufwerk sind offen. G04 enthält jetzt unterscheidbare Uhrzeiten und einen eigenständigen REF-Ablauf in vorhandenen Datenständen. G07/G09 enthalten zusätzlich den realen 0.5.1-zu-0.5.2-Browser-Wiederanlauf mit leerem Marker und die getrennte Wiederherstellung. Die kombinierte Großlast und vollständige Pflichtabnahme bleiben separat auszuweisen. Siehe auch [REDTEAM-Prüfstand](P5A_052_REDTEAM.md).
