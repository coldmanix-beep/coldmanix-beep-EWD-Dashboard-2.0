# EWD Dashboard 2.0

Offline-Dashboard für das energiewirtschaftliche Qualitätsmanagement.

Status: P0 Bootstrap. Pilot Kundenabrechnung (KA_001, KA_003, KA_005, KA_006). Keine produktive Software und keine fachlich abgenommenen KPIs.

Entwicklung über GitHub Issues, separate Branches, Pull Requests und automatisierte Tests. Produktivbetrieb ohne Installation, eigene EXE, Server oder Internet. Keine produktiven Daten, internen SQL-Abfragen, Zugangsdaten oder personenbezogenen Daten in GitHub/Cloud. Unternehmensfreigabe vorausgesetzt.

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
