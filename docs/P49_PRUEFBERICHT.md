# Technischer Prüfbericht · EWD Dashboard 0.4.9

Stand 05.12.2026 (Europe/Berlin). Issue #27 einschließlich verbindlicher Fachentscheidung umgesetzt auf `p4/ka-usability-and-analysis`, Basis PR #26 / `57ae4df77a3fca2ab81f9bd4115395cb79ecd2e0`. Zugriff auf Repository, Branches, Issues/Kommentare und PRs live geprüft. Keine Main-Änderung, kein Merge. Ausschließlich synthetische Daten. Keine pauschale Abnahme 0.4.7/0.4.8 aus den Anwenderbefunden abgeleitet.

## Gemeinsames Ergebnis

Ein Import Center mit führender vorhandener Engine für Validierung, Historie, Archiv, konkrete Korrektur und automatische Veröffentlichung. Synthetischer Dateiausnahmeweg nutzt denselben Kern. Rückfall verlangt Grund/Bestätigung und sperrt die nächste Veröffentlichung bis dokumentierter Auflösung. Der Reader öffnet aus dem gewählten Stammordner ausschließlich 04_RELEASE, im Lesemodus und ohne Zugriff auf private Ordner. Alle sechs KA-Bereiche, Profilregeln, Finanzsemantik, CSV-Strukturen, BASE, Updates, Sicherungen und frühere Freigaben bleiben erhalten.

Alle 20 Anwenderpunkte sind in [P49_ANFORDERUNGSMATRIX.md](P49_ANFORDERUNGSMATRIX.md) einzeln eingeordnet. Punkt 3 / Designer #28 und Punkt 6 / neue Turnusklassifikation sind ausdrücklich zurückgestellt. Bei Punkt 14 ist nur die integrierte Ersetzungsregel zurückgestellt; das separate gewichtete Endpotenzial ist implementiert. Diese fachlichen Folgepunkte sind keine Lieferblocker und werden nicht als implementiert ausgegeben.

## Fachliche Nachweise

- JVA/Turnusrechnung und SR/Schlussrechnung bleiben unverändert, auch bei kurzem Leistungszeitraum oder anders benannter Vertragsversion. Keine zusätzliche CSV-Spalte oder Ersatzklassifikation.
- 31.12.4999 ist offen/aktiv innerhalb gültiger Laufzeit, nie Schlussrechnungspotenzial. Gewichtete endliche zukünftige Enden separat, einschließlich gültigen Enddatums bei unklarer regulärer FRIST. Keine Addition/Ersetzung regulärer Termine. Tests trennen aktives Gewicht, Termingewicht und Endgewicht.
- Historische Rechnungsvergleiche verwenden damalige deklarierte Registerkenntnis, keine späteren Korrekturen. Neue/echte geänderte/unverändert erneut beobachtete IDs pro Lieferstichtag getrennt; Exporttyp/-grund allein sind keine Fachänderung. Keine Abgänge aus fehlenden DELTA-IDs. Keine IDs/Hash-IDs in öffentlichen Vergleichen.
- Tatsächliche Snapshotpaare bilanzieren Vorbestand + Zugänge − Abgänge = Bestand. Fehler-/Status-/Gruppenwechsel, unbekannter Wegfall und Wiederkehrer getrennt. Prozent bei Vorbestand 0 ist nicht definiert. Fehlende Vorwoche/-monat ist kein Nullwert. Planvergleich nur im gemeinsamen Zielhorizont; gewichtete Gruppen-/Terminzelländerung ist keine individuelle Vertragsbewegung.
- KA_006: mehrere Fehlerfamilien pro Rechnung, wiederholter Code einmal. OR über Codes und AND zu anderen Merkmalen, exakte Union/Distinct auch bei überlappenden Gruppen. Rohtextänderungen ohne Codewechsel separat. KA_003 bleibt eine bestätigte Kategorie je Auftrag. Unbekannt/leer/Sonstige/gesperrt/mehrdeutige Artikelliste getrennt. Statische sichere Kataloglabels, Originaltexte privat; keine behauptete identische Rekonstruktion des nicht vollständig gesicherten Altparsers und keine erfundenen FirstSale-Nummern.
- Histogramm-Latenz: exakter gerader Median und nearest-rank P90, gültige Population, kumulative Ausreißer und fehlende/negative Werte. Repräsentative synthetische Werte zeigen tatsächlich unterschiedliche Kennzahlen. Keine Interpolation über unbeobachtete Wochen.

Neue öffentliche Cube-Version 4 kennzeichnet die separate Planfähigkeit ausdrücklich. Alte Versionen ohne diese Grundlage zeigen aktive Gewichte/Endpotenziale als Keine Daten statt einer falschen Null. Dies ist mit einer echten alten Cube-3-Struktur geprüft. Cube 4 liest alte 2/3 unverändert, Report 1/2 und Finance-v1 bleiben lesbar. Keine Altpartition oder frühere Release-Datei wird umgeschrieben. Ein echter 0.4.8→0.4.9-Browserlauf schreibt zunächst Historie/Freeze mit unverändertem altem ZIP, vergleicht danach alle alten Daten-/Ergebnisbytes und öffnet die frühere Version ohne erneuten Original-CSV-Import. Zusätzlich bleibt das Update aus 0.4.7 abgedeckt. Rückfall auf altes Programm nur mit dessen passendem vollständigen Daten-/Ergebnis-Sicherungsstand.

## Oberfläche und tatsächliche Darstellung

Alle sechs modernen Bereiche und fünf Registry-Ansichten sind geprüft. Vollständige Navigation, Checkboxsuche/Mehrfachauswahl ohne Strg, Auswahlchips, konsistente Filter/Reset, exakte Messgrößenwahl und zwei Gruppierungen. Zeit-/Alterschlüssel sind von deutschen Labels getrennt; Tabellen sortieren Gruppenschlüssel semantisch. Diagrammauswahl bindet die sichtbare sortierte Kategorie, keine alten Arraypositionen. Lange synthetische Gesellschaftsnamen stehen vollständig mehrzeilig an horizontalen Achsen, zusätzlich im Inspektor und in Tabellen. Rechnungsartenfarben Grün/Orange/Neutral und Delta-Bewertungsfarben sind getrennt erklärt.

Versionierte Hilfe für gerenderte Kacheln/Widgets/Spalten: Maus, Fokus/Enter/Klick, Escape und Schließen. Zweck, Objekt/Einheit, Quelle, Rechenregel, Zeit, Filter und Grenzen. Historische Finance-v1-/Fehlerstände werden ausdrücklich historisch erklärt. `P49_GERENDERTE_DEFINITIONEN.json` erfasst die tatsächlich gerenderten Kontexte, nicht bloß 65 alte IDs; `P49_WIDGET_DEFINITIONEN.json` enthält zusätzlich den vollständigen registrierten Katalog und dessen vorhandene fachliche Voraussetzungen.

26 tatsächliche synthetische Aufnahmen in P49_SCREENSHOTS: sechs Ansichten bei 1366×768 / 1920×1080 und 100/125 % Schriftvergrößerung sowie eigene Diagrammaufnahmen für lange Gesellschaftsnamen und Latenztrend. Diagramme werden für Aufnahmen tatsächlich gezeichnet. Zusätzliche 740-px-Breite, erhaltene 140-px-Kachelprüfung mit langer vollständiger Zahl bis 200 % Schriftgröße und CSS-Zoom-Regression. Keine horizontalen Seitenüberbreiten oder abgeschnittenen Kachelwerte. Native Windows-Vergrößerung bleibt offen.

## Tatsächlich gemessene Kapazität und Performance

Linux, Node v24.22.3, Chromium 156.0.8078.79. Einzelne reale synthetische Cloudläufe, keine Firmenrechnerzusage.

| Messung | Ergebnis |
|---|---:|
| Mehrjähriger breiter BASE, 25.000 Rechnungen | 98553793 Byte (rund 94 MiB) |
| BASE parsen / normalisieren | 1889.6 ms |
| Partition / Register speichern | 1562.9 ms |
| KPI berechnen | 2172.1 ms |
| Freigabe schreiben | 1125.2 ms |
| Vollsicherung / Restore | 1899.7 / 1725.2 ms |
| Komprimierte Partition / private Historie | 984540 / 986024 Byte |
| Öffentliche Freigabe / Sicherung | 10175645 / 11162670 Byte |
| Prozess-MaxRSS (Node, keine Browsermessung) | 1332523008 Byte |
| BASE-Filter p95, 30 Abfragen | 16.19 ms |
| Historie | 156 tatsächliche Wochen / 156000 Zeilen |
| Historienaufbau / reine Abfrage p95 | 6360.8 / 3.99 ms |
| Großes geprüftes Browserpaket | 30706389 Byte |
| Browser-Kaltöffnung | 1582.3 ms |
| Warmer Boardwechsel p95, 6 Wechsel | 324.4 ms |
| Browserfilter p95, 24 Auswahlen | 163.3 ms |

Der erste große Browserlauf überschritt das 300-ms-Filterziel. Tatsächlich behoben: wiederholte Vollscans nach Datum, wiederholte Suche in Distinct-Mitgliedschaften und wiederholte Berechnung sämtlicher historischen Rechnungsartpunkte. Temporäre Datums-/Mitgliedschaftsindizes, Snapshotpositions-/Vergleichscaches und additive Kurven in einem Durchlauf reduzieren den Aufwand. Diagramme initialisieren im/nahe dem sichtbaren Bereich und werden bei Entfernung entsorgt. Vollständige Tabellen/Inspektoren bleiben verfügbar. Messung umfasst tatsächlich aktualisierte Auswahl und zwei Animationsframes; programmatische Filtersteuerung des Performanceharness ist vom zusätzlichen echten Checkbox-Bediennachweis getrennt. Alle Quantile/Distinctwerte bleiben exakt, keine Summierung von Teil-Durchschnitten.

Der BASE-Test enthält absichtlich gepolsterten synthetischen Text; dessen gute Kompression ist keine Prognose für Echtdaten. Alle 25.000 Zeilen nach Wiederherstellung geprüft, Wiederholung idempotent, keine Original-CSV für Neuberechnung benötigt. Rund 1.33 GB Prozessspeicher bleibt für kleine Firmenrechner relevant. Der zusätzliche öffentliche historische Vergleichsbereich vergrößert Freigaben; keine Kopie eines vollständigen privaten Arbeitsstands pro Beobachtung, sondern aggregierte Wertgültigkeiten. Schutzgrenzen bleiben: 96 MiB KA_001 (über 64 nur BASE-Inhalt), andere 64 MiB, 1.000.000 logische Zeilen, 192 MiB normalisierte Partition, 64 MiB öffentliches Paket. Keine unbegrenzte Kapazitätszusage oder stille Kürzung.

## Automatisierte Prüfläufe und Lieferung

80 Kerntests einschließlich elf neuer Fach-/Sicherheitstests, sechs Lab-Kerntests, vier P1/P2-Browserprüfungen, sechs neue aktuelle KA-Browserabläufe, drei erhaltene BASE-/Altupdate-/Schriftprüfungen und zwei Profil-/Finanz-/Historienbrowserprüfungen. Zusätzliche 14 historische UI-Szenarien laufen gegen das unverändert ausgelieferte 0.4.8-ZIP; die absichtlich entfernten doppelten Importmenüs werden nicht als heutiger Normalweg behauptet. Neue UI-Szenarien prüfen ihre Funktionen über die gemeinsame Engine. Exakte Einzelprotokolle/Umgebungen in P49_TESTPROTOKOLL.txt. Keine Wiederholungen doppelt als unabhängige Tests zählen.

Aktuelle Browserprüfungen nutzen aktive Chromium-Sandbox, blockierte externe Requests, Loopback-Testhost und kontrollierte OPFS-Testordner als nativen Dialogersatz. Kein Server im Produkt. Kein file://-Nachweis unter Cloudrichtlinien behauptet und keine Browser-Sicherheitsvorgabe umgangen.

Voll-/Update-ZIP enthalten Quellcode, zehn Offline-Prüfschritte, zwölf synthetische Anwender-CSV, versionierte Kataloge, Anforderungsmatrix, Fachkonzept, Prüfsummen und Nachweise. Acht Betriebsordner im Vollpaket; Update ausschließlich Programm-/Dokumentationsdateien. Der gewachsene Paketumfang traf zunächst das Betriebssystemlimit für einzelne Kommandozeilenargumente (E2BIG). Der Builder liest das Manifest nun über stdin; keine Inhalte werden ausgelassen. Interne/externe SHA-256, ZIP-Integrität, reproduzierbare Paketierung und Programmidentität zur entpackt getesteten Lieferung sind geprüft; zwei Paketierungen sind bytegleich.

## Offene externe Abnahmen und STOP

Keine Firmen-Windows-/Edge-/Chrome-file://-, native Ordner-/Zoom-/Richtlinien-, SMB-/ACL-/Mehrleser- oder Echtdatenabnahme in dieser Cloud ausgeführt. Vor produktivem Betrieb nur im intern genehmigten Firmenbereich prüfen; keine echten CSV/IDs/SQLs/Rohfehlertexte/vertraulichen Zahlen/Screenshots nach außen. Reader-Aggregate ersetzen keine betrieblichen Ordnerrechte. Neue Turnusklassifikation, integrierte Ersetzungsregel und neuer Designer #28 bleiben ausdrücklich zurückgestellt. Keine Produktivfreigabe. Nach Lieferung STOP zur gemeinsamen lokalen Abnahme. P5 bleibt gesperrt.
