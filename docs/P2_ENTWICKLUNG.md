# P2 Application Core 0.2.0 · Entwicklung und Schnittstellen

## Build und Tests

Entwicklung im Ordner `application-core` mit Node.js 24, npm und Python 3 für das ZIP. Chromium wird ausschließlich für die Tests benötigt.

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build
npm test
npm run test:browser
npm run package
```

Der Browsertest verwendet standardmäßig `file://`. `EWD_CHROMIUM` kann auf ein vorhandenes Edge/Chrome/Chromium-Programm zeigen. `EWD_P2_MODE=loopback npm run test:browser` ist der getrennte Entwicklungstest. Er nutzt eine lokale Adresse, blockiert externe HTTP-Anfragen und ersetzt den echten Ordnerdialog ausschließlich im Test durch das browserinterne Dateisystem. `EWD_P2_MEASUREMENTS` und `EWD_P2_BULK` können auf zwei JSON-Ausgabedateien für den gemessenen Ablauf und den reproduzierbaren großen CSV-Test zeigen. `EWD_P2_DIST` erlaubt denselben Runner gegen das entpackte Paket. P1 bleibt unter `technical-lab` separat ausführbar und unverändert.

## Arbeitspakete

| Paket | Implementierung und Modulgrenze |
|---|---|
| P2.1 | Zwei getrennte Browser-Bundles; gemeinsame CI-Tokens; native Navigation, Tastaturfokus, Meldungen, leere Boards und Startanleitung. |
| P2.2 | Admin-Cockpit, sichtbarer Worker-Fortschritt und Abbruch, private Revisionen, Speicherumfang, Performancevergleich, Protokollfilter und Exporte, Release Center, gemeinsam verwendete Widgetdefinitionen und persistentes Layout. |
| P2.3 | Synthetischer Semikolon-CSV-Adapter und Testkennzahlen. Eingabe und private Datensätze bleiben ausschließlich im Admin. |
| P2.4 | Private Sicherung, Ordneradapter, Ergebnispartitionen, Marker zuletzt, expliziter Versionswechsel, dokumentierter Rückfall. |
| P2.5 | Bestandskachel, Zeitreihe, Bestandsbalken, Zugänge/Abgänge und Tabelle; gemeinsame Zeit-, Gesellschafts- und Spartenfilter; Anwenderanleitung, Prüfprotokolle und versioniertes ZIP. |

## Verträge

| Vertrag | Daten und Verhalten |
|---|---|
| `ImportDefinition` (`importer.ts`) | UTF-8 (optional BOM), Semikolon, CSV-Anführungszeichen. Exakt `STICHTAG;AUFTRAG;GESELLSCHAFT;SPARTE`. Kalenderdatum, synthetischer `SYN-`-Schlüssel, `TEST-NORD`/ `TEST-SÜD` und `STROM`/ `GAS`. SHA-256 der Originalbytes. Gleicher Hash oder bereits vorhandener Stichtag verändert den Bestand nicht. Ein Stichtag hat höchstens einen Eintrag je Schlüssel. Grenzen 64 MiB je Datei, 1 Mio. Zeilen und 1.000 Stichtage insgesamt. |
| `DataStore` (`workspace.ts`) | `load/save` für `ewd-private-workspace-1` mit Prüfsumme, fortlaufender Nummer, synthetischen Imports, separat gespeichertem Entwurf und Ereignissen. Der Ordneradapter schreibt nur neue Dateien und liest sie zur Bestätigung zurück. Nicht bestätigte Schreiboperationen erfordern Wiederöffnung vor dem nächsten Versuch. Ein beschädigter neuerer Stand kann beim Lesen übersprungen werden; Konflikte werden gemeldet. Die Dauer der bestätigten Speicherung ist sofort im laufenden Protokoll sichtbar und wird im nächsten Journalstand mitgeführt. |
| `KPIProvider` und Filter (`kpi.ts`) | Bestand = Anzahl gültiger Testaufträge am Stichtag pro Testgesellschaft und Sparte. Zu-/Abgänge = Differenzen der Schlüsselmenge zum vorherigen **erfassten** Stichtag pro Gruppe. Bei einem Dimensionswechsel kann ein Zugang in der neuen und Abgang in der alten Gruppe entstehen. Bewegungen beim ersten Stichtag oder bei fehlender Vergleichsgruppe sind unbekannt. Fehlt im gewählten Ausschnitt eine erwartete Gruppe, bleibt der Wert unbekannt. Vor dem Rendern entsteht genau eine gefilterte Zeitreihe für alle Widgets; Zeitfilter ändern den Vergleichsstichtag nicht rückwirkend. |
| `WidgetDefinition` und `BoardDefinition` (`boards.ts`) | Mainboard und Kundenabrechnung referenzieren dieselben fünf Widgetdefinitionen. Sechs weitere Fachboards haben einen leeren vorbereiteten Zustand. Das Layout `compact` oder `wide` wird im Admin gespeichert und bei Entwurfserstellung als Wert übernommen. Kein frei editierbares Widget-Studio. |
| `ReleaseManifest` (`contracts.ts`, `release.ts`, `publish.ts`) | `ewd-release-1` mit App-Version, ID, Sequenz, Erstellzeit, Layout, optionalem Rückfallziel und Liste datierter Prüfsummen. Veröffentlichung schreibt `release-<ID>-<Datum>.json` vor `commit-<Sequenz>-<ID>.json`. Ein vorhandenes Sequenzfeld in einem beschädigten Marker bleibt belegt. Viewer validieren Schema, IDs, alle Prüfsummen und erlaubte Felder. Ein manueller `ewd-viewer-package-1` enthält dieselben Artefakte eingepackt. |
| `Observability` (`observability.ts`) | Vorgangs-ID, Zeit, Schweregrad, Phase und verständlicher Text. Technischer Export ergänzt Details und echte Laufzeiten mit Bytes und Zeilen. Der Median/p95-Vergleich gruppiert nach Phase, Zeilen und Bytes und beginnt bei 20 Stichproben. Metriken können je Phase eine unterschiedliche Messgrenze haben. Es werden weder Auftragswerte noch Pfade in das Protokoll geschrieben. |

## Betrieb und Grenzen

Die Skripte und Stile sind eingebettet. CSP unterbindet Netzwerkverbindungen. Der Admin-Worker wird aus der ausgelieferten Quelle als Blob gestartet, ohne externen Download. JavaScript und CSS des P2 sind projektspezifisch. Der Viewer bekommt keinen CSV-Parser für Rohdaten, keinen privaten Journaladapter und keinen Admin-Worker. Für eine getrennte Verteilung an Testanwender reichen `Dashboard.html`, optional die Anleitung und der freigegebene Ergebnispfad bzw. ein Ergebnispaket. Das Entwickler-ZIP enthält beide Rollen für die gemeinsame Abnahme.

Offene Architekturentscheidungen stehen in ADR-001. Rohdatenbehandlung, fachliche KPIs, Korrekturen und die vier vollständigen Adapter gehören zu P3/P4. Der P2-Adapter verarbeitet ausschließlich den beschriebenen synthetischen Vertrag.
