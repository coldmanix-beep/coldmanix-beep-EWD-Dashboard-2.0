# KA_001: Schreibnachweis für segmentierte Vertragsmuster

Stand: synthetischer Entwicklungsnachweis; keine lokale Echtdaten- oder Produktivfreigabe. Der normale KA_001-Wochenlauf und die übrigen offenen Gates aus Issue #40 sind hiermit nicht abgenommen.

Die privaten Zuordnungen werden anhand vollständiger Vertragsschlüssel und globaler Zellnummern sortiert und dedupliziert. Jedes Vertragsmuster wird in privaten Abschnitten mit höchstens zwölf Zellnummern gespeichert. Ein privater Inhaltsdigest gruppiert Vergleichskandidaten; die Zusammenfassung setzt einen vollständigen byteweisen Vergleich voraus. Hashgleichheit allein genügt nicht. Die öffentlichen Datensätze `ka-contract-segment-1` enthalten ausschließlich fortlaufende Musternummer, Segmentnummer und Zellnummern; das Gewicht erscheint nur am Ende eines Musters. Alte unsegmentierte Vertragskohorten bleiben lesbar. Blockabfragen und Integritätsprüfung erkennen unter anderem fehlende Abschlüsse, doppelte Segmente und falsche Reihenfolge. Ein Test prüft die Bereinigung nach einem simulierten Schreibfehler.

## Synthetische Messung

`node --test test/ka053-invoice-write-scale.test.cjs` speist 250.001 Rechnungen tatsächlich in `stageInvoiceCube()` ein. Der unveränderte Test bestand mit 250.001 Rechnungen, zwei Verträgen und 25.000.100 Cent. Seine Freigabeziel-Dateien liegen im Speicher: 87,6 s; maximale Node-RSS 964.804.608 Byte einschließlich Testdaten und Ergebnisziel. Der Wert ist kein Browser-Speichernachweis.

`node --test test/ka053-invoice-write-file-scale.test.cjs` verwendet ein dateibasiertes Ergebnisziel und ein Blockbudget von 65.536 Byte. Bei derselben Fixture bestand die Gesamtabfrage und:

| Auswahl | Rechnungen | Verträge |
| --- | ---: | ---: |
| Strom | 140.616 | 2 |
| Gas | 109.385 | 2 |
| Strom und Turnusrechnung | 70.308 | 2 |
| Gas und Schlussrechnung | 39.077 | 2 |

Die Testausführung prüft auch die Gruppierung nach Sparte und den historischen Stand für Gas und Schlussrechnung. Messung: 100,7 s; höchste Node-RSS 443.428.864 Byte bei einsekündiger Abtastung; größter Ergebnisblock 65.505 Byte; 13.219 Leseaufrufe des Ergebnisziels einschließlich der verschiedenen Abfragen. Diese Prozessmessung umfasst auch Test- und Laufzeitaufwand; sie ist weder exklusiver Heap-Verbrauch noch eine Browsermessung. Die Fixture hat zwei Verträge und belegt keine Laufzeit für sehr viele verschiedene Verträge.

Weitere Prüfungen: 249 Kernfälle; korrelierter BASE-/DELTA-Browserfall und kleiner Wochenlauf; identische Muster mit Gewicht zwei über mehrere Ergebnisblöcke; historische Korrektur; beschädigte und unvollständige Segmentfolgen; Schreibabbruch und temporäre Bereinigung. Die bestehende Obergrenze von 32.768 Blockeinträgen pro Cube-Index bleibt bestehen. Für jedes private Vertragsmuster wird derzeit eine temporäre Datei angelegt; Laufzeit und Dateisystemverhalten bei sehr vielen verschiedenen Verträgen sind gesondert nachzuweisen. Der 150-MB-End-to-End-Lauf auf dem neuen Stand, der reguläre Berechnungspfad sowie die verbleibenden Issue-#40-Gates bleiben offen.
