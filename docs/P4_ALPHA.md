# P4A · KA_003-Referenz und Quellenunabhängigkeit

## Stand und Aufbau

Die Basis ist der Fachkonzept-Kopf `6a5e90d68658eb53add505d0c0e097101a77b33b`. Die P3.1-Korrektur `110d020` wurde als `92cb616` übernommen. KA-Register, die vier Adapter, Importablauf, der technische Vergleich und die Veröffentlichung aus P3 bleiben Bestandteil derselben Anwendung.

KPI-Definitionen legen Quelle, Kennzahlenversion, Einheit, Zeitbezug, Messfelder, Reduktion und Lesetext fest. Eine getrennte Widget-Registry verknüpft Darstellung und Kennzahl. Layoutpositionen sind separat. Bestandskacheln zeigen den letzten beobachteten Stand bis zum Enddatum. Wochenreihen verwenden den letzten aktiven Snapshot pro ISO-Woche. Fehlwochen bleiben Lücken. Ein Wechsel über 14 Tage wird als solcher ausgewiesen. Farben werden zusätzlich beschriftet und Werte sind tabellarisch zugänglich.

Die private Vorschau filtert Gesellschaft, Sparte, Vertragsversion, Rechnungsart, Sperre und Fehlergrund. Originalfehlertexte bleiben im Verwaltungsbereich. Die Freigabe kennt die statischen Kategorien „Ohne Fehlergrund“ und „Fehlergrund ohne freigegebene Klasse“. Fachliche Fehlermuster und die Freigabe von Dimensionen für den Anwender sind noch offen. Verfügbar sind Bestand, Zugang, Abgang, Verbleib, Fehlerwechsel, Wiederkehrer, Sperren, getrennte Altersbasen und negative Fristdifferenzen. Ein Abgang ist kein nachgewiesener Abschluss.

## Technische Nachweise

- Synthetisches Paar 10 → 9: 2 neu, 3 entfallen, 7 fortbestehend und 1 Fehlerwechsel. Fehlwoche, Wiederkehrer, Abgleich pro Gruppe und der Ausschluss von Originaltexten wurden geprüft. Aus bereits gespeicherten Feldern wurde eine zusätzliche Kennzahl für Aufträge vor dem Überfälligkeitsdatum ausschließlich per Definition berechnet.
- Vier Importtypen, vollständige segmentierte Sicherung, Wiederherstellung in separate Ordner, Quarantäne der synthetischen Quellkopien, Neuberechnung und erneute Freigabe nach Browserneustart wurden in Chromium automatisiert. Ein separater Dateisystemtest wiederholte die Sicherung und Wiederherstellung nach der Quarantäne und wies ein verändertes Sicherungssegment vor dem Schreiben zurück.
- Der BASE-Lastfall umfasste 72.500.907 Bytes mit 1.216 synthetischen Zeilen und stark komprimierbarem Text. Eine Ausführung unter Node 24 unter Linux maß inklusive Erzeugung und Parser 10.019 ms, Speicherung 8.015 ms, Sicherung 710 ms, Wiederherstellung 559 ms. Die Partition hatte 433.816 Bytes. Die Messung gilt für diesen einzelnen Testfall.
- Acht P3- und sechs P3.1-Kerntests bestanden. Browser-Screenshots verwenden ausschließlich synthetische Paketdaten. Die Testumgebung stellt Chromium über Loopback mit OPFS bereit und prüft auf externe Anfragen. Windows-Dateistart, Netzlaufwerk, Zugriffsrechte, Mehrleser und fachliche Abnahmen bleiben offen.

## Sicherung und Grenzen

Die Vollsicherung übernimmt Register, Partitionen, Einstellungen, Laufmesswerte, Protokolle, Entwürfe und Freigaben als einzeln geprüfte Segmente. Das geprüfte Inhaltsverzeichnis enthält die Programmversion. Entpackte Programmdateien bleiben separat im Versionspaket erhältlich. Der Restore kopiert nur in leere, separate Ordner und schreibt die Rollenkennungen nach Prüfung. Die Ausgangsdaten bleiben erhalten. Es gibt keine automatische Löschung. Die ursprünglichen CSV-Bytes, ursprüngliche Formatierung und ungeprüfte fremde Dateien sind keine Bestandteile der fachlichen Sicherung.

Die CSV-Grenze beträgt 96 MiB für KA_001 BASE und 64 MiB für andere Dateien. Die vollständige CSV wird im Worker verarbeitet. Segmente werden nacheinander gelesen und inhaltlich geprüft. Die Partitionsgrenze liegt bei 192 MiB normalisiert. Das Leserpaket besitzt eine 8-MiB-Grenze und lehnt Überschreitungen vor der Freigabe ab. Diese Grenzen sind keine Zusage für Produktionsgrößen oder eine endgültige Speicherentscheidung.

P4A liefert den Referenzstand. Die übergreifenden P4B-Boards, der verwaltete Designer, die operative Forecastmodellierung und der breitere Lastnachweis folgen in der nächsten Lieferstufe des Auftrags. P5 bleibt gesperrt.
