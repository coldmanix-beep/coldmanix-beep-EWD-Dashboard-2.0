# Änderungen · KA-Fachboard 0.4.0

- 0.3.2 schließt P3.1 technisch ab und sperrt Neuberechnung, Sicherung und neue Freigaben bei unvollständiger Historie.
- 0.4.0-alpha.1 liefert das KA_003-Referenzboard, den lesbaren KPI-Katalog, die segmentierte Vollsicherung und den geprüften Wiederanlauf ohne synthetische CSV-Kopien.
- 0.4.0 ergänzt Rechnungsoutput, KA_006-Buchungsmonitor, Terminplan, Plan-Ist, Latenzmodell, manuelle Einsatzplanung und Rückstandsszenarien. Ein kontrollierter Layoutentwurf wird separat gespeichert, geprüft und mit der Freigabe versioniert.
- Fachlich offene und technisch eingeschränkte Teile stehen in der [Abdeckungsmatrix](P4_WIDGET_ABDECKUNG.md). Die neue Browserfreigabe erweitert das bestehende Paket um geprüfte numerische KPI-Reihen und eine validierte Layoutversion.
- Vier Importadapter, P2-Arbeitsbereich, P3-Analyse, Sicherungen und ältere Freigaben bleiben lesbar. Ein Rückstieg des Programms erfolgt mit einer passenden Sicherung der Programm- und Datenordner. Programme vor P4 erkennen die erweiterten Datenpakete nicht als lesbare Version.
- Keine zusätzlichen Laufzeitbibliotheken. Die vorhandenen Abhängigkeiten und gebündelten Lizenzen gelten unverändert. P5 und die Produktivfreigabe sind gesperrt.
