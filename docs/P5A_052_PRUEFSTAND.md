# Prüfstand zu Issue #38

Die Live-Spitze von PR #37 und `p5a/lieferantenwechsel-051` war `370fc33cecbe28e1b763f72785ace1c1c0b7b485`. `main` stand auf `fe4650437a1ce8ba7dff98ff57a43aa62373a9e4`. Issue #38 enthielt die Entwicklungsfreigabe. Unter den offenen PRs, veröffentlichten Branches und Kommentaren zu #38 fand sich keine konkurrierende 0.5.2-Arbeit. Der Folgebranch basiert auf der Spitze von PR #37.

## G01 · Reproduktion an 0.5.1

`node application-core/scripts/reproduce-052-baseline.cjs <gebauter-0.5.1-Checkout>/application-core` führt die gezielten Reproduktionen mit der angegebenen Baseline aus. Der Checkout benötigt `npm ci` und `npm run build:ka`.

- Synthetischer LW_003-BASE mit 1.000.001 logischen Zeilen und 43.889.199 Byte. Der Originalparser brach beim letzten Abschnitt ab. 20 Abschnitte mit 955.785 Zeilen wurden vorläufig gespeichert. Der aktive Ledger blieb leer. Spitzen-RSS des Node-Versuchs mit im Speicher erzeugter Datei und Speicheradapter betrug 1.482.473.472 Byte. Der Wert umfasst Fixture und Testadapter.
- Der tatsächliche Ordnerleser verweigerte synthetische Dateimetadaten mit 67.108.865 Byte (Ergebnisrolle) und 201.326.593 Byte (privater Arbeitsbestand) jeweils mit „Die gewählte Datei ist zu groß.“ Der Test musste kein Byte des Inhalts lesen. Der konkrete Auslöser des lokalen Fehlers ohne LW_003 und der genaue Ort des lokalen Browser-OOM sind unbekannt.
- Der Ausgangscode hält neben dem 2-MiB-CSV-Leseblock einen globalen Identitätsindex. Spätere LW-Phasen halten Objekt-, Kindes- und Zustandsregister sowie die gesamte veröffentlichbare Repräsentation. Entwurfsversiegelung, Veröffentlichung und Rückleseprüfung serialisieren bzw. laden das gesamte Ergebnis. Diese Codebefunde sind noch kein gemessenes vollständiges Browser-Speicherprofil.

## Erster Folgeschritt · Diagnose und Wiederanlauf

Der gemeinsame Ordnerleser benennt bei einer Größenverletzung die Datei, Dateirolle, Istgröße und Grenze. Der Wochenlauf übernimmt den Größenbefund aus der Versionsprüfung. Die Grenzen bleiben wirksam. Im Import Center startet „Aus gespeicherten Daten neu berechnen und veröffentlichen“ denselben Wochenlauf mit leerem Eingang. Der Lauf prüft weiterhin Ordnerrollen, unveränderte Konfiguration, Datenstand und Marker. Dateibezogene Bestätigungen verwenden den geprüften Originalhash einer aktiven Revision. Gespeicherte Eingänge bei fehlender Markerbestätigung erscheinen als „Gespeichert · Freigabe offen“.

- Typprüfung, beide Builds und 208 Kernfälle bestanden unter Node 24.22.3. Der erweiterte Markertest öffnet das private Ledger erneut, veröffentlicht mit leerem Eingang und überprüft die idempotente Wiederholung.
- Zwei kleine Chromium-Regressionen mit OPFS und Schleifenhost bestanden unter Chromium 156.0.8078.79. Der Chromium-Prozess benötigte den Befehlsmodus außerhalb der verschachtelten Befehls-Sandbox. Seine eigene Browser-Sandbox blieb aktiv. Die kleinen Regressionen ersetzen keine der vorgeschriebenen Großprüfungen.

## Offener Lieferstand

G01 ist mit klar ausgewiesener, unbekannter lokaler Fehlerdatei reproduziert. G02–G11 sind offen. Die Größenbegrenzung und die monolithischen Verarbeitungsphasen bleiben offene Implementierungsarbeit. Version 0.5.2 ist kein veröffentlichter Prüf- oder Lieferstand. Die vorliegende Dokumentation gehört ausschließlich zum Entwicklungszwischenstand.
