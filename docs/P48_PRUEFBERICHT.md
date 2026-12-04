# Technischer Prüfbericht · EWD Dashboard 0.4.8

Stand 04.12.2026. Nur synthetische Daten. Issue #25 auf `p4/base-import-contract`, Ausgangspunkt PR #24 bei `050e48bdc7e198c5c3c146ea9de386c2cfcd5f0d`. Zugriff auf Repository, Branches, Issues, Kommentare und PRs live geprüft. Keine Main-Änderung, kein Merge. Alte Lieferungen bleiben erhalten. Lokale fachliche Abnahmen von 0.4.7 und 0.4.8 bleiben offen.

## Ergebnis

Datierte BASE-Dateien und bisherige laufende Dateinamen funktionieren für alle vier KA-Adapter in der bestehenden Importarchitektur. Der zentrale versionierte Exportvertrag trennt Register-Upsert, Bestands- und gewichteten Planstand. Herkunft und beobachtete Datumsspannen werden privat sowie in geprüfter aggregierter Form angezeigt. Keine automatische Rücksetzung, keine künstliche Historie oder Addition von Planständen. Neue öffentliche Cube-Version 3 und private Registerrevision 2 sind explizit geprüft; alte Daten/Freigaben bleiben lesbar. [Exportvertrag](EXPORTVERTRAG.md) · [Nachweismatrix](P48_ABDECKUNG.md) · [Entwicklung](P48_ENTWICKLUNG.md).

Kachelschriften passen sich der Breite an; vollständige Werte und Beschriftungen dürfen umbrechen. Sechs KA-Bereiche bei 1366×768 und 1920×1080 mit 100/125 % CSS-Vergrößerung geprüft. Zusätzlich 140-px-Kacheln (KA, registriertes Widget, Administration) und „123.456.789.012,34 €“ bei 100/125/200 % Schriftgröße: kein horizontaler/vertikaler Textüberlauf, Text unverändert. Kein Nachweis nativer Windows-Browservergrößerung. Tatsächliche Aufnahmen mit synthetischen Beispielen: P48_SCREENSHOTS.

## REDTEAM und behobene Befunde

- Die bestehende Datenschutzassertion fand zunächst einen Originalnamen im neuen Herkunftsobjekt des exportierten Importlaufberichts. Jetzt werden ausschließlich zulässige Herkunftsteile exportiert, Namen bleiben privat. Assertion unverändert erhalten.
- Im ersten vollständigen Browsertest überdeckte eine klebende Importtabellenüberschrift den Dateidetailschalter. Die Überschriften bleiben jetzt im normalen Fluss. Erneuter echter Klick besteht; kein erzwungener Testklick.
- Frühere Zeichenverkettung im CSV-Parser benötigte beim rund 94-MiB-Synthetic-BASE diagnostisch rund 3,98 GB Prozess-MaxRSS und 28,16 s Parserzeit. Bereichs-Slices reduzieren dies auf untenstehende abschließende Werte. Quotes, Escapes, CRLF und exakte Feldgrenzen 65536/65537 sind getestet; Schutzgrenzen bleiben erhalten.
- Herkunft wird vor dem Registermarker und beim Laden mit normalisierten Daten abgeglichen. Public-Coverage erlaubt keine Dateinamen/IDs oder beliebigen Texte. Korrekturen und fehlerhafte Quellen bleiben im Eingang; letzte gültige Freigabe bleibt erhalten. Systemische Integritätsfehler sperren die Veröffentlichung.

## Tatsächlich gemessene Kapazität

Linux, Node v24.22.3. Synthetischer BASE mit 25000 Zeilen, 98553793 Byte (rund 94 MiB), Rechnungsdaten 2018–2025. Zusätzlicher synthetischer Text erhöht bewusst die Dateigröße; dessen gute Kompression ist keine Prognose für Echtdaten.

| Messung | Ergebnis |
|---|---:|
| CSV prüfen/normalisieren | 2418.0 ms |
| Partition/Register speichern | 2113.6 ms |
| KPI berechnen | 2262.9 ms |
| Veröffentlichung | 602.0 ms |
| Vollständige Sicherung | 1790.7 ms |
| Wiederherstellung | 1329.4 ms |
| Komprimierte Partition | 984540 Byte |
| Private Historie | 986024 Byte |
| Freigabe | 5349574 Byte |
| Sicherung | 6336599 Byte |
| Prozess-MaxRSS (Node, kein Browserwert) | 1230983168 Byte |
| Filter/Gruppe p95, 30 Abfragen | 29.53 ms |

Alle 25.000 Zeilen nach Wiederherstellung überprüft, Wiederholung idempotent, keine Original-CSV zur Neuberechnung benötigt. Rund 1,2 GB Prozessspeicher bleibt ein relevantes Limit kleiner Firmenrechner. Keine unbegrenzte oder für alle Datenmengen garantierte Kapazität. Konkrete produktive Mengen benötigen den lokalen Kapazitätstest. Oberhalb der belegten Grenzen nur fachlich bestätigter Exportumfang bzw. ausdrücklich beauftragte geprüfte Erweiterung; keine manuellen Snapshot-Teilstücke mit demselben Stichtag.

Mehrjährige Historie: 156 tatsächliche synthetische Wochen, 156000 Zeilen, Aufbau 4970.2 ms, Freigabe 19870845 Byte, 60 Abfragen p95 43.73 ms. Großes geprüftes Browserpaket: 23116734 Byte, Kaltöffnung 1367.5 ms, 24 Filterläufe p95 281.7 ms. Einzelne reale Cloudläufe, keine zugesagten Firmenrechnerzeiten. Rohwerte in vier P48_*PERFORMANCE.json.

Unveränderte Grenzen: KA_001 96 MiB (über 64 nur BASE-Inhalt), andere 64 MiB, 1.000.000 logische CSV-Datensätze, 192 MiB normalisierte Partition, 64 MiB öffentliches Paket. Keine vollständige historische Abdeckung aus BASE oder Min/Max versprochen.

## Automatisierte Nachweise

Einzelprotokolle und Testparameter: P48_TESTPROTOKOLL.txt. 69 Node-Regressionen einschließlich sieben neuer Vertragsprüfungen, sechs Lab-Kerntests, sieben P1/P2/P3-Browsertests, 14 bestehende P3.1–P4.6-Browsertests, zwei Profil-/Finanz-/Historien-Browsertests und drei neue BASE-/Update-/Schrift-Browsertests. Abschließende Pakettests verwenden die tatsächlich entpackten ZIP-Programme. Typecheck, getrennte P2-/KA-Builds, ZIP-Integrität, interne/externe SHA-256 und reproduzierbare Paketierung sind geprüft.

Linux Chromium mit aktiver Sandbox, blockierten externen Anfragen und Loopback-Testhost. Nativer Ordnerdialog durch kontrollierte browserverwaltete OPFS-Testordner ersetzt. Kein Server im ausgelieferten Betrieb. Cloud-Policy erlaubt keinen nativen file://-Nachweis; keine Browser-Sicherheitsvorgabe umgangen.

Echtes Update aus unverändertem 0.4.7-ZIP: synthetische Historie, Regeln, Freeze und Releases werden zuerst vom alten Programm geschrieben. Danach alle alten Daten-/Ergebnisdateien bytegleich verglichen, neue Abdeckung berechnet und sechs Bereiche sowie frühere Freigabe geöffnet. Rückfall nur mit zusammenpassendem gesichertem Programm-, Daten- und Ergebnisstand. Keine Originaldateien nachladen.

## Lokale Abnahme und offene Betriebspunkte

START_HIER.html verlinkt acht einfache Prüfschritte in 048_ANWENDERPRUEFUNG.html. Alle Beispiele im Vollpaket enthalten. Keine Kommandozeile/Entwicklertools für Anwender erforderlich. Frühere Anwender-Rückmeldungen zu P1/P2/P3/P3.1 bleiben in PROJECT_STATUS.md getrennt erhalten; keine hier reproduzierten Firmenprüfungen.

Extern offen: Edge/Chrome auf Windows direkt aus file://, nativer Ordnerzugriff/Richtlinien, SMB-Unterbrechung/Wiederanlauf, ACL/Admin-Viewer-Rechte, zehn unabhängige Leser, native Vergrößerung, tatsächliche Firmengerätekapazität und fachlicher kontrollierter lokaler Echtdatenabgleich. Echtdaten bleiben ausschließlich im intern freigegebenen Firmenbereich. Öffentliche Aggregate sind keine Zugriffskontrolle: Ordnerrechte müssen betrieblich gesetzt sein.

Weitere Fachboards architektonisch vorbereitet, fachlich nicht implementiert. Keine erfundenen Geschäftsregeln. Keine Produktivfreigabe. STOP nach Lieferung zur lokalen Abnahme. P5 bleibt gesperrt.
