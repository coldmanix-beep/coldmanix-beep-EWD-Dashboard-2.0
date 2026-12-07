## Aktuell · 0.5.2 · Issue #38 / PR #39

Technisch geprüfter **lokaler Abnahmekandidat** auf dem bestehenden Branch `p5a/lieferantenwechsel-052`. Datenschutzgrenze neuer LW-Dateien, kontrollierte BASE-Zuordnung und große KA-Transportpfade sind abgeschlossen. Der neue kombinierte Paketlauf mit drei Millionen Vorgängen bestätigt die exakten Mengen, keine öffentlichen Feinkohorten sowie vollständige Sicherung und Wiederherstellung. Alle 78 LW-Widgetbindungen und zwölf KA-/LW-Ansichten sind geprüft. [Abschlussbericht](docs/P5A_052_ABSCHLUSS.md) · [Gate-Matrix](docs/P5A_052_ANFORDERUNGSMATRIX.md). Lieferungen und externe Verification liegen unter `application-core/delivery/`.

**G11 BLOCKED:** Der Cloud-Dateistart endet vor dem Programmladen mit `ERR_BLOCKED_BY_ADMINISTRATOR`. Firmen-Edge/Chrome, SMB, ACL und geschützte Echtdatenabnahme bleiben offen. Frühere feingranulare LW-Ergebnisse geschützt archivieren; neue Ergebnisse in einem getrennten sicheren Ziel bereitstellen. Keine pauschale Datenschutz- oder Produktivfreigabe. Kein Merge. P6/P5B/Designer und Geo-/Tarifmapping-Ausbau bleiben STOP. Die folgenden Versionstexte sind historisch.


## 0.5.1 – Issue #35 / PR #37, 06.12.2026

Endgültige LW-/REF-Exporte in gemeinsamer Engine, segmentierter Großimport, kenntniszeitgerechte Historie, versionierte Systemstatusbibliothek und78 bestehende KPI-/Widget-IDs. Geo-/Tarifmapping ausdrücklich zurückgestellt. Keine weiteren Exporte/SQLs vorausgesetzt. Neue CSVs nur synthetische Testdateien. Lieferung und aktuelle technische Nachweise: P5A_051_PRUEFBERICHT.md, P5A_051_ANFORDERUNGSMATRIX.md, P5A_051_KPI_ABDECKUNG.md und application-core/delivery/EWD-Dashboard-0.5.1-Verification.json. Voll-/Updatepaket0.5.1 werden zur geschützten lokalen Echtdatenabnahme bereitgestellt. Referenz0.5.0 und alle früheren Pakete bleiben erhalten. Keine Produktivfreigabe, kein Merge. P6/P5B/Designer STOP. Frühere offene Exportanforderungen in historischen0.5.0-Berichten sind durch Issue35 ersetzt; lokale Firmen-/SMB-Abnahme bleibt offen.

# EWD Dashboard 2.0

Offline-Dashboard für das energiewirtschaftliche Qualitätsmanagement.

Entwicklungsstand: gemeinsamer KA/LW-Prüfstand 0.5.0 auf abgenommenem KA 0.4.10. P5A ausdrücklich freigegeben; P6/P5B/Designer #28 gesperrt. Keine Produktivfreigabe.

Entwicklung über GitHub Issues, separate Branches, Pull Requests und automatisierte Tests. Produktivbetrieb ohne Installation, eigene EXE, Server oder Internet. Keine produktiven Daten, internen SQL-Abfragen, Zugangsdaten oder personenbezogenen Daten in GitHub/Cloud. Unternehmensfreigabe vorausgesetzt.

## Kundenabrechnung und Lieferantenwechsel 0.5.0

[Vollpaket](application-core/delivery/EWD-Dashboard-0.5.0.zip) vollständig entpacken und START_HIER.html öffnen. Bei bestehendem Arbeitsstand zuerst vollständig sichern und die Updateanleitung lesen. [Updatepaket](application-core/delivery/EWD-Dashboard-0.5.0-Update.zip) · [SHA-256](application-core/delivery/EWD-Dashboard-0.5.0.zip.sha256) · [PR #34](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/pull/34).

Ein gemeinsames Import Center für vier KA- und fünf LW-Quellen, sechs erhaltene KA-Ansichten sowie LW-Übersicht und fünf Sideboards. Eindeutige Aufträge/Vorgänge trotz Mehrfachantworten, beobachtete Historienvergleiche, private Mappings, Offline-Geogrundlage, versionierte Themenverträge und REPORT-001. [Prüfbericht](docs/P5A_PRUEFBERICHT.md) · [Anforderungsmatrix](docs/P5A_ANFORDERUNGSMATRIX.md) · [Offene Datenverträge](docs/P5A_DATENANFORDERUNGEN.md). Datenabhängige Kennzahlen sind nicht verfügbar und keine Null. Vollständige fachliche P5A-Abnahme und Firmenrechnertests bleiben offen. Anwenderabnahme mit genehmigten Echtdaten ausschließlich lokal. P6/P5B/Designer STOP.

## Kundenabrechnung 0.4.10 · Stabilisierung und operative Steuerung

[Vollpaket](application-core/delivery/EWD-Dashboard-0.4.10.zip) vollständig entpacken und **START_HIER.html** öffnen. Bei bestehendem Arbeitsstand zuerst Sicherungs- und [Updateanleitung](application-core/templates/ka/UPDATE.html) lesen; nur Programmdateien ersetzen. Die weitere Anwenderabnahme erfolgt mit genehmigten Echtdaten ausschließlich im geschützten lokalen Pilot, keine erneute fiktive Pflichtabnahme. Entwicklernachweise verwenden ausschließlich synthetische Daten.

Ein gemeinsames Import Center mit dauerhaftem Performance Center, sicherem Wiederanlauf und Navigation während des Imports. Alle sechs KA-Bereiche bleiben erhalten: Kalenderleistung aus aktuellem Register, operative Vor-/Aktuell-/Saldovergleiche, kompakte Fehlerdetails, getrennte Altersgrundlagen, schwebende Hilfen und breitenabhängige Achsen. Lange Werte/Schriften bleiben innerhalb der Kacheln.

[Updatepaket](application-core/delivery/EWD-Dashboard-0.4.10-Update.zip) · [SHA-256](application-core/delivery/EWD-Dashboard-0.4.10.zip.sha256) · [Prüfbericht](docs/P410_PRUEFBERICHT.md) · [Anforderungsmatrix](docs/P410_ANFORDERUNGSMATRIX.md) · [Laufzeitdiagnose](docs/P410_PERFORMANCE_DIAGNOSE.html) · [Sicherer Wiederanlauf](docs/P410_WIEDERANLAUF.html). Tatsächliche SMB-/Windows-/ACL-/Mehrleser- und lokale Fachabdeckung bleiben externe Gates. Der RC3.6.2-Regelstand ist im verfügbaren Bestand nicht gesichert; keine vollständige historische Wiederherstellung behauptet. Keine Produktivfreigabe. P5 STOP.

## Kundenabrechnung 0.4.9 · Ein Import Center und operative Analysen

Das [Vollpaket](application-core/delivery/EWD-Dashboard-0.4.9.zip) vollständig entpacken und **START_HIER.html** öffnen. **Anwenderprüfung 0.4.9 öffnen** führt ohne Kommandozeile durch zehn einfache Schritte mit synthetischen Beispielen. Ein Stammordner und ein Importstart übernehmen Prüfung, Historie, Archiv und Veröffentlichung. Alle sechs KA-Ansichten bleiben erhalten; Vergleiche, Mehrfachfehler, Latenztrend, Filter und getrenntes Schlussrechnungspotenzial sind gemeinsam überarbeitet.

[Updatepaket](application-core/delivery/EWD-Dashboard-0.4.9-Update.zip) · [SHA-256](application-core/delivery/EWD-Dashboard-0.4.9.zip.sha256) · [Prüfbericht](docs/P49_PRUEFBERICHT.md) · [Anforderungsmatrix 1–20](docs/P49_ANFORDERUNGSMATRIX.md) · [Fehlerkatalog](docs/P49_FEHLERKATALOG.json) · [Widget-/Definitionskatalog](docs/P49_WIDGET_DEFINITIONEN.json). Vor Update Daten und Ergebnisse zusammen sichern; Rückfall auf altes Programm nur mit dessen passendem vollständigen Sicherungsstand. Neue Turnusklassifikation, integrierte Schlussrechnungs-Ersetzungsregel und neuer Designer #28 sind ausdrücklich zurückgestellt. P5 bleibt gesperrt.

## Kundenabrechnung 0.4.8 · BASE und Exportvertrag

Das [vollständige ZIP](application-core/delivery/EWD-Dashboard-0.4.8.zip) vollständig entpacken und **START_HIER.html** öffnen. Dort führt **Anwenderprüfung 0.4.8 öffnen** durch acht Schritte mit synthetischen Beispielen. Ein Stammordner und ein Importstart übernehmen BASE und laufende Lieferungen unabhängig von ihrer Reihenfolge. Die sechs KA-Bereiche bleiben erhalten; lange Kachelwerte werden vollständig angepasst oder umgebrochen.

[Updatepaket](application-core/delivery/EWD-Dashboard-0.4.8-Update.zip) · [SHA-256](application-core/delivery/EWD-Dashboard-0.4.8.zip.sha256) · [Prüfbericht](docs/P48_PRUEFBERICHT.md) · [Exportvertrag](docs/EXPORTVERTRAG.md) · [Architektur](docs/ARCHITEKTUR.md) · [Nachweismatrix](docs/P48_ABDECKUNG.md). Vor Update Daten und Ergebnisse zusammen sichern. Ein Programm-Rückfall benötigt den dazu passenden gesicherten Daten- und Ergebnisstand. Weitere Fachboards erweitern künftig denselben Vertrag; ihre fachliche Implementierung ist nicht Bestandteil von 0.4.8. Firmenrechner-, Netzlaufwerks- und Echtdatenabnahme bleiben offen.

## Kundenabrechnung 0.4.7

Das [vollständige ZIP](application-core/delivery/EWD-Dashboard-0.4.7.zip) entpacken und **START_HIER.html** öffnen. Vier quellenunabhängige Importe, sechs KA-Bereiche, bestätigte Finanzdefinition, kombinierte Filter und zwei Gruppierungen. Die neue Offline-Anleitung enthält acht verständliche Prüfschritte mit synthetischen Beispielen.

[Updatepaket](application-core/delivery/EWD-Dashboard-0.4.7-Update.zip) · [SHA-256](application-core/delivery/EWD-Dashboard-0.4.7.zip.sha256) · [Prüfbericht](docs/P47_PRUEFBERICHT.md) · [Abdeckungsmatrix](docs/P47_ABDECKUNG.md) · [Fachkonzept](docs/FACHKONZEPT_KA_0.4.7.md). Betriebliche Windows-/Netzlaufwerks- und Echtdatenprüfungen bleiben offen.

## P1 Technical Lab

Das [Offline-ZIP 1.1.0](technical-lab/delivery/EWD-Technical-Lab-1.1.0.zip) entpacken und mit **START_HIER.html** beginnen. Das Paket enthält die Prüfseite, synthetische Testdaten, die Anwenderanleitung, den technischen Testbericht und Prüfsummen. [SHA-256 für das ZIP](technical-lab/delivery/EWD-Technical-Lab-1.1.0.zip.sha256) · [Technische Prüfanleitung](docs/P1_FIRMENRECHNER.md) · [P1.1-Testbericht](docs/P1_1_TESTBERICHT.md)

Entwicklung im Ordner `technical-lab` mit Node.js 24 und Python 3 für die ZIP-Erzeugung.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run test:browser
npm run package
```

Der Browsertest erwartet Chromium unter `/usr/bin/chromium`. `EWD_CHROMIUM` kann auf ein vorhandenes Browserprogramm zeigen. Der Standardtest lädt `file://`. Der ergänzende Modus `EWD_LAB_TEST_MODE=loopback` prüft mit einem Testserver auf 127.0.0.1 und blockiert externe Anfragen. Dieser Modus dient der Entwicklung. Die ausgelieferte Datei startet ohne Server.

## P2 Application Core 0.2.0

Das [Offline-ZIP 0.2.0](application-core/delivery/EWD-Dashboard-0.2.0.zip) entpacken und **START_HIER.html** öffnen. Das Admin-Cockpit übernimmt synthetische CSV-Testaufträge, speichert einen Entwurf und veröffentlicht eine geprüfte Version. Das getrennte Dashboard zeigt die freigegebenen Kennzahlen. [Prüfsumme](application-core/delivery/EWD-Dashboard-0.2.0.zip.sha256) · [Entwicklung](docs/P2_ENTWICKLUNG.md) · [Testbericht](docs/P2_TESTBERICHT.md) · [ADR-001](docs/ADR-001.md)

## P3 KA Data Engine 0.3.0

Das [Offline-ZIP 0.3.0](application-core/delivery/EWD-Dashboard-0.3.0.zip) vollständig entpacken und **START_HIER.html** öffnen. Das Paket enthält die Betriebsordner, vier KA-Importe, eine geprüfte Historie, synthetische Prüfdateien und einen getrennten Anwenderbereich. [SHA-256](application-core/delivery/EWD-Dashboard-0.3.0.zip.sha256) · [Separates Programmupdate](application-core/delivery/EWD-Dashboard-0.3.0-Update.zip) · [Entwicklung](docs/P3_ENTWICKLUNG.md) · [ADR-002](docs/ADR-002.md) · [Testbericht](docs/P3_TESTBERICHT.md)

## P3.1 Sammelimport und BI-Oberfläche 0.3.1

Das [Offline-ZIP 0.3.1](application-core/delivery/EWD-Dashboard-0.3.1.zip) entpacken und **START_HIER.html** öffnen. Eine Ordnerwahl startet den Sammelimport. Messwerte und deutsch formatierte Ansichten werden aus dem bestehenden Datenstand aufgebaut. [Separates Updatepaket](application-core/delivery/EWD-Dashboard-0.3.1-Update.zip) · [Testbericht](docs/P31_TESTBERICHT.md) · [Designsystem](docs/P31_DESIGNSYSTEM.md) · [Entwicklung](docs/P31_ENTWICKLUNG.md)

## 0.4.1 · Automatisierter KA-Wochenimport

Das [Installationspaket 0.4.1](application-core/delivery/EWD-Dashboard-0.4.1.zip) vollständig entpacken und **START_HIER.html** öffnen. Nach Einrichtung der drei Ordner reicht für eine vollständige Folgewoche ein Start. Die Anwendung dokumentiert Prüfung, Verarbeitung und Freigabe. Kundenabrechnung bündelt die vier primären Sideboards. Der geschützte lokale Echtdatenpilot besitzt ein eigenes Profil und eine gesonderte Anleitung.

[Updatepaket](application-core/delivery/EWD-Dashboard-0.4.1-Update.zip) · [SHA-256](application-core/delivery/EWD-Dashboard-0.4.1.zip.sha256) · [Technischer Prüfbericht](docs/P41_PRUEFBERICHT.md) · [Widget-Abdeckung](docs/P41_WIDGET_ABDECKUNG.md)
