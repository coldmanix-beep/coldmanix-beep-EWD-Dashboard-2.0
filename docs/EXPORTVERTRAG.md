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


## Ergänzung 0.4.11 · KA_003
Die bisherige Regel ohne Turnusspalte wird für KA_003 erweitert. Die bisherigen 17 Felder bleiben Pflicht. Endrechnungsfrist/Turnus ist optional. Der Import ordnet nach Spaltenname zu, schützt vor doppelten und unbekannten Feldern und speichert das neue Feld am Ende der privaten Zeile. Keine Änderung an KA_001, KA_005 und KA_006.
Nur die abgeleitete Kategorie gelangt in den Cube. SR hat Vorrang. JVA mit zum Monatsende ist monatlich, mit zum TT.MM. oder FIX zum TT.MM. jährlich. Kalendertag prüfen. Fehlend, leer, unendlich und unbekannt getrennt halten. Die Vertragsregel belegt keine tatsächliche Periodenlänge. Die Ergebnissicht erfordert das aktualisierte Dashboard. Altdaten bleiben lesbar.

## REF_001 ab 0.4.12

Separater privater Stammdatenimport über Prozessstammdaten → Prozessstatus. REF_001.csv oder REF_001_JJJJ-MM-TT.csv. Der Importzeitpunkt ist kein fachlicher Gültigkeitsbeginn. Die Datei enthält einen vollständigen Stand. Semikolon, UTF-8 oder Windows-1252, auch mit mehrzeiligen zitierten Feldern. Die 20 Pflichtfelder sind in src/ka/ref001.ts definiert. Weitere Felder werden nicht gespeichert. Status-ID als Textschlüssel, keine Auswertung von Rollen oder Bearbeitern. Alle zehn Kennzeichen unabhängig halten. Gleicher Inhalt in geänderter Zeilenfolge erzeugt keine neue Version. Der Dateiname des gespeicherten Standes identifiziert die Fassung.

### LW-Anschluss

Je Vorgang und Richtung die zugehörige Status-ID über resolveStatus nachschlagen. Wenn vorhanden, Prozess-ID und Gruppen-ID prüfen. Fehlend, unbekannt und widersprüchlich separat ausweisen. Keine Klassifizierung nach Textfragmenten. Die referenzierte Version für jeden künftigen LW-Snapshot festhalten. Altdaten nicht automatisch umdeuten. Nur Aggregate im Viewer.

- LW_002 / LW_003 nutzen FXPROZESSSTATUSID mit FXPROZESSID und FXPROZESSGRUPPENID.
- LW_006 verwendet STATUSID_AUSGEHEND und STATUSID_EINGEHEND getrennt.
- LW_007 führt ANTWORT_PROZESSSTATUSID für die Antwort. Andere Richtungen nur über bestätigte Schlüssel.
- LW_005 benötigt bestätigte IDs je Teilprozess. Bei reinen Statusbezeichnungen keine automatische Verknüpfung.


## P5A-Neustart · Alpha.1-Kandidat (noch keine produktive LW-Uebernahme)

Issue #43 / Basis 0.4.12. Die LW-Staging-Profile erweitern die deklarativen Metadaten des zentralen Vertrags: LW002/003 20, LW005 175, LW006 133, LW007 94 Spalten; LW007-Altversionen 89/93 explizit registriert. Keine Aenderung des aktiven KA-Katalogs oder seiner Schutzgrenzen. Nur private Vorschau im vorhandenen Worker und Import Center, kein zweiter Schreibpfad. LW002 Snapshot, LW003/005/006/007 Register ohne Loeschung als spaetere Fachstrategie; keine Persistenz aktiviert. Kandidatenlimits 64/96 MiB und 1 Mio. Zeilen je Profil, kein grosser Jahres-BASE-Nachweis. Pflicht-Haupt-ID numerischer Text, 1-64 Stellen, getrimmt, fuehrende Nullen erhalten. Exakter Header, zweiphasige Originalhash-Pruefung, logische CSV-Datensaetze, REF_001-Referenzversion, Mengen-/Zeiten-/Beziehungs-/Scope-/Geo-Qualitaet. Auswahlintern gleicher Quelltag + unterschiedlicher Hash als Konflikt, noch keine Ledger-Historie oder Korrekturentscheidung. Vollstaendigkeit NOT_PROVEN; technischer Ausfuehrungszeitpunkt nicht erfunden. Keine EBD-Auswertung, keine LW-Partition/Archivierung/Freigabe. [Arbeitsstand 03 und Abnahmegrenzen](P5A_ALPHA1_ARBEITSSTAND03.md).

## Alpha.2 – privater BASE-Datenbestand (Kandidat)

Die registrierten LW-Header und Dateinamenskonventionen bleiben unveraendert. Die bestaetigten privaten Alpha.1-Belege bleiben lesbar. BASE LW002/005/006/007 wird auf derselben verifizierten Originalquelle normalisiert, in private Partitionen geschrieben und nach Ruecklesen mit Manifest aktiviert. Aeltere Staende bleiben erhalten, aktive Quelle = juengster deklarierter BASE-Quelltag. Keine Vollstaendigkeitsbehauptung aus Datum/Zeilenzahl. Identische Lieferungen idempotent; anderer Hash am selben Quelltag bleibt Konflikt. LW003 und laufende Lieferungen noch nicht aktivieren. Vor Originalentfernung verifizierte Archivkopie und bestaetigte Exklusivitaet erforderlich. LW-Anwenderfreigabe weiterhin gesperrt. Siehe P5A_ALPHA2.md.

## P5A · Alpha.3 · LW-Historisierung (#47)
Alle fünf registrierten LW-Quellen unterstützen private BASE- und laufende Lieferbeobachtungen. Nur LW_003: 1.280 MiB und 3.500.000 logische Zeilen als profilgebundene Schutzgrenzen; kein Nachweis der Vollständigkeit aus Datum oder Dateiname. Exakte externe Schlüsselprüfung mit bounded Partitionen; Schutzgrenzen sperren statt abzuschneiden. Quelltag, Anlagezeit und tatsächlicher Importzeitpunkt bleiben getrennt. LW_002 aktuelle Sicht = letzte Bestandsbeobachtung; andere LW-Quellen = deduplizierte bekannte Vorgänge und unabhängige Beziehungen über alle bestätigten Beobachtungen. Fehlender Schlüssel bedeutet weder Erledigung noch Löschung. Gleicher Tag/Rolle/Hash idempotent, abweichender Hash oder Rolle zurückgestellt. Original- und normalisierte Schema-1-Belege bleiben lesbar. Historienzusammenfassung privat und an Manifest-Satz gebunden; beobachtete Kopfstatus-ID-Unterschiede sind keine tatsächlichen Ereigniszeitpunkte. Keine LW-Anwenderfreigabe, unveränderte KA-Grenzen und geprüfter Archivvertrag; Details P5A_ALPHA3.md.
