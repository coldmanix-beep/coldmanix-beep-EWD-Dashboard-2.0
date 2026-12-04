# 0.4.6 · Quellenunabhängiger KA-Import

## Anwenderprüfung mit synthetischen Dateien

1. Entpacken Sie das Vollpaket und öffnen Sie START_HIER.html. Wählen Sie im Cockpit den synthetischen Test und anschließend den entpackten Stammordner.
2. Kopieren Sie eine Datei aus „Quellenautonomie/Einzelquellen“ nach 02_IMPORT. Starten Sie „Import starten – prüfen und veröffentlichen“. Der Laufbericht zeigt eine neue Freigabe. Wiederholen Sie die Prüfung in getrennten frischen Ordnern für die anderen Exporttypen.
3. Legen Sie die Dateien aus „Quellenautonomie/Gemischt“ in 02_IMPORT. Eine Datei ist absichtlich defekt und bleibt im Eingang. Die gültigen Dateien ergänzen ihre jeweilige Historie. Wiederholen Sie den Import. Der unveränderte Stand erzeugt keine weitere Freigabe.
4. Öffnen Sie im Anwenderbereich 04_RELEASE und wählen Sie das passende Sideboard. Sein Quellstichtag stammt aus dem CSV-Dateinamen. In den Bestandsansichten sind alle erfassten Tage oder der letzte erfasste Stand je Kalenderwoche wählbar.
5. Öffnen Sie im Admin den KPI-Katalog. Unter „Lokaler Referenzabgleich“ wählen Sie Exporttyp und optional einen Kontrollstichtag. „Quellstand lokal prüfen“ zeigt die Originalklassen, fehlende Werte und die relevante Zeilen- oder Gewichtsverteilung. „Mit Referenz vergleichen“ speichert Kontrollwert und Abweichung im privaten Ordner.

## Schutz und Rückfall

Die Freigabe speichert im erweiterten, geprüften Vertrag die vorhandenen Quellen, ihre tatsächlichen Stichtage und die Historienabdeckung. Frühere Freigaben bleiben in 0.4.6 lesbar. Für den Rückfall auf eine frühere Programmversion verwenden Sie zusätzlich den passenden gesicherten Ergebnisordner. Die private Historie wird beim Programmupdate weiterverwendet.

Der Hash und die Archivkopie verwenden unveränderte Originalbytes. Ohne bestätigte Exklusivität bleibt der Eingang erhalten. Gleichdatierte ungeklärte Änderungen bleiben zurück. Ein fehlerhafter Marker oder eine beschädigte historische Partition sperrt die Freigabe. Roharchive und private Sicherungen gehören in die dafür freigegebenen Firmenordner.

## CSV und fachliche Abgrenzung

UTF-8 wird streng geprüft. Ein UTF-8-BOM ist verbindlich. Ohne BOM und nach fehlgeschlagenem UTF-8-Lesen steht ein konservativer Windows-1252-Fallback zur Verfügung. Zulässige Mehrbyte-UTF-8-Folgen in einer sonst ungültigen Datei, Steuerzeichen und Ersatzzeichen führen zum Abbruch der Dateiprüfung. Bei mehrdeutiger Kodierung benötigen Sie einen neuen Export. Die bestätigte Kodierung steht im lokalen Beleg.

KA_003 behält gelieferte Monatsklassen und unterscheidet fehlende und ungültige Planmonate. Die zwei lesbaren Monatsformate ergeben denselben Monatsschlüssel. KA_006 erhält die Zeitpräzision aus dem Export und verwendet bestätigte Statusklassen. Positive Guthabenbeträge lassen sich über die bestehende Betragsdefinition bestätigen. Die lokale Vorschau zeigt die gelieferten Beträge pro Kategorie unabhängig von der Finanzfreigabe. KA_005 behält die bisherigen Fristregeln. Für das Vertragsende 31.12.4999 zeigt die private Vorschau einen Vergleich. Erst eine bestätigte lokale Regel verwendet dieses Datum als Obergrenze im begrenzten Prognosehorizont. „Unendlich“ im Feld FRIST bleibt separat fehlerhaft.

## Betriebliche Prüfung

Die Entwicklungsprüfungen verwenden synthetische Dateien. Native Windows-Ordnerdialoge, der Firmenrechner mit der genehmigten Datengrundlage, Netzlaufwerk und Rechteprüfung sind weiterhin betrieblich auszuführen. Die lokalen Kontrollzahlen und Dateien verbleiben im Firmenbereich. P5 bleibt gesperrt.

Die historische Auswahl im Bestandsbereich zeigt nur bis zum gewählten Tag verfügbare Beobachtungen. Die Wochenansicht berechnet Bewegungen zwischen den jeweils letzten beobachteten Wochenständen. Ein unterwöchiger Zwischenstand bleibt als Bestand sichtbar. Für eine unabhängige historische Rechnungsneuberechnung verwenden Sie den privaten Kontrollstichtag. Der Zeitfilter im Viewer filtert Rechnungsereignisse innerhalb der geöffneten Freigabe.

## Laufnachweis

53 Anwendungstests und sechs P1-Node-Tests bestanden. Die Chromium-Prüfung umfasst 14 Tests aus dem entpackten Paket und sieben Basisprüfungen für P1 bis P3. Die vier Einzelimporte und der gemischte Nachtrag wurden nach dem letzten Anzeige-Update erneut aus dem Paket geprüft. Die Ergebnisse enthalten bytegleiche Archive, einen unveränderten fehlerhaften Eingang und eine unveränderte Freigabe beim Wiederanlauf. Der direkte Dateistart wurde von der Cloud-Browserrichtlinie mit `ERR_BLOCKED_BY_ADMINISTRATOR` beendet. Die Anwendungstests nutzten einen lokalen Testursprung, Chromiums reguläre Sandbox und browserverwaltete Testordner. [Testprotokoll](P46_TESTPROTOKOLL.txt)

Der synthetische Lauf mit 156 Wochen und 56.472 Zeilen erzeugte 3.317.336 Byte Freigabedaten. Die erste Auswertung dauerte 3.554 ms, die Wiederholung 3.306 ms. Der Node-Test für eine 72.500.907 Byte große BASE-Datei prüfte Parser, Partition, Sicherung und Restore. Diese Werte wurden in der Cloud gemessen. [Benchmark](P46_PERFORMANCE.json)
