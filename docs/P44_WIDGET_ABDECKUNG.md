# 0.4.4 · Widget-Abdeckung

Die [65 Ausgangsdefinitionen](P41_WIDGET_ABDECKUNG.md) und die [16 Rechnungsoutput-Ergänzungen](P43_WIDGET_ABDECKUNG.md) bleiben erhalten.

| IDs | Umfang | Stand |
| --- | --- | --- |
| KA-Q-BACKLOG-CONTRACTS, KA-Q-BACKLOG-OVERDUE, KA-Q-BACKLOG-LOCKED, KA-Q-BACKLOG-QUALITY | Verträge, Fristüberschreitung, Sperre und Datenlücken | Berechnet für erfasste Snapshot-Zeiträume. |
| KA-Q-BACKLOG-ERROR-MOVES, KA-Q-BOOKING-ERROR-MOVES | Fehlerklassen, Identitätswechsel und Liegetage | Berechnet für bestätigte Zuordnungen und explizite Unbekannt-Klasse. Kreuzanalyse nach mehreren Merkmalen offen. |
| KA-Q-BACKLOG-PLAN-PERIODS | Monats- und Jahressicht offener Aufträge, bekannte KA_005-Planversion daneben | Berechnet für lesbare Planmonate und verfügbare Planstände. Individueller Soll-Ist-Abgleich und Diagrammexport offen. |
| KA-Q-BOOKING-STATUS-MOVES, KA-Q-BOOKING-CONTRACTS | Bewegungen je Status und bekannte Verträge | Berechnet für beobachtete Stände. Bei fehlendem Vergleich bleiben Bewegungen offen. |
| KA-Q-BACKLOG-COMPANY, KA-Q-BACKLOG-VERSION, KA-Q-BACKLOG-INVOICE, KA-Q-BOOKING-COMPANY, KA-Q-BOOKING-VERSION, KA-Q-BOOKING-INVOICE | Auftrags- bzw. Rechnungsbestand und bekannte Verträge pro Merkmal | Berechnet für bestätigte Zuordnungen. Unbekannte Zuordnungen separat. |
