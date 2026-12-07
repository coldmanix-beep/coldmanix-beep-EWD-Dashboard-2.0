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
| P052-01 | Privater, dateibasierter Schlüsselabgleich für den normalen LW-/REF-Ordnerimport, automatische Abschnitte und exakte native Nachweise für 1.000.001 und 3.000.000 Vorgänge. Der begrenzte synthetische Ausnahmeweg ohne Ordner bleibt bestehen. |
| P052-02 | Dreiteilige BASE-Gruppen unter dem vereinbarten PART-Namensformat einschließlich dauerhaftem Journal, kontrollierter Korrektur und Deduplikation. Die optionale explizite Zuordnung anders benannter Originale steht aus. |
| P052-03 | Große normalisierte LW-Quellen werden nach zusammengehörigen Hauptobjekthistorien berechnet. Kleine und ältere Daten behalten die ursprüngliche Berechnung. Große KA-Bestände verbleiben im bisherigen Pfad. |
| P052-04 | Freigabevertrag mit manifestgebundenen LW-Blöcken, sequenzieller Viewer, Hashprüfung und Sicherung. Der ältere KA-/Altbestand nutzt weiterhin bestehende Dateiformate und Grenzen. |
| P052-05 | Expliziter Block-, Rollen- und Hashvertrag. Wiederholte Haupt- und Kindkennungen in sichtbaren Originalfeldwerten werden zurückgehalten. Nachweis zur sehr feinen Kohortenrekonstruktion und produktiven ACL-Konstellation offen. Siehe [Datenschutz und Integrität](P5A_052_DATENSCHUTZ_INTEGRITAET.md). |
| P052-06 | Getrennte Belege für Eingänge, gruppiertes Staging, Archivierung, Veröffentlichungsstatus und Wiederanlauf. Abgebrochene leere Marker können ohne Dateilöschung übersprungen werden. |
| P052-07 | Isolierter LW-Berechnungs- oder Blockfehler mit alter validierter Quelle oder ausgewiesenem Ausfall. Weitere Pflichtfälle einschließlich kombinierter maximaler Kardinalität offen. |
| P052-08 | Größenfehler benennen Datei und Grenzwerte. Programmschema und privater Bericht getrennt vom bereinigten Zeitbericht. Ressourcenmessung im Großbrowserfall läuft als separater Nachweis. |
| P052-09 | REF65 unabhängig auch auf bestehendem Fachbestand, Uhrzeit und ausdrückliche Aktivierung. Mehrdeutige Statusbezüge und widersprüchliche Prozess-/Gruppenbezüge werden erkannt. |
| P052-10 | Indizierte Prozess-/Gruppen-/Statusreferenz. Fachlicher EBD-Entscheid nur bei eindeutig geprüfter expliziter Quelle und Antwort. Zusätzliche Datenkatalog- und Abdeckungsprüfung offen. |
| P052-11 | Alle 78 Bindungen erhalten. Disjunkte Blockabfrage gegen dieselben unabhängigen Sollwerte geprüft. Browser-Sollmatrix als separater Test. |
| P052-12 | Gruppierte Navigation und Wege zu den vorhandenen Funktionen, ein Test mit 125 % und Tastaturnavigation. |
| P052-13 | Kompakte Referenzprüfung und Versionsaktivierung im Import Center. |
| P052-14 | Eigene Tarif-/Produktoberfläche, vorhandene Fachregeln separat zugänglich. |
| P052-15 | Prüfnachweise pro Paket/Umgebung, REDTEAM-Prüfstand und reproduzierbare Regressionen. Gesamtfreigabe offen. |

## Freigabegates

| Gate | Stand |
| --- | --- |
| G01 | PASS für die gezielte Baseline-Reproduktion. Die konkrete lokale auslösende Datei ist unbekannt. |
| G02 | PASS für die protokollierten Paketstände. Der Grenzfall mit genau 1.000.001 Vorgängen und sichtbarem Gasfilter 333.628 bestand im entpackten Paket `0614acd`. Im entpackten Paket `1575dc0` bestand der ungeteilte Fall mit 3.000.000 Vorgängen/1.448.584.050 Byte. Der Viewer zeigte 3.000.000 und Gas 1.000.062. Wiederholungen auf dem aktuellen Paketstand sind getrennt zu bewerten. |
| G03 | BLOCKED für den gesamten Pflichtumfang. Atomare Dreiteilgruppe, Deduplikation, Korrektur, Neustart und sichtbares Browser-Widget im Kleinfall geprüft. |
| G04 | PASS für die protokollierte synthetische REF-/EBD-Matrix. Eigenständiger Import auf Fachbestand, Zeitstempel, Dublette, ältere und defekte neuere Revision, fehlender und mehrdeutiger Schlüssel, Aktivierung sowie gezielte Neuberechnung geprüft. Eine frische kombinierte Browserfreigabe enthält die nachgewiesene REF-Revision je LW-Quelle und sichtbare Marktwerte für LW_006 und LW_007 ohne vorbereitete Mappings. |
| G05 | PASS für die protokollierte Quellisolation im Browser. Vier Fachquellen mit je 66.000 Hauptobjekten und insgesamt 263.919 veröffentlichten Kohorten wurden ohne LW_003 gemeinsam freigegeben. Bei fehlerhaftem LW_003 erschien in Version 2 exakt ein zusätzlicher LW_006-Vorgang. Alle vier Fachboards, Übersicht und Gas-Sollwert 33.000 wurden geprüft. Ein gesonderter Schreibfehler einer großen LW-Quelle hielt ihren früheren Stand sichtbar und veröffentlichte LW_002 unabhängig. Die Hochlast-Wiederherstellung wird separat unter G09/G10 bewertet. |
| G06 | BLOCKED für den kombinierten Pflichtfall über den alten Privat- und Publikationsgrenzen. Der Lauf auf `51e16f8` erreichte die Freigabevorbereitung, überschritt jedoch das 40-Minuten-Testlimit. Der neuere kombinierte Lauf wird im erhaltenen synthetischen Browserbestand fortgesetzt. |
| G07 | BLOCKED für den gesamten Pflichtumfang. Leer-, Write-, Close-, Worker- und Markerausfall-Wiederanlauf geprüft. Explizite Kennzeichnung nachweislich fehlerhafter nichtleerer Marker ohne Löschung im Kern geprüft. Vollständige Fehler- und ACL-Matrix offen. |
| G08 | PASS für die protokollierte synthetische Widgetmatrix. 78 sichtbare Kartentitel und unabhängige Browser-Sollwerte aus entpacktem Testpaket bestätigt, davon 73 Zahlen und fünf explizit n/a mit Grund. Sparte, Rücksetzung, deaktivierter Vergleichsstand, sichtbarer alter Quellstand und Folgebeobachtungen wurden geprüft. |
| G09 | PASS für protokollierte KA-Regression, Migration, Wiederanlauf und Rückfall. Der synthetische Bestand aus dem entpackten 0.5.1-Programmpaket wurde nach gespeichertem Import ohne Marker in 0.5.2 veröffentlicht, gesichert und getrennt wiederhergestellt. KA-Alt- und Freeze-Bytes wurden auch in Altversionsregressionen verglichen. Der segmentierte Browser-Rückfall zeigte Version 3 mit der früheren Menge und bestätigte die Sperre der folgenden Automatik. Die Wiederholung der unterbrochenen Vier-Quellen-Wiederherstellung bestand in getrennten neuen Ordnern. Die kombinierte Drei-Millionen-Sicherung wird unter G10 bewertet. |
| G10 | BLOCKED für den gesamten End-to-End-Großnachweis. Aus entpackten 0.5.2-Testpaketen liefen Browser-, Update- und Filterfälle bis zum geprüften Viewer. |
| G11 | BLOCKED für `file://` in dieser Cloud. Chromium meldet `ERR_BLOCKED_BY_ADMINISTRATOR`. Zehn Loopback-Leser, die Zugriffstrennung und der zweite durch eine Sperre ausgeschlossene Schreiber wurden simuliert. Firmen-Edge, SMB und ACL bleiben separat zu prüfen. |

Der PR bleibt bis zu den vollständigen Nachweisen im Entwurf. Die Testpakete belegen die Paketierung, CRC-/Hashprüfung und byteidentische Programmdateien. Sie sind keine technische Abnahme oder Produktivfreigabe.

## Fortsetzung nach erneuter Agent-00-Prüfung

Der Folgebranch ersetzt beim LW-/REF-Ordnerimport den globalen Parserindex durch SHA-geprüfte temporäre Dateien. Die native Prüfung der beiden Eingangsgrößen wurde erfolgreich mit aktivierter Ledger-Revision nach erneutem Öffnen ausgeführt.

| Fixture | Eingangsgröße | Persistierte Abschnitte | Native Laufzeit inklusive Ledger und Wiederöffnung | Node-Spitzen-RSS |
| --- | ---: | ---: | ---: | ---: |
| 1.000.001 Zeilen | 482.858.489 Byte | 254 | 91,378 s | 376.291.328 Byte |
| 3.000.000 Zeilen | 1.448.584.050 Byte | 762 | 306,820 s | 390.844.416 Byte |

Belege stehen in `P5A_052_GRENZFALL_LEDGER.json` und `P5A_052_GROSSIMPORT_LEDGER.json`. Befehl aus `application-core`: `node scripts/verify-lw052-intake.cjs <synthetische-Datei> <erwartete-Zeilen> [<erwarteter-Originalhash>]`. Der 1.000.001-Fall verwendet die Kopfzeile und die ersten 1.000.001 Zeilen der reproduzierbaren synthetischen Datei.

Das segmentierte Browserergebnis für 66.000 Vorgänge hatte 256 Blöcke. Der größte Block war 532.701 Byte, das Manifest 25.029 Byte. Gesamtmenge 66.000 und Gas-Filterwert 21.901 wurden im Anwenderwidget geprüft. Messung aus der Entwicklungsversion vor Kompression und späterer Anpassung der Partitionsgröße. Der Browser-Großversuch mit diesem frühen Build erreichte die Berechnung und überschritt das 15-Minuten-Limit. Ein entpacktes Testpaket wird separat geprüft.

G03 enthält jetzt getestete atomare Aktivierung von drei Teilen, Deduplikation, Korrektur, Neustart und Viewer-Kleinfall. Umfangreiche Fälle zu widersprüchlichem Stichtag, schlecht verteilten großen Gruppen und Korrektur auf dem Netzlaufwerk sind offen. G04 enthält jetzt unterscheidbare Uhrzeiten und einen eigenständigen REF-Ablauf in vorhandenen Datenständen. G07/G09 enthalten zusätzlich den realen 0.5.1-zu-0.5.2-Browser-Wiederanlauf mit leerem Marker und die getrennte Wiederherstellung. Die kombinierte Großlast und vollständige Pflichtabnahme bleiben separat auszuweisen. Siehe auch [REDTEAM-Prüfstand](P5A_052_REDTEAM.md).

## Browser-Nachweise nach dem Wiederanlauf

- `test/lw052-mixed-volume-browser.test.cjs` importierte 120.414.087 Byte mit viermal 66.000 synthetischen Hauptobjekten. LW_005, LW_006 und LW_007 enthielten je 8.250 zusätzliche Beobachtungen. Die erste Freigabe war nach 152,142 s verfügbar. Nach dem fehlerhaften LW_003 und einer Sicherung mit Wiederherstellung war der Testpfad nach 225,251 s abgeschlossen. Ein früher Versuch scheiterte beim unmittelbaren DOM-Zugriff nach der Navigation. Der Wiederholungstest wartet auf die tatsächliche Zielansicht.
- `test/lw052-reference-browser.test.cjs` prüfte Import, Auswahl älterer Revision, geänderte Statusklassifikation und unabhängige erneute Freigabe in 7,357 s. `test/lw052-operating-boundaries-browser.test.cjs` bestätigte im Loopback zehn parallele Leser, Ablehnung eines zweiten Schreibers, private Ordnergrenzen und die bewusst ausgelöste Versionsübernahme. Der getrennte lokale Dateitest endete vor dem Laden des Programms mit `ERR_BLOCKED_BY_ADMINISTRATOR`. Siehe [lokale Wiederholung](P5A_052_ABNAHME_LOKAL.md).
- Paketstand `0614acdbefadb32aba51d380c6c428b9ca5b304a`. Voll-ZIP SHA-256 `de23f4e7f16c4afe219eae196c64176c6f38ffa3ea0a2950aabd4a81d4886b30`, Update-ZIP SHA-256 `33b348f65dffcfe9a1401f92a4c928087728d2a3ad7c98cc3c8d873268910591`. Beide ZIPs wurden auf CRC, Pfade und byteidentische Programmdateien geprüft. 224 Kerntests bestanden. In Chromium wurde ein defekter Block unter Aufbewahrung des Originals gekennzeichnet und mit dem gespeicherten Stand als neue Generation wieder freigegeben. Der Viewer prüfte 66.000 und den Gas-Filterwert 21.901. Der Lauf nahm inklusive Kennzeichnung und Wiederöffnung 113,461 s in Anspruch. Die 16 Originalblöcke lagen bei zusammen 3.831.948 gespeicherten Byte und 118.725.557 Byte entpackt. Details zur Messung stehen im [Messprotokoll](P5A_052_PERFORMANCE.md).
- Paketstand `3370e1e0d70640dfaf6a901877c842722f565e6d`. Voll-ZIP SHA-256 `6320e08e3adcde8011ef404afaffbe4e8f2048eae1d433c30676856f3f26d153`, Update-ZIP SHA-256 `f14dd5dd1f5cb7ff962de0b94676394dddfc5820814a7c4f9297dd31635af1ad`. Beide ZIPs bestanden CRC-, Pfad- und Programmdatenvergleich. Typprüfung, beide Builds und 224 Kerntests bestanden. Der Browser testete 78 Werte mit sichtbaren Kartentiteln, Fachfilterbedienung, Rücksetzung und ausdrücklich ausgeschaltetem Vergleich. Im Paketstand `76dc587` bestanden separat der Wiederanlauf aus einem entpackten 0.5.1-Programmpaket in 48,911 s und die Altbestandsregression mit entpacktem 0.4.9-Paket in 15,320 s.
- Paketstand `c21fd00` bestätigte die fachlichen Gründe für die fünf vorgesehenen Nichtverfügbarkeiten im Viewer. Die zwei zusätzlichen KA-BASE- und Versionsregressionen bestanden, darunter der Wechsel aus dem tatsächlich entpackten 0.4.7-Paket mit unveränderten historischen Bytes. Das verknüpfte Prüfprofil aus `f5e3f7c` besteht im Kern und im entpackten `c21fd00`-Programm für eine neue kombinierte Freigabe mit FirstSale-Referenz und EBD. Je 18 LW_006- und LW_007-Hauptobjekte führen bei voneinander getrennten Referenz- und Marktnachweisen zu sechs bestätigten, sechs abgelehnten und sechs ungeklärten Vorgängen. 225 Kerntests bestanden.
- Paketstand `b3aee9664f14bd95a9c6e91f303de64bf76d5e83`. Voll-ZIP SHA-256 `4eaf0c523b9a2973e5863714ccbb744e1304e0e44791524a347a2773619eca17`, Update-ZIP SHA-256 `63a2ad8aab524d502966d14fc1ff021306fc63fb9a38819280cefbf2fddbd65a`. Beide ZIPs bestanden CRC-, Pfad- und Programmdatenvergleich. Vier gezielte Browsertests aus dem entpackten Programm bestanden, einschließlich aller 78 Widgetwerte, REF-/EBD-Bindungen und 66.000 LW_003-Vorgängen im Viewer mit Gasfilter 21.901.
