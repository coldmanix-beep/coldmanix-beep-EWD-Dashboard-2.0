# EWD Dashboard 2.0

Offline-Dashboard für das energiewirtschaftliche Qualitätsmanagement.

Status: P0 Bootstrap. Pilot Kundenabrechnung (KA_001, KA_003, KA_005, KA_006). Keine produktive Software und keine fachlich abgenommenen KPIs.

Entwicklung über GitHub Issues, separate Branches, Pull Requests und automatisierte Tests. Produktivbetrieb ohne Installation, eigene EXE, Server oder Internet. Keine produktiven Daten, internen SQL-Abfragen, Zugangsdaten oder personenbezogenen Daten in GitHub/Cloud. Unternehmensfreigabe vorausgesetzt.

## P1 Technical Lab

Das [Offline-ZIP](technical-lab/delivery/EWD-Technical-Lab.zip) enthält eine ausführbare HTML-Datei, synthetische Beispieldaten, Prüfsummen und die Prüfanleitung. Nach dem Entpacken die HTML auf dem Testrechner öffnen. [SHA-256 für das ZIP](technical-lab/delivery/EWD-Technical-Lab.zip.sha256) · [Prüfanleitung](docs/P1_FIRMENRECHNER.md) · [Testbericht](docs/P1_TESTBERICHT.md)

Entwicklung im Ordner `technical-lab` mit Node.js 24 und Python 3 für die ZIP-Erzeugung.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run test:browser
npm run package
```

Der Browsertest erwartet Chromium unter `/usr/bin/chromium`. `EWD_CHROMIUM` kann auf ein vorhandenes Browserprogramm zeigen. Der Standardtest lädt `file://`. Der ergänzende Modus `EWD_LAB_TEST_MODE=loopback` prüft mit einem Testserver auf 127.0.0.1 und blockiert externe Anfragen. Dieser Modus dient der Entwicklung. Die ausgelieferte Datei startet ohne Server.
