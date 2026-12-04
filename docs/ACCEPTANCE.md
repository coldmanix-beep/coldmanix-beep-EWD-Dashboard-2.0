# Abnahme und Phasen
P0 Projektgrundlage; P1 Technical Lab + Speicherbenchmark; P2 Admin/Viewer/CI/Logging; P3 Import/Persistenz und vier KA-Adapter; P4 Widgets/Boards/Release; P5 Offline-Abnahme und REDTEAM.
P1: echter Firmenrechner, Edge/Chrome file:// auf Netzlaufwerk; Ordnerberechtigung, Wiederöffnung, eigene Testdateien löschen, Cache, Worker/WASM, parallele Sitzungen, unterbrochene Veröffentlichung. Pass/Fail/Nicht ausgeführt mit Umgebung dokumentieren. Cloud-Tests ersetzen keinen Firmentest. Manuelle Pakete als Fallback.
Pilot: mindestens drei synthetische Wochenstände je Typ, bekannte Referenzwerte, identischer Hash, Stichtagskorrektur, verspäteter Import, fehlende Woche, Joins ohne Fanout, gewichteter Forecast, fehlerhaftes Schema, Neustart/Restore, synthetische Originale entfernbar. Kein ungültiges Release ersetzt gültiges. Unveränderliche Versionen, Rollback, getrennte Admin/Viewer, zehn Leser, sichtbarer Importfortschritt, persistente Phasenlogs, nur freigegebene Aggregationen im Viewer. Keine externen Runtime-Requests.
Vorläufige Performanceziele: warmes Board <=1s, Standardfilter <=300ms, Kaltstart <=5s, 30MB-Import <=30s. Median/p95, Browser, Cache, Datenmenge und Umgebung dokumentieren. Release-ZIP, Prüfsummen, Testbericht, manuelle QA-Anleitung. Produktive ACLs und fachliche Abnahme getrennt.

## Technische Kriterien für P1

Der Prüflauf trennt Browser-Protokoll und Host, Cache-Status, Berechtigungsmodus und Messmedium. Integritätsmarker und Nutzlast müssen übereinstimmen, bevor ein Leser eine Version akzeptiert. Unterbrochene, fehlerhafte und uneindeutige Veröffentlichungen müssen im Protokoll erkennbar sein. Eigene Testdateien im gewählten Ordner anhand Laufkennung und Integrität prüfen, bevor sie entfernt werden. Bei einem Konflikt zwischen Ordnerzugriff und Unternehmensrichtlinien das manuelle Paket ausführen und die Speicherentscheidung offen lassen. Details in P0_REDTEAM.md, P1_ARCHITEKTUR.md und P1_FIRMENRECHNER.md.

## Anwenderprüfung ab P1.1

`START_HIER.html` muss aus dem entpackten Testpaket ohne Internet lesbar sein. Sie beschreibt die neun Schritte, erwartete Ergebnisse und die Rückgabe des lesbaren Berichts und des technischen Protokolls. Die Oberfläche zeigt den nächsten Schritt und den Messfortschritt. Manuelle Rückmeldungen, automatisierte Testläufe und ausstehende Matrixzellen werden getrennt geführt.

## P4 · Entwicklungsstand und getrennte Abnahmen

Testbar sind der KA_003-Referenzstand, das KA-Fachboard und die vorbereiteten Szenarien. Automatisierte Nachweise, Teilfunktionen und fachliche Voraussetzungen stehen im [Prüfbericht](P4_PRUEFBERICHT.md) und in der [Widget-Abdeckung](P4_WIDGET_ABDECKUNG.md). Die Prüfung auf dem Firmenrechner bleibt offen. Verwenden Sie für die Prüfung das neue Paket und die mitgelieferten synthetischen Dateien. Der Test der Quellenunabhängigkeit setzt eine verifizierte Sicherung und Wiederherstellung voraus. Er betrifft ausschließlich entbehrliche synthetische Kopien. P5 ist ausdrücklich gesperrt.

## 0.4.1 · Wochenlauf und geschützter Pilot

Synthetische Prüfung aus START_HIER.html. Nach Erstimport erzeugt die vollständige Folgewoche mit einem Start die nächste Freigabe. Die unveränderte Wiederholung hält dieselbe Version. Der Bericht weist Pflichtdateien, Quelltage, Warnungen und bei Fehlern den nächsten Schritt aus. Im geschützten Pilot wird die Anwendung separat gegen intern bestätigte Originalauswertungen geprüft. Die Ergebnisse dieser Prüfung bleiben im Firmenbereich.

## 0.4.6 · Einzelquellen und gemischte Lieferungen

Die technische Abnahme startet in einem leeren Stammordner je Exporttyp mit genau einer gültigen synthetischen CSV. Ein Importlauf veröffentlicht den geprüften Stand. Andere Quellen bleiben als fehlend erkennbar. Weitere Prüfungen decken gemischte Quelltage, historische Nachträge, fehlerhafte Dateien neben gültigen Dateien, Zeichenkodierung, die Quellenstichtage und sichere Wiederherstellung ab. P5 bleibt gesperrt.
