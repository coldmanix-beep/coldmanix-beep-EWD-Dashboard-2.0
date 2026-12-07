# Zentraler Exportvertrag · EWD Dashboard

Verbindlich ab Programm 0.4.8, technischer Vertrag `ewd-export-1`. Gilt für KA, LW, MAKO, SDK, FM, NA und DA. In 0.4.8 sind ausschließlich die vier vorhandenen KA-Exporte fachlich implementiert. Andere Fachboards erhalten hiermit keine Entwicklungs- oder Produktivfreigabe. P5 bleibt gesperrt.

## Eine gemeinsame Importarchitektur

Der zentrale Katalog liegt in `application-core/src/export-contract.ts`. `ka/schema.ts` verwendet dessen bestehende KA-Definitionen für den vorhandenen CSV-Parser. Ordnerauswahl, Queue/Worker, Konfliktprüfung, Ledger, Archiv und Veröffentlichung bleiben dieselbe Engine. Ein neuer Fachboardauftrag erweitert diesen Katalog und die geprüften fachlichen Berechnungen; eine zweite Importarchitektur ist nicht zulässig.

Jeder Adapter deklariert Kennung/Fachfamilie, unveränderlich versionierte Revision, vollständigen Exportnamen, Spalten in exakter Reihenfolge, Strategie, Schlüsselspalten, fachliche Zeitrollen, Exporttyp-Spalte/-Werte, BASE-Semantik und Grenzen. Neue Revisionen benötigen lesbare Altdefinitionen oder eine ausdrücklich geprüfte Migration; unbekannte Revisionen werden gesperrt, niemals still umgedeutet.

## Dateinamen

`<EXPORTNAME>_BASE_YYYY-MM-DD.csv` bezeichnet einen Ausgangsbestand zum fachlichen BASE-Stichtag. `<EXPORTNAME>_YYYY-MM-DD.csv` bezeichnet eine laufende Lieferung zum deklarierten Quell-/Ausführungsstichtag. Groß-/Kleinschreibung und vorhandene Kopiensuffixe wie ` (1)` oder `(2)` vor `.csv` bleiben erlaubt. Das Datum muss ein gültiger ISO-Kalendertag sein. Datumslose BASE, `YYYY.MM.DD`, ungültige Schalttage und unbekannte Namen sind ungültig. Originale werden nicht manuell umbenannt.

| Kennung | Vollständiger Exportname | Strategie | Schlüssel | BASE |
|---|---|---|---|---|
| KA_001 | KA_001_RECHNUNGSOUTPUT | DELTA_UPSERT | RECHNUNGSID | historisches Rechnungsregister ergänzen; keine Löschung |
| KA_003 | KA_003_UEBERFAELLIGE_ABRECHNUNGSAUFTRAEGE | SNAPSHOT | AbrechnungID innerhalb Stichtag | genau ein vollständiger Ausgangsbestand |
| KA_005 | KA_005_ABRECHNUNGSFORECAST | WEIGHTED_SNAPSHOT | VERTRAGSBEGINN, VERTRAGSENDE, VERTRAGSART, VERTRAGSVERSION, FRIST, ABLESEART | genau ein gewichteter Ausgangsplanstand |
| KA_006 | KA_006_RECHNUNGSOUTPUT_NICHT_GEBUCHT | SNAPSHOT | RECHNUNGSID innerhalb Stichtag | genau ein vollständiger Bestand nicht gebuchter Rechnungen |

Die vollständigen CSV-Spalten stehen maschinenlesbar im Katalog und in den bestehenden KA-Feldverträgen. Semikolon, CSV-Quoting, UTF-8/optional BOM, konservativ geprüftes Windows-1252, deutsche Datums-/Zeit-/Dezimalformate, Nullwerte und String-IDs bleiben unverändert. Header und Spaltenzahl werden exakt geprüft. Keine neue Pflichtspalte.

## Lieferrolle und EXPORT_TYP

KA_001: Ein neuer `_BASE_`-Name verlangt bei vorhandenen Datenzeilen `EXPORT_TYP=BASE`. Laufende DELTAs verwenden DELTA. Ein bisheriger datierter Name mit BASE-Inhalt bleibt als `LEGACY_BASE` zulässig. BASE/DELTA in derselben Datei und BASE-Name mit DELTA-/unbekanntem Inhalt sind Widersprüche. Sonstige bisherige Altklassifikationen bleiben nur im bestehenden ausdrücklich dokumentierten Legacy-Profil zulässig und werden als nicht gesichert kenntlich gemacht. Die Dateinamensrolle allein hebt keine Inhaltsprüfung auf.

KA_006: `_BASE_` ändert die Lieferrolle, nicht die Fachstrategie oder Pflichtspalten. `EXPORT_TYP=SNAPSHOT` bleibt erhalten. Alte laufende Klassifikationen werden nach dem bisherigen Vertrag behandelt, nicht als neue BASE erfunden. KA_003 und KA_005 erhalten keine künstliche EXPORT_TYP-Spalte.

Eine leere, strukturell gültige BASE ist bei einem Snapshot eine echte beobachtete Null. Ein leerer Register-BASE löscht keine vorhandenen Rechnungen.

## Zeit und Abdeckung

Der Dateiname liefert einen **deklarierten fachlichen Quellstichtag**. Bei BASE ist dieser zugleich BASE-Stichtag und oberer Wissensbezug, nicht der früheste enthaltene Rechnungstag. Wo kein davon unabhängiger technischer Ausführungszeitpunkt geliefert wird, bleibt dieser ausdrücklich unbekannt (`technicalExecutedAt=null`). `Entry.execution` bleibt aus Kompatibilitätsgründen der bisherige interne Alias für den deklarierten Quellstichtag, keine Behauptung einer Uhrzeit. Der tatsächliche Importzeitpunkt wird separat als `importedAt` erfasst.

Je deklarierter fachlicher Zeitrolle werden tatsächlich vorhandenes Min/Max, gültige, fehlende/ungültige und nach dem Quellstichtag liegende Datumswerte ermittelt. Rechnungsdatum, Anlagezeit und Leistungszeitraum sind getrennt. Bei KA_003 ist Planmonat ein Monat, kein erfundener Beobachtungstag. Vertragsbeginn/-ende aus KA_005 erzeugen keine historischen Plansnapshots. Das offene Ende 4999 wird als geliefertes Vertragsfeld erhalten, nicht als gemessener Prognosehorizont.

`completeness=NOT_PROVEN` bleibt verbindlich: Weder BASE-Name noch Min/Max beweisen einen vollständigen Zeitraum oder lückenlose Daten. Als Beobachtungsstichtage erscheinen nur tatsächlich eingelesene Stände. Bei identischen Snapshot-Inhalten an unterschiedlichen Stichtagen bleiben beide Beobachtungen bestehen.

KA_001 kann vor seinem Quellstichtag datierte Rechnungen rückblickend auswerten. Das ist eine Rückrechnung des dann bekannten Registers. Eine historische As-of-Auswertung darf einen später bekannten BASE oder eine spätere Korrektur nicht vor deren Wissensstichtag verwenden. Vordatierte Rechnungen sind zulässig, bleiben außerhalb des bestätigten Outputs und werden separat gezählt.

## Historisierung, Konflikte und Archiv

Reihenfolge der Anlieferung ist ohne Bedeutung; ausgewertet wird chronologisch nach Quellstichtag. BASE darf fehlen, später geliefert oder später erneut geliefert werden. Es gibt keinen Reset und keine automatische Rechnungs-Löschung. Ein späterer BASE aktualisiert nur enthaltene Rechnungs-IDs; ein älterer BASE verdrängt keine neueren bekannten Werte.

Die logische Identität bleibt Quelle + fachlicher Stichtag + registrierter Strategie-/Schemavertrag. Originalbytes erhalten ihren SHA-256. Gleiches Original an gleichem Stichtag ist eine Dublette. Unterschiedlicher Inhalt am gleichen Stichtag wird als Konflikt zurückgestellt und nur nach ausdrücklicher Korrekturbestätigung übernommen. Das gilt auch zwischen BASE und laufender Lieferung. Identische Inhalte beider Rollen sind nur nach erfolgreicher gemeinsamer Schema-/Inhaltsprüfung äquivalent; der erste unveränderliche Datenbeleg bleibt erhalten, die weitere Anlieferung ist im Lauf-/Archivbeleg nachvollziehbar. Kein globaler Hash-Deduplizierer über verschiedene Beobachtungstage.

Neue private Registertransaktionen verwenden `ewd-ka-registry-2`, mit versioniertem Exportbeleg in Entry und normalisierter Partition. Das komprimierte Trägerformat bleibt `ka-columns-gzip-1`. Reader akzeptieren alte Transaktionen/Partitionen unverändert. Alte Lieferrollen werden aus vorhandenen normalisierten EXPORT_TYP-Werten abgeleitet, soweit gesichert; fehlende Dateinamen oder technische Zeitpunkte werden nicht erfunden. Dafür wird kein Original-CSV neu benötigt und keine Altdatei umgeschrieben.

Das öffentliche Filtergrundlagenformat 3 ergänzt ausschließlich geprüfte Abdeckung und Rollen-/Stichtagslisten. Alte Formate 2 und Finanzformat 1 bleiben lesbar. Keine Originaldateinamen, Quell-IDs, ID-Hashes, Rohzeilen oder ungeprüften Texte in der Anwenderfreigabe. Der private Laufbeleg behält den Originalnamen; der herunterladbare technische Importbericht entfernt ihn wie bisher.

Das Archiv bewahrt Originalbytes/-name und Hash, Datumspfad nach ISO-Wochenjahr/KW des fachlichen Quellstichtags, kollisionssichere Revision, Import-/Partitionsbezug und rückgelesenen Archivbeleg. Vor Entfernung aus dem Eingang: normalisierte Partition wieder öffnen/verifizieren, Archivkopie bytegleich rücklesen, Beleg persistieren, Quelle nochmals unverändert prüfen und Exklusivität bestätigen. Keine endgültige Löschung. Fehler, Konflikte, Abbruch, fehlende Rechte und zu große Dateien bleiben im Eingang. Unabhängige gültige Quellen können weiterverarbeitet werden; systemische Speicher-/Integritätsfehler stoppen sicher und erhalten den letzten gültigen Marker.

## Weitere Strategien: nur explizite spätere Erweiterung

Der Vertrag kann EVENT_HISTORY und MULTI_SNAPSHOT ausdrücken. Eine Ereignishistorie braucht einen bestätigten Ereignisschlüssel und ein Ereigniszeitfeld. Mehrstichtags-Snapshots brauchen ein bestätigtes Beobachtungsfeld, Schlüssel aus Beobachtung + Fachschlüssel, Partitionierung je tatsächlichem Beobachtungstag und Prüfung aller Tage gegen die deklarierte BASE-Grenze. Eine Originaldatei wird einmal archiviert; sämtliche erzeugten Partitionen müssen gemeinsam bestätigt und mit Originalhash/Importbeleg verknüpft sein. Bis diese Engine-Erweiterung beauftragt und geprüft ist, blockiert der Parser diese Laufzeitstrategien ausdrücklich. Die bestehenden KA-Snapshots bleiben genau ein Stand. Keine historischen Beobachtungsfelder oder SQLs werden erfunden.

## Schutzgrenzen und sichere Lieferalternative

| Grenze | 0.4.8 |
|---|---:|
| KA_001 Originaldatei | 96 MiB; über 64 MiB nur gültiger BASE-Inhalt |
| Andere KA-CSV | 64 MiB |
| Logische CSV-Datensätze pro Datei | 1.000.000; Dubletten zählen zur gelesenen Menge |
| Einzelnes CSV-Feld | 65.536 Zeichen |
| Normalisierte Partition | 192 MiB, vor Persistierung geprüft |
| CSV-Dateien je Ordnerlauf | 2.000 |
| Öffentlicher Paketumschlag | 64 MiB; keine stille Kürzung |

Weitere geerbte Zell-/Stichtags-/Musterschutzgrenzen bleiben erhalten. Große Dateien sind keine unbegrenzte Kapazitätszusage. Der Bericht misst breite mehrjährige synthetische BASE-Daten nahe 96 MiB sowie mehrjährige Snapshotbestände. Die Kompression des künstlichen Breitenstresses ist keine Prognose für Firmendaten.

Überschreitungen erfordern einen mit dem Fachteam abgestimmten kleineren Exportumfang oder eine separat geprüfte segmentierte Erweiterung derselben Engine. Nicht mehrere manuell geteilte Dateien gleichen Stichtags als vollständige Snapshots ausgeben. Für KA_001 sind bestätigte fortlaufende, eindeutig datierte Registerlieferungen ohne Reset möglich; Snapshot-/Planquellen bleiben nur an ihren tatsächlichen Standtagen auswertbar. Kein Ableiten erfundener Stände aus Geschäftsdatumsfeldern.

## Verbindlicher Standard für weitere Fachboards

Siehe [Auftragsrahmen](FACHBOARD_AUFTRAG_STANDARD.md), [Architektur](ARCHITEKTUR.md) und AGENTS.md. Neue Fachboards dürfen die vorhandene Engine nur über überprüfte Verträge erweitern. Datenquelle, Strategie, Schlüssel, Zeitrollen, BASE-/Korrekturbedeutung, Veröffentlichungsschutz und Abnahme müssen vor fachlichen Kennzahlen konkret bestätigt sein. Dies ersetzt keine Freigabe zur Entwicklung von LW/MAKO/SDK/FM/NA/DA und hebt die P5-Sperre nicht auf.

## Erweiterung 0.4.9: unveränderte CSV, neue sichere Auswertungsaggregate

Die vier Header und Importstrategien bleiben unverändert. Keine neue Turnusspalte, keine Ableitung jährlicher/monatlicher tatsächlicher Rechnungen aus Laufzeit oder Leistungszeitraum. 31.12.4999 bleibt normalisiertes offenes Ende; innerhalb gültiger Laufzeit aktiv, niemals Endpotenzial. Ein separates gewichtetes Endpotenzial verwendet nur gültige endliche Enden nach Planstichtag im Zielhorizont. Reguläre FRIST-Termine bleiben unabhängig; keine unbestätigte Ersetzungsregel.

Öffentlicher Cube 4 erweitert die vorhandene sichere Aggregatgrenze. Fehlerzellen enthalten eine geprüfte Menge statischer Fehlerlabels/Obergruppen, keine Rohtexte. Mitgliedschaftskohorten sichern exakte Vereinigungs-/Vertragsmengen und Wechsel je tatsächlich gleicher privater ID, ohne Identifikatoren zu veröffentlichen. Rohtextänderungen werden nur als gezählte Gleichheitsmuster getrennt von Codewechseln beschrieben. Katalogrevision `ka-errors-2026-12-05.1`; stabile interne EWD-Codes sind keine FirstSale-Nummern.

KA_001 ergänzt aggregierte historisierte Wertgültigkeiten: Quellstichtag `origin`, optional exklusiver Folgestichtag `until`, fachliches Rechnungsdatum separat. Historische Vergleiche wählen nur damals deklarierte Kenntnis und nie spätere Registerkorrekturen. Ein weiterer sicherer Aggregatbereich zählt neu beobachtete/aktualisierte IDs pro Lieferstichtag. Fehlende IDs im DELTA sind keine Abgänge. Diese Aggregate entstehen aus unveränderten normalisierten Partitionen; Original-CSV werden nicht erneut benötigt. KA_003/006 bleiben beobachtete Snapshots; KA_005-Pläne werden nur bei identischem gemeinsamen Zielzeitraum verglichen, keine individuellen Vertragsbewegungen aus Gruppen behauptet.

Alle Grenzen bleiben erhalten. Die spätere Änderung einer Katalog-/Formatrevision benötigt lesbare Altdefinitionen oder eine geprüfte Migration; keine stille Umdeutung alter Freigaben. Alte Cube 2/3 und Finance-v1 bleiben unverändert lesbar. Ein Rückfall auf altes Programm erfordert dessen passenden Daten-/Ergebnis-Sicherungsstand. Windows-, SMB-, ACL-, Mehrleser- und Echtdatenabnahme bleiben extern. P5 bleibt gesperrt.

## Ergänzung 0.4.10

Keine Änderung der CSV-Header, Strategien, BASE-/DELTA-/Snapshot-/Archiv-/Quellzeitverträge oder Schutzgrenzen. KA_001-Periodenleistung nutzt das aktuell bekannte deduplizierte Register mit RECHNUNGSDATUM; historische As-of-Daten bleiben für Audit/Prognose erhalten. Vollständigkeit weiterhin NOT_PROVEN. Neue interne Fehlerkatalogrevision `ka-errors-2026-12-05.2` behält Codes/Labels bei, erweitert bestätigte Varianten und prüft Teilmeldungen. Alte Revision `.1` wird explizit gelesen, nie rückwirkend umgedeutet; alte 0.4.9-Programme kennen die neue Revision nicht. Rückfall mit passendem vollständigen Sicherungsstand. Neue Regeln sind aus normalisierten privaten Daten ohne Original-CSV neu berechenbar. RC3.6.2-Vollständigkeit und lokale Echtabdeckung nicht behauptet.

Private Laufbelege enthalten genaue Dateiidentität/Endzustände/Archiv-/Freigabebestätigung und Phasenmessungen, sind kein Bestandteil der Anwenderfreigabe. Originaldateien und Integritätsprüfungen bleiben geschützt. Keine neue Schlussrechnungs-Ersetzungsregel, keine tatsächliche Jahres-/Monatsturnusklassifikation. P5 STOP.

## P5A 0.5.0 · ausdrücklich freigegebene LW-Legacy-Adapter

Issue #33 ersetzt die früheren P5A-Startsperren. Vier KA-Verträge unverändert. Neu: LW_002_VERSORGERWECHSEL_KLAERFAELLE (19 Spalten, Snapshot, GPKUWECHSELID), LW_003_VERSORGERWECHSEL (19, Register, GPKUWECHSELID), LW_005_NEUKUNDENGEWINNUNG (66, Register, CRMAUFTRAGSID mit vier typisierten Prozess-/Antwortrollen), LW_006_KUENDIGUNGEN_CRM (42, Register, CRMAUFTRAGSID mit Kündigung/Antwort; fachliche E02-Teilpopulation), LW_007_EINGEHENDE_KUENDIGUNGEN (45, Register, GPKUWECHSELID mit Antwort; CRM-ID kein Hauptschlüssel). Vollständige exakte Reihenfolge maschinenlesbar in `src/lw/headers.ts`, unverändert aus Anhang A #33. Neuere Planumfänge 175/133/93 sind keine freigegebenen Header.

Datierte BASE und reguläre Dateien verwenden dieselbe Namens-/Korrektur-/Archiv-/Integritätslogik. CSV-Spaltenobergrenze folgt jetzt exakt dem jeweiligen Vertrag, Feldgrenze 65.536 bleibt. Alle LW-Originale zunächst höchstens 64 MiB, 1 Mio. logische Zeilen und 192 MiB normalisierte Partition. Keine stille Kürzung oder automatische ungemessene Erhöhung. Messungen und tatsächliche Kapazitätsgrenzen siehe P5A-Bericht. Register-BASE ergänzt, fehlende IDs löschen nichts; ältere Kenntnis überschreibt neuere nicht. LW_002 TAG ist Entstehung, LW_003 TAG Ereignis, LW_005/006 DATUM Auftrag, LW_007 DATUM Eingang. SourceAsOf bleibt deklarierte Kenntnis/Beobachtung, keine erfundene Ausführungsuhrzeit. Keine vollständige Abdeckung aus BASE-Name/Min/Max ableiten.

Neue Status-ID-, Lieferbeginn-/Ende-, PLZ-/Ort- und IST_KUENDIGUNG-Verträge warten auf DATA-02–04/06. Keine unbekannten Spalten tolerieren oder aus Planumfängen konstruieren. Nicht erhoben, leer, gültig und ungültig werden in der Verfügbarkeits-/QS-Schnittstelle unterschieden. Ungültige Pflichtformate sperren die konkrete Datei, keine unbemerkte Zeilenentfernung. Originale, Antworten und EBD bleiben privat. P6/P5B/Designer nicht freigegeben.


## Exportvertrag – Ergänzung 0.5.1, Issue #35

Verbindliche endgültige LW/REF-Strukturen: P5A_051_QUELLEN_FELDKATALOG.json. Dieselbe Engine übernimmt abschnittsweise LW/REF-Dateien ohne 64-MiB-Originalgrenze; KA-Verträge bleiben erhalten. Registryrevision 3, 2-MiB-Leseblöcke, komprimierte immutable Abschnitte, SHA-/Readback-Prüfung und atomare Indexaktivierung. Logische technische Obergrenzen (eine Million Zeilen je Datei, 65.536 Zeichen je Feld, 32 MiB je CSV-Datensatz) bleiben ausdrücklich erhalten; keine unbegrenzte Kapazitätsbehauptung. Nominaldatum, tatsächlicher Kenntniszeitpunkt und geprüfter Snapshot getrennt. Alte normalisierte Daten bleiben lesbar, LW_005 Legacy66 wird nicht erneut als CSV angenommen. Referenz: P5A_051_ENTWICKLUNG.md, P5A_051_STATUSVERTRAG.md und P5A_051_WIEDERHERSTELLUNG.md. Geo-/Tarifmapping zurückgestellt, P6/P5B/Designer STOP.

## 0.5.2 · ausdrückliche Zuordnung bestehender BASE-Originale

Eine lokal geprüfte Gruppe kann zwei bis200 erkennbare LW_003-Originaldateien mit unterschiedlichen Dateistichtagen zu einem ausdrücklich bestätigten gemeinsamen BASE-Stichtag verbinden. Der private Beleg bindet vollständigen Originalhash, Originalname, Teilnummer/Anzahl, gemeinsamen Stichtag, Grund und Bestätigungszeit. Keine Umbenennung/Umdatierung der Originale, keine freie Erkennung unbekannter Header und kein neues Exporterfordernis. Die vollständige Gruppe aktiviert atomar nach globaler Schlüssel-/Konfliktprüfung. Eine geänderte Originaldatei unter einem zugeordneten Namen wird zurückgehalten; Korrekturen bleiben geprüft und auditierbar. Der abgeleitete logische Gruppenbeleg `groupAssignment` enthält keinen vorgetäuschten Originaldateinamen. Unbekannte oder nicht eindeutig zuordenbare Lieferungen bleiben prüfpflichtig.

Die bisherigen KA-Originalgrößen-/Zeilenregeln bleiben erhalten. Neue große KA-Ergebnisgrundlagen verwenden paginierte geprüfte Blöcke; CSV-Header, Spaltenrollen und fachliche Gewichte werden nicht geändert. Identische KA005-SQL-Aggregate sind Dubletten und werden nicht erneut addiert.
