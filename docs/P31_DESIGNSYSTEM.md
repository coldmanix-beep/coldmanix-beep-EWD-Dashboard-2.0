# EWD Designsystem · P3.1

## Oberfläche und Orientierung

Die Administration hat eine einklappbare Seitenleiste mit Symbolen und lesbaren Modulnamen. Die Kopfzeile zeigt den Pfad im Arbeitsbereich, den Ordnerstatus und die Paketversion. Das Cockpit ordnet die nächsten Schritte und den Datenstand vor den Detailmodulen ein. Die Importansicht führt von der Quellwahl über den laufenden Fortschritt zu Messungen, Ergebnissen und gegebenenfalls Konflikten. Der Anwenderbereich besitzt eine eigene dunkle Kopfzeile und eine horizontale Board-Navigation. Das Board beginnt mit dem geöffneten Datenstand, Zeitraum und vier technischen Kontrollmengen. Einzelwerte erscheinen bei Bedarf.

| Bereich | Festlegung |
|---|---|
| Farbe | Naturstrom-Grün `#548826` als Akzent, Dunkelgrün `#396f2a` für lesbare Markierungen, helles Grün `#f0f5df` für Flächen. Blau, Orange, Rot und neutrales Grau ergänzen Daten und Zustände. Text auf Zustandsflächen verwendet dunklere Kontrastfarben. Zustände tragen immer einen Text. |
| Typografie | Segoe UI, Liberation Sans oder Systemschrift je Gerät. Fokus auf lesbaren Zahlen und knappen Feldbezeichnungen. Tabellarische Ziffern für Vergleiche. |
| Layout | Abstände in Halbschritten von 8 px. 12 Spalten für breite Arbeitsflächen und Boards. Karten werden auf schmaleren Flächen gestapelt. Navigation und Tabellen erhalten bei Bedarf eigene Scrollbereiche. |
| Interaktion | Primäraktion je Ansicht, sichtbarer Tastaturfokus, Kalender als beschrifteter Dialog, native Schaltflächen und Meldungen. Dateidetails und Zahlenwerte sind ohne Zeiger bedienbar. |
| Daten | Farbige Zeitreihen verwenden zusätzlich Strichmuster. Lücken bleiben Lücken. Datum und Einzelwerte sind per Tastatur wählbar. Tabellen bieten dieselben Werte und denselben Zeitraum wie die Grafiken. Status, Testdaten und Datenstand bleiben sichtbar. |

Datum, Uhrzeit, ISO-Kalenderwochen, Monate, Währung und Zahlen kommen aus `src/locale.ts`. Die deutschen Datumseingaben erzeugen für Filter intern ISO-Werte. Der Kalender verwendet deutsche Namen unabhängig von der Browser-Locale. UTC-Ereignisse werden als Europe/Berlin mit MEZ oder MESZ ausgegeben. Quellzeitpunkte ohne Zeitzone behalten diese Eigenschaft. Dateinamen und maschinenlesbare Verträge bleiben unverändert.

## Bewertung frei verfügbarer Visualisierungsbibliotheken

| Kandidat | Lizenz | Beurteilung für 0.3.1 |
|---|---|---|
| Apache ECharts | Apache-2.0 | Vielfältige BI-Komponenten, Interaktionen und optionale modulare Bundles. Für die heute vorhandenen wenigen Reihen zusätzlicher Laufzeit- und Prüfumfang. Kandidat für P4, falls dort die erweiterten Charttypen benötigt werden. |
| Chart.js | MIT | Lokal bündelbare Canvas-Zeitreihen, modulare Komponenten. Eine datumsbasierte Skala kann einen separaten Adapter benötigen. Tabellarischer Zugangsweg bleibt erforderlich. |
| Observable Plot | ISC | Gut geeignet für deklarative Datenansichten und Facetten, kann lokal gebündelt werden. Ein größerer Satz von Abhängigkeiten wäre für die aktuellen drei Widgets neu zu pflegen. |
| Browser-Canvas und DOM | Projektcode | Gewählt für 0.3.1. Zeitreihe, Werteauswahl, Tabellen und Vergleich haben denselben gefilterten Datenbestand. Kein zusätzlicher Download, Bundle oder Lizenztext Dritter. |

Die Bibliotheken wurden anhand npm-Metadaten und ihres Renderer-/Einbindungsmodells bewertet. Es wurde kein Dateistart- oder Performance-Nachweis für eine dieser Bibliotheken behauptet. Der ausgewählte Browser-Renderer wurde im entpackten Paket am lokalen Testursprung geprüft. P4 kann bei erweitertem Bedarf neu entscheiden.

## Erweiterungspunkt für P4

Die stabile Registry für Mainboard, Kundenabrechnung und die sechs Fachboards bleibt in Code. Für die vorgesehenen KA-Ansichten sind Widgetdefinition, Quelle, Zeitrolle, unterstützt gefilterte Dimensionen, Datenstand und zugängliche Wertedarstellung getrennt zu führen. Verträge und fachliche Abnahmen aus Issue #5 kommen nach der Zwischenabnahme. P3.1 ergänzt Bedienung und Darstellung der bestehenden technischen Kontrollwerte.

## Aufnahmen der laufenden Anwendung

Die Bilder zeigen synthetische Daten im Chromium-Integrationstest. Es sind unveränderte Browseraufnahmen.

| Ansicht | 1366 × 768 | 1920 × 1080 |
|---|---|---|
| Cockpit | [Öffnen](P31_SCREENSHOTS/01-Cockpit-1366x768.png) | [Öffnen](P31_SCREENSHOTS/01-Cockpit-1920x1080.png) |
| Import läuft | [Öffnen](P31_SCREENSHOTS/02-Import-Laeuft-1366x768.png) | [Öffnen](P31_SCREENSHOTS/02-Import-Laeuft-1920x1080.png) |
| Importergebnis | [Öffnen](P31_SCREENSHOTS/03-Import-Ergebnis-1366x768.png) | [Öffnen](P31_SCREENSHOTS/03-Import-Ergebnis-1920x1080.png) |
| Fehler und Konflikt | [Öffnen](P31_SCREENSHOTS/04-Import-Fehler-1366x768.png) | [Öffnen](P31_SCREENSHOTS/04-Import-Fehler-1920x1080.png) |
| Data Manager | [Öffnen](P31_SCREENSHOTS/05-Data-Manager-1366x768.png) | [Öffnen](P31_SCREENSHOTS/05-Data-Manager-1920x1080.png) |
| Performance Center | [Öffnen](P31_SCREENSHOTS/06-Performance-1366x768.png) | [Öffnen](P31_SCREENSHOTS/06-Performance-1920x1080.png) |
| KA-Anwenderbereich | [Öffnen](P31_SCREENSHOTS/07-KA-Viewer-1366x768.png) | [Öffnen](P31_SCREENSHOTS/07-KA-Viewer-1920x1080.png) |
