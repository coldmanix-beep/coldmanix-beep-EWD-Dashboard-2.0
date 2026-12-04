# 0.4.3 · Rechnungsoutput

Dieser Entwicklungsstand setzt auf dem unverändert reproduzierbaren Paket 0.4.2 auf. Für die Anwenderprüfung öffnen Sie START_HIER.html. Die GitHub-Lieferung enthält ausschließlich synthetische Dateien und Ergebnisse.

## Berechnung und Abdeckung

Der Rechnungsoutput nutzt die letzte bekannte Version der Rechnungs-ID aus den historisierten KA_001-Exporten. Gebuchte Rechnungen mit gültigem Rechnungsdatum bis zum Berichtsstichtag zählen zu diesem Datum. Anlagen und vordatierte Rechnungen sind eigene Auswertungen. BASE, DELTA und abweichende gespeicherte Lieferungen sind sichtbar. Der Teiljahresumfang ist am Berichtsstichtag erkennbar. Ein Vertragswert zählt bekannte Vertrags-IDs pro berechneter Periode oder Gruppe genau einmal. Eine Summe über Gruppen kann einen Vertrag mehrfach zählen.

Jahres-, Monats- und ISO-Wochenwerte sind private Neuberechnungen mit veröffentlichten Aggregaten. Der ISO-Wochenfilter berücksichtigt das Wochenjahr und Kalenderwochen über den Jahreswechsel. Die Monats- und Wochenzusammenfassungen verwenden vollständige Zeitfenster bis zum Bekanntheitsdatum. Für Teilintervalle ohne passenden berechneten Zeitraum fehlt der exakte Vertrags- und Medianwert. Perioden ohne nachgewiesenen Stand bleiben offen. Die amtliche Vollständigkeit eines Kalenderjahres sowie identische Vorjahresabdeckung werden aus den bereitgestellten Exportarten allein nicht hergeleitet.

Latenz misst Kalendertage zwischen BIS und Rechnungsdatum. Nur gültige nicht negative Werte gehen in die Kennzahlen ein. Negative Differenzen, ungültige Datumswerte und Abweichungen zur gelieferten Latenz sind ausgewiesen. Der Median nimmt bei gerader Zahl das arithmetische Mittel der beiden mittleren Werte. Die Schwellen über 30, 60 und 90 Tagen sind kumulativ.

## Private Finanzfreigabe

Der private Katalog ermöglicht die Wahl zwischen vorgeschlagener Brutto- und Nettoquelle, die Zuordnung genau zweier Originalbezeichnungen, die Vorzeichen je Zuordnung sowie die Behandlung von Nullbeträgen. Die Freigabe bestätigt die Währung EUR. Entwurf, Freigabe und Rücknahme ergeben unveränderliche, geprüfte Regeldateien im privaten Arbeitsbereich und werden segmentiert gesichert. Eine frühere Ergebnisgeneration enthält ihren früheren Stand. Für die Rücknahme in veröffentlichten Ergebnissen ist eine neue Freigabe erforderlich.

Die lokale Vorschau zeigt die gelieferten Kategorien und exakten positiven sowie negativen Summen auf Centebene. Die Berechnung verwendet ganzzahlige Cent. Abweichende Vorzeichen und andere Kategorien, etwa Storno, sind außerhalb dieser Beträge. Für eine Aufnahme solcher Fälle ist eine fachlich bestätigte Rechenregel nötig. Werte mit feineren Anteilen als Cent werden zur Prüfung ausgewiesen. Das veröffentlichte Volumen addiert die positiven Größen der einbezogenen Forderungen und Guthaben. Es dient weder als Saldo noch als Umsatz. Der Durchschnitt verwendet ausschließlich eingeschlossene Beträge als Nenner. Bei einem Betrag oberhalb des exakt darstellbaren Cent-Bereichs wird die betreffende Kennzahl ausgelassen.

## Offene Anforderungen und REDTEAM

Freigegebene Ergebnisse enthalten weder Originalbezeichnungen noch Vertrags- oder Rechnungs-IDs. Separate Gruppenauswertungen verwenden nur lokal zugeordnete neutrale Gruppencodes. Der gemeinsame Gruppenfilter unterstützt ein freigegebenes Merkmal zur selben Zeit. Kreuzfilter mehrerer Merkmale und frei geschnittene Distinct-Zahlen bleiben offen. Eine vergleichbare Vorperioden- oder Vorjahresreihe setzt einen gesonderten Abdeckungsnachweis voraus. Der vollständige fachliche Zeitvergleich, eine separate unbekannte Gesellschaftsgruppe und klickbasierte globale Chartfilter sind offen. Die vorliegende Ansicht hat interaktive Diagrammwerte, Zoom bei längeren Zeitreihen und Tabellen zur Tastaturbedienung.

Die Cloud-Prüfung deckt weder den firmeneigenen nativen Dateidialog noch Windows/SMB oder die fachliche Betragsfreigabe am lokalen Rechner ab. Vorlage für den lokalen Abgleich sind geprüfte Aggregate aus derselben Population und demselben Stichtag. Frühere Programme müssen mit ihrer passend gesicherten Ergebnisstruktur zurückgesetzt werden.
