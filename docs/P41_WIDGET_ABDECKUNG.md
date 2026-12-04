# KA-Fachboard · Abdeckung der 65 Widget-Definitionen

Die Statusangaben stammen aus derselben Registry wie die Anwendung. „Berechnet“ setzt passende importierte Daten voraus. Szenarien und Teilfunktionen sind ausdrücklich gekennzeichnet.

| ID | Baustein | Quellen | Status | Berechnung oder offene Voraussetzung |
| --- | --- | --- | --- | --- |
| KA-W001 | Rechnungsoutput gesamt | KA_001 | Berechnet | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. |
| KA-W002 | Output aktuelle KW | KA_001 | Berechnet | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. |
| KA-W003 | Output aktueller Monat | KA_001 | Berechnet | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. |
| KA-W004 | Wochenentwicklung | KA_001 | Berechnet | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. |
| KA-W005 | Monatsentwicklung | KA_001 | Berechnet | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. |
| KA-W006 | Jahresvergleich | KA_001 | Berechnet | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. |
| KA-W007 | Rechnungsarten | KA_001 | Berechnet | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. |
| KA-W008 | Sparte | KA_001 | Teilfunktion, Fachfreigabe | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. Die Auswertung benötigt eine lokal freigegebene Sparte je Vertragsart. |
| KA-W009 | Output Gesellschaft | KA_001 | Teilfunktion, Fachfreigabe | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. Die Auswertung benötigt die lokal freigegebene Zuordnung des gelieferten Felds zur Gesellschaft. |
| KA-W010 | Output Vertragsversion | KA_001 | Teilfunktion, Fachfreigabe | Eindeutige Rechnungen mit Status Gebucht bis Berichtsstichtag. Zeitachse ist das Rechnungsdatum. Kennzahlen verwenden ausschließlich lokal freigegebene Gruppen für Vertragsversionen. |
| KA-W011 | Rechnungslatenz | KA_001 | Berechnet | Kalendertage zwischen BIS und Rechnungsdatum. Vordatierte Rechnungen sind ausgeschlossen. |
| KA-W012 | Rechnungsvolumen Euro | KA_001 | Fachfreigabe | Für Eurobeträge fehlen die bestätigte Währung, Vorzeichenregeln und Behandlung von Korrekturen. |
| KA-W013 | Gutschriften/Forderungen | KA_001 | Fachfreigabe | Die fachliche Zuordnung von Forderungen, Gutschriften und Stornos fehlt. |
| KA-W014 | Vordatierte gebuchte Rechnungen | KA_001 | Berechnet | Rechnungsdatum liegt nach dem Berichtsstichtag. |
| KA-W015 | Latenzquantile nach Segment | KA_001 | Berechnet | Empirische Quantile je gelieferter Rechnungsart. Negativwerte sind getrennte Qualitätsfälle. |
| KA-W020 | Rückstand gesamt | KA_003 | Berechnet | Letzter erfasster Wochenstand mit eindeutigen Aufträgen. Gesperrte Aufträge sind enthalten. |
| KA-W021 | Neu überfällig | KA_003 | Berechnet | Vergleich der letzten verfügbaren Wochenstände. Abgänge belegen keine Erledigung. |
| KA-W022 | Aus Bestand entfallen | KA_003, KA_001 | Berechnet | Vergleich der letzten verfügbaren Wochenstände. Abgänge belegen keine Erledigung. |
| KA-W023 | Bestandsentwicklung | KA_003 | Berechnet | Letzter erfasster Wochenstand mit eindeutigen Aufträgen. Gesperrte Aufträge sind enthalten. |
| KA-W024 | Bestandsbewegung | KA_003 | Berechnet | Vergleich der letzten verfügbaren Wochenstände. Abgänge belegen keine Erledigung. |
| KA-W025 | Alter und Fristueberschreitung | KA_003 | Berechnet | Die beiden Altersbasen werden getrennt aus dem Stichtag errechnet. Negative Differenzen sind sichtbar. |
| KA-W026 | Fehlerursachen | KA_003 | Teilfunktion, Fachfreigabe | Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. Die zwei geschützten Basisklassen sind berechnet. Der fachliche Fehlerklassen-Katalog fehlt. |
| KA-W027 | Fehlerursachen Verlauf | KA_003 | Teilfunktion, Fachfreigabe | Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. Die zwei geschützten Basisklassen sind berechnet. Der fachliche Fehlerklassen-Katalog fehlt. |
| KA-W028 | Abrechnungssperren | KA_003 | Berechnet | Sperren werden separat ausgewiesen. Ungesperrt bedeutet nicht automatisch bearbeitbar. |
| KA-W029 | Rückstand Sparte | KA_003 | Berechnet | Strom und Gas werden als Originalkategorien angezeigt. Die übrigen Werte bleiben zusammengefasst. |
| KA-W030 | Rückstand Rechnungsarten roh/Mapping | KA_003 | Berechnet | Freigegebene Originalbezeichnungen. Kein Mapping von JVA, SR, Turnus und Schluss. |
| KA-W031 | Rückstand Zuständigkeit | KA_003 | Datenquelle | KA_003 enthält keine Zuständigkeit. |
| KA-W032 | Alter und Fehlerursache | KA_003 | Berechnet | Fristüberschreitung nach Fehlerklasse. Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. |
| KA-W033 | Bestandsprognose | KA_003, KA_001 | Berechnet | Manuelles, versioniertes Szenario mit eigenen Fallzahlen und produktiven Stunden. Zu- und Abgänge je Woche als Szenario. Fehlende Manuelleingaben beenden die Fortschreibung. |
| KA-W034 | Wöchentliche Fehlerbewegungen | KA_003 | Berechnet | Vergleich der letzten verfügbaren Wochenstände. Abgänge belegen keine Erledigung. Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. |
| KA-W035 | Fehlerentwicklung je KW | KA_003 | Berechnet | Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. |
| KA-W036 | Fehlerwechsel | KA_003 | Berechnet | Gezählt werden Aufträge mit verändertem Fehlergrund. Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. |
| KA-W037 | Nettoveränderung Fehlercode | KA_003 | Berechnet | Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. |
| KA-W038 | Abarbeitung je Fehlergrund (Buchungsindiz separat) | KA_003, KA_001 | Berechnet | Vergleich der letzten verfügbaren Wochenstände. Abgänge belegen keine Erledigung. Das Buchungsindiz zählt passende neue Exportbeobachtungen getrennt. Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. |
| KA-W039 | Wiederkehrende Rueckstaende | KA_003 | Berechnet | Neu im Wochenvergleich und in einem früheren Wochenstand bereits vorhanden. |
| KA-W040 | Nicht gebuchte Rechnungen | KA_006 | Berechnet | Letzter vollständiger KA_006-Wochenstand. Status aus dem Export, unbekannte Werte bleiben separat. |
| KA-W041 | Fehlerhafte Rechnungen | KA_006 | Berechnet | Genau die Status Buchungsdaten fehlerhaft und geprüft hat Fehler. |
| KA-W042 | Status Prognose | KA_006 | Berechnet | Prognose bleibt ein eigener Status. |
| KA-W043 | Buchungsbereite Rechnungen | KA_006 | Berechnet | Ausschließlich Rechnungen mit geliefertem Status „für Buchung“. |
| KA-W044 | Statusentwicklung | KA_006 | Berechnet | Letzter vollständiger KA_006-Wochenstand. Status aus dem Export, unbekannte Werte bleiben separat. |
| KA-W045 | Fehlergruppen | KA_006 | Teilfunktion, Fachfreigabe | Der Viewer zeigt nur freigegebene Klassen. Originaltexte sind dem privaten Vergleich vorbehalten. Die zwei geschützten Basisklassen sind berechnet. Das Fachmapping der KA_006-Fehlertexte fehlt. |
| KA-W046 | Alter ungebuchter Rechnungen | KA_006 | Berechnet | Kalendertage ab Anlagezeitpunkt bis zum Snapshot. |
| KA-W047 | Fehler Gesellschaft | KA_006 | Teilfunktion, Fachfreigabe | Fehlerstatus nach lokal freigegebener Gesellschaftsgruppe. KA_006 enthält keine Gesellschaft. Die Auswertung benötigt eine lokal freigegebene Zuordnung. |
| KA-W048 | Fehler Sparte | KA_006 | Teilfunktion, Fachfreigabe | Fehlerstatus nach lokal freigegebener Sparte. KA_006 enthält keine Sparte. Die Auswertung benötigt eine lokal freigegebene Zuordnung. |
| KA-W049 | Ungebuchtes Rechnungsvolumen | KA_006 | Fachfreigabe | Die fachliche Währungs-, Vorzeichen- und Summenfreigabe fehlt. |
| KA-W050 | Bestandsbewegungen | KA_006 | Berechnet | Vergleich der letzten verfügbaren Wochenstände. Abgänge belegen keine Erledigung. |
| KA-W051 | Statusübergänge | KA_006 | Berechnet | Letzter vollständiger KA_006-Wochenstand. Status aus dem Export, unbekannte Werte bleiben separat. |
| KA-W052 | Entwurf und sonstige Bearbeitungsstatus | KA_006 | Berechnet | Letzter vollständiger KA_006-Wochenstand. Status aus dem Export, unbekannte Werte bleiben separat. |
| KA-W060 | Abrechnungsforecast 12 Monate (Stichtage) | KA_005 | Berechnet | Gewichte der jüngsten Planversion. Reguläre Termine innerhalb der inklusiven Vertragslaufzeit. |
| KA-W061 | Forecast Sparte | KA_005 | Fachfreigabe | In KA_005 fehlt die fachlich bestätigte Zuordnung von Vertragsart zur Sparte. |
| KA-W062 | Forecast Vertragsversion | KA_005 | Fachfreigabe | Kennzahlen verwenden ausschließlich lokal freigegebene Gruppen für Vertragsversionen. |
| KA-W063 | Ablesearten | KA_005 | Fachfreigabe | Für die Veröffentlichung der gelieferten Ablesearten fehlt ein freigegebener öffentlicher Katalog. |
| KA-W064 | Vertragsbeendigungen (keine automatische Schlussrechnung) | KA_005 | Berechnet | Enddatum im verfügbaren, gewichteten Stand. |
| KA-W065 | Historischer und zukünftiger Plan-Ist | KA_005, KA_001, KA_003 | Berechnet | Plan nach Terminmonat. Ist nach BIS und bis zum Berichtsstichtag datiert. Aggregierte Rechnungssicht ohne individuellen Erfüllungsnachweis. |
| KA-W066 | Erwarteter manueller Aufwand (Szenario) | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Berechnet | Manuelles, versioniertes Szenario mit eigenen Fallzahlen und produktiven Stunden. |
| KA-W067 | Personalbedarf je Monat | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Berechnet | Manuelles, versioniertes Szenario mit eigenen Fallzahlen und produktiven Stunden. |
| KA-W068 | Kapazitätslücke | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Berechnet | Manuelles, versioniertes Szenario mit eigenen Fallzahlen und produktiven Stunden. |
| KA-W069 | Rückstandssimulation | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Berechnet | Manuelles, versioniertes Szenario mit eigenen Fallzahlen und produktiven Stunden. Zu- und Abgänge je Woche als Szenario. Fehlende Manuelleingaben beenden die Fortschreibung. |
| KA-W070 | Saisonale Arbeitsbelastung | KA_005 | Berechnet | Manuelles, versioniertes Szenario mit eigenen Fallzahlen und produktiven Stunden. |
| KA-W071 | Monatlich wiederkehrende Termine | KA_005 | Berechnet | Monatsletzter einschließlich Schaltjahr, bei gültiger Vertragslaufzeit. |
| KA-W072 | Kohortenerfüllung und Restmenge | KA_005, KA_001, KA_003 | Berechnet | Rechnerische Plan-Ist-Sicht. Restmengen und Rückstandsbestände bleiben getrennt. |
| KA-W073 | Nicht terminierbare/mehrdeutige Planmengen | KA_005 | Berechnet | Je Monat sichtbare Gewichte aus derselben Planversion. Die Zeilen dürfen nicht über Monate addiert werden. |
| KA-W074 | Erwarteter Rechnungsausgang (Latenzverteilung) | KA_005, KA_001, KA_003 | Berechnet | Szenario mit der empirischen Latenzverteilung bekannter, gebuchter Rechnungen. Auswahl- und Reifeeffekte sind offen. |
| KA-W075 | Bedingte Restlaufzeit nach Alter/Fehler | KA_005, KA_001, KA_003 | Teilfunktion, Technisch offen | Beobachtete Abgänge nach Anfangsalter, Fehlerklasse und Sperre im letzten Stichtagspaar. Beobachtete Abgänge sind auswertbar. Eine vergleichbare Latenzzuordnung ist fachlich offen. Bedingte Restlaufzeit und Intervallmodell sind technisch offen. |
| KA-W076 | Manuelle Fälle und Bearbeitungszeit | KA_005, KA_001, KA_003, ADMIN_CAPACITY | Berechnet | Manuelles, versioniertes Szenario mit eigenen Fallzahlen und produktiven Stunden. |

Ergebnis der Registry-Auswertung: 49 berechnet, 9 Teilfunktionen, 7 ohne Ergebnis wegen fachlicher Freigabe oder fehlender Quelle, 0 ohne Anbindung aus technischen Gründen.
