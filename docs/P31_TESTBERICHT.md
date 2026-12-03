# Prüfbericht · EWD Dashboard 0.3.1

Prüfdatum 03.12.2026 · Debian 13, Node.js 24.22.3, Chromium 156.0.8078.79 mit aktiver Sandbox. Ausschließlich erzeugte Testdaten.

| Prüfung | Beobachtung |
|---|---|
| TypeScript und Offline-Build | Bestanden. Eingebettete Worker-Ressourcen, getrennte Programme, Anleitung und Update. |
| Neue Kerntests | 5 bestanden. Deutsches Format, Kalenderwochen/Jahreswechsel, 29.02., MEZ/MESZ, Geld, 12 Basisdateien, Mischordner, Konflikte ohne Altstand, Worker-Abbruch, Abbruch in der Schreibphase und systemische Störung. |
| Neue Browser-Integration | 4 bestanden. Ein Ordnerdialog für 12 Basisdateien, Wiederholung, isolierter Fehler, bestätigte Einzelkorrektur, 13 aktive und 14 historische Stände, Zeitfilter und Forecast-Sollwerte. Durchgängiger Versionswechsel, Unterbrechung, Rückfall, private Sicherung und Restore, deutsche Eingaben unter en-US und de-DE. Separat 2/10/30-MB-Batch mit realem Worker-Abbruch und Wiederanlauf, 0.3.0-Altbestand bytegleich und Mehrfachdatei-/Paketweg ohne Ordnerfreigabe. |
| Anzeige | 14 echte Aufnahmen (sieben Ansichten bei 1366 × 768 und 1920 × 1080) im Ordner P31_SCREENSHOTS. Kein horizontaler Seitenüberlauf in diesen Browseraufnahmen. Tastatur für Navigation und Kalender geprüft; Viewer bei 125 % CSS-Zoom ohne horizontalen Seitenüberlauf. Stichprobe der Text- und Statusfarben zwischen 6,79:1 und 13,11:1. Keine vollständige Barrierefreiheitszertifizierung. |
| P1-/P2-/P3-Regression | P1 6 Kern- und 1 Browsertest, P2 9 Kern- und 3 Browsertests, P3 8 Kern- und 3 Browsertests bestanden. Die gelieferten früheren ZIPs blieben unverändert. |
| Cloud-`file://` | START_HIER und Admin wurden vor Ausführung per `ERR_BLOCKED_BY_ADMINISTRATOR` gesperrt. Browserrichtlinie blieb aktiv. |
| ZIP und Update | Acht Betriebsordner, 22 CSV-Fixtures, vollständige Aufnahmen, innere und äußere Prüfsummen sowie reproduzierbare ZIP-Dateien geprüft. Das Update enthält ausschließlich Programmdateien, Anleitung und Prüfsummen. Eine simulierte Ersetzung erhielt synthetische Laufzeitdateien bytegleich. |

Chromium lief für die Integration an einer lokalen Testadresse mit OPFS als Testadapter für die Ordnerwahl. Externe HTTP(S)-Anfragen wurden nicht beobachtet. Native Dialoge, SMB und Windows werden dadurch nicht abgenommen.

## Gemessener Sammellauf

Ein Browserlauf mit drei synthetischen KA_001-Dateien. Die Zeit enthält Prüfung, Persistenz und Rücklesen im browserinternen Dateisystem. Wenige Läufe erlauben keine Aussage über p95 oder die Netzlaufwerksgeschwindigkeit.

| Dateigröße | Gelesene und übernommene Zeilen | Dateidauer | Geschrieben und verifiziert rückgelesen (je Richtung) |
|---:|---:|---:|---:|
| 30.000.454 B | 95.847 | 4.113,3 ms | 839.865 B |
| 10.000.380 B | 31.949 | 1.267,0 ms | 280.697 B |
| 2.000.413 B | 6.390 | 266,3 ms | 56.810 B |
| 42.001.247 B gesamt | 134.186 | 5.713,2 ms als Batch | 1.177.372 B gesamt |

Gesamt gelesen wurden 43.178.619 B inklusive Originalen. Messgrenzen stehen in der Entwicklungsdokumentation. Rohwerte befinden sich in `MESSUNGEN.json` im ZIP bzw. `P31_MESSUNGEN.json` im Repository.

## Manuell gemeldet und offen

Die 10/10 bestandenen lokalen Chrome-Prüfungen stammen aus der Anwender-Rückmeldung zu **0.3.0**. Einzelprotokolle, die restliche Browser-/Netzlaufwerksmatrix und das betriebliche Update lagen dafür noch nicht vor. [Freigabestand in PR #10](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/pull/10)

Für 0.3.1 stehen echte `file://`-Prüfung unter Windows, nativer Ordnerdialog, Netzlaufwerk und Update in der Firmenumgebung aus. Reale SMB-Unterbrechung, zehn unabhängige Leser und produktive ACLs bleiben gesonderte Gates. P4 wartet auf die dokumentierte Zwischenabnahme.
