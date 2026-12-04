# Prüfbericht · EWD Dashboard 0.4.1

Alle Prüfungen verwenden synthetische Daten. Der Firmenrechner mit geschütztem lokalem Echtdatenbestand dient der gesonderten betrieblichen und fachlichen Abnahme. P5 bleibt gesperrt.

## Durchgeführt

| Prüfung | Umfang |
| --- | --- |
| TypeScript und ZIP-Prüfung | Kompilierung, SHA-256, interne Dateiprüfsummen und Wiederholungsbuild |
| 43 Kerntests | 6 P1, 9 P2, 8 P3, 6 P3.1, 8 P4 und 6 Wochenlauf/KPI |
| P1, P2 und P3 · Browser | 7 bestandene Fälle aus den vorhandenen Browserregressionen |
| P3.1 bis P4 · Browser | 6 bestandene Fälle. Sammelimport, Abbruch, Messwerte, Altbestand, manueller Paketweg, Quellenunabhängigkeit, Layout, Filterexport und Rückfall gegen das entpackte Installationspaket |
| 0.4.1 · Browser | 2 bestandene Fälle. 48 historische Dateien und 4 Folgewoche-Exporte. Je ein Start bis zum bestätigten Marker. Gleiche Lieferung hält Version 2. Unvollständige Lieferung lässt Version 1 bestehen. Geschütztes Pilotprofil und lokaler Referenzabgleich mit synthetischen Testkopien. |
| Separates Update 0.4.0 → 0.4.1 | Frühere Freigabe lesbar. Hashgleichheit des bestehenden Registers, der Partitionen, Einstellungen und Messbelege. |
| Ansichten | 12 Aufnahmen in 1.366 × 768 und 1.920 × 1.080. Primärquellen, Gruppen, Quartalsaggregation, Detailwerte, Tastaturauswahl und Zoom geprüft. |
| Wiederherstellung | Segmentierte Sicherung und Wiederöffnung ohne ursprüngliche CSV-Pfade. Laufberichte und Freigaben sind Bestandteil der Sicherung. |

Die Wochenlauftests enthalten beschädigte CSVs, ungültige Kalenderwochen, fehlende Lieferungen und Zeilengrenzen, unbestätigte Korrekturen, veränderte Dateien, Abbruchphasen, Schreibfehler am Marker, manipulierte Marker und zwischenzeitlich geänderte Konfiguration. Tests für die Zuordnungen prüfen eindeutige Schlüssel, 1:n ohne Vervielfachung, Vertragskonflikte, fehlende Schlüssel und Gebucht-Beobachtungen ohne Zukunftsinformation. Die vorhandenen Fachreferenzen zu gewichtetem KA_005 und Plan 100 / Ist 60 bleiben Regressionen.

## Messungen

Die erfassten Einzelmessungen und Bytezahlen stehen in [P41_MESSUNGEN.json](P41_MESSUNGEN.json). Die aktive Browseranwendung lief über Loopback und OPFS in Linux-Chromium. Das Ausführen der Prüfschritte erzeugte keine externen Anfragen. Der Browser lief während der Fachboardprüfung zeitweise im Offline-Modus.

Der heterogene Dateisystemlauf unter Node.js umfasste 36 Wochen, 144 gespeicherte Stände, 118.980 Zeilen und 23.000.414 Bytes CSV. Erzeugung, Parser und Speicherung dauerten zusammen 3.977 ms. Registeröffnung dauerte 49 ms, der erste vollständige Analyselauf 2.621 ms und die Wiederholung 3.612 ms. Die Vollsicherung mit 288 Segmenten dauerte 1.498 ms und der Restore 1.407 ms. Das freigegebene Aggregat hatte 177.307 Bytes. Der bestehende 69-MiB-BASE-Fall wurde ebenfalls erneut mit Parser, Speicherung und Wiederherstellung geprüft.

Die gemessene Browser-Zeit des 30-MB-Sammelimports und die Dauer des Wochenlaufs mit vier kleineren Dateien stehen getrennt im Messprotokoll. Die Zahlen sind Stichproben ohne belastbare Perzentile. Die vollständige serverlose Analyse und die Anzeige bereits veröffentlichter Ergebnisse sind getrennte Arbeitsschritte. Produktionslast, echte Windows-Ordnerrechte und SMB können aus diesen Zeiten nicht abgeleitet werden.

## Offen

Der direkte Cloud-Dateistart meldete `ERR_BLOCKED_BY_ADMINISTRATOR`. Windows-Dateistart, reale SMB-Unterbrechung, Mehrleserbetrieb, produktive Zugriffskontrolle, Echtdaten-Fachvergleich und Anwenderabnahme bleiben offen. Die [Abdeckungsmatrix](P41_WIDGET_ABDECKUNG.md) führt alle 65 Widgets einzeln. Bedingte Restlaufzeit, kalibrierte Intervalle und eine punktgenaue Historie des tatsächlich damals verfügbaren Datenbestands sind weiterhin offene Punkte.

[Entwicklung und Verträge](P41_ENTWICKLUNG.md) · [Screenshots](P41_SCREENSHOTS)
