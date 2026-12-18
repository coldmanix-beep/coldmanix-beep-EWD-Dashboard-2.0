# Kennzahlprüfung mit fünf synthetischen Quellen

Der Node-Test „Revision 8: cross-check each“ in application-core/test/lw-beta1-foundation.test.cjs berechnet eine gemeinsame Kohorte. Anlage 01.01. bis 08.12.2026, Wissensstichtag 08.12.2026, Strom, alle Gesellschaften und Tarife. Zwei ausdrücklich bestätigte LW002-Snapshots vom 01.12. und 08.12.2026. LW007 bestätigt 12345:Z01. Regelstand ist die erste aktive private Freigabe mit Status 101, Prozess 11 und Gruppe 10 aus der einzigen synthetischen REF_001 für LW002 und LW003. Der Test prüft die tatsächliche, je Lauf neue Versionskennung. Keine allgemeine Vollständigkeitsannahme.

In application-core nach Build erneut erzeugbar mit `EWD_LW_MATRIX=/tmp/neue-matrix.md node --test --test-name-pattern='cross-check each' test/lw-beta1-foundation.test.cjs`. Der Zielpfad darf noch nicht existieren. Regeltexte und fachliche Grenzen stehen in der [Abnahmematrix](P5A_LW_ABNAHME.md).

Die Zahlenspalten enthalten das unabhängige Soll und das Ergebnis der Engine. Bei unavailable, reserved und disabled prüft der Test ausschließlich die Verfügbarkeitssperre. M039 und M049 benötigen geprüftes GEO-Matching, M053 eine fachlich bestätigte Risikoregel. M047 hat keine bestätigte Ablehnungsregel in dieser Kohorte. M040 weist zwei LW002-Lieferungen aus. M050 weist je einen Altlieferantenauftrag und einen Kündigungseingang getrennt aus. Die Szenariorechnungen stehen unter der Tabelle.

| ID | Quelle | Einheit oder Schlüssel | Zeitbasis | Soll | Ist |
|---|---|---|---|---|---|
| LW-M001 | LW_002 | GPKUWECHSELID | letzter beobachteter Snapshot | 2 | 2 |
| LW-M002 | LW_002 | GPKUWECHSELID | letzter beobachteter Snapshot | 1 | 1 |
| LW-M003 | LW_002 | GPKUWECHSELID | letzter beobachteter Snapshot | 1 | 1 |
| LW-M004 | LW_002 | GPKUWECHSELID | letzter beobachteter Snapshot | 1 | 1 |
| LW-M005 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M006 | LW_002 | GPKUWECHSELID | Snapshotdatum minus TAG | 2 | 2 |
| LW-M007 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M008 | LW_002 | GPKUWECHSELID | Snapshotvergleich | 1 | 1 |
| LW-M009 | LW_002 | GPKUWECHSELID | Snapshotvergleich | 1 | 1 |
| LW-M010 | LW_002 | GPKUWECHSELID | Snapshotvergleich | 1 | 1 |
| LW-M011 | LW_003 | GPKUWECHSELID | Anlagemonat zum Wissensstichtag | 2 | 2 |
| LW-M012 | LW_003 | GPKUWECHSELID | Anlageperiode / letzter beobachteter Stand bis Wissensstichtag | 2 | 2 |
| LW-M013 | LW_003 | GPKUWECHSELID | Anlageperiode / letzter beobachteter Stand bis Wissensstichtag | 1 | 1 |
| LW-M014 | LW_003 | GPKUWECHSELID | Anlageperiode / letzter beobachteter Stand bis Wissensstichtag | 2 | 2 |
| LW-M015 | LW_005 | CRMAUFTRAGSID | beobachteter Registerstand / Anlagekohorte | 2 | 2 |
| LW-M016 | LW_005 | CRMAUFTRAGSID | Anlagekohorte / Wissensstichtag | 1 | 1 |
| LW-M017 | LW_005 | ANMELDUNG_ID | Anlagekohorte des Auftrags / Wissensstichtag | 1 | 1 |
| LW-M018 | LW_005 | CRMAUFTRAGSID | Anlagekohorte / Wissensstichtag | 1 | 1 |
| LW-M019 | LW_005 | M018 / M015 | gleiche Anlagekohorte / Wissensstichtag | 50 | 50 |
| LW-M020 | LW_005 | CRMAUFTRAGSID | Anlagekohorte / Wissensstichtag | 1 | 1 |
| LW-M021 | LW_005 | CRMAUFTRAGSID | Anlagekohorte / Wissensstichtag | 1 | 1 |
| LW-M022 | LW_006 | CRMAUFTRAGSID E02 | beobachteter Registerstand | 1 | 1 |
| LW-M023 | LW_006 | CRMAUFTRAGSID | Anlageperiode / letzter beobachteter Stand bis Wissensstichtag | 1 | 1 |
| LW-M024 | LW_007 | GPKUWECHSELID | beobachteter Registerstand | 1 | 1 |
| LW-M025 | LW_007 | GPKUWECHSELID | Anlageperiode und Wissensstand | 1 | 1 |
| LW-M026 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M027 | LW_005 | CRMAUFTRAGSID | bestätigter Liefertermin bis Wissensstichtag | 1 | 1 |
| LW-M028 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M029 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M030 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M031 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M032 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M033 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M034 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M035 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | scenario | scenario |
| LW-M036 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | scenario | scenario |
| LW-M037 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | scenario | scenario |
| LW-M038 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | scenario | scenario |
| LW-M039 | LW_005, LW_006 | Eindeutige Aufträge je Quelle | Anlageperiode und Wissen | geo | geo |
| LW-M040 | LW_002, LW_003, LW_005, LW_006, LW_007 | Liefermanifest | Quellstichtag | kein Gesamtwert | kein Gesamtwert |
| LW-M041 | LW_005 | CRMAUFTRAGSID | ursprüngliche Anlagekohorte / bestätigter Termin | 1 | 1 |
| LW-M042 | LW_005 | CRMAUFTRAGSID | bestätigter Termin nach Wissensstichtag | 0 | 0 |
| LW-M043 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M044 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | unavailable | unavailable |
| LW-M045 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | scenario | scenario |
| LW-M046 | — | noch nicht freigegebene Formel | noch nicht freigegebene Zeitbasis | disabled | disabled |
| LW-M047 | LW_005 | ANMELDUNG_ID | Anlageperiode und Wissensstand | kein Gesamtwert | kein Gesamtwert |
| LW-M048 | LW_005, LW_006 | CRM-Aufträge | Anlageperiode / Wissensstichtag | 1 | 1 |
| LW-M049 | LW_006 | CRM-Aufträge | Anlageperiode / Wissensstichtag | geo | geo |
| LW-M050 | LW_005, LW_007 | getrennte Quell-IDs | Anlageperiode / Wissensstichtag | kein Gesamtwert | kein Gesamtwert |
| LW-M051 | LW_005 | CRM-Aufträge | Anlageperiode / Wissensstichtag | 2 | 2 |
| LW-M052 | LW_005 | CRM-Aufträge | Anlageperiode / Wissensstichtag | 1 | 1 |
| LW-M053 | LW_005 | CRM-Aufträge | Anlageperiode / Wissensstichtag | reserved | reserved |

## Planung

Für 3, 6 und 12 Monate wurde ein operativer Fall aus M004 übernommen. Der technische Fall aus M002 bleibt ausgeschlossen. Annahmen je Monat sind ein VZÄ, 10 Tage, 8 Stunden pro Tag, 50 % produktiv, 2 Fälle pro produktivem Tag, 60 Minuten pro Fall und 11 zusätzliche Fälle.

| Kennzahl | Soll | Ist |
|---|---|---|
| M035 Kapazität | 10 | 10 |
| M036 Bedarf im ersten Monat | 12 Stunden | 12 Stunden |
| M037 Bedarf im ersten Monat | 0,3 VZÄ | 0,3 VZÄ |
| M038 Restbestand nach 3 / 6 / 12 Monaten | 4 / 7 / 13 | 4 / 7 / 13 |
| M045 Produktivstunden | 40 | 40 |

## Ergänzender Positiv- und Negativtest M047

„M047 accepts only exclusively negative attempts“ prüft den Ablehnungsstatus 101 unter der präzisen REF-Version des Imports. Drei Versuche bestehen aus einer rein negativen Antwortmenge mit Dublette, einer gemischten Antwortmenge und einem unbekannten Status. Ohne Freigabe kein Wert, nach Freigabe genau ein abgelehnter Versuch. Nach Folgeimport mit anderer Referenzversion wieder kein Wert. Soll und Ist stimmen überein.

## GEO-Zusatzprüfung

„geo“ in der Kohorte ohne Referenz kennzeichnet die separate Auswertung. Im Test „M039 and M049“ ergeben zwölf eindeutige Aufträge vier exakte Zuordnungen, zwei eindeutige reine PLZ-Treffer, zwei mehrdeutige, zwei fehlende, einen ungültigen und einen Konflikt. Soll und Ist für M039 sind sechs von zwölf. Für M049 sind drei und ein E02-Auftrag auf zwei Referenzorte verteilt. Die synthetische Schwelle drei unterdrückt die Einzelzelle und wegen der Differenz zur Gesamtsumme auch die Dreierzelle. Die geschützte E02-Ebene enthält keine Ortsnamen. Im Browserfall ergibt die gesonderte TEST-2-Regel vier und zwei Aufträge, drei und zwei E02 sowie einen Saldo von eins und null. Für Testort sind vier bestätigte Liefertermine geprüft. LW007 bleibt separat. M053 bleibt ohne belegte Risikoregel nicht verfügbar.
