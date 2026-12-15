# KA001 isolierter Großlauf

Programmstand 8f5f0c6e03cc637584dfa39df502c2a2b8ccee18, entpacktes Entwicklungspaket SHA-256 a57b110dabb195aa0efc3f334920471f95e36684cc71df211ab60c0c832f734b. Ausschließlich synthetischer Testbestand mit 150.036.112 Byte und 456.704 Rechnungen. Original-SHA-256 a4c2674c9a4a671f57d384a82fff0b69846e0d9ed0275d6e05dae64d80a4fe6b.

Der Test ka053-spill-browser.test.cjs bestand ohne parallelen Browsertest. Vom Start des Imports bis zur bestätigten Freigabe vergingen 854.774 ms. Gesamtdauer 860.205 ms. Geprüft wurden der gespeicherte Index, die unabhängig berechnete Tagesverteilung und im tatsächlichen Viewer 456.704 Rechnungen, 376.245 eindeutige Verträge sowie 267.173.774,67 Euro Rechnungsvolumen. Nach Auswahl Gas zeigte der Viewer exakt 152.237 Rechnungen. Der Alt-Analyseworker ist im Test explizit gesperrt.

Die höchste Summe der mit ps abgetasteten RSS aller Chromium-Prozesse betrug 955.289.600 Byte bei zwei Sekunden Abtastintervall. Geteilte Seiten werden mehrfach gezählt. Kurze Spitzen zwischen Messpunkten und separater Worker-Heap sind damit nicht belegt. Es handelt sich um den bestehenden Loopback-Testadapter mit synthetischen Browserdateien und aktiver Chromium-Sandbox. Die normale Firmenumgebung und der reguläre Mehrquellenpfad sind damit nicht abgenommen.

Das Ergebnis ist ein erweiterter LP1-SCALE-Nachweis. T01/T02 als vollständige Gates und die offenen Detailwidgets bleiben offen.

## Zusätzlicher BASE-/DELTA-Lauf

Erneut dasselbe entpackte Programm aus 8f5f0c6 und derselbe unveränderte Testbestand. Der Browserfall bestand einschließlich Veröffentlichung zweier Generationen und sichtbarer historischer Rückrechnung. BASE bis Freigabe: 847.189,939 ms. DELTA bis Freigabe: 912.610,959 ms. Gesamter Test: 1.768.626,752 ms. Die höchste abgetastete Chromium-RSS-Summe betrug 1.087.709.184 Byte, mit derselben Messmethode und denselben Grenzen wie oben. Kein weiterer Browsertest lief parallel; während DELTA liefen kurze Typprüfung, Build und Node-Kerntests auf derselben Maschine. Die Laufzeit ist kein exklusiver CPU-Benchmark.

Eine bereits vorhandene synthetische Rechnung wechselte Auftrag und Vertrag; ihr Betrag stieg von 25.153 auf 37.498 Cent. Der unabhängig berechnete Sollbestand bleibt 456.704 Rechnungen und 376.245 Verträge. Die alte Vertragsidentität kommt in diesem Testbestand nach der Ersetzung nicht mehr vor; die neue Identität ersetzt sie, ohne die Anzahl zu erhöhen. Der Viewer bestätigte den korrigierten Gesamtbetrag 267.173.898,12 Euro und nach Auswahl des Quellstands 07.12.2026 wieder exakt 267.173.774,67 Euro.

Der Großnachweis gilt ausschließlich für diesen Paketstand. Neuere Änderungen an den Detailwidgets werden gesondert geprüft. Der synthetisch begrenzte Entwicklungsweg ersetzt weiterhin nicht die reguläre Mehrquellenintegration, eine inkrementelle Großhistorie oder die vollständigen Gates T01–T12. Native Windows-/SMB-/Echtdatenprüfungen bleiben extern offen.

## Regulärer BASE-Wochenlauf auf ed2fe56

Der isolierte Chromium-Test `EWD_TEST_PROGRAM=0.5.3 EWD_P31_MODE=loopback EWD_KA053_FIXTURE=/tmp/053-ka-fixture.json node --test test/ka053-volume-browser.test.cjs` bestand 1/1 mit aktiver Chromium-Sandbox. Die SHA-256 der synthetischen Datei entsprach der Referenz oben. Import und reguläre Veröffentlichung der 150.036.112 Byte dauerten 914.704,741 ms. Die Gesamtdauer bis zum bestandenen Viewer-Test betrug 919.879,628 ms. Der Viewer bestätigte exakt 456.704 Rechnungen. Während des Laufs startete kein weiterer Browserprüflauf. Node-Kerntests liefen zeitweise auf derselben Maschine.

Dieser Lauf verwendete das gebaute Programm und prüfte den BASE-Stand bis zum Viewer. Der vollständige T02-Nachweis am finalen Paketstand mit DELTA, fachlichen Detailwerten und vollständiger Speichermessung bleibt offen.
