# Erhalt der 65 registrierten KA-Widgets · 0.4.7

Stabile IDs, vorhandene Layouts und historische Freigaben bleiben erhalten. Die neuen Fachansichten verwenden gemeinsame, exakte Populationen und dynamische Gruppen. Das gespeicherte Registry-Layout ist aus jedem Quellboard erreichbar. Die unten benannten Testdateien sind Integrations-/Methodennachweise, keine Behauptung einer separaten Fachanwenderabnahme jedes Widgets. Fehlende Daten und gesonderte Folgefunktionen werden ausdrücklich nicht als fertige Kennzahlen gezählt.

| ID | Name | Quellen | Abdeckung / Grenze | Nachweis |
|---|---|---|---|---|
| KA-W001 | Rechnungsoutput gesamt | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W002 | Output aktuelle KW | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W003 | Output aktueller Monat | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W004 | Wochenentwicklung | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W005 | Monatsentwicklung | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W006 | Jahresvergleich | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W007 | Rechnungsarten | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W008 | Sparte | KA_001 | Implementiert | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W009 | Output Gesellschaft | KA_001 | Implementiert | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W010 | Output Vertragsversion | KA_001 | Implementiert | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W011 | Rechnungslatenz | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W012 | Rechnungsvolumen Euro | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W013 | Gutschriften/Forderungen | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W014 | Vordatierte gebuchte Rechnungen | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W015 | Latenzquantile nach Segment | KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W020 | Rueckstand gesamt | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W021 | Neu ueberfaellig | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W022 | Aus Bestand entfallen | KA_003, KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W023 | Bestandsentwicklung | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W024 | Bestandsbewegung | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W025 | Alter und Fristueberschreitung | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W026 | Fehlerursachen | KA_003 | Implementiert; sensible Originalkategorien lokal freigeben | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W027 | Fehlerursachen Verlauf | KA_003 | Implementiert; sensible Originalkategorien lokal freigeben | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W028 | Abrechnungssperren | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W029 | Rueckstand Sparte | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W030 | Rueckstand Rechnungsarten roh/Mapping | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W031 | Rueckstand Zustaendigkeit | KA_003 | Datenquelle fehlt: keine Zuständigkeit in KA_003 | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W032 | Alter und Fehlerursache | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W033 | Bestandsprognose | KA_003, KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W034 | Woechentliche Fehlerbewegungen | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W035 | Fehlerentwicklung je KW | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W036 | Fehlerwechsel | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W037 | Nettoveraenderung Fehlercode | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W038 | Abarbeitung je Fehlergrund (Buchungsindiz separat) | KA_003, KA_001 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W039 | Wiederkehrende Rueckstaende | KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W040 | Nicht gebuchte Rechnungen | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W041 | Fehlerhafte Rechnungen | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W042 | Status Prognose | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W043 | Buchungsbereite Rechnungen | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W044 | Statusentwicklung | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W045 | Fehlergruppen | KA_006 | Implementiert; sensible Originalkategorien lokal freigeben | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W046 | Alter ungebuchter Rechnungen | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W047 | Fehler Gesellschaft | KA_006 | Implementiert | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W048 | Fehler Sparte | KA_006 | Implementiert | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W049 | Ungebuchtes Rechnungsvolumen | KA_006 | Fachregel offen: Betrag ungebuchter KA_006-Rechnungen | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W050 | Bestandsbewegungen | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W051 | Statusuebergaenge | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W052 | Entwurf und sonstige Bearbeitungsstatus | KA_006 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W060 | Abrechnungsforecast 12 Monate (Stichtage) | KA_005 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W061 | Forecast Sparte | KA_005 | Implementiert | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W062 | Forecast Vertragsversion | KA_005 | Implementiert | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W063 | Ablesearten | KA_005 | Implementiert | cube.test.cjs + profile-browser.test.cjs; Registry-Integration |
| KA-W064 | Vertragsbeendigungen (keine automatische Schlussrechnung) | KA_005 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W065 | Historischer und zukuenftiger Plan-Ist | KA_005, KA_001, KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W066 | Erwarteter manueller Aufwand (Szenario) | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W067 | Personalbedarf je Monat | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W068 | Kapazitaetsluecke | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W069 | Rueckstandssimulation | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W070 | Saisonale Arbeitsbelastung | KA_005 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W071 | Monatlich wiederkehrende Termine | KA_005 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W072 | Kohortenerfuellung und Restmenge | KA_005, KA_001, KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W073 | Nicht terminierbare/mehrdeutige Planmengen | KA_005 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W074 | Erwarteter Rechnungsausgang (Latenzverteilung) | KA_005, KA_001, KA_003 | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W075 | Bedingte Restlaufzeit nach Alter/Fehler | KA_005, KA_001, KA_003 | Beobachtete Abgänge implementiert; Restlaufzeitmodell gesonderter Folgeauftrag | p4-business / p4-reference + usability-browser.test.cjs |
| KA-W076 | Manuelle Faelle und Bearbeitungszeit | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Implementiert | p4-business / p4-reference + usability-browser.test.cjs |

Die bestätigten KA_001-Beträge, Belief_S/G, Gesellschaft/Lieferant, Version und Ableseart benötigen keine erneute Fachfreigabe. Alte Katalogvorbehalte dazu wurden entfernt. Alle zusätzlichen registrierten Qualitätsbausteine stehen vollständig in P47_KATALOG.json.
