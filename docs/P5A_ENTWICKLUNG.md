# Entwicklung und REDTEAM · P5A 0.5.0

Baseline PR #32 / p4/ka-stabilization-0410, exakt `6d2712c0c372faf5bf72bbf513017e466af7de38`. Main blieb `fe4650437a1ce8ba7dff98ff57a43aa62373a9e4`; alle bisherigen Branches/ZIPs/Berichte erhalten. Eigener Folgebranch p5a/lieferantenwechsel-050. Issue #33 samt Anhang A und ausdrücklichem GO vom 05.12.2026 maßgeblich; P4 fachlich abgenommen, keine fehlende Betriebsprüfung daraus erfunden.

## ADR-050-01 · Gemeinsame Engine

Zentralen Exportkatalog, Parser, Queue, Blob-Worker, KaLedger, runWeek, Archiv, Performance-/Backup-/Releasepfad erweitert. Keine zweite Routine-Schreibpipeline. Vier KA-Adapter und alter Cube unverändert fachlich. `types` bleibt der alte vierteilige KA-Katalog, `sourceTypes` ist die vollständige neunquellige Registrierung. Der CSV-Leser hat seine frühere feste 31-Spalten-Grenze durch die exakte Spaltenanzahl des bestätigten Vertrags ersetzt; Feld-/Zeilen-/Datei-/Partitionsschutz bleibt. Keine Header-Toleranz oder SQL-Anpassung.

## ADR-050-02 · Identitäten und Wissen

Hauptobjekt-, Prozess- und Antwortrollen sind typisiert; gleiche ID in verschiedenen Rollen wird nicht gleichgesetzt. Unterschiedliche Kindidentitäten bleiben erhalten. Aufträge zählen eindeutig unabhängig von der Anzahl paralleler Antworten. Intrinsische Kindattribute werden innerhalb einer Datei je typisierter Identität geprüft; widersprüchliche Kindattribute sperren die Datei vor Persistenz. Im Register wird dieselbe Kindidentität aus jüngster deklarierter Kenntnis fortgeschrieben, unabhängig von anderen CSV-Antwortkombinationen. Hauptobjektbezogene Prozess-/Antwortnachweise werden getrennt beschriftet. Abgeleitete EBD-QS-Varianten bleiben im privaten Originalbestand und werden nicht als neue fachliche Antwortzustände interpretiert. Normalisierte Originalfelder und beobachtete Revisionen bleiben privat. Historie wird nach deklarierter Kenntnis, nicht Anlieferreihenfolge gelesen; ältere BASE-Stände überschreiben neuere nicht. DELTA-Abwesenheit löscht keine Registerobjekte. Snapshot-Null und fehlende Beobachtung sind verschieden. Korrektur nutzt unveränderte Hash-/Vorgängerbindung des bestehenden Ledgers.

Neue Berechnung verwendet `lw-050.3`; Zustandspool-Freigaben der früheren Entwicklungsstände `lw-050.1` und `lw-050.2` bleiben unverändert lesbar und sind im Reader als historischer Berechnungsstand gekennzeichnet. Die neue Kindkorrektur-/Ranglogik wird erst bei ausdrücklicher Neuberechnung im Admin wirksam.

## ADR-050-03 · Fachlich sichere Aggregate

LW_002 TAG ist Entstehung, negative/fehlende/ungültige Werte bleiben QS. Alter ist keine Statusverweildauer. Nur die drei bestätigten Prozesse erhalten initial technische/operative Klassen. LW_006 ausschließlich E02 in der Fachpopulation, übrige Zeilen bleiben im privaten Ledger/QS. LW_007 verwendet GPKUWECHSELID; Eingänge sind keine pauschalen Kündigungen. ANZAHL wird nicht als Auftragsgewicht verwendet. Unbekannte Status/Rollen bleiben ungeklärt; fehlende neue Felder nicht verfügbar. Alle fachlichen Ergebnisse benötigen bestätigte kontextspezifische Zuordnungen. Originale EBD und IDs niemals im Viewer.

Snapshotbewegung verwendet identische Filter auf beiden Populationen. Vorbestand + Zugang − Abgang = aktuell; Gruppen-/Filterwechsel sind getrennt von Quellzu-/abgängen. Vorperiod-only Kategorien erhalten. Registerperioden sind abgeschlossene ISO-Wochen/Monate im aktuellen Kenntnisstand; Kalendergrenzen beweisen keine vollständige Exportabdeckung. Gemeinsame ODER-/UND-Filter, exakte Hauptobjekte und gewichtete Histogrammoperatoren, keine Summierung überlappender Distincts oder Mittelung von Medianen.

## ADR-050-04 · Kompakte Zustandspools statt redundanter Historie

Der erste tatsächliche Mehrjahresversuch (156 Wochen / 156.000 Zeilen) erzeugte 111.602.234 Byte öffentlicher LW-JSON-Daten. Das hätte die 64-MiB-Freigabegrenze überschritten; keine Freigabegrenze erhöht. Jetzt werden vollständige anonyme Zustände quellbezogen einmal interniert und gezählte Mitgliedschaftskohorten referenzieren geprüfte Integer-Indizes. Identitäten bleiben privat; Indizes sind wiederverwendete Zustandspositionen, keine Quell-IDs oder ID-Hashes. Reihenfolge, Beobachtung und Referenzbereich werden validiert. Exakte Historie/Filter/Bewegungen bleiben erhalten. Derselbe synthetische Versuch wird nach Änderung erneut gemessen; tatsächliche Vorher-/Nachherwerte liegen im Performancebericht. Keine endgültige Speichertechnologie festgelegt.

Die Snapshotzeitreihe zählt Mitgliedschaften jetzt in einem einzigen Durchlauf; sie berechnet keine vollständigen Alters-/Bestandsabfragen für jeden Tag erneut. Begrenzt zwischengespeicherte Resultate (64 skalare/Populationsergebnisse, acht Trendfolgen je unveränderlicher öffentlicher Quelle) sind flüchtige WeakMaps, kein persistenter Echtdaten-Cache. Vollständige historische Quellnachweise werden bei bewusster Öffnung nachgeladen; der aktuelle Nachweis bleibt direkt sichtbar.

Alle LW-Dateien zunächst bis 64 MiB, 1 Mio. logische Zeilen, 192 MiB normalisiert; gemeinsamer öffentlicher Umschlag bis 64 MiB. Bei Überschreitung sichere Ablehnung und Originalerhalt, keine unvollständige BASE-Aktivierung. Neue größere reale BASE-Daten erfordern einen konkreten Kapazitätsnachweis und bei Bedarf Segmentierung derselben Engine; keine ungeprüfte Limit-Erhöhung. Synthetische Textpolster sind keine Echtdaten-Kompressionsprognose.

## ADR-050-05 · Plattformkonfiguration und Bestandsschutz

Versionierte private ka-platform-Belege enthalten Mappings, Georeferenz und acht Themenverträge. Rückleseprüfung, erwartete Konfigurationsdateien und bestehender gezielter Aktionslock verhindern unbemerkte konkurrierende Änderungen. Konfigurationen in Vollsicherung/Restore-Allowlist aufgenommen; nicht im Viewer. Mappingrevisionen sind von allgemeinen Plattform-/Themenrevisionen getrennt; reine Themennotizen erzeugen keine neue Datenfreigabe. Statusrang wird ausschließlich bei explizit bestätigter ASC/DESC-Richtung innerhalb desselben identifizierten Prozesses aufgelöst. Fehlende Richtung, fehlender Rang, fremde/unbekannte Prozesse oder widersprüchlicher Gleichstand bleiben ungeklärt. Keine Rangzahlen oder Geschäftszuordnungen sind vorbelegt.

Freigegebene Kategorien werden indiziert, nicht pro Zeile gegen den gesamten Katalog gescannt. Produktkandidaten aus Tarif/Vertragsversion/Gesellschaft/Sparte, stabile Mapping-ID, Freigabe/Gültigkeit/Revision und separate Produktfamilie. Nicht erhobene Merkmale bleiben unbekannt.

Ein zusätzlich geprüfter Isolationsfall stellt sicher: Ein neuerer LW-Stand ändert weder KA-Quellstände noch KA-KPI-/Forecast-/Prognosewerte. KA-Businessberechnung erhält ausschließlich KA-Partitionen; LW ergänzt denselben KPI-/Releaseumschlag. Alte Releases ohne LW-Feld bleiben lesbar, keine Umschreibung früherer Freigaben/Freeze.

## ADR-050-06 · Registry, Geo, Themen und Report

Statische KPI- und Widgetdefinitionen von Berechnung/Layout getrennt; tatsächliche KA/LW-Panels registrieren stabile Ansichtsbindungen. Vorhandene KA-IDs und kontrollierte Layoutfunktionen erhalten. Nur registrierte Bindungen, Mindestbreiten/Spans/Versionsprüfung; kein neuer Designer. Lokale Geo-Referenzschnittstelle verlangt Quelle/Version/Lizenz/Attribution und Freigabe, PLZ als Text, PLZ+Ort eindeutig oder ungeklärt. Offline-Punktdarstellung ohne externe Kacheln/Geocoder. Fachaktivierung hängt von bestätigten Exportfeldern und Georeferenzen ab.

TS-001–008 sind echte versionierte Vertrags-/Themenspeichergrundlagen mit lokal speicherbaren Verantwortungen/Prioritäten/Klärungen, keine vollständigen Zukunftsfunktionen. REPORT-001 ist maschinenlesbar und bindet dieselben vorhandenen KPI-/Queryfunktionen; EWD_001 bleibt inaktiv. Kein PDF-, Alert- oder Personalplanungseditor.

## REDTEAM-Befunde und Grenzen

Tatsächlich korrigiert: feste CSV-Spaltenobergrenze; ungültiges statisches Prozesslabel; ungemapptes Statusfragment darf positive Teilzuordnung nicht vervollständigen; Elternattribute nicht nach beliebiger Zeilenfolge auswählen; veraltete Kindzeilen dürfen aktuelle Elternattribute nicht zurücksetzen; spätere LW-Kenntnis darf KA-Prognose nicht verschieben; übergroße redundante öffentliche Historie. Tests zu Manipulation, Mappingüberschneidung, Mehrfachantworten, Wiederanlauf und Altversionen ergänzt.

Offen extern: DATA-01–08 je Abhängigkeit, geschützter lokaler Fachabgleich und Schutzbedarf, Windows Edge/Chrome file:// mit echten Dialogen/Zoom, SMB/ACL/zehn Leser und fehlende RC3.6.2-Referenzregeln. Keine vertraulichen Daten/Protokolle in Cloud. P6/P5B/Designer #28 STOP; kein Merge/Produktivfreigabe.

## Korrelierte Filter und Nachvollziehbarkeit

Öffentliche Zustände enthalten gezählte, typisierte Antwort-/Prozessmerkmale ohne Quell-IDs. UND-Filter auf Feldern derselben Antwortrolle müssen auf dieselbe Antwort passen; Gruppenpaare werden nur aus tatsächlich belegten Merkmalstupeln gebildet. Keine Kombination unabhängiger Status- und Antwortwerte. Fehlende Kindnachweise werden als ausdrücklich leere Rolle geführt, nicht als Antwort gezählt. Alte Freigaben bleiben lesbar; nicht belegbare korrelierte Filter verlangen eine Neuberechnung statt Nullwerte.

Quellenkompatible Fachfilter sind getrennt registriert; nicht unterstützte Filter liefern im KPI-Vertrag nicht verfügbar. Registertage, ISO-Wochen, Monate und deutsche Wochentage werden aus dem bestätigten Ereignisdatum abgeleitet. Zeitreihenauswahl setzt echte Zeitraumfilter. Aktive Filter sind sichtbar und zurücksetzbar. LW-Lieferlücken werden beobachtet, aber ohne bestätigte Pflichtlieferfolge nicht als fehlende Wochen erfunden; KA-Wochenregeln bleiben unverändert. Themen-/Geo-Notizrevisionen allein erzwingen keine neue Datenfreigabe; nur die tatsächliche Mappingrevision ist Teil der Berechnungsgrundlage.

Sichtprüfung: Die Hauptnavigation ordnet sämtliche LW-Unteransichten dem Fachboard Lieferantenwechsel zu. Der finale Zwölf-Ansichten-Browsertest prüft diese aktive Markierung für KA und LW.
