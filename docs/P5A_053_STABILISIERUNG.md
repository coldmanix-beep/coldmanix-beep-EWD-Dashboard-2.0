# 0.5.3 · Stabilisierung nach lokaler Abnahme

Auftrag [PR #41, Kommentar 7705823615](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/pull/41#issuecomment-7705823615). Vergleichsprogramm `d180bef0cb9af58e65006c0255902883c08d2403`, bisheriger Liefercommit `d79c10e8d65d7698afbada6f9124501188931f81`. Für die Cloud-Prüfung werden ausschließlich synthetische Eingänge verwendet. Der zweite lokale Lauf gehört zur betrieblichen Abnahme.

## Vertragsmuster und Verbraucher

| Quelle | Exakte Vereinigungsmenge | Additiv oder anderer fachlicher Nachweis |
| --- | --- | --- |
| KA_001 | Unterschiedliche Verträge über mehrere Rechnungen, Perioden oder Filterzellen. Der aktuelle Registerstand und die zum historischen Stichtag gültigen Werte bilden unabhängige Mengen. Gruppen benötigen jeweils ihre eigene Vereinigungsmenge. | Rechnungszahl, Geldsummen und Latenzverteilungen werden aus den gültigen Rechnungen ermittelt. Die historisierte Rechnungsidentität dient Korrekturen und dem Training. |
| KA_003 | Unterschiedliche Verträge bei gefilterten und gruppierten offenen Aufträgen. Mehrere Aufträge desselben Vertrags in einer oder mehreren Zellen zählen zusammen einmal. | Auftragszahlen und Altersklassen sind additiv in disjunkten Zellen. Auftragsbewegungen und Fehlerwechsel beruhen auf Auftragsentitäten, Buchungsnachweise auf der geprüften Beziehung zu Rechnungen. |
| KA_005 | Die Quelle liefert Gewichte und keine Einzelvertragsidentität. Blockweise Gewichtsabfragen verwenden die bestehende Zuordnung zu Termin- und Filterzellen. | Terminvolumen, Monatsende, Fristarten und Qualitäts-/Endgewichte folgen dem bestätigten fachlichen Vertrag. Forecast und Plan-Ist verwenden die dafür vorgesehenen Gewichte, beobachteten Rechnungen und Latenzen. |
| KA_006 | Unterschiedliche Verträge bei gefilterten und gruppierten ungebuchten Rechnungen. Der historische Vergleich behält den jeweiligen Snapshot. | Rechnungsbestand und disjunkte Statusklassen bleiben additiv. Statuswechsel und Buchungsnachweise verwenden Rechnungs- beziehungsweise Auftragsentitäten. |

Der Besucherfilter kann die Zugehörigkeit eines Vertrags zu mehreren Zellen gleichzeitig auswählen. Die exakte Vereinigungszählung bleibt dafür erforderlich. Die externe Sortierung liefert eine sortierte, deduplizierte Mitgliedschaft je Vertrag. Bis 2 KiB verbleibt das kanonische Muster im bytebegrenzten Sortierpuffer. Größere Muster verwenden Schreibblöcke bis 16 KiB, SHA-256 als Sortierschlüssel und exakten Bytevergleich für gleiche Digest-Kandidaten. Die veröffentlichten Segmente haben dieselbe Struktur und enthalten weiterhin Zellordinale und Gewichte. Temporäre Dateien sind nach Arbeitslauf getrennt. Der Cache für bereits geprüfte Ergebnisblöcke ist auf acht Blöcke und 8 MiB serialisierte Blockdaten begrenzt.

Unveränderte Quellen und Beziehungen können in derselben Sitzung wiederverwendet werden. Die Schlüssel enthalten die Berechnungsrevision, Eingangsbelege, relevante Mappings und die Referenzrevision. Korrekturen ändern den Eingangsbeleg. Eingangs- und Blockprüfungen bleiben wirksam. Die Forecast-Rückprüfung wird bei veränderten Abhängigkeiten über die bestehenden Fachregeln berechnet.

## Benchmark und Wiederanlauf

`test/stabilization053-core.test.cjs` vergleicht 1.800 heterogene synthetische Verträge mit Musterlängen 4, 13, 35, 180 und über 5.000. Die unabhängigen Sollwerte zählen die kanonischen Zellmengen und ihre Gewichte. Das Profil erfasst Anzahl der privaten Dateien, Schreiboperationen und geschriebene Bytes. Beim Vergleich von 512, 1.024, 2.048 und 4.096 Inline-Bytes verwendeten die beiden kleineren Varianten 459 temporäre Musterdateien. Beide größeren Varianten verwendeten zwölf. 2.048 Bytes hielten den Schlüssel kleiner und erzielten in diesem Profil das beste Einzelergebnis.

`test/stabilization053-browser.test.cjs` misst den gemeinsamen Erstimport und den Folgeimport im Browser. Die Eingaben umfassen alle zehn Quellen und eine 16-Stände-Historie von KA_003. Die Browserwerte sind synthetische Anwendungsmessungen auf Cloud-Loopback mit Chromium-Sandbox und einem Browser-Testordner. Die Wandzeit stammt aus dem Testtreiber. Der Admin-Seitenheap wird alle 250 ms per CDP abgetastet. Worker-, System- und kurze Speicherspitzen werden nicht separat erfasst. Instrumentierte Browser-I/O-Mengen sind bestätigte Anwendungsbytes. Durch zusätzliche Instrumentierung können die ausgewiesenen Byte- und Operationszahlen größer als im Ausgangspaket sein.

Ein privater Diagnosebeleg kann etwa alle 45 Sekunden während eines verbundenen Laufs geschrieben werden. Das Verfahren prüft jeden neuen Beleg durch Rücklesen und behält die drei jüngsten bestätigten Zwischenbelege je Lauf. Die letzten 60 Phasen werden im Zwischenbeleg erfasst. Ein beschädigter Zwischenbeleg überspringt sich beim Lesen zugunsten des letzten gültigen Belegs. Start und Ende sind separate unveränderliche Belege. Ein unterbrochener Lauf ist im Performance Center auswählbar. Aus einem Zwischenbeleg wird keine Freigabe und kein Rechenzustand abgeleitet.

Der Browser-Regressionsfall hält eine Ergebnisblockoperation gezielt an, wartet auf den Diagnosebeleg und löst den Abbruch aus. Das vorgelagerte verifizierte Material bleibt gespeichert. Die Altfreigabe wird byteweise verglichen. Anschließend wird die Neuberechnung ohne erneutes Einlesen der Originaldatei geprüft.

## Admin-Oberfläche

Die Datentabellen verwenden dieselbe Komponente für Spaltenfilter, Wertstatus, Sortierung, Treffer und Seiten. Posteingang, Lieferregeln, Protokolle, Importprofile, Ergebnisübersichten, Performance, Audit, Regeln, Zuordnungen, Kataloge und LW-Referenzvorschau verwenden die gemeinsamen Steuerelemente. Filter werden vor dem 50-Zeilen-Seitenausschnitt angewendet. Die ausdrücklich begrenzten Quellvorschauen bleiben gekennzeichnet. Die bestehenden formulargebundenen Aktionen verwenden weiterhin ihre eigenen stabilen Schlüssel und Bestätigungen.

CSV-Vorlagen folgen den aktuell akzeptierten Revisionen aus der Registry. Historisch lesbare LW_005-Bestände mit 66 Spalten und die nicht akzeptierte 137-Spalten-Struktur erhalten keine Vorlage. Die Vorrangrevision mit 175 Spalten bleibt unverändert. Die deutsche Offline-Anleitung steht in `START_HIER.html`. Die lieferbezogene Verification-Datei enthält die Maßnahmenstatus und noch offene fachliche und betriebliche Nachweise.
