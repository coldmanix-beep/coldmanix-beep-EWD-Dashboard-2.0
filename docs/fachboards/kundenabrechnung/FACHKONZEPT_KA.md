> Technischer Standard ab 0.4.8: [zentraler Exportvertrag](../../EXPORTVERTRAG.md) und [Auftragsrahmen aller Fachboards](../../FACHBOARD_AUFTRAG_STANDARD.md) sind verbindlich. Bestehende fachliche Regeln bleiben erhalten; keine zusätzliche Import Engine.

# DASHBOARD 2.0 | Fachboard Kundenabrechnung | 1.0

Stand: 03.12.2026. Fachlich abgestimmter Entwicklungsentwurf, nicht produktiv abgenommen. Zielrepository `coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0`; Basis P3.1/PR #12 (0.3.1). Diese bereinigte Repository-Fassung enthält keine operativen Ergebniswerte. Produktive Kontrollwerte bleiben ausschließlich im genehmigten lokalen Fachtest.

## 1. Ziele und verbindliche Entscheidungen

Management und operative Steuerung fuer Strom/Gas: Output, Rueckstand, Buchungsmonitor, Forecast und Einsatzplanung. Historische Vergleiche KW/Monat/Quartal/Jahr; alle Kennzahlen mit Quelle, Stichtag, Einheit und Datenqualitaet.

1. Output: Rechnungsdatum, nicht ANGELEGTAM. Vordatierte gebuchte Rechnungen getrennt ausweisen, nicht in Ist bis Stichtag einrechnen.
2. Auftragsalter ab Abrechnungsdatum und Fristueberschreitung ab Ueberfaellig Am separat.
3. Prognose als eigener Rechnungsstatus/Widget; kein Fehler per Default.
4. FRIST = Abrechnungsstichtag.
5. FIX und SA wie Standardfristen, Originalpraefix erhalten.
6. Abrechnungsintervalle separat; zum Monatsende jeden gueltigen Monat einen Termin erzeugen.
7. KA_003 und KA_006 sind vollstaendige Snapshots.
8. Abrechnungssperren im Gesamtbestand enthalten, separat ausweisen; bearbeitbar nicht automatisch mit ungesperrt gleichsetzen.
9. Personalleistung: manuell erledigte Faelle und Bearbeitungszeit nach Fehlergruppe; mangels Daten als gesonderte manuelle Eingaben/kuenftige Quelle.
10. Rechnungsarten nicht ungeprueft zusammenfuehren. Rohwerte JVA, SR, Turnusrechnung, Schlussrechnung; fachlich bestaetigter versionierter Mappingkatalog mit unbekanntem Status.
11. Automatische/manuelle Rechnungserstellung nicht unterscheidbar. Keine automatische Ableitung von Mitarbeiterproduktivitaet oder Automatisierungsquote aus KA_001.
12. Forecast-Gesellschaft nur ueber bestaetigte eindeutige Zuordnung; mehrdeutige/nicht zuordenbare Vertragsgruppen sichtbar. Keine Aufteilung nach geratenen Anteilen.

## 2. Importvertraege

CSV Semikolon, UTF-8/BOM bzw. kontrollierte alternative Kodierung mit sichtbarer Warnung; gequotete Felder, deutsche Datums-/Dezimalformate, IDs als Strings, fehlende Werte null/unknown. Datum ohne UTC-Shift; Europe/Berlin; ISO-KW mit ISO-Wochenjahr aus Datum berechnen und exportierte Jahres-/KW-Angaben validieren. Stichtag aus Dateinamen mit Importbestaetigung, nicht Uploadzeit. Suffixe wie (1)/(2) tolerieren. Dateihash plus fachlicher Schlüssel/Stichtag; identischer Import no-op. Abweichender Inhalt desselben Stichtags nur als versionierte, bestaetigte Korrektur; abhängige Aggregate/Bewegungen neu rechnen. Fehlende Pflichtfelder, widerspruechliche IDs und unbekannte Formate blockieren Freigabe. Gleicher Stichtag nicht addieren. Vollstaendigkeit und Ausreisser pruefen. Import atomar: Vorschau, QS, Freigabe, unveraenderter alter Stand bei Fehler. Keine stillen Drops.

| Quelle | Grain/Schluessel | Zeitlogik |
|---|---|---|
| KA_001 BASE/DELTA | Rechnung: RECHNUNGSID | Upsert; letzte fachlich gueltige Version je ID nach Quellstichtag/Freigabe; kein Ueberschreiben durch aeltere Datei. Versionshistorie und Exporttyp erhalten. |
| KA_003 | Stichtag + AbrechnungID | Vollbestand, historisieren |
| KA_006 | Stichtag + RECHNUNGSID | Vollbestand, historisieren |
| KA_005 | Stichtag + kanonische Kombination aller 6 Dimensionen | Aggregierter Vollstand; ANZAHL_VERTRAEGE summieren, keine Zeilenzahl als Vertragsmenge. Rohzeilen/Importherkunft behalten; identische Gruppen kontrolliert aggregieren. |

KA_001 Pflichtspalten fuer Kernlogik: RECHNUNGSID, ABRAUFTRAGID, VERTRAGSID, RECHNUNGSDATUM, RECHNUNGSSTATUS, VON, BIS, RECHNUNGSART, VERTRAGSART, VERTRAGSVERSION, LIEFERANT, EXPORT_TYP. Weitere Originalfelder: ANGELEGTAM, JAHR, KALENDERWOCHE, RECHNUNG, GESAMTSUMME, GESAMTSTEUERN, GESAMTRECHNUNG, RESTBETRAG, VERTRAG, VERTRAGSBEGINN, VERTRAGSENDE, Gutschrift/Forderung, EXPORT_GRUND, LATENZ_RECHNUNG_TAGE, LATENZ_NACH_ANLAGE_TAGE. Betragsvorzeichen fachlich pruefen; keine Gleichsetzung mit Umsatz/Ertrag.

KA_003 Originalspalten: VertragFS, VertragID, VertragBeginn, VertragEnde, VertragVersion, Gesellschaft, Sparte, AbrechnungID, Rechnungsart, Abrechnungsmonat, Abrechnungsdatum, Überfällig Am, Überfällig IN Wochen, Abrechnungssperre, Fehlergrund, Überfälligkeit IN Tagen, Überfällig in Monaten. Fehlergrund leer als OHNE_FEHLERGRUND. Datumsbasis neu berechnen statt exportierte Altersklasse blind verwenden. ISO-Stichtag minus Abrechnungsdatum bzw. Überfällig Am; negative Fristdifferenz als Datenqualitaetsfall/noch nicht ueberfaellig ausweisen, nicht absolut setzen.

KA_006: entsprechend KA_001 mit ANGELEGT_JAHR, ANGELEGT_KW statt JAHR/KALENDERWOCHE und FEHLERGRUND. Statuswerte original erhalten: Buchungsdaten fehlerhaft, Prognose, Entwurf, für Buchung, Buchungsdaten geprüft, geprüft hat Fehler, geprüft_OK. Regelbasiertes Fehlertextmapping (priorisierte Muster, Trefferkontrolle, unbekannt, Version). Keine personenbezogenen Originalfehlertexte in Anwenderpaket.

KA_005: ANZAHL_VERTRAEGE, VERTRAGSBEGINN, VERTRAGSENDE, VERTRAGSART, VERTRAGSVERSION, FRIST, ABLESEART. Ganzzahlige nichtnegative Gewichte. 31.12.4999 als technisch darstellbaren Kandidaten fuer offenes Ende behandeln (Quelle erhalten; Semantik vor Freigabe bestaetigen). Keine IDs, keine individuelle Verknuepfung.

## 3. Kennzahlen und Verknuepfungen

- Output = COUNT DISTINCT RECHNUNGSID mit Status Gebucht und Rechnungsdatum im gewaehlten Zeitraum, bis Berichtsstichtag und mit Datenstandbezug. Zukuenftig datierte gebuchte Rechnungen separat. Angelegte/Buchungszeit nicht gleich Rechnungsdatum. Summen nur ueber disjunkte Perioden/IDs. Geldwerte nur nach validierter Vorzeichen-/Waehrungslogik.
- Rueckstand = eindeutige AbrechnungID im letzten vollstaendigen Snapshot <= Berichtsende. Keine Summe der Bestandsstaende. Altersverteilung ab Abrechnungsdatum und ab Überfällig Am getrennt, Grenzwerte konfigurierbar.
- KA_006 Gesamt = eindeutige RECHNUNGSID; Fehler = Status Buchungsdaten fehlerhaft oder geprüft hat Fehler; Prognose separat. Entwurf, fuer Buchung, geprueft etc. getrennt; keine automatische Fehlerannahme.
- Join KA_003.AbrechnungID = KA_001/KA_006.ABRAUFTRAGID; KA_006.RECHNUNGSID = KA_001.RECHNUNGSID. Kardinalitaet 1:n zulaessig; vor Summierung auf gewuenschte Einheit aggregieren. Vertrags-ID nur fuer Kontext, nicht als eindeutiger Auftragsabschluss. Gemeinsamer Bestand als DISTINCT Auftrags-ID in Vereinigung; Rechnungen ohne Auftrags-ID separat, nicht mit leeren IDs matchen.
- Entfallener Auftrag mit passender gebuchter Rechnung = Buchungsindiz. Nachgewiesene zeitliche Erledigung nur mit passendem Ereigniszeitpunkt/Exportbeobachtung; Datum der Buchung fehlt, Rechnungsdatum nicht gleich Buchungsdatum. Bestandsabgang != Erledigung. Mehrere Rechnungen pro Auftrag nicht mehrfach als erledigte Auftraege zaehlen.

## 4. Bewegungslogik je Kalenderwoche und Fehlergruppe

Je konsekutivem freigegebenen Snapshotpaar A/B: Neu = B\A, Entfallen = A\B, Fortbestand = A∩B, Fehlerwechsel = Fortbestand mit veraendertem Fehlergrund. Wiederkehrend = neu im Paar, bereits in einem frueheren Snapshot vorhanden. Fuer Gruppe g:
Endbestand(g) = Anfang(g) + Neuzugang(g) + Wechsel hinein(g) - Abgang(g) - Wechsel hinaus(g).
Gruppenwechsel gleicht sich global aus. Abgang kann mit Rechnungsnachweis angereichert werden; unbekannt bleibt unbekannt. Rohfehler und normalisierte Gruppe getrennt zaehlen; Katalogversion fuer beide Zeitpunkte identisch anwenden bzw. Re-Klassifizierung ausweisen. Stichtage, ISO-KW, Intervalllaenge sichtbar; fehlende KW als Luecke, keine Nullwerte und keine erfundene Verteilung. Mehrere Snapshots in einer KW: letzter freigegebener als Wochenbestand; Wochenbewegung zwischen Wochenendstaenden, optional feinere Bewegungen separat. Monats-/Jahresbewegungen als beobachtete Uebergaenge der gewaehlten konsistenten Kadenz; nicht mit Endpunktdifferenz verwechseln. Reentry zaehlt als neuer Zugang im Paar, aber nicht als erstmals gesehen. Analoge Logik fuer KA_006 Status/Fehler auf RECHNUNGSID. Keine Kausalitaet aus Fehlerwechsel ableiten.


## 5. Abrechnungstermine und Forecast-Kohorten

Terminerzeugung je Snapshot und Gruppen-Gewicht: regulär `zum DD.MM.`, FIX/SA gleich behandeln (Praefix erhalten); `zum Monatsende` fuer jeden Monatsletzten inklusive Schaltjahr, soweit VERTRAGSBEGINN <= Termin <= VERTRAGSENDE. Jährliche Fristen nur im jeweiligen Jahr erzeugen; `zum 28.02.` bis fachlicher Bestaetigung als fixer 28.02. (nicht implizit Monatsende). Separate Intervallregeln. Vertragsende begrenzt Turnustermine; Schlussrechnung als getrenntes Szenario am Vertragsende erst nach Bestaetigung, kein automatisches Doppeltzaehlen bei Ende am Turnustermin. `unendlich` ist ein Datenqualitaetsfehler, gewichtet separat ausweisen und ausschliessen; zum Monatszweiten und andere Sonderfristen in nicht terminierbarer Menge ausweisen, bis freigegebene Regeln vorliegen. Neue Vertraege/Kuendigungen nur aus neuen Stichtagen oder klar gekennzeichnetem Szenario, kein erfundenes Wachstum. Ableitung Gesellschaft nur eindeutig bestaetigt und zeitlich versioniert; unbekannt/mehrdeutig eigenes Segment.


## 6. Plan-Ist und Historisierung (KA-W065/072)

Planversion je Snapshot unveraenderlich speichern; Planwahl: urspruenglicher freigegebener Plan fuer Kohorte, letzter vor Monatsbeginn, aktuellster, expliziter Stichtag. Kein Lookahead; keine historische Planaussage vor erstem gespeicherten Snapshot. Rueckrechnung nur als solche kennzeichnen. Plan-Kohorte = Abrechnungsstichtag (Terminmonat, Sparte, freigegebene Rechnungsart/Intervall und andere kompatible Dimensionen). Ist-Kohorte = BIS (nicht Rechnungsdatum), Status Gebucht, Rechnungsdatum <= Berichtsstichtag, aus dem damals verfuegbaren Datenstand. Ist auf eindeutige Vertrags-/Perioden-Kombination nur mit fachlich bestaetigter Regel (VON/BIS, Rechnungsart, Korrekturen/Storno). Kein Mehrfachzaehlen einer Planposition; ohne bestaetigte Intervall-/Korrekturlogik Ist als Rechnungsanzahl mit Hinweis, kein nachgewiesener Erfuellungsgrad. Vertrag fuer KA_005 nicht aufloesbar; aggregierte Annaeherung, kein individueller Erledigungsnachweis. Abweichungen/Mehrmengen sichtbar, nicht auf 100% kappen; rechnerische Restmenge max(0,Plan-Ist), Uebererfuellung max(0,Ist-Plan), Nenner 0 = n/a. Nur vergleichbare Filter/Dims zulassen. Separate Rechnungsausgangs-Zeitachse nach Rechnungsdatum. Verbindlicher Plan-Ist-Test: Plan 100, 60 passende Ist, Rest 40; spaetere Rechnung BIS Dez / Rechnungsdatum Jan zaehlt zum Dezember-Erfuellungsmonat und Januar-Output. KA_003/006 koennen nicht ohne individuelle Plan-IDs als exakt offener Planbestand abgezogen werden.

## 7. Bestandsforecast und Einsatzplanung

Zwei Teilmodelle getrennt: geplante Abrechnungsstichtage (KA_005) -> erwartete Rechnungsausgaenge (KA_001 Latenz); aktueller Rueckstand (KA_003) -> erwartete Abgaenge und Zugänge. Kein doppeltes Zaehlen von Planrest und aktuellen Rueckstaenden. Bei aggregierter Quelle separate Ergebnisreihen statt unbestaetigter Summierung. Ueberfaelligkeitsgrenze aus Ueberfaellig Am (keine universelle Frist hardcodieren).

L = RECHNUNGSDATUM - BIS in Kalendertagen. Original LATENZ_RECHNUNG_TAGE gegen die Differenz validieren. Vordatierte Rechnungen mit Rechnungsdatum nach Trainingsstichtag nicht in Training; negatives L als QS-Kategorie, nicht unbemerkt auf null setzen. Nur historisch bekannte Datenstaende verwenden; Lag-Verteilung je bestaetigter Rechnungsart, Sparte, Intervall, Saison und soweit ausreichend Daten weitere Gruppen. Fallback auf groessere Gruppen, Mindeststichprobe konfigurierbar (Vorschlag 100), Herkunft und n ausweisen. Gewichtung: Standard empirische Verteilung, optional Zeitgewicht w=2^(-Alter_Tage/Halbwertszeit), Vorschlag Halbwertszeit 180 Tage, konfigurierbar und zu bestaetigen. Quantile P50/P75/P90 und gewichteter Mittelwert; fuer Mengenforecast volle gewichtete Verteilung statt pauschal Durchschnittstage addieren. Pro Plan-Kohorte c mit Gewicht N_c: Erwartete Ausgaenge im Monat m = sum_c N_c * sum_l p_c(l)*I(Termin_c+l in m). Nicht alle Termine werden zwangsläufig abgerechnet, Quote/Reife und offene Kohorten pruefen. Aus Stichprobe nur abgeschlossener Rechnungen entsteht Selektionsverzerrung; belastbare Kalibrierung mit gereiften Kohorten bzw. beobachteter Zensierung. Backtest rolling origin, keine Zukunftsdaten, Fehler/Abdeckung anzeigen; ohne ausreichend historische Daten klar als Modellscenario.

Aktueller Rueckstand: Je Auftrag Alter ab Abrechnungsdatum und Fristueberschreitung ab Ueberfaellig Am, Fehlergruppe, Sperre, Sparte, Rechnungsart. Kein rueckwirkender prognostizierter Abschluss: bedingte Restlaufzeit L-a | L>a als erster Proxy (nur wenn Kohorten vergleichbar). Fuer belastbare Rueckstandsprognose beobachtete woechentliche Abgangsquoten nach Altersklasse/Fehler/Sperre, getrennt Buchungsindiz, sonstiger Abgang und Fehlerwechsel; Snapshot-Uebergaenge sind intervallzensiert, nicht als exaktes Erledigungsdatum behandeln. Rate pro Risikobestand und Intervall; fehlende KW nicht als 0 behandeln. Rueckkehrer erfassen. Vorlaeufige Szenarien bei nur zwei Snapshots; keine verifizierte Personal-/Wahrscheinlichkeitsprognose behaupten. Keine Kausalitaet aus historischen Korrelationen.

Bestandsfortschreibung pro Woche: B_next = B + neue ueberfaellige - tatsaechlich erwartete Abgaenge (0..B+Zugang). Neue Rueckstaende = reife Abrechnungsvolumen * beobachtete/spaeter kalibrierte Verspaetungsquote je Segment oder manuelle Szenarioparameter; keine Gleichsetzung mit allen Abrechnungsterminen. Alter/Fehler/Sperrgruppen fortschreiben und Kapazitaetslimit einhalten. Externe Blockaden separat, keine implizite Loesung per Personal. Konservative/Basis/optimistische Annahmen versioniert und sichtbar, keine Scheinpraezision. Manuelle Faelle, Zeit pro Fehlergruppe, produktive Stunden/FTE, Urlaub/Feiertage als Admin-Eingabe. Bedarf Stunden = sum(manual cases_g * minutes_g / 60); FTE = Bedarf/verfuegbare produktive Stunden je FTE; keine Doppelanwendung Produktivitaetsfaktor. Kein automatischer manueller Anteil aus Gesamtrechnungen. Separater Soll-Ist-Planvergleich und Kapazitaetsluecke. Keine Addition von kalenderbezogener Planrestmenge und Snapshotbestand ohne Nachweis disjunkter Populationen.


## 8. Board-/Widget-Architektur

Ein Fachboard KA mit Uebersicht, Output, Rueckstand, Buchungsmonitor, Forecast/Einsatzplanung. Registry und Layout als separate Konfiguration; Widget-Definition enthaelt stabile ID, KPI-Referenz, Quelle, Filterunterstuetzung, Einheit, Darstellungsarten, Datenstatus und Vergleichslogik. Layout je Board/Subboard und Version (12-Spalten-Grid), editierbare Position/Groesse, add/remove, Drag&Drop und Tastatur-Alternative, Kollisionen kontrollieren, Vorschau, Entwurf/Freigabe/Rollback, responsive Darstellung. Zentrale Filter: Zeitraum, Stichtag, Vergleich, Sparte, Gesellschaft, Vertragsversion, Rechnungsart, Fehlergruppe, Sperre soweit unterstuetzt. Globaler Filter darf nicht stillschweigend ignoriert werden: Widget zeigt nicht anwendbar / unbekannt. Snapshot- und Flow-Kennzahlen getrennte Zeitlogik. Alle Diagramme aus Registry/KPI-Engine, keine Hardcoded Werte. Bei fehlender Historie n/a; Vorperioden gleicher Abdeckung, Teilperioden kennzeichnen. Zeitraum Zukunft als Plan oder vordatiert, nicht Ist.

CI-Manual 2021: #548826 Output/positive Entwicklung; #f0f5df Hintergrund; #f39325 Rueckstand; #ea543c Fehler/Warnung; #4084c5 Forecast/Wechsel; #80756f Vergleich; #99c455 Akzent. Farbsemantik Vorschlag, an zentrale CI des Projekts anpassen; Farben nie alleinige Statuscodierung. Registry-Seed in widget_registry_KA.json, keine produktive Komponente.

## 9. Offline-Technik, Datenschutz, Archiv

Edge/Chrome, ohne Installation/EXE/Server, Netzlaufwerk S: fuer zentral freigegebene Dateien, bis 10 parallele Leser. Admin und Anwender per Dateisystem-ACL strikt trennen; Browserpasswort/Cookie/localStorage kein Rechtekonzept. Offline keine CDN/Telemetrie. Browser-Dateizugriff/Netzlaufwerk mit Firmensystemen testen; manueller Datei-/Ordnerdialog als Fallback, keine Annahme dass file:// fetch oder automatische Schreibrechte funktionieren. Admin berechnet, normalisiert und publiziert atomar (versionsbezogenes Paket, Manifest, Hash, Rollback; Schreibkonflikte abfangen). Nutzer lesen freigegebenes aggregiertes Paket; personenbezogene/identifizierende Daten und Rohtexte nicht im Anwendercache. Geschuetzte historische IDs fuer Abgangsvergleiche und Audit; Aufbewahrungs-/Loeschkonzept und Freigabe vor Rohdatenarchivierung. Datenverarbeitung gestreamt bzw. Worker/Batching soweit Browser erlaubt, keine Komplettberechnung beim Oeffnen jedes Widgets. Synthetische Daten fuer CI und Github; aggregierte Referenzwerte nur nach interner Freigabe. Performance-Benchmarks auf Zielhardware mit synthetischen Testdateien realistischer Skalierung, Importzeit, UI-Reaktionszeit, Speicherverbrauch und 10 parallelen Lesern; Ziele nach Messung festlegen.

## 10. Offene Freigabepunkte (keine Implementierungsblockade fuer Basiskern)

- Rechnungsart- und Intervallmapping JVA/SR vs Turnus/Schluss, Umgang mit Korrektur/Storno/mehreren Rechnungen und Schlussrechnung am Turnustermin; keine stillen Zuordnungen.
- Gesellschaftsmapping: Kombination VERTRAGSART/VERTRAGSVERSION kann mehrdeutig sein; weitere Dimension/Quelle oder eindeutige bestaetigte Regel noetig. Unbekannt nicht raten.
- Sonderfristen: zum Monatszweiten, SLP_Endrechnung_IntervallTerm, jährlich 1. Aug Stellfrist; Schaltjahrsemantik fixer 28.02.; Schlussrechnungsforecast.
- Gewichteter Wert als Zeit-/Segmentgewichtung der Latenz interpretiert; Halbwertszeit, Mindeststichprobe, Altersklassen und Szenarioannahmen vor verbindlicher Nutzung bestaetigen.
- Manuelle Fallzahlen, Bearbeitungszeit und Personalstunden erheben; keine Mitarbeiterproduktivitaet aus KA_001. Tatsächliches Buchungsdatum falls zeitgenauer Nachweis erforderlich.
- Gesellschafts- und Fehlerklassifikation sowie Aufbewahrungsfristen fachlich freigeben. Repository-Struktur und Schreibzugriff sind geklaert; fachliche und betriebliche Freigaben bleiben getrennt.

## 11. Einordnung in bestehende P4-Lieferstufen

Issue #5 ist maßgeblich; P4A (KA_003 Referenzansicht, deklarative KPI-Engine, Quellenunabhängigkeit) vor P4B (alle fünf Ansichten und Mainboard). P4A darf nach der dokumentierten begrenzten Freigabe in Issue #5 mit synthetischen Daten umgesetzt werden; P4B erst nach fachlichem Feedback zu P4A. Diese Spezifikation ergänzt P4. Die bisherige Beschränkung auf codebasierte Layouts bleibt für P4A erhalten. Neu beauftragtes Ziel für den Ausbau nach P4A: administrierbares freies Verschieben, Skalieren, Hinzufügen und Entfernen von registrierten Widgets, separate Layoutversionierung, Vorschau, Veröffentlichung und Rollback; kein freier ausführbarer KPI-Code. Kontrollierte Auswahl aus zugelassenen Renderern und KPI-IDs. Kein eigenmächtiger Merge.

Die bestehende Implementierung unter application-core/src/ka/ (schema.ts, ledger.ts, batch.ts, analysis.ts, forecast.ts, boards.ts, visuals.ts, publication.ts, admin.ts, viewer.ts) ist zu erweitern, nicht zu duplizieren. Registry-Seed in diesem Ordner als Fachspezifikation, nicht als bereits angebundene Runtime. Vor BASE-Import die bestehende 64-MiB-Dateigrenze prüfen und synthetisch größere CSVs einschließlich kontrollierter Fehlerfälle testen; Import nicht stillschweigend abschneiden. P3.1-Kompatibilität, sichere segmentierte Sicherung/Wiederherstellung (bestehendes Restore-Limit prüfen), Quellenunabhängigkeit und alle Gates aus Issue #5/AGENTS.md erhalten. Keine produktiven Daten, Ergebniswerte oder internen SQLs in GitHub/Cloud.