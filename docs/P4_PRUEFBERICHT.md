# Prüfbericht · KA-Fachboard 0.4.0

## Automatisierte Nachweise

| Prüfung | Ergebnis | Umfang |
| --- | --- | --- |
| TypeScript | Bestanden | Gesamter Anwendungscode |
| P1, P2, P3 und P3.1 · Kern | 29 bestanden | 6 + 9 + 8 + 6 Fälle |
| P4 · Kern | 8 bestanden | KA_003-Bewegung, alle vier Quellen, Quarantäne, Update-Kompatibilität, großes BASE, Forecast, Plan-Ist und Layout |
| P1, P2 und P3 · Browser | 7 bestanden | Linux-Chromium mit lokalem Testserver und OPFS |
| P4 · gezielte Browserprüfung | Bestanden | Import, Output und gefilterter CSV-Export, Buchungsmonitor, manuelles Szenario, Tastatur-Layout, Veröffentlichung und Rückfall |
| Quellenunabhängigkeit · Browser | Bestanden | Vollsicherung, separate Wiederherstellung, Verschieben von synthetischen Testkopien, Browserneustart, fachliche Neuberechnung und neue Freigabe |

Synthetische Referenzen: zehn zu neun Aufträge mit zwei Zugängen, drei Abgängen, sieben fortbestehenden Aufträgen und einem Fehlerwechsel. BASE/DELTA ergibt zwölf Rechnungs-IDs, davon zehn bis Stichtag gebucht und zwei vordatiert. KA_006 enthält sechs Rechnungen, drei Fehler und eine Prognose. Von neun KA_003-Aufträgen und vier unterschiedlichen KA_006-Auftrags-IDs stimmen zwei überein. Die Vereinigung enthält elf IDs. Der Januar-/Februar-/März-Terminplan ergibt 2 / 2 / 12 und sieben zusätzliche Gewichte mit Status „Unendlich“. Plan 100 und Ist 60 ergeben Rest 40. Das synthetische Latenzmodell verteilt 100 Einheiten als 60 / 40.

## Performance

- Das 72.500.907 Byte große BASE mit 1.216 Zeilen wurde erneut importiert, komprimiert und vollständig wiederhergestellt. Im Testlauf mit parallel aktiven Browserregressionen dauerten Erzeugung und Parsing 16.213 ms, Speicherung 7.719 ms, Sicherung 799 ms und Wiederherstellung 612 ms. Der Datensatz enthält stark komprimierbare synthetische Felder. Die gespeicherte Partition hatte 433.816 Bytes.
- Der Dateisystemlauf über 156 Wochen verarbeitete 56.472 Zeilen in 624 Importständen. Import mit Erzeugung und Parser 16.687 ms, Registeröffnung 382 ms, Fachanalyse 1.186 ms und 1.373 ms bei Wiederholung. Die Sicherung umfasste 1.248 Segmente, dauerte 2.308 ms und war nach 1.728 ms wiederhergestellt. Das Ergebnis hatte 645.299 Bytes. Der reine Filterfunktionslauf erfasste 250 Aufrufe in zusammen 2 ms. Browserdarstellung, Warmziel und Perzentile lassen sich daraus nicht ableiten.
- 96 MiB sind der konfigurierte administrative Grenzwert für KA_001 BASE. Der gemessene BASE-Fall lag bei ungefähr 69 MiB. Andere CSVs behalten die 64-MiB-Grenze. Das normalisierte Partitionslimit liegt bei 192 MiB und das manuelle Ergebnispaketlimit bei 8 MiB. Die Anwendung bricht bei Grenzverletzung mit einer Meldung ab.

## Abgrenzung und Restarbeiten

Die P3.1-Prüfung Chrome lokal 8/8 samt Abbruch und Update ist Rückmeldung des Produktverantwortlichen. Sie gilt für 0.3.1. Die anderen drei Kombinationen mit 24 Matrixprüfungen und drei Abbruchprüfungen bleiben offen. Für 0.4.0 bleiben nativer Windows-Dateistart, Edge und Chrome auf Netzlaufwerk, echte SMB-Störung, zehn unabhängige Leser, ACL, vertraulicher lokaler Fachtest, Betriebsarchiv, Freigabe von Fehler- und Dimensionskatalogen sowie fachliche Anwenderabnahme offen.

Die [Abdeckungsmatrix](P4_WIDGET_ABDECKUNG.md) führt alle 65 Registry-IDs einzeln. Der Layoutdesigner setzt Größen über Schaltflächen und Positionen per Ziehen oder Tasten. Die Verwaltungsfilter für Gesellschaft, Sparte, Vertragsversion, Rechnungsart, Sperre und Fehlergrund gelten für die private KA_003-Vorschau. Der Viewer bietet gemeinsame Zeitfilter. Die übrigen Dimensionen benötigen zusätzliche fachliche Freigaben oder ein erweitertes Aggregatformat. Individuelle Planerfüllung, bestätigte Automatisierungsquoten, konditionierte Restlaufzeit und kalibrierte Prognoseintervalle werden nicht als verfügbar geführt.

Technischer Bericht: [P4_TESTPROTOKOLL.json](P4_TESTPROTOKOLL.json). Messwerte: [P4_PERFORMANCE.json](P4_PERFORMANCE.json). Keine Produktivfreigabe. P5 bleibt gesperrt.
