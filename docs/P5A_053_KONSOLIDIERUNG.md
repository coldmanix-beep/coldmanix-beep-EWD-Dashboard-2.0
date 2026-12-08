# Gezielte Konsolidierung der KA001-Tests

Technische Basis ist a21a6172c30d9567c8f80d39e6f033d90197e5a5. Die Schreibzuständigkeit wurde durch den Auftraggeber exklusiv diesem Lauf übertragen. Der unveränderte lokale Commit 287034506de6e747b958324ab60aa88a00d18673 bleibt im ursprünglichen Checkout und zusätzlich über refs/archive/ka053-local-2870345 erreichbar.

Übernommen wurden ausschließlich fachliche Browser-Testaussagen in test/ka053-spill-browser.test.cjs. Es wurden weder die lokale Tabelle noch die lokalen Varianten von computeAnalysis, checkedPeriodGroup, checkedReport oder runWeek übertragen. Die bestehenden Tests für kombinierte Filter, zwei Gruppierungsmerkmale, historische Delta-Vergleiche, segmentierte Vertragsmuster und Backup/Restore bleiben enthalten.

Die zusätzliche Fixture enthält sechs Rechnungen in vier Kalenderwochen, drei Monaten und zwei Jahren. Zwei Rechnungen teilen Vertrag A im Dezember, zwei teilen Vertrag B im Januar. Die Beträge und Leistungsenden sind im Test explizit vorgegeben. Nach Auswahl der Diagrammgranularität und des zugehörigen Datumsbereichs prüft der Browser die sichtbaren blockbasierten Kennzahlen mit exakter Gleichheit.

| Auswahl | Rechnungen | Verträge | Volumen EUR | Median Tage |
| --- | ---: | ---: | ---: | ---: |
| 02.–08.02.2026, Woche | 1 | 1 | 500,00 | 9 |
| Februar 2026, Monat | 2 | 2 | 1.100,00 | 10 |
| 2026, Jahr | 4 | 3 | 1.800,00 | 8 |
| 2025, Jahr | 2 | 1 | 300,00 | 2 |

Die Abfrage der sichtbaren Kennzahl wartet nach jeder Auswahl auf den vollständigen erwarteten Text. Die vorhandenen Remote-Tests wurden inhaltlich erhalten.

## Ausgeführte Prüfungen

TypeScript-Prüfung und Build erfolgreich. npm run test:051 bestand mit 249 Tests. Beide Browserregressionsdateien ka053-spill-browser.test.cjs und ka053-correlated-browser.test.cjs bestanden gemeinsam mit drei Testfällen. Die neue Periodenprüfung dauerte 4,9 Sekunden. Die synthetische Browserprüfung verwendet den bestehenden Loopback-Adapter und die aktive Chromium-Sandbox.

Dieser Nachweis umfasst die gezielte Testkonsolidierung. Der isolierte 150-MB-Lauf einschließlich Delta, Performance bei hoher Vertragsanzahl, vollständige Detailwidgets und der reguläre Mehrquellenpfad sind weiterhin offen.
