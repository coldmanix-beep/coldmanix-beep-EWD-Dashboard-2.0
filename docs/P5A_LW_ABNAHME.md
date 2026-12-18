# P5A · Verbindlicher Prüfumfang ab Arbeitsstand 04

Der Katalog vom 03.12.2026 gilt mit den fachlichen Korrekturen der Revision 8. Alle IDs bleiben erhalten. Die ursprünglichen Layouts sind Prüfvorlagen. Fehlende Daten sichtbar erklären. EBD bleibt deaktiviert. Zusätzliche Themen erhalten eigene IDs nach Abgleich. Keine Freigabe durch bloße Registrierung.

## Kennzahlen

| ID | Thema | Prüfregel | Stand im Code |
|---|---|---|---|
| LW-M001 | Klärfallbestand gesamt | distinct GPKUWECHSELID im letzten vollständigen freigegebenen Snapshot | observed |
| LW-M002 | Technischer Massenklärfallbestand | distinct GPKUWECHSELID mit FXPROZESSSTATUSID=11002361 bzw. freigegebener technischer Massenklasse | observed |
| LW-M003 | Übriger Bestand | M001 minus M002; nicht gleich operativ | observed |
| LW-M004 | Operativer Arbeitsbestand | Freigegebene operative Klasse, einschließlich aktivem Datenclearing, ohne technischen Massenbestand; Rest unklassifiziert. | observed |
| LW-M005 | Fristkritische Aufgaben | Nur bei vorhandenem aktiven Fristfeld und freigegebener Regel. Keine pauschale Fristkennzahl aus Anlagealter. | unavailable |
| LW-M006 | Vorgangsalter | Snapshotdatum minus TAG in Kalendertagen; 0-7/8-30/31-90/91-365/>365 | observed |
| LW-M007 | Statusverweildauer | Nicht verfügbar ohne Status-seit-Zeitpunkt; TAG nicht ersatzweise verwenden. | unavailable |
| LW-M008 | Hinzugekommene IDs | Menge B ohne A bei vergleichbaren vollständigen Scopes | observed (bedingt) |
| LW-M009 | Entfallene IDs | Menge A ohne B; nicht als erledigt bezeichnen | observed (bedingt) |
| LW-M010 | Weiterhin enthaltene IDs | Schnittmenge A und B bei gleichem Scope | observed (bedingt) |
| LW-M011 | Neue Prozessvorgänge | distinct GPKUWECHSELID nach TAG, nicht Bearbeitungsleistung | observed |
| LW-M012 | Beobachtete Prozessstatus | M011 gruppiert nach letztem freigegebenen beobachteten Status zum gewählten as-of | observed |
| LW-M013 | Fehler/technische Klärfälle nach Status | Nur freigegebene Statusfehlerklassen; keine EBD-Zuordnung und kein addierter Gesamtwert aus überlappenden Quellen. | observed |
| LW-M014 | Marktpartner Prozessvolumen | distinct ID je Rolle/Richtung/Partner; rollenspezifische Summen nicht addieren | observed |
| LW-M015 | CRM-Neukundenaufträge | Eindeutige beobachtete CRMAUFTRAGSID nach CRM-Anlagedatum; bestehende Auswahl nicht stornierter Aufträge, keine Stornofiktion. | observed |
| LW-M016 | Aufträge mit Anmeldevorgang | distinct CRMAUFTRAGSID mit mindestens einer ANMELDUNG_ID zum as-of | observed |
| LW-M017 | Anmeldeversuche | Eindeutige beobachtete ANMELDUNG_ID, Versuchshistorie nur soweit geliefert/beobachtet. | observed |
| LW-M018 | Aufträge mit positiver Anmeldung | Distinct CRMAUFTRAGSID mit AA_STATUS_ID 11003237 oder 11000480 zum Wissensstichtag. | observed |
| LW-M019 | Anmeldequote | M018 / M015 in gleicher Auftragskohorte, Scope und Wissensstand; Reife/Abdeckung anzeigen. | observed |
| LW-M020 | Aufträge ohne Anmeldevorgang | M015 minus M016 bei identischer Kohorte | observed |
| LW-M021 | Altlieferantenkündigung | Flag ALTLIEFKUENDIGUNG, Geschäftsvorfall und vorhandene KUENDIGUNG_ID; fehlend nur bei bestätigter Erforderlichkeit. | observed |
| LW-M022 | CRM-Kündigungsvorgänge | Distinct CRMAUFTRAGSID mit CRM_KATEGORIE=E02; kein tatsächlicher Kundenverlust. | observed |
| LW-M023 | CRM-Kündigung nach Grund | M022 nach normalisiertem CRM_GRUND (Rohcode); keine EBD-Auswertung. | observed |
| LW-M024 | Eingehende Kündigungs-/sonstige Vorgänge | Distinct GPKUWECHSELID; IST_KUENDIGUNG=1 separat von anderen Eingangsvorgängen; Geo-Zeilen nicht zählen. | observed |
| LW-M025 | Eingehende Informationsmeldungen | Distinct GPKUWECHSELID mit freigegebener Informationsmeldungsregel nach PI/Transaktionsgrund. | observed (bedingt) |
| LW-M026 | Antwort erforderlich und überfällig | Antwortpflicht, aktive Frist und Antwort fachlich belegt; leere Referenz-ID allein reicht nicht. | unavailable |
| LW-M027 | Lieferbeginne nach bestätigtem Termin | Maßgeblicher Lieferbeginn gemäß bestätigtem Termin: M018 plus gültiges AA_GEMELDETER_BEGINN bis Stichtag, distinct Aufträge nach Lieferterminperiode. Kein unabhängiger Ist-Nachweis. | observed |
| LW-M028 | Tatsächliche Lieferenden | Maßgebliches Lieferende nur bei fachlich bestätigtem Enddatum der eigenen Versorgung. LW_006 ohne Enddatum; LW_007 ANTWORT_ENDE Kandidat. | unavailable |
| LW-M029 | Netto-Versorgungszugang | Als vollständiger Versorgungssaldo nicht verfügbar. Nur vergleichbare bestätigte Beginne/Enden ggf. Teilbilanz. Auftragssaldo erhält neue ID. | unavailable |
| LW-M030 | Aktiver Versorgungsbestand | Nicht verfügbar; kein zusätzlicher Export gefordert. | unavailable |
| LW-M031 | Jahresverbrauch Portfolio | Nicht verfügbar; kein zusätzlicher Export gefordert. | unavailable |
| LW-M032 | Jahresverbrauch netto zu/ab | Nicht verfügbar; kein zusätzlicher Export gefordert. | unavailable |
| LW-M033 | Ist-Prozessabschlüsse | Nicht verfügbar ohne echte Abschlussereignisse. Beobachteter Status ist kein Abschlussereignis. | unavailable |
| LW-M034 | Ist-Zufluss operative Aufgaben | Nur bei geeigneter tatsächlicher Eintrittshistorie; sonst Szenariozufluss. | unavailable |
| LW-M035 | Plan-Kapazität Stück | VZÄ × Arbeitstage × produktiver Anteil × Fälle je produktivem VZÄ-Tag | scenario |
| LW-M036 | Plan-Arbeitsstunden | Summe(Bestand/Zufluss je Gruppe × Minuten pro Fall)/60 | scenario |
| LW-M037 | Plan-Personalbedarf | benötigte Stunden / verfügbare produktive Stunden je VZÄ; Zielabbau je Monat | scenario |
| LW-M038 | Plan-Bestandsverlauf | max(0, Bestand+Zufluss-min(Bestand+Zufluss,Kapazität)); nur klassifizierter Bestand oder Szenariowert | scenario |
| LW-M039 | Geo-Zuordnungsquote | Eindeutige geografische Zuordnung / distinct fachliche Einheiten; formale PLZ-Gültigkeit, PLZ-Referenztreffer, exakter Orts-/Gemeindetreffer und Konflikt unterscheiden. | geo |
| LW-M040 | Import- und Zeitraumabdeckung | vollständig/teilweise/fehlend/echte Null aus freigegebenem Manifest; keine Inferenz aus min/max | observed |
| LW-M041 | Bestätigte Lieferbeginne aus Auftragskohorte | Bestätigte Lieferbeginne bis Stichtag nach ursprünglicher Auftragskohorte; kein tatsächlicher Kundenbestand. | observed |
| LW-M042 | Geplante bestätigte Lieferbeginne | AA_STATUS_ID in freigegebenen IDs, AA_GEMELDETER_BEGINN nach Stichtag; distinct CRMAUFTRAGSID. | observed |
| LW-M043 | Aktive Kunden | Nicht verfügbar; keine zusätzliche Quelle als Pflicht. | unavailable |
| LW-M044 | Abwanderungsrate | Nicht verfügbar ohne vergleichbaren tatsächlichen Anfangsbestand und Abgänge. | unavailable |
| LW-M045 | Plan-Produktivstunden | VZÄ × Arbeitstage × Sollstunden je VZÄ-Tag × produktiver Anteil; Abwesenheiten nur einmal | scenario |
| LW-M046 | EBD-Auswertung (reserviert) | Gesperrt; keine Anwenderberechnung, Darstellung, Filter, Tooltip oder Export. | disabled |
| LW-M047 | Abgelehnte Anmeldeversuche | Nur beobachtete ANMELDUNG_ID mit fachlich freigegebenem negativem Rohstatus; keine EBD-Regel, keine vollständige Versuchshistorie. | observed (bedingt) |

observed = Berechnungsweg, Abdeckung offen. scenario = Planmodell. reserved = offen. unavailable = fachliche Voraussetzung fehlt. disabled = gesperrt. M040 zeigt nur Belege. M021 prüft Flag und ID. M014 zählt getrennte Rollen und Rohbezeichnungen, keine Identitätszusammenführung. M013 braucht passende Fehlerklassen.

## Widgets und ursprüngliche Platzierungen

| ID | Widget | KPI | Darstellung | Mindestgröße | Board und Position x/y/b/h |
|---|---|---|---|---|
| LW-W001 | Klärfallbestand | LW-M001 | kpi | 3×2 | Management Cockpit 0/0/4/2, Klärfallmanagement 0/0/4/2 |
| LW-W002 | Bestandsentwicklung | LW-M001, LW-M002, LW-M004 | line | 6×4 | Klärfallmanagement 6/2/6/4 |
| LW-W003 | Bestandsüberleitung | LW-M001, LW-M008, LW-M009, LW-M010 | waterfall | 6×4 | Klärfallmanagement 0/6/6/4 |
| LW-W004 | Vorgangsalter | LW-M006 | bar | 6×4 | Klärfallmanagement 6/6/6/4 |
| LW-W005 | Klärfälle nach Prozessstatus | LW-M001 | pareto | 6×4 | Klärfallmanagement 0/10/6/4 |
| LW-W006 | Fristkritische Fälle | LW-M005 | kpi | 3×2 | Klärfallmanagement 8/0/4/2 |
| LW-W007 | Operativer Arbeitsbestand | LW-M004 | kpi | 3×2 | Management Cockpit 4/0/4/2, Klärfallmanagement 4/0/4/2 |
| LW-W008 | Technischer Massenbestand und übriger Bestand | LW-M002, LW-M003 | stacked_bar | 6×4 | Management Cockpit 0/2/6/4, Klärfallmanagement 0/2/6/4 |
| LW-W009 | Neu angelegte Prozessvorgänge | LW-M011 | line | 6×4 | Management Cockpit 6/2/6/4, Prozessmonitor 0/0/6/4 |
| LW-W010 | Prozessaufkommen nach Wochentag | LW-M011 | heatmap | 6×4 | Prozessmonitor 0/4/6/4 |
| LW-W011 | Beobachtete Prozessstatus | LW-M012 | stacked_bar | 6×4 | Prozessmonitor 6/0/6/4 |
| LW-W012 | Fehler nach Prüfidentifikator | LW-M013 | bar | 6×4 | Prozessmonitor 0/8/6/4 |
| LW-W013 | Fehler nach Netzbetreiber | LW-M013 | bar | 6×4 | Prozessmonitor 6/8/6/4 |
| LW-W014 | Fehler nach Lieferant | LW-M013 | bar | 6×4 | Prozessmonitor 0/12/6/4 |
| LW-W015 | Neukundenaufträge | LW-M015 | kpi | 3×2 | Management Cockpit 0/6/4/2, Neukundengewinnung 0/0/4/2 |
| LW-W016 | Neukundenstufen (gleiche Auftragskohorte) | LW-M015, LW-M018, LW-M041 | funnel | 6×4 | Neukundengewinnung 0/6/6/4 |
| LW-W017 | Bestätigte Anmeldung und Quote | LW-M018, LW-M019 | kpi | 3×2 | Neukundengewinnung 6/6/4/2 |
| LW-W018 | Altlieferanten nach Aufträgen | LW-M015 | bar | 6×4 | Neukundengewinnung 0/10/6/4 |
| LW-W019 | Tarifentwicklung | LW-M015 | stacked_bar | 6×4 | Neukundengewinnung 6/10/6/4 |
| LW-W020 | Anmeldeablehnungen (freigegebene Rohstatusregeln) | LW-M047 | pareto | 6×4 | Neukundengewinnung 6/14/6/4 |
| LW-W021 | CRM-Kündigungsvorgänge | LW-M022 | line | 6×4 | Management Cockpit 4/6/6/4, Kundenabwanderung 0/0/6/4 |
| LW-W022 | CRM-Kündigungs- und Abmeldegründe | LW-M023 | bar | 6×4 | Kundenabwanderung 6/4/6/4 |
| LW-W023 | Eingänge und Informationsmeldungen | LW-M024, LW-M025 | stacked_bar | 6×4 | Kundenabwanderung 6/0/6/4 |
| LW-W024 | Eingänge nach Transaktionsgrund (roh) | LW-M024 | bar | 6×4 | Kundenabwanderung 0/4/6/4 |
| LW-W025 | Abwanderungsziele nur bei belastbarer Relation | LW-M028 | bar | 6×4 | Kundenabwanderung 6/12/6/4 |
| LW-W026 | Netto-Versorgungszugang | LW-M029 | kpi | 3×2 | Management Cockpit 0/10/4/2, Kundenabwanderung 0/8/4/2 |
| LW-W027 | Wochen-/Monats-/Jahresvergleich (getrennte Skalen) | LW-M011, LW-M015, LW-M022, LW-M024 | comparison | 6×4 | Management Cockpit 0/12/12/4 |
| LW-W028 | Arbeitslast / Bestandsprognose | LW-M034, LW-M038 | line | 6×4 | Einsatzplanung 0/7/6/4 |
| LW-W029 | Personalbedarf VZÄ | LW-M037 | bar | 6×4 | Einsatzplanung 0/15/6/4 |
| LW-W030 | Rückstandsabbau-Simulator | LW-M035, LW-M036, LW-M037, LW-M038, LW-M045 | scenario | 6×4 | Einsatzplanung 0/0/12/7 |
| LW-W031 | EBD-Klassifizierungsqualität (reserviert, deaktiviert) | LW-M046 | bar | –×– | deaktiviert |
| LW-W032 | Importabdeckung und Datenqualität | LW-M040 | table | 6×4 | Management Cockpit 0/16/12/4 |
| LW-W033 | Tatsächliche Zu- und Abgänge | LW-M027, LW-M028, LW-M029 | waterfall | 6×4 | Management Cockpit 0/20/6/4, Kundenabwanderung 4/8/6/4 |
| LW-W034 | Regionale Neukundenaufträge | LW-M015, LW-M039 | geo_map | 6×4 | Versorgungskarte 0/0/12/7 |
| LW-W035 | Aktiver Versorgungsbestand und Jahresverbrauch (Layerwechsel) | LW-M030, LW-M031 | geo_map | 6×4 | Versorgungskarte 0/11/12/7 |
| LW-W036 | Regionale Zu-/Abgänge (Layerwechsel) | LW-M027, LW-M028, LW-M029 | geo_map | 6×4 | Versorgungskarte 0/18/12/7 |
| LW-W037 | Geo-Zuordnungsqualität | LW-M039 | kpi | 3×2 | Versorgungskarte 0/7/4/2 |
| LW-W038 | Aktive Versorgungseinheiten und Kunden (getrennt) | LW-M030, LW-M043 | kpi | 3×2 | Management Cockpit 6/20/4/2 |
| LW-W039 | Jahresverbrauch Bestand und Bewegung getrennt | LW-M031, LW-M032 | line | 6×4 | Management Cockpit 0/24/6/4 |
| LW-W040 | Tatsächliche Prozessabschlüsse | LW-M033 | line | 6×4 | Prozessmonitor 0/16/6/4, Einsatzplanung 6/15/6/4 |
| LW-W041 | Verweildauer im Status | LW-M007 | bar | 6×4 | Klärfallmanagement 6/10/6/4 |
| LW-W042 | Anmeldeversuche und Aufträge mit/ohne Anmeldung | LW-M016, LW-M017, LW-M020 | comparison | 6×4 | Neukundengewinnung 0/2/12/4 |
| LW-W043 | Altlieferantenkündigung – erforderlich / vorhanden | LW-M021 | bar | 6×4 | Neukundengewinnung 0/14/6/4 |
| LW-W044 | Prozessvolumen nach Marktpartnerrolle | LW-M014 | bar | 6×4 | Prozessmonitor 6/4/6/4 |
| LW-W045 | Überfällige erforderliche Antworten | LW-M026 | kpi | 3×2 | Prozessmonitor 6/12/4/2 |
| LW-W046 | Geplante Lieferbeginne | LW-M042 | line | 6×4 | Einsatzplanung 0/19/6/4 |
| LW-W047 | Abwanderungsrate | LW-M044 | line | 6×4 | Kundenabwanderung 0/12/6/4 |
| LW-W048 | Regionale Top-Orte (freigegebenes Geo-Matching) | LW-M015 | bar | 6×4 | Versorgungskarte 4/7/6/4 |
| LW-W049 | Kapazität Stück und Stunden (getrennt) | LW-M035, LW-M045 | comparison | 6×4 | Einsatzplanung 0/11/12/4 |

## Zusätzliche Prüfziele

Auftragssaldo (LW005 minus E02-LW006, gleiche Periode und Auswahl), regionale Abmeldungen, getrennte Wettbewerbsaktivität, Kohortenreife, Laufzeitverteilung und Lieferbeginnrisiko. M048 bis M053 siehe Kennzahlprüfung.

Pro Kennzahl sind Zähleinheit, Herkunft, Referenzversion, Stichtag, Filter, Grenzwerte, fehlende Daten und Kontrollsumme nachzuweisen. Pro Widget sind Diagrammtyp, Gruppierung, Filter, Rückweg, Größenänderung und Rechte zu testen. Alle sieben Ansichten und 57 Platzierungen bleiben im Prüfumfang.

## Ergänzung zum Prüfstand vom 16.12.2026

Die Testfälle in application-core/test/lw-beta1-foundation.test.cjs verwenden synthetische Daten.

| Kennzahl | Bedingung | Soll | Ist |
|---|---|---|---|
| M008–010 | Zwei bestätigte vergleichbare Stände | 1 Zugang, 1 entfallen, 1 geblieben | 1 / 1 / 1 |
| M025 | bestätigtes Paar und doppelte Antwortzeile | 2 insgesamt, 1 Strom | 2 / 1 |
| M025 | leere Regel oder fehlende PI | nicht verfügbar | nicht verfügbar |
| M048 | Gesellschaft mit unklaren Zuordnungen | Saldo gesperrt | gesperrt |
| M050 | getrennte E03-Aufträge und Kündigungseingänge | 2 / 1 ohne Summe | 2 / 1 ohne Summe |

M048 und M051 sind beobachtete Kennzahlen. M050 verwendet getrennte Rohbezeichnungen und hat keinen gemeinsamen Zahlenwert. M049 bleibt an die geprüfte Ortszuordnung gebunden. M052 und M053 sind offen. M040 weist bislang nur Belege nach. Die Bestätigung von Vergleichspaar und Informationsregel erfolgt je privater Abfrage. Eine dauerhafte fachliche Regelversion für diese Bestätigungen steht aus. Die vollständige Einzelprüfung aller Widgets und Platzierungen sowie die Jahreslast im Browser stehen aus.

### Nachprüfung M013 und M040
- M013 mit zwei Vorgängen desselben Rohstatus und einem Prozesskonflikt. Soll und Ist vor Freigabe nicht verfügbar, nach Freigabe genau ein zugeordneter Fehler. Test „M013 counts only approved errors“.
- M040 weist Anzahl der bestätigten Lieferungen, letzte Zeilenmenge und letzte eindeutige Hauptschlüssel je Quelle zum Wissensstand aus. Soll und Ist bei zwei Zeilen für dieselbe ID sind 2 und 1. Nach leerer Folgebeobachtung sind zwei Lieferungen belegt und die letzte enthält 0 Zeilen. Eine fehlende Quelle bleibt ohne Zeilenzahl. Test „M040 distinguishes missing“. Der Manifestvertrag belegt keine lückenlose Zeitreihe.

### #49 · Nachprüfung 18.12.2026 auf Basis e32f008

M052 ergänzt den früheren offenen Stand. Technische Beobachtung gemäß Katalogversion 1, keine fachliche Freigabe. LW_005, je CRMAUFTRAGSID die Kalendertage zwischen CRM_ANGELEGTAM und AA_GEMELDETER_BEGINN der letzten widerspruchsfreien positiven Antworten (11003237/11000480). Gleiche Auswahl wie M015 einschließlich Gesellschaft, Tarif, Sparte, Anlageperiode und Wissensstand. REF-Versionen aus den gelesenen Lieferungen. Negative, fehlende, uneindeutige und zukünftige Intervalle bleiben ausgeschlossen. Ohne gültiges Paar ist der Wert nicht verfügbar. Kein Nachweis einer tatsächlichen Belieferung.

| Nachweis in application-core | Soll | Ist |
|---|---|---|
| test/lw-beta1-foundation.test.cjs, M052, sechs Aufträge | je ein Paar mit 0 und 2 Tagen, vier ausgeschlossen | 0 Tage × 1, 2 Tage × 1, vier ausgeschlossen |
| acquisition cohort, doppelte Antwort, danach Gasfilter | 31 Tage × 1, Gas ohne fälliges Paar | 31 Tage × 1, Gas nicht verfügbar |
| scripts/benchmark-lw-integrated.cjs, EWD_LW3_SMOKE_ROWS=2200, LW_003 nach Überlappung, Strom, Anlagejahr 2026 → Februar → Jahr | M011/012/014 je 2101 → 176 → 2101, Sender und Empfänger separat | je 2101 → 176 → 2101 |
| gleicher Lauf, M013, freigegebene synthetische REF-Zuordnung 101, Schlüssel 1 wechselt auf 102 | 1050 → 175 → 1050 | 1050 → 175 → 1050 |

Die kleine Lastprobe ersetzt keine Browser-Jahresprüfung. M053 bleibt ohne bestätigte Risikoregel offen.

### #49 · Reproduzierbarer LW003-Admin-Test

Nach `npm run build:ka` in application-core unter Linux mit Chromium-Sandbox:

```sh
EWD_P31_MODE=loopback EWD_LW_ADMIN_ROWS=2200 node --test --test-name-pattern='LW003 Admin' test/lw-alpha2-browser.test.cjs
```

Der Browser schreibt die gemeinsame synthetische Node-Fixture blockweise in genau eine Datei im Testeingang. Testprofil und Ordnerauswahl sind simuliert, Import Center, Aktivierung, Archiv, Historie und Kennzahlentabelle laufen in der Anwendung. Keine Aussage zu Windows/S:. Jahresvariante mit EWD_LW_ADMIN_ROWS=1060000. Die Intervallmessung erfasst den größten beobachteten Abstand zwischen 100-ms-Timerticks der Seite.

| Kleine Admin-Probe | Soll | Ist | Dauer ms | größter Tickabstand ms (gerundet) |
|---|---:|---:|---:|---:|
| LW003 BASE, IDs | 2100 | 2100 | 46492 | 939 |
| Folgeimport, IDs auch nach Wiederöffnung | 2101 | 2101 | 4212 | 128 |
| M011, M012, M014 je Kennzahl, Jahr | 2101 | 2101 | 1893 | 162 |
| Februar | 176 | 176 | 3673 | 261 |
| zurück zum Jahr | 2101 | 2101 | 2010 | 130 |

M013 in der großen Browserprobe und Fehlerwiederanlauf bleiben gesondert nachzuweisen.

### #49 · REF und Fehlerwiederanlauf im Admin

`EWD_P31_MODE=loopback EWD_LW_ADMIN_ROWS=22 node --test --test-name-pattern='LW003 Admin' test/lw-alpha2-browser.test.cjs` nach Build in application-core. Gleiche synthetische Grundstruktur wie im Node-Test, im Browser gezielt anderer Prozess für ID 3 und nur Status 101 in REF_001. Status 102 bleibt unbekannt. Korrektur von ID 1 auf 102. Soll M013 nach Freigabe = ungerade Schlüssel ohne 1 und 3, im Februar nur Schlüssel 1 ausschließen. Entwurf ohne Wert. Soll/Ist bei 22 Zeilen und Überlappung für M011, M012 und M014 je 22 / 2 / 22, M013 9 / 1 / 9. Chromium unter Linux, Ordnerauswahl simuliert.

Abbruch über die Schaltfläche beim Öffnen des ersten Staging-Teils und danach QuotaExceededError beim Öffnen des Schreibstroms. Nach beiden Fehlern Admin neu geöffnet, Original blockweise mit SHA-256 verglichen, vorherige LW-Belege, KA-Ausgabe und Archivliste unverändert. Wiederanlauf erfolgreich. Messung in ms für Abbruch 384, Schreibfehler 811, BASE 2.537, Folgeimport 1.335. RSS ist die stichprobenartige Summe aller Chromium-Prozesse auf dem Rechner einschließlich geteilter Seiten, Plattenbedarf der größte beobachtete Rückgang an freiem Platz auf dem temporären Dateisystem. Keine isolierten Heap-Messungen.

### #49 · Designer mit berechneten Werten

[W009 im Admin](P5A_W009.png) zeigt die Testkohorte Januar 1, Februar 2 aus M011. Nach Einschränkung auf Februar bleibt 2. Der Test „process chart“ prüft den Wechsel zwischen Linie, Balken und Tabelle, leere Vorschau nach Filteränderung, Pfeiltaste, Umschalt+Pfeil, Drag/Resize, Mindestgröße und Rückfall auf die Linienversion. „graphical mapping“ prüft Kollision und Wiederöffnung. Beide Proben im Loopback-Modus bestanden. Die Bindungen in lw-renderer.ts verwenden ausschließlich ausgewählte Gruppen oder Dimensionen. Fehlende Zeitreihen ergeben keine erfundene Linie. Weitere spezialisierte Diagrammtypen und Platzierungsprüfungen stehen aus.

### #49 · Bestätigungen und Rücksicherung

M008–010 und M025 dokumentieren eine erfolgreiche ausdrückliche Bestätigung in einem versiegelten privaten Beleg. Darin stehen Filter, Regelversion, exaktes Snapshotpaar bzw. PI-/Grund-Menge und die zugehörigen Quellstände mit Hash und Referenzversion. Der Admin zeigt den Belegnamen an. Er ist kein automatisches Einverständnis für einen weiteren Abruf. Der Test „private LW confirmation evidence“ prüft wechselnde Kombinationen und Filter, kanonische Schreibweise, Wiederherstellung, fehlende erneute Bestätigung und einen beschädigten Beleg. Die Browserprobe „confirmed LW007“ prüft zwei Belege und das Zurücksetzen der Bestätigung. Beide bestanden.

### #49 · Revision 8 im Designer

Der Test „Revision 8 matrix“ liest die obige Tabelle unabhängig vom Layoutcode. Alle 49 Widget-IDs mit Kennzahlbindung, die Sperre W031 und 57 eindeutige Platzierungen passen einschließlich Koordinaten, Größen und Kollisionsprüfung. „load all 57 default slots“ prüft im Admin das Laden der sieben Raster (12, 9, 9, 8, 8, 6, 5), identische Instanzen beim abgewiesenen zweiten Ladeversuch und unveränderte gespeicherte Dateien. Beide Tests bestanden. Das sind Layoutprüfungen. Weder vollständige fachliche Renderer noch fertige Viewer-Boards sind damit nachgewiesen.

### #49 · Jahresregister in Node und erweiterte kleine Browserprobe

Node 24.22.3, Linux, Stand ae0145e, EWD_LW_YEAR=1 EWD_LW3_SMOKE_ROWS=1060000. Ungeteilte 632.820.264 Byte, 1.060.000 Zeilen, 1.011.819 eindeutige Vorgänge und nach Überlappung 1.011.820 bestätigt. Vorschau 52.078 ms, Staging 77.703 ms, Aktivierung 100.822 ms, Historie 22.370 ms, Archiv 222.978 ms, Wiederöffnung 68.358 ms, Folgeimport 27.639 ms. Stichprobenmaximum Prozess-RSS 361 MiB, privater Speicher nach Lauf 1.918.328.798 Byte. M011/012/014 jeweils 1.011.820 → 84.319 → 1.011.820, M013 505.909 → 84.318 → 505.909. Berechnungen 39.406 / 35.890 / 32.968 ms. Die Browserfixture enthält zusätzlich einen Prozesskonflikt für ID 3. Daher im Jahreswert M013 im Browser eins weniger erwartet.

Erweiterte Browserprobe mit 2.200 Zeilen und Folgeimport einschließlich Abbruch, Speicherplatzfehler, Dublette und Konflikt bestanden (34.756 ms). M011/012/014 je 2.101 → 176 → 2.101, M013 1.049 → 175 → 1.049. Beide Richtungen separat und Statusgruppen gegen unabhängige Sollmengen geprüft. Wiederholung und abweichender Hash der Folgequelle änderten weder bestätigte Belege noch KA-Freigabe oder Archivliste. Der Konflikt verbleibt im Eingang.

### #49 · [Einzelvergleich aller 53 M-IDs](P5A_KPI_PRUEFUNG.md)

Der gemeinsame Fünfquellentest prüft auch den getrennten Ausweis der beiden Geschäftsvorfälle E03 mit gesetztem Flag und Kündigungs-ID sowie E01 mit Flag 0 ohne ID. M023 enthält ausschließlich Z01 aus dem E02-Auftrag. Für gesperrte Werte ist nur die Nichtberechnung belegt.

### #49 · W013/014 und freigegebene Zuordnungen

„approved role and party mappings“ prüft zwei bestätigte Fehler und einen Prozesskonflikt. Die Absenderrolle A ist ausdrücklich als NB, die Empfängerrolle B als LF freigegeben. B als Absender bleibt offen. Bei identischem Rohwert auf beiden Seiten entstehen daher ein zugeordneter NB-Sender, zwei LF-Empfänger mit Rohbezeichnung und eine nicht zugeordnete Senderrolle. Die Richtungen werden nicht addiert. Der unabhängige Nenner M014 enthält weiterhin drei Vorgänge. Produkt, Generation und Altlieferant werden nach Freigabe zusätzlich zum Rohwert ausgewiesen. Test und kleine Admin-Wiederholung bestanden.

### #51 · Sechs integrierte Ansichten

[Messprotokoll des Admin-Jahreslaufs](P5A_LW003_JAHRESLAUF.md). Auf 37acddc bestanden [Jahresprüfung](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50317253637) und [Offline-/KA-Regression](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50317258986).

Prüfbereich R20–R26 gemäß #51. Die folgende Tabelle ordnet die lokalen Prüfungen nach Ansicht. Test „publish approved aggregates“ in test/lw-alpha2-browser.test.cjs. Ein direkter Endanwender-Dateidialog wurde nicht getestet.

| Ansicht | Standardplätze Soll / Ist | Geprüft |
|---|---|---|
| Management Cockpit | 12 / 12 | Auswahl Januar und Februar mit 3 Vorgängen gegen Februar mit 2, Differenz 1 |
| Klärfallmanagement | 9 / 9 | 2 Vorgänge, davon einer operativ und einer technisch |
| [Prozessmonitor](P5A_PROZESSMONITOR.png) | 9 / 9 | Monatswerte 1 und 2, Detail und Rückweg |
| Neukundengewinnung und Tarife | 8 / 8 | Fehlende Quelle, Rückweg und kein erfundener Bestand |
| Kündigungen und Wettbewerb | 8 / 8 | Fehlende Quelle, getrennte Kennzahlen und Rückweg |
| Einsatzplanung | 6 / 6 | 3, 6 und 12 Monate, technischer Fall ausgeschlossen, Zufluss 241 und Kapazität 240 ergeben Rest 4, 7 und 13 |
| Gemeinsame Prüfung | 52 / 52 | Keine Seitenüberbreite bei 740 und 1.366 Pixeln. Detail und Rückweg für alle Schaltflächen, Planung direkt bedienbar |

Die private Berechnung erfolgt im Admin. Der Viewer wechselt zwischen ausdrücklich freigegebenen Auswahlen. Für den Vergleich werden dieselbe Regelversion, Gesellschaft und Sparte verlangt. Tarifgefilterte Auswahlen sind vom Vergleich ausgeschlossen, da Tariftexte nicht im Viewer vorliegen. Eine eigene Abfrage privater Daten aus dem Viewer ist ausgeschlossen. Die Prüfungen zu fehlenden Quellen belegen keinen vollständigen Positivtest aller Diagrammarten. Nicht verfügbare Regeln bleiben offen.

## #52 · Gesamtprüfung

[Einzelnachweise der 57 Plätze](P5A_PLAETZE.md) und [53 Kennzahlentscheidungen](P5A_KPI_PRUEFUNG.md) ergänzen die 49 Bindungen oben. W031 ist aus der Oberfläche ausgeschlossen. [GEO-Prüfstand und Betriebsgrenzen](P5A_BETA3.md). Der [native Lauf e2d85c0](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50321795106) ist bestanden. Abschlussläufe und genauer Programmstand siehe separaten Prüfbericht.

## Abschlussnachweis für #49, #51 und #52

[Programmstand bb83377](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/commit/bb833773e89c65eddb728cf2b910b38ae6a68717) mit [Jahreslauf](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50326318646) und [Offline- und Updateprüfung](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50326321946). [Messungen und Grenzen](P5A_BETA3_PRUEFBERICHT.txt) sowie [ZIP-, Neuinstallations- und Rückfallprüfung](P5A_BETA3_PAKETPRUEFUNG.md). Die betrieblichen und fachlichen Abnahmen bleiben offen.
