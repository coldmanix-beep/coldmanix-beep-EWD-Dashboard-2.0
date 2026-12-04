# Kundenabrechnung · Fachprofil 0.4.7

Gültig für neue Berechnungen auf Branch `p4/ka-board-optimization`, Issue #23. Kein P5, keine Produktivfreigabe. Die Fachkonzepte der früheren Versionen bleiben als Historie erhalten.

## Fachliche Populationen

| Bereich | Grundlage | Zeit und Auswahl | Maße |
|---|---|---|---|
| Übersicht | vier voneinander unabhängige Quellen | eigener letzter Quellstichtag je Bereich; Output laufendes Quelljahr, Forecast verbleibendes Kalenderjahr | keine Summe verschiedener Granularitäten |
| Rechnungsoutput | letzter bekannter Datensatz pro Rechnungs-ID, gebucht, Rechnungsdatum bis KA_001-Quellstichtag | tatsächliche Rechnungstage; Jahr, Monat, ISO-Woche, Tag; ursprüngliche Anlagezeit bleibt separate Registry-Analyse | Rechnungen, eindeutige Verträge, Finanzwerte, Latenz |
| Überfällige Aufträge | eindeutige Auftrags-ID im beobachteten KA_003-Stand | echte Snapshots; Tag oder letzter Stand je ISO-Woche; explizit früherer Vergleich | Bestand, Verträge, Bewegungen, Alter, Fristüberschreitung, Sperren |
| Buchungsmonitor | eindeutige Rechnungs-ID im KA_006-Stand | eigene echte Snapshots und früherer Vergleich; Alter seit Anlage | nicht gebuchte Rechnungen getrennt von bestätigten Fehlerstatus |
| Abrechnungsforecast | gespeicherte gewichtete Vertragsgruppen | Planstichtag getrennt von Zieljahr/-monat/-woche/-tag | Termingewicht je Ereignis, Vertragsgewicht einmal je gefiltertem Zeitraum |
| Bestandsprognose | tatsächlich berechnetes Modell oder gespeichertes Szenario | Modellstand, unveränderliche eingefrorene Version und deren Horizonte | Ausgangsbestand, Zu-/Abgänge, Fortschreibung, späteres Ist |

## Quellfelder und bestätigte Zuordnungen

| Quelle | Gesellschaft | Sparte | Version | weitere Dimensionen | Zeit |
|---|---|---|---|---|---|
| KA_001 | LIEFERANT | VERTRAGSART | VERTRAGSVERSION | RECHNUNGSART, Gutschrift/Forderung | RECHNUNGSDATUM; ANGELEGTAM separat |
| KA_003 | Gesellschaft | Sparte | VertragVersion | Rechnungsart, Fehlergrund, Abrechnungssperre, Abrechnungsmonat | Dateiname; Abrechnungsdatum für Alter; Überfällig Am für Fristüberschreitung |
| KA_006 | LIEFERANT | VERTRAGSART | VERTRAGSVERSION | RECHNUNGSART, FEHLERGRUND, RECHNUNGSSTATUS | Dateiname; ANGELEGTAM für Alter |
| KA_005 | nicht geliefert | VERTRAGSART | VERTRAGSVERSION | ABLESEART, FRIST, ANZAHL_VERTRAEGE, VERTRAGSBEGINN, VERTRAGSENDE | Dateiname für Planstand; erzeugtes Datum für Zieltermin |

Belief_S = Strom, Belief_G = Gas. Direkte KA_003-Sparten einschließlich Dienstleistung bleiben erhalten. Nicht bestätigte Vertragsarten werden nicht aus ihrem Namen geraten. JVA = Turnusrechnung, SR = Schlussrechnung. Weitere freigegebene Rechnungsarten bleiben erhalten. Gesellschaft, Version und Ableseart haben keine A–D-Begrenzung. Lokale frühere Zuordnungen bleiben wirksam und können explizit zurückgezogen werden.

Original-Fehlertexte bleiben privat, bis im KPI-Katalog eine lokale Freigabe mit zulässiger öffentlicher Bezeichnung gespeichert wurde. Leere und nicht freigegebene Gründe sind getrennt. Labels mit Steuerzeichen, HTML, E-Mail, URL oder langen möglichen Personenschlüsseln werden gesperrt bzw. erfordern eine unkritische fachliche Bezeichnung. Diese heuristische Prüfung ersetzt keine interne Datenschutzprüfung. Quell-IDs und Originalzeilen werden niemals veröffentlicht.

## Finanzdefinition 2

Rechnungsvolumen = SUMME GESAMTRECHNUNG aller centgenau gültigen Gesamtbeträge. Ein gültiger Nullbetrag zählt zum Nenner. Klassifikation ist für das Gesamtvolumen ohne Bedeutung. Durchschnitt = Volumen / Anzahl gültiger Gesamtbeträge.

Forderung = −SUMME RESTBETRAG für Originalklasse Forderung. Guthaben = SUMME RESTBETRAG für Originalklasse Guthaben. Keine ABS-Umwandlung; ungewöhnliche Vorzeichen bleiben signiert enthalten und erhalten einen Qualitätszähler. Klassifizierte Rechnungsanzahl und gültige Betragsanzahl sind getrennt. Fehlt bei vorhandenen klassifizierten Rechnungen jeder gültige Restbetrag, ist der Betrag nicht verfügbar. Gibt es keine Rechnung der Klasse, ist deren Beitrag echte Null. Fehlende Gesamtbeträge sind keine Nullbeträge. Große Summen werden nur innerhalb sicherer Ganzzahlgrenzen verarbeitet; sonst stoppt die Freigabe.

Das ist kein aktueller Forderungs-/Inkassobestand. Forderung plus Guthaben ist nicht gleich Rechnungsvolumen.

Alte Releases bleiben bytegleich. Reportformat 1 verwendet die damalige gemeinsame lokal bestätigte Betragsbasis und deren Vorzeichen-/Nullregeln. Der neue Viewer kennzeichnet diese historische Definition ausdrücklich; im Altformat wurde der konkrete Basisname nicht in jedem Release mitgespeichert und wird daher nicht nachträglich behauptet. Private Regeldateien bleiben der lokale Nachweis. Reportformat 2 trägt `ka-0.4.7-finance-v2`; der numerische alte Revisionszähler wird nicht als semantische Versionskennung verwendet.

## Exakte Filtergrundlage und Sicherheitsentscheidung

Reportformat 2 ergänzt die bestehende Registry-Zeitreihe um `cube`, einen validierten öffentlichen Aggregatvertrag. Der Viewer bekommt ausschließlich:

- beobachtete Quellstichtage und endliche Planhorizonte;
- beobachtete gemeinsame Gruppenzellen aus Datum, erlaubten fachlichen Dimensionen und aggregierten Summen;
- gezählte Latenz-/Altershäufigkeiten pro Zelle;
- gezählte Mitgliedschaftsmuster über numerische Zellenindizes für Verträge, Bestandsobjekte und gewichtete Gruppen.

Private IDs werden ausschließlich im Admin zum Aufbau der Muster verwendet und anschließend entfernt. Keine Quell-IDs, Hashes von IDs, Rechnungsnummern, Betrags-Einzelzeilen oder Rohfehlertexte im Release. Mehrere identische Muster werden zusammengezählt; auch eine Aggregatgruppe mit Häufigkeit eins bleibt ohne Quellschlüssel. Numerische Fehler-/Status-Gleichheitsmuster beginnen je Muster neu bei null; sie sind keine quellenweiten Fehlerkennungen. Damit bleiben auch Wechsel nicht freigegebener Gründe exakt zählbar, ohne deren Texte weiterzugeben. Buchungsindizien werden als gezählte beobachtete Zeitbezüge gespeichert.

AND zwischen Dimensionen, OR innerhalb einer Auswahl. Die zweite Gruppierung ist unabhängig von der Filterwahl; zwei identische Gruppierungen sind gesperrt. Auswahlwerte werden unter den übrigen Filtern neu ermittelt. Vertragszahlen und Gewichte entstehen aus Vereinigungen der gezählten Mitgliedschaften, nicht aus addierten Gruppen-Distincts. Median verwendet die mittleren Rangpositionen, P90 den nächsthöheren empirischen Rang aus der gemeinsamen Häufigkeitsverteilung. Keine Mittelwerte von Mittelwerten. Latenzklassen 0–7, 8–30, 31–60, 61–90, >90. Historische Format-1-Klassen behalten ihre ursprüngliche Bedeutung.

Es wird kein kartesisches Produkt aller möglichen Kombinationen materialisiert. Ein begrenzter flüchtiger Abfragecache verwendet nur öffentliche Aggregate. Gemeinsame Zellindizes besitzen ausschließlich innerhalb ihres unveränderlichen Releases Bedeutung. Ein geändertes Label oder Mapping erzeugt eine neue veröffentlichte Definition; alte Kataloge bleiben unverändert.

Die Paketgrenze wird einheitlich auf 64 MiB angehoben, einschließlich der JSON-Hüllstruktur. Maximal 250.000 beobachtete Zellen je Quelle, 5.000 Stichtage und 1.000.000 gezählte Muster je Musterart. Überschreitungen stoppen vor dem Marker, ohne stille Kürzung. Größere betriebliche Bestände benötigen eine gemessene Kapazitätsentscheidung, keine pauschale Skalierungszusage. Drei Jahre mit 156.000 synthetischen Snapshot-Zeilen werden separat gemessen.

## Zeit- und Filtervertrag

| Bereich | Fachliche Filter | Gruppierung | Besonderheiten |
|---|---|---|---|
| Übersicht | keine scheinbaren gemeinsamen Filter über inkompatible Quellen | vier Quellbereiche | Stichtage separat; Details über Navigation |
| KA_001 | Gesellschaft, Sparte, Version, Rechnungsart, Forderung/Guthaben | zwei verfügbare Merkmale | Jahr/Monat/KW/Tag nur aus Rechnungspopulation |
| KA_003 | Gesellschaft, Sparte, Version, Rechnungsart, Fehlergrund, Auftragsalter, Fristüberschreitung, Sperre, Planmonat | zwei verfügbare Merkmale | Snapshots ausschließlich beobachtet; Planmonat unabhängig vom Snapshotdatum |
| KA_006 | Gesellschaft, Sparte, Version, Rechnungsart, Fehlergrund, Buchungsstatus, Alter seit Anlage | zwei verfügbare Merkmale | Statuswechsel derselben ID kein neuer Quellschlüssel |
| KA_005 | Sparte, Version, Ableseart, Frist, Fristart, Fristfrequenz | zwei verfügbare Merkmale | keine Gesellschaft; Planstand getrennt; Qualitätsfehler gehören zum Planstand, nicht zu einem erfundenen Fälligkeitstag |
| Bestandsprognose | tatsächlich gespeicherte Modell-/Forecastversion | nur berechnete Gesamtpopulation | keine scheinbare Gesellschaftsfilterung eines ungefilterten Modells |

Monat und ISO-Woche werden über ihr tatsächliches Datumsintervall geschnitten; KW wird mit ISO-Wochenjahr angezeigt. Ungültig gewordene Auswahl wird sichtbar zurückgesetzt. Die Suche schränkt angezeigte Filterwerte ein. Ein Reset führt zur Ausgangsauswahl zurück. Diagrammbalken der frei gewählten Gruppierung bzw. Output-Zeitkurven erlauben Drilldown. Keine Forecast-Ankerdaten als Rechnungstage. Fehlende Snapshots sind nicht null; ein beobachteter leerer Snapshot ist echte Null.

Forecast: vollständig berechnete Nullmonate im endlichen Horizont sind auswählbar, ohne dafür einen fiktiven Beobachtungstag anzubieten. Nächste Fälligkeit liegt nach dem Planstichtag und berücksichtigt die aktuelle Auswahl. Gewichte mit Fälligkeit sind pro gefiltertem Zeitraum einmalig; Termine können wiederkehren. Pro Planstand wird ein endlicher Horizont vom Jahresanfang bis Ende des übernächsten Kalenderjahrs aufgebaut. Eine Vertragslaufzeit bis 4999 erweitert diesen Horizont nicht.

## Fachliche Bewegung und Modelle

Gleiche Filter auf beide Snapshotpopulationen. Die Bewegungsbilanz unterscheidet Eintritt/Austritt aus der Auswahl, tatsächlich im Vergleich neue/entfallene IDs, Filterwechsel, erstmals Beobachtete und Wiederkehrer. Alter seit Auftrag und Fristüberschreitung sind getrennt. Negative/fehlende Alterswerte bleiben eigene Gruppen und gehen nicht als gültige Alterstage in Durchschnitte ein. Fehlergrund- und Statusvergleiche beruhen auf derselben ID, keine Addition von Statuswechseln zum Rechnungsbestand.

KA_003 → KA_001: Auftrags-ID und Vertrag müssen passen; Rechnung muss zum jeweiligen historischen Stand bekannt, gebucht und zeitlich plausibel sein. Lifecycle unterscheidet jemals beobachtet, offen, Buchungsindiz, ungeklärt entfallen und offen plus Indiz. Ein Wegfall ist kein Erledigungsbeweis.

KA_003 ↔ KA_006: nur gemeinsamer Snapshotstichtag, Auftrags-ID und Vertragskontrolle. KA_006 → KA_001: Rechnungs-ID plus Auftrags-/Vertrags- und Zeitkontext. Fehlt die passende Quelle, ist nur der betroffene Nachweis nicht verfügbar. KA_005 bleibt ein gewichteter Planmonatsvergleich; keine individuelle ID-Verknüpfung oder erfundene Erledigungsquote.

Offenes Vertragsende 31.12.4999 wird automatisch regulär im endlichen Planungshorizont behandelt. FRIST unendlich bleibt ungültig. FIX/SA folgen der bestätigten Datumsfrist, Monatsende ist monatlich. Keine unbegründeten Sonder- oder Schlussrechnungstermine.

Bestandsprognose: vorhandener beobachtungsbasierter Ein-Wochen-Ausblick, manuelle Szenarien und Rechnungsausgangsmodell bleiben erhalten. Freeze speichert tatsächliches Profil, wirksames openEnd=true, Finanzdefinition, Planwahl/-datum, Partitionprüfsummen, Modell-/Mappingrevisionen, Trainingsgrundlage, KPI-Versionen und Szenarioparameter im privaten unveränderlichen Beleg. Die öffentliche Prognose enthält ausschließlich geprüfte Aggregate. Ein späterer Ist-Vergleich verwendet echte spätere Beobachtungen; fehlende Ist-Wochen bleiben leer. Das zusätzliche mehrmonatige empirisch kalibrierte Modell ist nicht Bestandteil dieser Lieferung.

## Betriebsgrenzen

Keine Produktivfreigabe, P5 gesperrt. Interne Echtdatenprüfung ausschließlich im freigegebenen Firmenbereich. Cloud-Nachweise sind synthetisch; Windows file://, nativer Ordnerdialog, SMB, ACL, zehn Leser, nativer Browserzoom und fachlicher Echtdatenabgleich sind getrennt zu bestätigen. Layout-Aufnahmen verwenden 100 % sowie ausdrücklich dokumentierte CSS-Layoutskalierung 125 %, keine erfundene Windows-Zoomabnahme.
