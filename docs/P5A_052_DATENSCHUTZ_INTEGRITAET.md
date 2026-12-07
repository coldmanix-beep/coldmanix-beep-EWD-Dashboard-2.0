# Datenschutz und Integrität · Prüfnachweis 0.5.2

## Datengrenzen

| Ablage | Inhalt und Prüfung |
| --- | --- |
| `02_IMPORT` und `06_ARCHIV` | Originaldateien und deren verifizierte Archivkopien im privaten Bereich. Eine Übernahme aus dem Eingang erfordert bestätigte Exklusivität, nachgewiesene private Speicherung, Archivprüfsumme und unveränderte Eingangsdatei. |
| `03_DATA` | Normalisierte Partitionen, Schlüsselverarbeitung, Eingangs- und Gruppenbelege, Referenzrevisionen und Fachregeln. Der Ordner hält auch abgeleitete private Ergebnisblöcke. Der Viewer prüft den öffentlichen Rollenmarker, bevor er Dateien eines Ordners auflistet. |
| `04_RELEASE` | Freigabemanifeste, Marker und rechnerisch zusammengefasste Ausgabeabschnitte. Das Schema prüft öffentliche Dimensionen, Werte und Metadaten. Haupt- und Kindkennungen bleiben privat. Bei einem wiederholten längeren Identifikator in einem sonst öffentlichen Feld hält die aktuelle Projektion den Wert zurück. Der private Beleg zur Eingangsrevision wird über seinen Hash gebunden. |
| Sicherungsziel | Gespiegelte Dateien für Arbeits- und Ergebnisrolle mit geprüftem Inhaltsverzeichnis. Beide Rollen wieder in getrennten leeren Ordnern herstellen. Die Rohdateiarchive separat sichern. |

## Prüfungen

- `test/lw052-operating-boundaries-browser.test.cjs` überprüft den abgelehnten Zugriff auf einen privaten Ordner, zehn unabhängige Leser und den ausgeschlossenen zweiten Schreiber. Browserdateioperationen finden in tatsächlichen, browserverwalteten Ordnern statt. Der Loopback-Harness protokolliert externe Verbindungsversuche, die geprüften Abläufe enthielten keine. Der Harness bildet Firmen-ACLs und SMB nur durch die getrennten Rollen und simulierte Zugriffsfehler ab.
- `test/lw051-core.test.cjs` überprüft die Projektion eines synthetischen Hauptschlüssels in öffentlichen Feldern. `test/lw052-kpi-browser.test.cjs` prüft die expliziten Ergebnisstände einschließlich fünf vorgesehenen Nichtverfügbarkeiten.
- `test/weekly.test.cjs` prüft den atomaren Marker, Wiederanlauf, nachweislich fehlerhafte Marker und Resultatblöcke, Sicherung und Wiederherstellung sowie den exakten Eingangsbezug der veröffentlichten Generation. Section- und Freigabeprüfungen lesen und vergleichen Größe, Inhalt und SHA-256. Schutz vor konkurrierenden Schreibzugriffen verlangt daneben die vorgesehenen Ordnerrechte. Unsignierte Prüfsummen allein beweisen weder Autorenschaft noch Schutz bei einem kompromittierten Schreiber.
- Die Migration im Browser nutzt ein tatsächlich entpacktes 0.5.1-Programmpaket. Der Test vergleicht frühere Partitions- und Releasebytes und öffnet die gesicherten Ergebnisse aus einem neuen Ordner. Der explizite Rückfall des Betriebs verwendet das passende Programm mit einer konsistenten, getrennt geprüften Sicherung.

## Offene Nachweise

Der synthetische Browsertest auf dem entpackten Paket `eddf7a3` prüfte alle 16 veröffentlichten LW_003-Blöcke. Der Scan fand keine der synthetischen Hauptkennungen. Alle 66.000 Blockkohorten hatten die Häufigkeit eins. Der Test zählt je abschnittsweise gespeicherter Kohorte und fasst gleichartige Merkmalskombinationen aus getrennten Blöcken nicht zusammen. Wiederholung mit `EWD_LW052_AUDIT_COHORTS=1 EWD_P31_MODE=loopback node --test --test-name-pattern=Dateibasierter test/lw052-volume-browser.test.cjs` aus `application-core`.

Damit bleibt die Freigabe sehr feiner Kombinationen ein nachgewiesenes Datenschutzrisiko des Formats. Korrelierte Fachattribute sind bereits in den Ergebnisdateien verfügbar. Ausschließlich in der Oberfläche erzwungene Filtergrenzen würden die Dateien unverändert lassen. Für den Pflichtnachweis müssen die erlaubten Abfragen und ihre exakten Sollwerte gemeinsam mit der Offenlegungsprüfung der veröffentlichten Projektion belegt werden. Die Prüfung deckt beliebige fremde Personenmerkmale in eingehenden Bezeichnungen nicht ab. Tatsächliche Leser- und Schreiberrechte, Firmenprofile und der Schutzbedarf der alten Freigaben werden vor Ort geprüft. [Prüfstand](P5A_052_PRUEFSTAND.md)
