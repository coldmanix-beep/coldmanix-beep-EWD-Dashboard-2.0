# 0.5.3 · Technischer Zwischenstand

Die lokale Abnahme von 0.5.2 ist laut Issue #40 fehlgeschlagen. PR #41 baut auf dem unveränderten Stand 6cb80dc von PR #39 auf. Die internen 0.5.3-Abnahmetests sind offen oder fehlgeschlagen. Es gibt keinen lokalen Abnahmekandidaten.

## Aktueller Integrationsstand

Stand `0b922d8`: Der reguläre Wochenlauf erstellt segmentierte Ergebnisse für alle vier KA-Quellen. Der synthetische gemeinsame KA/LW/REF-Browserlauf auf `bf64918` bestand sieben Fälle. Die Kernregression auf `0b922d8` bestand 256 Fälle, die gezielten Ledger-Prüfungen sieben. Die neue Bestandsbilanz und die an den damaligen Rechnungsstand gebundenen Buchungsindizien sind im [Konsolidierungsprotokoll](P5A_053_KONSOLIDIERUNG.md) dokumentiert. Die früheren Laufbefunde unten gelten für die jeweils genannten Programmstände. T01–T12 sind weiterhin offen; der gemeinsame Kleinlauf deckt keine komplette Last- oder Paketabnahme ab.

## Bestätigte Änderungen

- Der automatische Wochenlauf benötigt für den Wiederanlauf das verifizierte Register und den Phasenbeleg. Er schreibt keinen zusätzlichen vollständigen privaten Freigabeentwurf mehr. Der Fingerabdruck des Inhalts wird inkrementell in JSON-Reihenfolge berechnet.
- Strukturierte LW-Lieferungen nutzen auch bei kleinen Beständen denselben abschnittsweisen Berechnungsweg. Die öffentliche feste KPI-Projektion wird auf Dateiebene beibehalten. Die separaten privaten Entwurfsfunktionen und alte LW-Lieferungen ohne Strukturbeleg sind noch gesondert zu prüfen.
- Der KA_001-Import mit persistentem Arbeitsspeicher auf Datenträger kann die frühere 96-MiB-Dateigrenze überschreiten. Die Inhaltsprüfung auf BASE gilt für jeden Abschnitt großer Dateien. Der reine Speicherparser behält seine Grenze.
- 0.5.2-Entwürfe oberhalb der Lesegrenze können bei nativer Ordnerwahl privat als 4-MiB-Blöcke gesichert und bytegleich wiederhergestellt werden. Nur diese Dateien nutzen die neue Sicherungsrevision 2. Die Integritätsprüfung belegt die Erhaltung der Originalbytes. Die fachliche Freigabe entsteht aus dem Register. Frühere Sicherungsrevision 1 bleibt lesbar.
- KA_003 unterstützt 17 und 18 Spalten. Das neue Feld an Eingabeposition fünf wird intern hinten angefügt. Bestehende gespeicherte Indizes und Schlüssel bleiben gültig. EWD_001 hat geprüfte Parser-Verträge mit fünf und sechs Spalten, ohne ein P6-Board zu aktivieren.

## Tatsächliche Prüfungen

Entpacktes Entwicklungspaket aus c22b5a327acd7bd77889385cbf2d6762ea554c31, Voll-ZIP SHA-256 028b1e0701cdbfa68a87068b378288234bbb816d03de21028ee8ed37e49f5fe9. Verification vermerkt sourceDirty=true, da während des Baus die generierte Ansichtsprüfung im Arbeitsbaum lag. Dieser Hash kennzeichnet ausschließlich das intern geprüfte Paket.

- TypeScript und Build erfolgreich. 236 Kernregressionen und sechs Datenschutzprüfungen erfolgreich.
- Acht Chromium-Prüfungen im entpackten Testpaket erfolgreich. Darunter zwölf Ansichten, 78 Widget-Bindungen mit Sollwerten, FirstSale/EBD, BASE-Wiederanlauf, Quellausfall im Import sowie Abbruch beim Schreiben und Schließen. Chromium-Sandbox aktiv, synthetische Browserordner im lokalen Testprofil. Die zunächst fehlgeschlagenen zwei Referenztests erwarteten eingebettete Quellen. Der Nachtest liest die tatsächlichen Ergebnisblöcke und prüft ihren SHA-256.
- Gesonderter Kernversuch auf f61b89f: 250.609.664 Byte synthetischer privater Altentwurf in 60 Teilen gesichert und bytegleich wiederhergestellt. Eine gleich große manipulierte Seite wurde vor dem ersten Schreiben ins Wiederherstellungsziel erkannt. Kein Beleg für die gesamte betriebliche Migration.
- KA-Lasttest im entpackten Paket: 150.036.112 Byte, 456.704 verschiedene Rechnungen, 27 CSV-Felder, Seed 385053. SHA-256 a4c2674c9a4a671f57d384a82fff0b69846e0d9ed0275d6e05dae64d80a4fe6b. Sollbestand 456.704, davon 152.237 Gas, Sollbetrag 26.717.377.467 Cent. Nach rund 129,6 Sekunden brach die Berechnung am kumulierten 256-MiB-Budget ab. Kein aktuelles Viewer-Ergebnis.

## Abnahmematrix

| Fall | Stand | Fehlender Nachweis |
|---|---|---|
| T01 | OFFEN | Größenmessung alter Entwürfe und vollständiger Abschluss der neuen Berechnung |
| T02 | OFFEN | Der alte FAIL wurde reproduziert. Der neue synthetische Blockpfad erreicht mit 150.036.112 Byte die Veröffentlichung; reguläre Integration und vollständiger T02-Nachweis fehlen. Siehe P5A_053_KA001_GROSSLAUF.md. |
| T03 | OFFEN | 150 MB LW_005 mit Sollwerten im Viewer |
| T04 | OFFEN | 60 MB LW_006 mit Mehrfachantworten im Viewer |
| T05 | OFFEN | Beide neuen ungeteilten LW_003-Profile und Speicherskalierung |
| T06 | OFFEN | Kombinierter 3-GB-Lauf, einschließlich Quellfehlern nach dem Import |
| T07 | OFFEN | 52 überlappende Wochen, große BASE mit anschließendem Delta |
| T08 | OFFEN | Gesamte 0.5.2-Migration und Crash in allen geforderten Phasen |
| T09 | OFFEN | Vollständiger Durchlauf aller Vertragsrevisionen und CSV-Sonderfälle |
| T10 | OFFEN | Dauerhafter Fortschritts- und Abbruchnachweis im gesamten Großlauf |
| T11 | OFFEN | Gesamte KA-/LW-Regression und REDTEAM des finalen Datenstands |
| T12 | OFFEN | Großbestand mit Update, Rollback, vollständiger Sicherung und Restore |

## Technische Freigabeblocker

Der KA-Worker setzt segmentierte Eingaben wieder zu Lieferungen zusammen. Analyse, Rechnungsregister und Cube führen globale Rechnungs- und Auftragsindizes. Das erfordert eine exakt partitionierte Verarbeitung einschließlich der importübergreifenden Beziehungen, Beträge, historischen Revisionen und Quantile. Das Anheben oder Zurücksetzen des Zählers wäre kein Nachweis einer begrenzten Arbeitsmenge. Außerdem sind die unabhängige Freigabe einzelner KA-Quellen bei Berechnungsfehlern und die verbleibenden Größenbudgets in Manifest, Viewer und Wiederherstellung offen.

Keine Echtdaten in Cloud oder GitHub. Kein Testpaket zur betrieblichen Abnahme freigegeben.

## Ergänzungsauftrag K053 · Programmstand 6ed0d52

| Punkt | Umsetzung und Nachweis |
|---|---|
| K053-01 | Parser und Katalog verwenden dieselben zulässigen Headerrevisionen. Diagnose mit Soll-/Ist-Feldzahl, fehlenden, zusätzlichen und doppelten Namen sowie bei positionsgebundenen Verträgen der ersten abweichenden Position. Der gequotete LW_003-Gesamtheader mit drei erkannten Feldern wird abgewiesen. Erwartet werden 19 oder 20. Quellbezogene Namensmuster und Größenmeldungen helfen bei der Prüfung des Originals. |
| K053-02 | Anzeige unterscheidet Rechnungsregister, historisches Vorgangsregister, Systemreferenz, vollständigen Bestandsstand und gewichteten Planstand. Beide Chromium-Regressionen zur FirstSale-Referenz und EBD bestanden. |
| K053-03 | Der Wochenlauf zeigt gezählte Datensätze, geprüfte Partitionen und fachlich übernommene Datensätze getrennt an. Bei unbekannter Gesamtzahl bleibt der Balken unbestimmt. Ein synthetischer Browserimport bestätigte die Reihenfolge bis zur Freigabe und den gespeicherten Dateileseumfang von drei Dateilängen für Hashprüfung, CSV-Durchlauf und Kontrolllesen. T10 für den gesamten Großlauf bleibt offen. |
| K053-04 | „Unterstützte Importprofile“ im Import Center wird aus der aktiven Registry erzeugt. Alle angebotenen Kopfzeilen und kanonischen Dateinamensmuster wurden gegen den Parser geprüft. EWD_001 ist als dokumentierter Vertrag gekennzeichnet. Die Browserprüfung öffnete die Übersicht mit der Eingabetaste und schloss sie mit der Leertaste. [Aufnahme aus Chromium](P5A_053_IMPORTPROFILE.png) |

TypeScript-Prüfung und Build erfolgreich. 238 Kernregressionen bestanden. Vier gezielte Browsertests aus dem gebauten Programm bestanden, mit synthetischen Daten, lokaler Testseite und aktiver Chromium-Sandbox. Diese Nachweise beziehen sich auf den Ergänzungsauftrag. Der oben dokumentierte T02-Fehler und die offenen Großprüfungen stehen einer Auslieferung von 0.5.3 weiterhin entgegen.

Ein fünfter Chromium-Regressionstest unterbrach das Schreiben und Schließen eines Importabschnitts. Der Test bestätigte den Erhalt des Originals und der vorherigen Freigabe sowie die einmalige Veröffentlichung beim Wiederanlauf.

## P0 · Freigabe bei KA-Berechnungsfehler

Wenn die separate KA-Berechnung fehlschlägt, kann der Wochenlauf gültige LW-Ergebnisse veröffentlichen. Die betroffenen KA-Dateien bleiben gespeichert und im Laufbericht als offen gekennzeichnet. Die neue Freigabe führt für KA keine aktuellen Quellstichtage oder Bestandszahlen. Die vorherige Freigabe bleibt als eigene Version erhalten. Ein synthetischer Test des Wochenlaufs bestätigt die Freigabe und die fehlenden KA-Bestandszahlen bei einem gezielt ausgelösten Berechnungsfehler.

Die speicherbegrenzte KA-Berechnung, die Isolation von KA-Schreibfehlern bei der Veröffentlichung und die Großabnahme bleiben offen. T02 bleibt fehlgeschlagen. Der neue Test ersetzt keinen Pflichtfall T01–T12.

Die Veröffentlichung kann nun auch bei einem ungültigen oder fehlenden KA-Ergebnisblock mit den geprüften LW-Ergebnissen fortfahren. KA wird als offen gemeldet. Da die KA-Kennzahlen Beziehungen zwischen mehreren Quellen enthalten, werden sie in dieser Freigabe gemeinsam zurückgehalten. Der gezielte Kerntest entfernt einen zuvor erzeugten Ergebnisblock und prüft das tatsächlich freigegebene Ergebnis. Wenn LW bereits vollständig separat berechnet wurde, wird der fehlgeschlagene KA-Worker nicht mit derselben Eingabe erneut gestartet. Die Isolation einzelner KA-Quellen und die speicherbegrenzte KA-Verarbeitung sind weiterhin offen.

## LP1 · Wiederaufnahme

Programmstand 8513239223102c6083bc554d2edab3f28b9a6464 auf PR #41. Die produktive KA-Latenzberechnung aggregiert Häufigkeiten pro Tagesabstand und nutzt daraus dieselben gewichteten Quantile. Der private Rechnungsversionsstrom aus 696cd51 bleibt die Grundlage für die Umstellung des Workers.

Der Worker setzt KA-Partitionen weiterhin zu vollständigen Lieferungen zusammen. In `worker.ts` und `admin.ts` muss der Rechnungsversionsstrom über verifizierte Ledger-Partitionen anstelle dieser Zusammenführung angeschlossen werden. `analysis.ts`, `business.ts` und `cube.ts` brauchen danach die externen Reduktionen über Auftrags- und Vertragsschlüssel, einschließlich der Zuordnungen bei Korrekturen. `cube-blocks.ts` und der Viewer müssen die reduzierten Blöcke schreiben und lesen, ohne wieder den gesamten Cube aufzubauen. Die Latenzhäufigkeiten sind bereits für die exakte Reduktion verwendbar.

Kernprüfungen laufen über `npm run typecheck --prefix application-core`, `npm run build:ka --prefix application-core` und `npm run test:051 --prefix application-core`. Für T02 erzeugt `node application-core/scripts/fixtures-ka053.cjs /tmp/ewd-053-invoice > /tmp/053-ka-fixture.json` in einem neuen Verzeichnis den festgelegten Testbestand. Nach Paketbau und Entpacken läuft `test/ka053-volume-browser.test.cjs` aus `application-core` mit `EWD_KA053_FIXTURE=/tmp/053-ka-fixture.json`, `EWD_P31_MODE=loopback` und `EWD_P31_DIST` auf dem entpackten Testpaket. T01 bleibt offen, T02 bleibt fehlgeschlagen und LP2 bis LP4 sind unvollständig.

### T02 · Wiederholung am Programmstand d86abcc2a4ba5707d5fd8b344226e564bb1a79ab

FAIL. Frisch gebautes und entpacktes Vollpaket mit SHA-256 a01d78044cc5710695e6dcf0642254dd8d348d5dba037530c46d309fdb1bf900, Chromium mit aktiver Sandbox im bestehenden Loopback-Test. Synthetischer Originalbestand 150.036.112 Byte, 456.704 Datensätze, SHA-256 a4c2674c9a4a671f57d384a82fff0b69846e0d9ed0275d6e05dae64d80a4fe6b. Laufzeit bis zur Statusmeldung 111.468 ms. Das Laufprotokoll nennt weiterhin das kumulierte 256-MiB-KA-Analysebudget. Der Test scheiterte an der erwarteten Bestätigung der Freigabe. Die Viewerprüfung wurde dadurch nicht erreicht.

## LP1-SCALE · neuer synthetischer Rechnungsindex

Das entpackte Testpaket mit SHA-256 d1d7104d46905aa0848591ac5d4c646ec116df732e7cf9d0387cdf2454e01d1d verarbeitete den identischen 150.036.112-Byte-Bestand mit 456.704 Rechnungen. Zwei Browserläufe veröffentlichten und zeigten exakt 456.704 Rechnungen. Der zweite Lauf prüfte zusätzlich alle 28 Tagesmengen gegen die unabhängig im Test berechnete Schlüsselpermutation. Der Alt-Analyseworker wurde im Test ausdrücklich gesperrt. Laufzeit bis Freigabe 148.260 ms, gesamter Test 153.330 ms. Die maximale im Zwei-Sekunden-Intervall gemessene Summe der RSS aller Chromium-Prozesse betrug 1.636.397.056 Byte. Parallel liefen zeitweise weitere synthetische Browsertests. Geteilte Seiten werden mehrfach gezählt, Worker-Heap und rein diesem Lauf zugeordnete RSS sind damit nicht belegt. Der Lauf bestätigt Menge, Tagesverteilung und Viewer des synthetischen Pfads. Der vollständige Ressourcennachweis mit maximaler Blattgröße, Schlüsselanzahl, I/O und isoliertem Speicherprofil bleibt offen. T02 bleibt FAIL.

Im anschließenden synthetischen Kleinfall ersetzt der Rechnungsindex die bisherigen Tagesbeiträge bei einer neuen Revision. Eine Korrektur mit geändertem Auftrags-/Vertragsschlüssel und eine zusätzliche Rechnung ergeben den erwarteten Bestand 124 mit Tagesmengen 122 und 2. Zwei aktive Liefergrenzen bleiben im Freigabebeleg sichtbar. Der Browser prüfte Version 2 und deren gespeichertes Ergebnis. Der neue Pfad bleibt ausdrücklich synthetischer WIP, ausschließlich KA001. Fachliche Finanzregeln, DISTINCT, Beziehungen, Prognosen, Fachfilter, direkte Ergebnisblöcke und normaler produktiver Pfad müssen weiter integriert werden.

## KA_001 · integrierte Fachberechnungen auf Stand 11aa218

Der synthetische Ledgerpfad berechnet jetzt Wochen-, Monats- und Jahresoutput mit denselben Finanz-, Cent-, Median-, Mittelwert- und Facettenregeln wie outputPeriods. Vertragsmitgliedschaften werden nach vollständiger Vertrags- und Gruppenkombination extern partitioniert und über alle Rechnungsblätter dedupliziert. Der Rechnungsversionsstrom stellt dafür nur die letzte Version je Identität bereit. Tagesoutput, Anlagedaten, Qualitätskennzahlen und P50/P75/P90 verwenden den mit der bisherigen Berechnung gemeinsam genutzten Streaming-Akkumulator.

Ein heterogener Vergleich mit dem bisherigen Periodenkern bestätigt sämtliche Ergebnisfelder für Rechnungen desselben Vertrags, Gas/Strom, Forderungen/Gutschriften, nicht gebuchte Rechnungen und fehlende Leistungsenden. Der integrierte Browserfall für BASE, Delta, Korrektur und Viewer ist bestanden, mit gesperrtem Alt-Analyseworker. TypeScript, Build und Kernregressionen sind erfolgreich.

Die vollständige KA001-Abnahme bleibt offen. Der neue Pfad bleibt im synthetischen Zugang. Noch fehlen die Übertragung sämtlicher Cube-Fachfilter und historischer Auswertungen, direkte begrenzte Ergebnisblöcke und deren blockweiser Viewer sowie die normale Produktionsintegration. Perioden-/Facettengruppen und ihre Latenzhäufigkeiten werden derzeit noch gemeinsam gehalten. Deren externe Reduktion ist vor dem vollständigen isolierten Speichernachweis erforderlich. Der frühere LP1-SCALE gilt ausschließlich für seinen damaligen Programmstand. Der erweiterte Programmstand wurde noch nicht mit 150 MB isoliert gemessen. T01/T02 und Lieferung bleiben offen.

## KA_001 · externe Periodenreduktion

Die zuvor global gehaltenen Perioden-/Facettenzähler in streamedOutputPeriods werden jetzt durch eine zweite private Schlüsselpartitionierung ersetzt. Rechnungsbeiträge werden nach vollständigem Perioden-/Datums-/Facettenschlüssel geschrieben. Die separat über alle Rechnungsblätter deduplizierten Vertragsmitgliedschaften fließen als Zählbeiträge in dieselben Gruppen ein. Die Reduktion hält die Zähler eines einzelnen Blatts. Exakte Centwerte werden im privaten Zwischenformat verlustfrei als Dezimalzeichenfolgen transportiert. Ein heißer einzelner Gruppenschlüssel wird als verifizierter Stream gelesen.

Programmstand 20421da bestand TypeScript, Build, 242 Kernregressionen sowie den bestehenden integrierten Browserfall mit BASE, Korrektur-Delta, Freigabe und Viewer. Der heterogene Referenzvergleich für Finanzwerte, Perioden, Facetten, DISTINCT und Latenzen besteht. Die anschließende kleine Änderung serialisiert die Rechnungsfakten einmal pro Rechnung statt einmal pro Facette.

Noch offen sind die vollständigen korrelierten Cube-Fachfilter und historische Abfragen, die direkte Ausgabe begrenzter Ergebnisblöcke aus diesen Reduktionen und deren blockweiser Viewer. Das derzeitige Rückgabeformat sammelt fertige Zeitreihen gemeinsam. Einzelne Latenzhäufigkeiten heißer Gruppen benötigen weiterhin einen belegten Ressourcenrahmen. Der normale produktive Pfad ist weiterhin nicht ersetzt. Ein isolierter vollständiger 150-MB-Abnahmelauf wurde auf diesem Stand noch nicht durchgeführt. KA001 und T01/T02 bleiben offen.

## Laufende Ergänzungen zur Abnahmematrix

- T02 BASE-Teil: 150.036.112 Byte und 456.704 Rechnungen wurden auf `ed2fe56` im regulären Wochenlauf veröffentlicht und im Viewer bestätigt. Der vollständige DELTA- und Ressourcennachweis bleibt offen. [Messwerte](P5A_053_KA001_GROSSLAUF.md)
- T07 Historie: Auf dem Programmstand von `aacd2d8` zeigten 52 überlappende LW003-Wochenlieferungen genau 53 Vorgänge. Ein Folgeimport mit überlappender Korrektur führte zu 54 Vorgängen und genau einer neuen Freigabe. Die Wiederholung erzeugte keine weitere Generation. Der Groß-BASE-Anteil ist damit nicht abgenommen.
- T08 Migration: Das geprüfte 0.5.2-Paket aus `e421c81` übergab einen gespeicherten Stand ohne Freigabemarker an das gebaute Programm von `aacd2d8`. Der ausgewählte Browserfall bestand 1/1. Er verglich die Altdateien bytegleich, setzte ohne die archivierten CSVs fort und öffnete die wiederhergestellte Freigabe aus einem getrennten Ergebnisordner.
- T12 Paketprüfung: Voll- und Update-ZIP aus `1a19b41` bestanden die interne Prüfung von Paketstruktur, Prüfsummen, Programminhalt und Quelltext. Das ZIP ist als `DEVELOPMENT_TEST_PACKAGE` gekennzeichnet. Die endgültige Paket- und Betriebsabnahme bleibt offen.
