# P3.1 Abschlussprüfung und Wartungsstand 0.3.2

Ausgangsstand ist PR #12, Commit `35794fa5b3863d5506e1db4a456d0bf94b25f2c9`. Die vorhandenen Pakete bis 0.3.1 bleiben unverändert.

## Anwenderprüfung (Rückmeldung des Produktverantwortlichen)

Chrome auf dem lokalen Firmenrechner: 8 von 8 Anwenderprüfungen bestanden. Importabbruch und Programmupdate wurden erfolgreich geprüft. Die Oberfläche wurde als deutlich verbessert bewertet. Diese Angaben stammen aus der Rückmeldung in Issue #11 und PR #12. 24 von 32 Matrixzellen und drei Abbruchprüfungen bleiben offen. Die betrieblichen Prüfungen in anderen Browser-/Ablagekombinationen, auf Windows-Dateifreigaben, bei Netzunterbrechung, mit unabhängigen Lesern und gegebenen Dateirechten sind dadurch nicht nachgewiesen.

## Technische Prüfung

Am Ausgangsstand bestanden P1 (6 Kernfälle, 1 Browserfall), P2 (9 Kernfälle, 3 Browserfälle), P3 (8 Kernfälle, 3 Browserfälle) und P3.1 (5 Kernfälle, 4 Browserfälle). Die Browserfälle liefen in Linux-Chromium auf einer lokalen Testadresse mit OPFS. Die ZIP-Dateien von P1 bis P3.1 bestanden ZIP-Integritäts- und SHA-256-Prüfung. Das erneut gebaute Installations- und Updatepaket 0.3.1 war bytegleich mit den gelieferten Paketen. Ein direkter lokaler Dateiaufruf bleibt eine gesonderte Prüfung, da die Cloud-Richtlinie diesen Zugriff blockiert.

Die Browserfälle prüfen Dateiauswahl, Messwerte, Fortschritt, Abbruch, Wiederanlauf, Update aus dem Vorgängerstand, geprüfte Veröffentlichung und Rückfall. Die bestehenden Prüfungen führen ausschließlich synthetische Dateien. Das Updatepaket enthält nur Programmdateien, Prüfsummen und Anleitung.

## Korrekturen

- Eine fehlende oder beschädigte referenzierte Partition sperrt fachliche Neuberechnung, Sicherung und neue Freigaben. Der Prüfstatus und bereits gültige veröffentlichte Stände bleiben einsehbar.
- Eine normalisierte Partition oberhalb der vorhandenen 192-MiB-Lesegrenze wird vor dem Schreiben zurückgewiesen. Damit kann dieser Import keinen später unlesbaren Stand anlegen.
- Der neue Test verursacht einen fehlenden Partitionsinhalt im synthetischen Teststand und prüft die Sperre bei Sicherung und Neuberechnung.

0.3.2 ändert das historische Dateiformat nicht. Die geprüften Ausgangsgrenzen sind 64 MiB je CSV, 192 MiB je entpackter Partition, 8 MiB je Nutzlast für den Viewer und 2.000 Dateien je Sammellauf. Der bestehende Sicherungsweg hält die Sicherung im Arbeitsspeicher. P4 behandelt die Erweiterung und deren gesonderte Lastprüfung.

## Verifizierte Lieferung 0.3.2

Typecheck, acht P3-Kerntests und sechs P3.1-Kerntests bestanden. Vier weitere Chromium-Prüfungen liefen gegen das entpackte 0.3.2-Paket mit dem archivierten 0.3.0-Paket als Update-Referenz. Beide ZIP-Prüfsummen und die ZIP-Integrität wurden bestätigt. Der wiederholte Build war für beide ZIPs bytegleich. Die enthaltenen Screenshots zeigen die gleich gestaltete Vorgängerversion 0.3.1.
