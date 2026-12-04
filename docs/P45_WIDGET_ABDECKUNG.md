# 0.4.5 · Widget-Abdeckung

Die [65 Ausgangsdefinitionen](P41_WIDGET_ABDECKUNG.md) und die Ergänzungen für [Rechnungsoutput](P43_WIDGET_ABDECKUNG.md) und [Snapshots](P44_WIDGET_ABDECKUNG.md) bleiben erhalten. Die nachfolgenden Definitionen ergänzen die Abdeckungsmatrix. KA_WIDGET_KATALOG.json im Vollpaket bildet die tatsächlich registrierten Definitionen und ihre qualifizierenden Hinweise ab.

| IDs | Umfang | Stand |
| --- | --- | --- |
| KA-Q-FORECAST-TOTAL | Termin- und Vertragsgewicht, Peak-Monat und ISO-Woche | Berechnet für den zwölfmonatigen aktuellen Planhorizont. |
| KA-Q-FORECAST-TERMS, KA-Q-FORECAST-TREND | Geplante Gewichte nach Monat, ISO-Woche und Fristlogik | Berechnet. Termingewichte werden dem tatsächlichen Tag zugeordnet. |
| KA-Q-FORECAST-SECTOR, KA-Q-FORECAST-VERSION, KA-Q-FORECAST-METER | Termine nach Sparte, Vertragsversion und Ableseart | Berechnet für bestätigte Zuordnungen. Unbekannte Werte separat. |
| KA-Q-FORECAST-RISK | Beobachtungsbasierter Ein-Wochen-Ausblick | Berechnet bei expliziten Mindestwerten und nachgewiesenen vergleichbaren Gruppen. |
| KA-W033, KA-W069, KA-W075 | Bestandsszenario und beobachtete Abgänge | Erhalten. Manuelle Einsatzparameter, beobachtete Altersgruppen und die neue eingefrorene Vergleichsansicht. Ein automatisch kalibriertes Modell bleibt offen. |
| KA-W065, KA-W074 | Historischer Plan-Ist-Vergleich und erwarteter Rechnungsausgang | Erhalten. Freigegebene Zeitreihen können als unveränderliche Prognose gespeichert werden. |
| Fristprüfung (Admin) | Private Originalfristen mit Zeilen, Gewicht und Terminmenge | Berechnet aus der gewählten, gespeicherten Planversion. |
