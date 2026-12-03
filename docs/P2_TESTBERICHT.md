# Prüfbericht · EWD Dashboard 0.2.0

Prüfdatum 03.12.2026 · Debian 13, Node.js 24.22.3, Chromium 156.0.8078.79 mit aktiver Browser-Sandbox. Sämtliche Eingaben wurden synthetisch erzeugt.

## Automatisierte Ergebnisse

| Prüfung | Ergebnis | Umfang |
|---|---|---|
| TypeScript und Offline-Build | Bestanden | Separate gebündelte Einstiege, integrierter Admin-Worker, eigenständige Startanleitung, nachvollziehbare Version. |
| P2-Kerntests | 9/9 bestanden | UTF-8/CSV, ungültige Daten, Dubletten und überlappende Stichtage, feste Filterwerte, Marker zuletzt, zehn simulierte Lesevorgänge, beschädigte und konflikthafte Freigaben, Rückfall, getrennte private Daten, Journal-Neustart und Statistikschwelle. |
| P2-Integrationstests über lokale Testadresse | 3/3 bestanden | Zwei HTML-Einstiege, Ordnertrennung, Import/Fehler/Dublette, Neustart, Layout, Versionswechsel, Abbruch, Rückfall, Filtergleichheit für beide aktiven Boards, Protokolle und Messung; manueller Paketweg mit abgewiesener Manipulation und privater Sicherung; Worker-Abbruch und 30-MB-Testimport. Keine externen HTTP(S)-Anfragen im Test beobachtet. |
| P1-Regression | 6/6 Kerntests, 1/1 Integrationstest über lokale Testadresse bestanden | Unverändertes Lab 1.1.0, Worker/WASM, Cache, Paket, geführte Datei- und Veröffentlichungstests. |
| Start per `file://` in Cloud-Chromium | Blockiert | Die Navigationsversuche für START_HIER und Admin endeten mit `ERR_BLOCKED_BY_ADMINISTRATOR`, bevor die Anwendung geladen wurde. Browser-Sandbox und Richtlinie blieben aktiv. |
| Versioniertes ZIP | Bestanden | Archiv, innere Prüfsummen, äußere SHA-256 und bytegleicher Wiederholungsbuild. Ausgelieferte HTML-Dateien sind identisch zum Integrationstest-Build. |

Der Browsertest verwendet für den direkten Ordnerablauf das browserinterne Dateisystem OPFS. Die Navigation, Freigaben und Zugriffsfehler werden mit demselben App-Code ausgeführt; ein echter Ordnerdialog und SMB-Laufwerke werden dabei nicht geprüft.

## Messungen

| Einzelmessung | Ergebnis | Messgrenze |
|---|---:|---|
| Startanleitung öffnen und Admin aus der Anleitung starten | 1.086,03 ms | Playwright-Wandzeit einschließlich Navigation und Klick; kein Windows-Kaltstartnachweis |
| Zwei Filter setzen und Ergebnis im Mainboard prüfen | 40,70 ms | Playwright-Wandzeit mit drei Stichtagen; kein statistischer Filter-Nachweis |
| CSV-Import mit 30.155.037 Byte und 815.000 Zeilen | 5.798,40 ms | Cloud-Worker inkl. Datei lesen, prüfen, Testkennzahlen berechnen und Ergebnisübergabe; ohne persistente Speicherung |
| Warmes Board als getrennte Zielmessung | Nicht ausgeführt | Keine ausreichend isolierte Messreihe vorhanden |

Die Einzelwerte sind keine Perzentile und keine Freigabe gegen die Pilotziele aus ACCEPTANCE. Die Rohwerte befinden sich in `CLOUD-MESSUNGEN.json` im ZIP bzw. `P2_CLOUD_MESSUNGEN.json` im Repository.

## Firmenabnahme P2

Windows-Edge und Chrome, echter Dateistart lokal und auf dem freigegebenen Netzlaufwerk, nativer Ordnerdialog, tatsächliche SMB-Unterbrechung/Wiederanlauf, zehn unabhängige Leser und produktive ACLs wurden für P2 nicht ausgeführt. Die betriebliche Prüfung beginnt mit START_HIER.html. Die dokumentierte, zusammenfassende Anwenderabnahme des P1-Labs gilt für P1 und dient als Entwicklungsfreigabe. Speicherwahl der Admin-Historie, Produktionsrechte und fachliche Freigaben bleiben offen.
