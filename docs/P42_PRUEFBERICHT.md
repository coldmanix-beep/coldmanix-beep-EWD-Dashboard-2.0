# 0.4.2 · Stammordner und Archiv

Entwicklungsstand für Issue #19 auf Basis von PR #18. Der bestehende Wochenlauf, die historisierten Partitionen und das Freigabeformat werden weiterverwendet. Der unveränderte KPI-Umfang ist in [Widget-Abdeckung](P41_WIDGET_ABDECKUNG.md) und [Berechnungsdefinitionen](P4_BERECHNUNGEN.md) beschrieben.

## Was der Wochenlauf prüft

1. Im gewählten Stammordner die acht Betriebsordner und die Rollen von Daten- und Ergebnisordner prüfen. Beim Pilot müssen beide Ordner dieselbe intern geschützte Pilotkennung führen.
2. Pflichtlieferungen prüfen, Quellen erneut lesen und Hash, Stichtag sowie Importtyp bestätigen. Ein erfolgreicher Import oder eine bytegleiche Dublette muss im neu geöffneten Register mit lesbarer historischer Partition vorliegen.
3. Das Original unter `06_ARCHIV/Jahr/KW_nn` ablegen. Die Kalenderwoche stammt aus dem Ausführungsdatum. Bei abweichendem Namenskonflikt bleibt die vorhandene Datei bestehen und die neue Kopie erhält einen Hashzusatz.
4. Archivkopie nach dem Schreiben neu öffnen, Größe und SHA-256 mit dem Register vergleichen und einen privaten, nachgeprüften Beleg vor dem Entfernen speichern. Den Eingang direkt vor dem Entfernen nochmals prüfen. Ein Fehlschlag beim Abschlussbeleg wird angezeigt. Der zuvor geprüfte Beleg bleibt lesbar.
5. Die Auswertung liest historisierte Partitionen. Die Version wird wie bisher erst nach Prüfung des Freigabeentwurfs sichtbar. Fehlerhafte Eingänge, fehlende Pflichtlieferungen und offene Korrekturen werden im Bericht ausgewiesen.

## REDTEAM

- Das Browser-Dateisystem bietet keine atomare Verschiebung zwischen den Ordnern. Die Entfernung setzt einen Browser-Schreiblock und die ausdrückliche Bestätigung voraus, dass während des Laufs keinerlei andere Programme oder Personen in Eingang und Archiv schreiben. Web Locks koordinieren Anwendungsfenster desselben Browser-Kontexts. Sie ersetzen keine betrieblichen Ordnerrechte. Bei gemeinsamer Anlieferung bleibt das Häkchen frei und die Eingangsdatei erhalten.
- Ein Abbruch oder eine unvollständige Archivkopie kann eine zusätzliche Archivdatei hinterlassen. Der Wiederanlauf prüft ihre Bytes und legt bei abweichendem Inhalt einen weiteren eindeutigen Namen an. Roharchive werden getrennt von der segmentierten Bestandssicherung aufbewahrt. Archivbelege sind Bestandteil der Bestandssicherung.
- Der Test mit vier synthetischen Lieferungen hat bytegleiche Archivdateien, leeren Eingang, erneute Berechnung ohne CSV und dieselbe Freigabegeneration geprüft. Der Speicher-Restore-Test hat auch die Archivbelege wieder geöffnet. Die Tests machen keine Aussage über SMB-Unterbrechungen oder konkurrierende native Dateioperationen.
- Auf dem Firmenrechner bleiben direkter Start aus Datei, nativer Ordnerdialog, Rechte und Windows-/Netzlaufwerk-Matrix offen. Die Browserautomation verwendet Chromium mit regulärer Sandbox, Loopback und browserverwalteten Ordnern als Testersatz für den nativen Ordnerdialog. Die Cloud-Richtlinie blockiert den direkten Start per `file://`. Die gezeigten Dateien sind synthetisch. Eine Produktivfreigabe liegt nicht vor.

Die Bedienungsprüfung steht in START_HIER.html. Automatisierte Prüfungen und gemessene Zeiten stehen im technischen Protokoll.
