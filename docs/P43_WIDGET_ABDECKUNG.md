# 0.4.3 · Widget-Abdeckung

Die 65 übernommenen Fachkonzept-IDs und ihre bisherigen Einschränkungen stehen in der [vollständigen Ausgangsmatrix](P41_WIDGET_ABDECKUNG.md). Die 16 unten beschriebenen IDs ergänzen diese Matrix. Technische Verarbeitung und fachliche Freigabe sind getrennte Prüfschritte.

| IDs | Berechnung | Abdeckung |
| --- | --- | --- |
| KA-Q-OUTPUT-CONTRACTS | Eindeutige Vertrags-IDs zu gültigen gebuchten Rechnungen | Berechnet für voraggregierte Kalenderperioden. Keine Addition über Gruppen. |
| KA-Q-OUTPUT-LAG-MEDIAN, KA-Q-OUTPUT-LAG-MEAN | Kalendertage vom BIS zum Rechnungsdatum | Berechnet für passende Kalenderperioden. |
| KA-Q-OUTPUT-HISTOGRAM, KA-Q-OUTPUT-LAG-TREND, KA-Q-OUTPUT-LAG-WEEKS | Latenzklassen, Trend und Wochenprüftabelle | Berechnet. Teilwochen ohne eigene passende Aggregation bleiben offen. |
| KA-Q-OUTPUT-INPUTS | Anzahl der gespeicherten BASE-, DELTA- und abweichenden Exporte | Berechnet. Kein fachlicher Abdeckungsnachweis. |
| KA-Q-OUTPUT-RECEIVABLE, KA-Q-OUTPUT-CREDIT, KA-Q-OUTPUT-VOLUME, KA-Q-OUTPUT-AVERAGE, KA-Q-OUTPUT-COVERAGE | Genau berechnete Centbeträge, Mittelwert und dokumentierter Nenner | Implementiert und mit synthetischer Regel geprüft. Lokale Währungs-, Betrags- und Korrekturentscheidung bleibt fachlich offen. |
| KA-Q-OUTPUT-COMPANY-AMOUNTS, KA-Q-OUTPUT-COMPANY-COUNTS, KA-Q-OUTPUT-COMPANY-TABLE, KA-Q-OUTPUT-VERSION-TABLE | Mengen, eindeutige Verträge sowie Beträge pro freigegebener Gruppe | Implementiert für freigegebene Zuordnung. Kein Kreuzfilter mehrerer Merkmale. |

Das Standardlayout zeigt die zentralen Kennzahlen, Wochenoutput und Latenztrend. Gruppen- und Prüftabellen sind aufklappbar. Bisherige Widget-IDs behalten ihre Bedeutung und bleiben im Layoutdesigner verfügbar.
