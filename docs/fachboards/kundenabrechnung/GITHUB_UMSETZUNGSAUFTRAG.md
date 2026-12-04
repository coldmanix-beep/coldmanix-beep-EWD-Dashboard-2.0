> Technischer Standard ab 0.4.8: [zentraler Exportvertrag](../../EXPORTVERTRAG.md) und [Auftragsrahmen aller Fachboards](../../FACHBOARD_AUFTRAG_STANDARD.md) sind verbindlich. Bestehende fachliche Regeln bleiben erhalten; keine zusätzliche Import Engine.

# Codex-/GitHub-Auftrag | KA-Fachboard v1.0

Zielrepository: `coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0`. Basis: geprüfter P3.1-Kopf (PR #12); separater Branch, Draft-PR, kein direkter main-Push. Issue #5 und AGENTS.md beachten. P4A vor P4B; P4B erst nach fachlichem Feedback. Bestehende Architektur und fachliche Funktionen erhalten, keine parallele Engine. Keine Produktionsdaten, Ergebniswerte, internen SQLs oder Originalfehlertexte in GitHub/Cloud; ausschließlich synthetische Fixtures.

## Referenzen
- FACHKONZEPT_KA.md: fachliche Quelle der Wahrheit.
- widget_registry_KA.json: konzeptioneller Registry-/Layout-Seed (an bestehendes Schema anpassen).
- forecast_reference.synthetic.json: synthetische Termin-Testfälle. Echte Referenzwerte ausschließlich im lokalen genehmigten Fachtest.

## Entwicklungsfolge

1. P0: Repository-Baseline und Architekturpruefung, bestehende Tests laufen lassen, Dateigrenzen/Abhaengigkeiten dokumentieren. Import-Registry KA_001/003/005/006, Parser und Qualitaetspruefungen, BASE/DELTA-Upsert, Snapshot-Historisierung, Korrektur und Reimport, genaue Stichtage. Produktive CSVs lokal ueber freigegebenen Admin-Import, niemals ins Repo.
2. P0: Normalisierte Fakten/Dimensionen und ID-Join-Kern; Datenstand, Historie, Abrechnungssperren, Status-/Fehler-/Rechnungsart-Mapping. Unbekannte Werte und fehlende Zeitraeume sichtbar. Snapshot-Bewegungen und Reentry, Abgang vs. Buchungsindiz; Fehlerwechselmatrix je KW.
3. P4A: Wiederverwendbare deklarative KPI-/Widget-Registry und codebasierte Boarddefinitionen; P4B-Ausbau nach fachlichem Feedback: Admin-Designer mit 12-Spalten-Grid, Drag-and-drop/Resize, Tastaturbedienung, Konfiguration, Preview, versionierte Freigabe/Rollback; ACL-Trennung und offlinefaehige atomare Datenpakete; vorhandene Komponenten erweitern. Kein freier ausführbarer KPI-Code.
4. P1: KA-Uebersicht und Unterboards, alle Registry-Widgets ohne statische KPI-Werte. Zeitfilter, Vergleichslogik und Einheitendokumentation; nicht unterstuetzte Filter und keine Daten explizit anzeigen. KA-W065 historischer Plan-Ist mit Planversion, BIS-Kohorte und Rechnungsdatum-Sicht.
5. P1: Forecast-Terminerzeugung jaehrlich/FIX/SA/monatlich, Vertragsgueltigkeit, Sonderregeln sichtbar; Gesellschaftszuordnungen nur bestaetigt. Historische Planversionen einfrieren. Latenzverteilung und quantilbasierte Ausgangsprognose, Trainingsstichtag, Fallback, Backtest und Unsicherheitsanzeige.
6. P2: Rueckstandsmodell mit bedingter Restdauer, Alters-/Fehler-/Sperrgruppen und beobachteten Abgangsraten, Szenarien und manuelle Kapazitaetsplanung. Keine angenommene Automatisierungsquote als Ist. Keine unbelegte Verknuepfung des aggregierten KA_005 mit Einzelauftraegen.
7. P0: Regression, Offline- und Berechtigungstests, Netzwerkzugriff ueber Edge/Chrome (Dateidialog-Fallback), atomare Publikation, Archiv/Rollback, Lasttest auf Zielhardware. Dokumentation aller Annahmen und nicht freigegebenen Regeln, PR mit Testprotokoll und nachvollziehbaren Aenderungen.

## Abnahme (Pflicht, synthetisch reproduzierbar; produktive Kontrollwerte nur lokal)

- Identische Datei/umbenannte Kopie und erneuter DELTA-Import erzeugen keine Duplikate. Synthetisch: BASE 10, DELTA 4, Schnitt 2, netto 12; 2 vordatiert -> Ist bis Stichtag 10. Alte Datei nach neuer darf aktuellen Stand nicht zurücksetzen. Gleicher Snapshotstichtag mit abweichender Prüfsumme fordert Korrekturfreigabe. Synthetischen BASE >64 MiB testen.
- Synthetisch: KA_003 10 -> 9; 2 neu, 3 entfallen, 7 fortbestehend, davon 1 Fehlerwechsel; je Fehlergruppe Bilanz exakt. Fehlende KW: Lücke, tatsächliches Intervall gekennzeichnet. Reentry, Fehlerwechsel, leere Fehlergruppe und Zu-/Abgänge korrekt unterscheiden.
- Synthetisch: KA_006 6 eindeutige Rechnungen, 3 Fehler, 1 Prognose; 4 eindeutige Auftrags-IDs, davon 2 gemeinsam mit KA_003 (9 IDs); Vereinigung 11. Synthetischer 1:n-Join darf Bestandsmengen nicht aufblasen; null IDs getrennt.
- KA_005: synthetische Termintests in forecast_reference.synthetic.json; Monatsende jeden gültigen Monat, Februar/Schaltjahr und Vertragsstart/-ende inklusiv testen; FIX/SA wie jährlich, Originalpräfix erhalten; unendlich Qualitätsfehler und separat gewichtet. Unbekannte Sonderfristen/Gesellschaften nicht verteilen.
- KA-W065 Plan 100/Ist 60 => Rest 40, Ist > Plan sichtbar; Nenner 0 n/a; BIS Dez und Rechnungsdatum Jan in korrekten Achsen. Frueherer Plan bleibt nach Reimport unveraendert; Plan ohne damaligen Snapshot als Rueckrechnung kennzeichnen. Bei fehlender Mappingfreigabe nur aggregierter Rechnungsvergleich, kein exakter Erfuellungsnachweis.
- Latenz exakt Datum minus BIS, negatives L markiert, vordatierte Rechnungen nicht in Training; keine Zukunftsdaten im Backtest. Mit synthetischer Verteilung p=[0.6,0.4] ueber zwei Monate werden von 100 Terminen 60/40 erwartet (Massenerhalt bei vollem Horizont). Bereits offene Faelle bekommen keine prognostizierten Abschluesse vor Stichtag; erwartete Abgaenge <= Bestand+Zugang; bei null Kapazitaet kein manueller Abbau. Nicht hinreichende Historie = Szenario, nicht kalibrierter Forecast.
- Layout: Drag/Resize/Remove/Add, Tastatur, Speichern, Publizieren, Rollback, Widget-Filter und persistente Layoutversion. Anwender koennen keine Admin-Daten/Freigaben veraendern; pruefbare Dateisystemberechtigungen, kein HTML-Passwort als Security. Kein personenbezogener Cache, keine externen Netzzugriffe, lokale Datei-/Ordnerwahl funktioniert. Datenpaket atomar oder unveraendert alter Stand.

## Abschlusskriterien

PR mit nachvollziehbarem Change-Log, Tests, Import-/Mapping-/Forecast-Dokumentation, Widgetliste und Screenshots nur aus synthetischen Daten. Offene fachliche Mappings hinter Konfiguration/Feature-Gate; Nutzer kann sie im Admin fachlich freigeben. Keine Freigabe als produktionsfertig, solange Zielbrowser-/ACL-/Archivtests oder fachliche Voraussetzungen fehlen. Keine Ueberschreibung vorhandener Fachlogik ohne dokumentierte Begruendung.

## Bestandsschutz und Ablauf

P4A: Referenzansicht KA_003, Wochenfehlerbewegungen, deklarative KPI-Engine, Quellenunabhängigkeit; technische und fachliche Tests gegen synthetische Daten. P4B: nach Feedback Output/Buchungsmonitor/Forecast/Plan-Ist/Einsatzplanung und administrierbarer Layoutausbau. Issue #5 fordert die bisherigen Backup-/Restore-/Quarantäneprüfungen, bestehende P1-P3.1 Regressionen, lokale Freigabe und sichere Updatepakete. Diese Spezifikation ersetzt weder die Gates noch frühere Abnahmevorgaben. P3.1 bestehende 64-MiB-Importgrenze und 192-MiB-Restoregrenze prüfen, skalierbare Lösung nachweisen. Nur synthetische Daten/Ergebniswerte ins Repository. Kein automatisches Löschen produktiver Originale, keine Produktiv- oder Mergefreigabe durch diesen Auftrag.