# 0.4.5 · Forecast und eingefrorene Bestandsvergleiche

## Terminplanung und Prognosen

Die Terminplanung berechnet aus dem letzten bekannten KA_005-Plan die gültigen gewichteten Termine. Das Termin-Gesamtgewicht summiert alle erzeugten Termine. Das Vertragsgewicht zählt jede Quellgruppe mit mindestens einem Termin im bezeichneten Zeitraum einmal. Die Planmonate und ISO-Wochen werden aus den tatsächlichen Termintagen gebildet. ISO-Wochen über einer Monatsgrenze erscheinen mit ihrem jeweiligen Monatsanteil. Für gleich große Spitzenperioden erscheint die erste Periode.

FIX und SA verwenden die reguläre Datumslogik. Monatsende liegt im letzten gültigen Tag des jeweiligen Vertragsmonats. Die private Fristprüfung zeigt alle gelieferten Originaltexte, Status, Quellzeilen, vorhandenes Vertragsgewicht und erzeugtes Termingewicht. Unendliche, unklare und offene Vertragsgrenzen bleiben außerhalb der Terminmenge. Fachlich bestätigte KA_005-Zuordnungen für Sparte, Vertragsversion und Ableseart werden versioniert lokal erfasst. Unbestätigte Gruppen erscheinen separat. Ein Klick in die Zeitreihe übernimmt den ausgewählten Zeitraum für das Fachboard. Alternativ wählen Anwender den Diagrammwert mit der Tastatur und nutzen „Zeitraum übernehmen“. Eine Jahresfrist oder Monatsendfrist allein begründet noch keine Rechnungsart. Eine Schlussrechnung am Vertragsende erfordert eine eigene fachliche Bestätigung.

Terminplanung, Rechnungsausgang und Bestandsentwicklung sind getrennte Größen. Der Rechnungsausgang verwendet die erfasste Latenzverteilung geeigneter gebuchter Rechnungen. Der historische Plan-Ist-Vergleich stellt Sollterminen bekannte Rechnungen aus derselben BIS-Kohorte gegenüber. Der Rückstandsverlauf beruht bei vorliegenden Eingaben auf einem als Szenario gekennzeichneten Wochenmodell. Zusätzlich steht bei lokal gesetzten Mindestwerten ein beobachtungsbasierter Ein-Wochen-Ausblick zur Verfügung. Er verwendet nur exakt sieben Tage auseinanderliegende Snapshots. Die segmentbezogene beobachtete Abgangsquote (Abgänge geteilt durch anfänglichen Bestand) wird auf den aktuellen Bestand derselben Fristalter-, Fehler- und Sperrgruppe angewendet. Fehlt für eine besetzte Gruppe die vereinbarte Mindestabdeckung, bleibt der gesamte Ausblick offen. Die Zugänge bleiben eine explizite Szenarioeingabe. Ausgangsbestand, angenommene Zugänge, erwartete Abgänge und die eingegebene Kapazität bestimmen den Folgestand. Es wird keine automatische Erledigung aus dem Abgang, keine Ableitung von Mitarbeiterleistung und keine Gleichsetzung von Planrest und Rückstand vorgenommen.

## Gespeicherte Prognosen

„Prognose einfrieren“ speichert die tatsächlich berechneten Zeitreihen und ihre Herkunft. Private Belege halten Programm- und KPI-Versionen, Berichtsstichtag, referenzierte Partitionen, Planwahl, Zuordnungs- und Modellrevision, angenommene Kapazitätswerte sowie die verwendete Latenzverteilung fest. Die Namen bleiben privat. Die Freigabe enthält eine geprüfte technische Kennung und ausschließlich die für den Viewer zulässigen Aggregatwerte. Ein Restore übernimmt die vorhandenen Belege bytegleich. Die aktuelle Oberfläche verwaltet bis zu 64 gespeicherte Prognosen.

Verglichen wird das eingefrorene Bestandsszenario mit der später erfassten Ist-Beobachtung in derselben ISO-Woche. Ist-Stichtag, Differenz und absoluter Fehler stehen daneben. Wochen ohne spätere Beobachtung bleiben leer. Der Vergleich bleibt auf den Gesamtbestand beschränkt. Der View zeigt für Gruppenfilter einen Hinweis. Das System vergleicht eine Teilmonatsprognose nicht mit einer vollen Monats-Ist-Summe. Vergangene Freigaben enthalten den zum damaligen Veröffentlichungszeitpunkt gültigen Satz eingefrorener Prognosen.

## Offene Anforderungen aus Issue #19

- Eine über eine Woche hinaus automatisch kalibrierte Rückstandsprognose mit bedingter Restlaufzeit, separat validierter Reifeprüfung und geeigneten KA_006-Buchungsindikatoren bleibt offen. Der Ein-Wochen-Ausblick misst Bestandsabgänge. Eine Abgangsquote ist keine Erledigungsquote.
- Fachlich bestätigte Rechnungsarten für jährlichen und monatlichen Turnus, Schlussrechnungen, Sonderintervalle und neue Erledigungsregeln fehlen. Die Ansichten zeigen die vorhandene Fristlogik. Die Rohwerte sind lokal prüfbar.
- Gemeinsame Kreuzfilter mehrerer Dimensionen, eine vollständige Fehlergrund-Kreuzanalyse sowie ein abgesicherter Vorperioden- und Vorjahresvergleich einschließlich Zeitabdeckung sind offen. Die Detailberichte der vorherigen Lieferstufen führen die verbleibenden Unterschiede auf.
- Windows-Dateistart, OEM-Richtlinien, ACLs, Netzlaufwerk, parallele Leser und Fachabnahme mit Echtdaten bleiben betrieblich offen. Der Prüfstand verwendet Chromium mit Loopback und browserverwalteten Ordnern. Ein geprüftes Firmenlaufwerksprotokoll liegt nicht vor.

Die Aufnahmen zeigen die fünf KA-Sideboards bei 1366 × 768 und 1920 × 1080 sowie bei einer auf 125 % gesetzten CSS-Skalierung in Chromium. Die Firmenprüfung mit nativer Browser-Skalierung kann davon abweichen.

P5 bleibt gesperrt. Der Entwicklungsbranch bleibt ein Entwurf zur Prüfung. Es liegt keine Produktivfreigabe vor.

## Gemessene Größen

Der Drei-Jahres-Lauf verarbeitete 156 Wochen mit 56.472 synthetischen Zeilen und 624 logisch gespeicherten Lieferungen. Beim Lastlauf lagen 118.980 Zeilen in 36 Wochen vor. Der Node-Test verarbeitete eine 72.500.907 Byte große KA_001-BASE-Datei mit Wiederöffnung und segmentiertem Restore. Die Messdaten trennen erzeugte CSV-Größen, tatsächlich geschriebene und gelesene Partitionen und die Größe der Freigabe. Die Benchmarks liefen parallel zu Browserprüfungen im lokalen Linux-Dateisystem der Cloud. Betriebswerte für SMB und Firmenrechner stehen weiterhin aus. [Messwerte](P45_PERFORMANCE.json)
