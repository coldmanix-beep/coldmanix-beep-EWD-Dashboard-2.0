# Anforderungs- und Abdeckungsmatrix · Issue #23

Gemeinsamer Lieferumfang 0.4.7. Kein isolierter KA_001-Abschluss. P5 bleibt gesperrt. Die sechs Bereiche wurden mit synthetischen Daten durchgängig im Chromium-Browser geöffnet und bedient. Rechen-Sollwerte und Schutztests sind davon getrennt dokumentiert. Alle 65 stabilen Original-Widget-IDs stehen zusätzlich in P47_WIDGET_ABDECKUNG.md; der maschinenlesbare vollständige Katalog enthält auch Erweiterungen.

| Anforderung / Bereich | Umsetzung | Nachweis |
|---|---|---|
| Wirksames Fachprofil, Neuinstallation/Update | Report 2 mit Profilkennung, unveränderlicher Übernahmebeleg, bestätigte Regeln automatisch, historische lokale Regeln schreibgeschützt erhalten | profile-finance; Browser 0.4.6 → 0.4.7 |
| Finanzv2, signierte Beträge, Null, fehlende Werte, Klassifikation | getrennte Betragsbasen/Nenner und Qualitätszähler; Grenzen ohne stillen Genauigkeitsverlust | unabhängige Finance-Sollwerte; cube AND/OR; Browser 1.800/360/90 und 600 |
| Historische v1-Finanzsemantik | alte Dateien bytegleich; gemeinsame alte Basis ausdrücklich von v2 unterschieden | Finanzv1-Regression; Versionswechsel im Browser; Metadatengrenze im Fachkonzept |
| Vollständige Quellfeldzuordnung | vier verbindliche Spaltenverträge; kein KA_003-Ableseart-Feld; direkte genehmigte Originalkategorien; keine A–D-Grenze im neuen Format | profileColumns, dynamischer Test mit sieben Kategorien, Katalog |
| Sensible Fehlertexte | einmalige lokale Freigabe; generische nicht freigegebene Kategorie; Wechsel trotzdem ohne Textfreigabe exakt zählbar | cube Schutz-/Wechseltests; Releasevalidator |
| KA-Übersicht | vier Quellbereiche mit eigenem Stichtag, Mengen/Finanzen, Navigation zur Prognose; keine Summe ungleicher Quellen | Browser Sollwerte, overview-Screenshots |
| KA_001 | Rechnungen, Distinct-Verträge, Volumen/Forderung/Guthaben/Durchschnitt, Ø/Median/P90 und Ausreißer; KW/Monat, Mengen-/Betragsvergleich, Histograms, Gesellschaft/Version/Rechnungsart, vordatierte separat | cube Sollwerte; profile-browser Output, Filter 6/5/600; gerenderte Output-Aufnahmen |
| KA_003 | Bestand/Verträge/Überfälligkeit/Sperren, Zu-/Abgänge, Netto, Wiederkehrer, Historie, Alter getrennt von Frist, Fehlerbilanz, Gesellschaft/Sparte/Version/Art, Planjahr/-monat, Lifecycle und gewichteter Planvergleich | Snapshot-Paar-/Nulltests, historischer Buchungsindiztest, Browser Vergleich 03.01. → 17.01.2028, backlog-Aufnahmen |
| KA_006 | Gesamtbestand getrennt von Fehlerstatus, Verträge, Status-/Fehlerwechsel gleicher ID, Alter, Gesellschaft/Sparte/Version/Art, Bewegungen und qualifiziertes Buchungsindiz | p4-business Statuswechsel, cube Muster, Browser 6 Rechnungen / 2 Fehlerstatus, booking-Aufnahmen |
| KA_005 | Planstand getrennt vom Zielzeitraum; 4999 automatisch offen, annual/FIX/SA/Monatsende, unendlich ungültig; Termine/Gewichte, Peak/Nächste Fälligkeit, Jahres-/Monats-/Wochenplanung und volle Fristtabelle | Referenzfall + cube Gewichte; Browser 91/14, Strom 84/7; forecast-Aufnahmen |
| Bestandsprognose | eigener Einstieg; bestehender Ein-Wochen-Ausblick, manuelle Szenarien und Rechnungsausgangsmodell; eingefrorene Version mit Ist und fehlenden Wochen | Freeze-Node, bisheriger 0.4.5-Browserablauf, neuer Freeze-Provenienztest, projection-Aufnahmen |
| Zeitfilter je Quelle | Rechnungstage ohne Forecast-Anker; beobachtete Snapshots; ISO-Jahr/Woche, Monatsschnitt, frühere Vergleichstage; berechnete Nullmonate nur mit Planabdeckung | calendar-filter; neue Browser-Options-/Stichtagstests; Forecast-Horizonttest |
| Mehrfachfilter und zwei Gruppen | AND/OR, kaskadierende Optionswerte, Such-/Resetfunktion, Auswahlzusammenfassung, zwei unterschiedliche Gruppen, Diagramm-Drilldown | unabhängige cube Schnittmenge/Distinct/Median/P90; reale Browserinteraktionen |
| Einheitliche fachliche Population | Hauptwerte, Charts und Tabellen beziehen sich auf dieselbe Auswahl; historische Methoden bleiben historisch; keine addierten Mediane/Distincts | cube; pointsFor-v2; gemeinsame Renderer; statische Katalogdefinitionen |
| Quellenübergreifende Logik | Auftrags-/Rechnungs-/Vertrags- und Zeitkontrolle; Vergleich nur geeigneter Stände; keine KA_005-ID-Verknüpfung | relations/business/weekly-Regression, cube Lifecycle/Indizien |
| Bedienung und Darstellung | bestehende Navigation, kompakte Hauptwerte, aufklappbare Filter/QS, Hauptdiagramme, vertiefende Analysen, sortierbare Haupttabellen, deutsche Formate | tatsächlich gerenderte 24 Aufnahmen; 1366×768 und 1920×1080, 100 % / dokumentierte CSS-Skalierung 125 % |
| Erhalt des kontrollierten Layoutdesigners | registrierte IDs, Verschieben/Skalieren/Hinzufügen/Entfernen, Vorschau, Speicherung, Veröffentlichung und Rückfall; gespeicherte Layoutansicht weiter erreichbar | 65-ID-/Kollisions-/Rückfalltests und vollständiger bisheriger Layout-Browserablauf |
| Import/Archiv/Wiederanlauf | einzelquellenfähig, eine Stammordnerwahl, gemischte Kodierung, Dubletten/Korrekturen/Fehler/Abbruch, verifizierte Archivierung, idempotenter leerer Lauf | weekly + vollständige bisherige Browserregression |
| Historie/Update/Restore/Rollback | unveränderte Partitionen/Altfreigaben, Rechnen ohne CSV, vollständige segmentierte Sicherung und Restore, Marker zuletzt | Großdatei-/Backup-Node, Restore-/Update-/Rollback-Browser, neuer Update-End-to-End |
| Private Daten / Offline | öffentlicher strenger Validator, keine IDs/ID-Hashes/Rohzeilen, sensible Texte privat, geschütztes Pilotprofil, ausschließlich offline gebündelte Bibliothek | Negativtests und keine externen Runtime-Anfragen in Browserläufen |
| Skalierbarkeit | 64-MiB-Paketgrenze einschließlich Hülle vor Marker; beobachtete sparse Zellen, gezählte Muster, Cache, lazy Details und gemeinsame Verlaufsauswertung | 156-Wochen-Engine- und echter Browserpakettest; tatsächliche Größen/Laufzeiten in JSON |
| Anwenderlieferung | versioniertes Voll-/Updatepaket, Betriebsordner, Prüfsummen, Offline-Anleitung, Quellcode, Katalog, Matrix und Prüfbericht | ZIP-/Prüfsummenprüfung; Paketbrowserprüfung |

## Bewusst nicht als erledigt behauptete Grenzen

- **Datenquelle fehlt:** Zuständigkeit ist kein Feld des KA_003-Vertrags. Keine erfundene Zuständigkeitskennzahl.
- **Einzelne Fachregel offen:** Das gebuchte KA_001-Finanzprofil definiert keinen Betrag aller ungebuchten KA_006-Rechnungen. Der Buchungsmonitor bleibt voll nutzbar; eine zusätzliche Geldkennzahl wird nicht erfunden.
- **Gesonderter Folgeauftrag:** ein mehrmonatiges empirisches Restlaufzeit-/Intervallmodell. Beobachtete Ein-Wochen-Prognose und bestehende manuelle Szenarien wurden erhalten.
- **Historische Metadaten:** einige Altfreigaben enthalten keinen konkreten Finanzbasisnamen. Sie werden nicht in RESTBETRAG-v2 umgedeutet; private Altregeln bleiben der Detailnachweis.
- **Externe betriebliche Prüfungen:** Windows file:// mit nativem Ordnerdialog, Edge/Chrome auf SMB, Unterbrechung des tatsächlichen Netzlaufwerks, ACL, zehn unabhängige Leser, nativer Browserzoom, interne Schutzbedarfsprüfung der Aggregate und lokaler Echtdatenvergleich. Cloud-Ergebnisse ersetzen diese Nachweise nicht.
