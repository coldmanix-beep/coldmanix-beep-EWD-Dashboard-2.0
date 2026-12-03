# Prüfbericht · EWD Dashboard 0.3.0

03.12.2026 · Debian 13, Node.js 24.22.3 und Chromium 156.0.8078.79. Ausschließlich erzeugte Testdaten.

| Prüfung | Ergebnis | Umfang |
|---|---|---|
| TypeScript und Build | Bestanden | Separate Offline-Einstiege, eingebetteter Worker, Start- und Updateanleitung. |
| P3-Kerntests | 8 bestanden | Vier Kopfzeilen, BOM/Quoting, lange IDs, exakte Dezimalkomma-Arithmetik, Null, Zeilenfehler, Dubletten, Korrektur, verspätete Woche, Join und Forecast, Register, Sicherung/Restore und Freigabe. Der Löschtest betraf ausschließlich eine eigens erzeugte temporäre CSV-Kopie nach Wiederöffnung und Restore. |
| P3-Browsertests mit entpacktem ZIP am lokalen Testursprung | 3 bestanden | Importabbruch, Import aller vier Basisformate, Fehler/Dublette, verspäteter Stand und Korrektur, Versionsvergleich, Prognosefilter, Layout, Unterbrechung und Rückfall, Logs und Berichte, Wiederöffnung und Restore. Zusätzlich P2-Stand im ursprünglichen 0.2.0 angelegt, mit 0.3.0 geöffnet und P2-Journal bytegleich wieder gelesen; manueller Paketweg bei blockiertem Ordnerzugriff und Ablehnung einer veränderten Freigabe. |
| P1-Regression | 6 Kern- und 1 Browser-Test bestanden | Ursprünglicher Code und ZIP unverändert. |
| P2-Regression | 9 Kern- und 3 Browser-Tests bestanden | Ursprünglicher Ablauf unter 0.2.0 mit manueller Sicherung, versionsgeprüfter Freigabe, Rückfall, Filter, Layout, Logging und Worker-Abbruch. |
| Echter Dateistart in Cloud-Chromium | Blockiert | START_HIER und der P2-Einstieg wurden vor Ausführung per Richtlinie mit `ERR_BLOCKED_BY_ADMINISTRATOR` gesperrt. Kein Umgehen der Browserrichtlinie. |
| ZIP und Update | Bestanden | Alle acht Ordner und 16 Fixtures im Installations-ZIP nachgewiesen. Die vier Kopfzeilen wurden exakt mit der aktuellen Beschreibung in Issue #4 abgeglichen. Innere/äußere SHA-256, bytegleicher Paket-Wiederholungsbuild und strikte Positivliste für Update-Dateien geprüft. Beim simulierten Austausch blieben synthetische Laufzeitdateien bytegleich. |

Die Browser-Integration verwendete die aktive Chromium-Sandbox und browserinternes Dateisystem (OPFS) als Ordner-Testadapter. Externe Requests wurden in den P3-Tests nicht beobachtet. Native Windows-Dialoge und SMB sind davon getrennt.

## Importdauer und tatsächliche Dateimengen

Messungen auf lokalem Linux-Dateisystem mit Einlesen, CSV-Prüfung, Erstellung der Partition, Persistenz und Rücklesen. Pro Größe ein Lauf. AD- oder SMB-Leistung, Windows-Board-Ziele und Perzentile wurden nicht bestätigt.

| CSV-Bytes | Zeilen | Gesamtdauer | Geschrieben | Verifiziert gelesen |
|---:|---:|---:|---:|---:|
| 2.000.448 | 6.515 | 389 ms | 47.814 Byte | 47.814 Byte |
| 10.000.561 | 32.574 | 1.295 ms | 234.389 Byte | 234.389 Byte |
| 30.000.383 | 97.720 | 5.505 ms | 700.841 Byte | 700.841 Byte |

Der 12-Wochen-Vergleich, Wiederöffnung und Wiederherstellung stehen in ADR-002. Einzelwerte und Wachstum je Woche stehen in MESSUNGEN.json bzw. P3_MESSUNGEN.json im Repository.

## Manuell gemeldet und offen

Für P2 0.2.0 meldete der Produktverantwortliche **Edge lokal 12/12**, ohne Rohprotokoll. Edge Netzlaufwerk, Chrome lokal und Chrome Netzlaufwerk blieben offen. Das autorisiert die begrenzte Entwicklung mit P3-Testdaten und ist keine P3-Anwenderabnahme. [Rückmeldung in PR #9](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/pull/9#issuecomment-7383269546)

P3-Anwenderprüfung per `file://`, native Ordnerauswahl, tatsächlicher Netzlaufwerkverkehr, SMB-Unterbrechung/Wiederanlauf, zehn unabhängige Leser, produktive ACLs und belastbare Performance bleiben offen. Ungeklärte KA_005-Randfälle und die produktive Speicherfreigabe bleiben ebenfalls offen. P4 wurde nicht begonnen.
