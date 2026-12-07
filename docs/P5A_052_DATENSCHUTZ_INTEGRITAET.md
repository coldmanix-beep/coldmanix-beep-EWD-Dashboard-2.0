# Datenschutz und Integrität · Finalisierung 0.5.2

Abschließender kombinierter Paket-Großaudit bestanden. Die alte Einzelkohortenfeststellung bleibt als historischer Befund unten erhalten; neue Veröffentlichungen verwenden einen anderen, begrenzten Vertrag. Maßgeblich sind Abschlussbericht, Rohprotokolle und Gate-Matrix.

## Neue LW-Dateigrenze

`lw-fixed-kpi-1` veröffentlicht pro Quelle eine begrenzte feste KPI-Kapsel. Keine feinen Zustands-/Kind-/Datums-/Partner-/Statuskombinationen, individuellen Ereignisfelder, Originaltexte oder IDs. Die öffentlichen `states` und `cohorts` sind leer. Es werden nur die registrierten globalen Kennzahlen, feste Qualitäts-/Freigabemetadaten und eine kontrollierte grobe Spartenaufteilung der Hauptmenge ausgegeben. Inhalts-SHA256 schützt Dateien; er ist kein Hash eines privaten Vorgangsschlüssels und kein Autorenschaftsnachweis.

Die zulässigen registrierten Gesamtformeln werden privat unverändert berechnet. Die unabhängigen78 Sollwerte bleiben identisch;73 sind im Prüfprofil Zahlen, fünf bereits zurückgestellte Funktionen n/a mit fachlichem Grund. Andere Datenlagen können weitere begründete Nichtverfügbarkeiten ergeben. Es gibt keine Garantie73 verfügbarer Werte bei beliebigen unvollständigen Eingängen.

Öffentliche Abfragen können keinen beliebigen Merkmalsfilter oder Zeitstand rekonstruieren: freie Zeitintervalle, zusätzliche Differenzfragen, Prozess-/Partner-/Tarif-/Statuskombinationen sind n/a. Sparte ist ausschließlich fürK01/Hauptmenge verfügbar. Enthält die grobe Partition eine Einzelzelle oder einen Einzelrest, wird sie vollständig zurückgehalten; keine Sternchenzelle mit exakt ableitbarem Rest. Diese technische Minimalverweigerung ist kein erfundener rechtlicher Schwellenwert oder k-Anonymitätsbeweis. Exakte erlaubte makroskopische KPIs bleiben sichtbar; kein pauschaler Schutz gegen externes Zusatzwissen/über mehrere Veröffentlichungen bekannte Gesamtbewegungen behauptet. Dafür bleibt die betriebliche Schutzbedarfs-/Leserfreigabe erforderlich.

`prepare` verweigert neue ungeprüfte Rohkohorten; gemeinsame Veröffentlichung, Rückfall und Quellfallback durchlaufen die Dateiprojektion. Der Viewer bekommt weder private Historie noch eine versteckte Detaildatenkopie oder einen entsprechenden Debugexport. Der bestehende KA-Aggregatvertrag wurde nicht um neue private Attribute erweitert; seine bisherige lokale Schutzbedarfsprüfung wird nicht durch dieses LW-Review ersetzt.

## Integrität, Caches und Altbestände

Neue Blöcke/Manifeste/Marker werden strukturell und per SHA256/Größe rückgelesen, bevor die Freigabe gilt. Alte oder beschädigte nichtleere Bytes bleiben erhalten; ein neuer geprüfter Block kann eine alternative SHA-Adresse verwenden. Private Ableitungscaches sind optional, an Quellcode-/Abhängigkeitsfingerabdruck und Eingangsindex gebunden und nicht Grundlage des Originalbestands. Ein öffentlich manipulierter Block wird trotz Cache erneut abgewiesen. Vollständige Sicherungen enthalten private Historie und öffentliche Ergebnisteile und müssen geschützt bleiben; Roharchive getrennt sichern.

Frühere feingranulare LW-Veröffentlichungen und Sicherungen bleiben unverändert lesbar und sind NICHT rückwirkend geschützt. Zuständige IT-/Datenschutzperson muss sie geschützt archivieren, bisherige Leserrechte prüfen und neue sichere Ergebnisse getrennt bereitstellen. Keine ungeprüfte Löschung, keine weitere Verteilung alter feiner Dateien. [Konkrete Schritte](P5A_052_ABNAHME_LOKAL.md).

## Nachweise und Grenzen

Sechs gezielte Datenschutztests prüfen Dateiinhalte, alle 78 Sollwerte, nicht erlaubte Queryparameter, Restzellen, ununterscheidbare private Partnerkorrelationen, Schema-/Prepare-Umgehung und beschädigten Projektionscache. Die aktuelle Vier-Quellen-Prüfung mit je66.000 Hauptobjekten scannt tatsächlich veröffentlichte Dateien: vier Kapseln mit1.082/1.185/1.080/1.200Byte, keineKohorten. Der aktuelle reine66k-Audit findet0Kohorten / 0 Einzelkohorten statt früher66.000. Neuer kombinierter3-Mio-Audit bestand mit 0 öffentlichen Kohorten / 0 Einzelkohorten; sieheP5A_052_BROWSER_FINAL.json.

Zehn Leser, Lesemodus, keine privaten Viewerordnerzugriffe, Exklusivschreiber und keine externen Laufzeitrequests sind im OPFS/Loopback-Entwicklertest belegt. Windows-Rechte, Netzlaufwerk, mehrere Betriebssystemprofile, Unternehmensbrowser und Echtdaten sind nicht in der Cloud getestet. Der direkte Dateistart ist administrativ blockiert. Keine allgemeine Datenschutz-, ACL-, Produktiv- oder Folgephasenfreigabe.

---

## Historischer Prüfbefund vor Übernahme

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
