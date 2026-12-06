# Entwicklung 0.5.1 · Auftrag #35

Basis PR #34 / 4d7484d3faa27f5fd478f23686cec850b045bd0b, eigener Folgebranch p5a/lieferantenwechsel-051. Alle Live-Branches/offenen PRs und #35 samt Kommentaren geprüft. Keine konkurrierende 0.5.1-Arbeit vorhanden. Main und Referenz unverändert. Baseline: Typprüfung und 114 vorhandene Anwendungskerntests bestanden.

## Strukturrevisionen

Anhang A direkt strukturell übernommen, keine Rohdaten. Neue Header feldnamenbasiert geprüft; normalisierte neue Felder ergänzen einen stabilen privaten Speicherindex. Alte gespeicherte Zeilen/Releases bleiben lesbar. Keine semantische Ersetzung PID_VERSION/UTILMD_TYP durch neue Kurzbezeichnung/Schritt/Kommunikation. LW_005 nimmt ausschließlich den neuen 175-Spaltenvertrag an; vorhandene 66-Spalten-Partitionen bleiben lesbar. LW_007 bewahrt beide erforderlichen Revisionen mit eigener Struktur-/Hashprovenienz.

## Abschnittsimport im bestehenden Ablauf

Bestehenden Parser, Blob-Worker, KaLedger und runWeek erweitern. Mehrpassige inkrementelle Zeichenprüfung und SHA-256, 2-MiB-Leseblöcke, CSV-Datensatzgrenzen auch in Quotes über Blockgrenzen. Derselbe strenge Feldparser validiert jeden Abschnitt. Komprimierte normalisierte Abschnitte werden vor Freigabe rückgelesen; der vorhandene Ledger aktiviert zuletzt einen geprüften Abschnittsindex atomar. Arbeiter wartet auf bestätigten Abschnitt, keine unbeschränkte Nachrichtenwarteschlange. Verwaiste unbestätigte Programmabschnitte sind privat und aktivieren keine Daten; Originale/letzte Freigabe bleiben erhalten. Keine Installation oder Server im Anwenderprodukt.

Für inkrementelles SHA-256 wird @noble/hashes 2.0.1 (MIT) exakt gebündelt. Entwicklungsabhängigkeit lokal installiert; keine Laufzeitanfrage/Installation auf dem Firmenrechner. Native crypto.subtle bleibt für kleine bestehende Umschläge kompatibel. Struktur-/Integritäts-/Lastnachweise sind in den tatsächlichen Kern-/Browserprotokollen und den Performance-JSONs dokumentiert.

## Fertiger technischer Umfang

Kenntnis-/Beobachtungsprovenienz, REF-Klassifikation/Flagkonflikte,73 verfügbare Bindungen des bestehenden78er-Katalogs und alle zurückgestellten IDs sind umgesetzt und getrennt dokumentiert. Geprüft:>=1GiB und eineMillion Vorgänge, Regression/Browser/Backup/Update. Voll-/Updatepaket und genaue letzte Prüfsummen stehen in Verification.json. Lokale Echtdaten- und Firmenumgebungsabnahme bleibt offen, keine Produktivfreigabe.

Historische LW_005-Regressionsdaten werden mit einem eingefrorenen Parser aus dem SHA-geprüften, ausgelieferten 0.5.0-Quellstand erzeugt, nicht durch Freischalten des abgelehnten 66-Spalten-CSV im neuen Produkt. Kompilierter Testreferenz-SHA-256: `b84b681a953ec4ed209a3b8a2e4c0b55fec257903fd2e200cdbd7e46df267f5f`. Alle alten Sollwerte bleiben erhalten; neue 175-Spalten-Eingabe und Legacy66-Ablehnung getrennt getestet.

Erster vollständiger >=1-GiB-Durchlauf erfolgreich (1.084.968.264 Byte, 36.000 Zeilen, 515 Abschnitte) einschließlich Archiv/Release/segmentierter Sicherung/Restore und Neuberechnung ohne Original. Dabei Peak-RSS rund 1,70 GB festgestellt und nicht als optimale Speichergrenze gemeldet. REDTEAM-Ursache: CSV-Header-Substrings konnten den gesamten decodierten Abschnitt im versionierten Strukturbeleg referenziert halten. Feldnamen werden deshalb nach strenger Prüfung auf die bestätigten konstanten Vertragsnamen kanonisiert; keine Änderung fachlicher Werte. Vorhermessung separat erhalten, Wiederholung erfolgreich:586MB statt1,70GB im damaligen gleichen36.000-Zeilen-Test. Zusätzliche Million-Zeilen-Messung mit rund1,53GB siehe PERFORMANCE_DENSE.json. Ein vorheriger Benchmark-Harness nutzte falsche Namen für die prepare-Rückgabe und wurde korrigiert; kein Produktfehler und kein vorgetäuschter bestandener Komplettlauf.
