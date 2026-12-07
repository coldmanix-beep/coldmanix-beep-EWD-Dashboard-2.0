# EWD-Projektarchitektur ab 0.4.8

Verbindlicher [Exportvertrag](EXPORTVERTRAG.md) für alle sieben Fachfamilien. Technische Abhängigkeit: bestehende 0.4.7-Architektur aus PR #24; keine parallele Anwendung oder Import Engine.

CSV → zentraler Adapterkatalog (`src/export-contract.ts`) → bestehender validierender Parser/Worker (`ka/schema.ts`, `ka/worker.ts`) → Queue/Konfliktprüfung (`ka/batch.ts`) → komprimierte normalisierte Partition + unveränderliche Ledgertransaktion (`ka/ledger.ts`) → bestehende KPI-/Business-/Filtermodelle → geprüfte öffentliche Freigabe, Marker zuletzt. Roharchiv und Vollsicherung bleiben getrennte Pfade. Admin/Viewer und Pilotprofile bleiben getrennt.

Private Exportbelege speichern Originalname, Lieferrolle, deklarierten Stichtag und tatsächliche Datumsbereiche. Importzeit wird gesondert erfasst. Öffentliche Abdeckung enthält ausschließlich zulässige Zeit-/Rollenaggregate. Alte Dateien werden nicht umgeschrieben; alte CSVs sind zur Neuberechnung nicht erforderlich. Neue Registertransaktionen 2 und öffentliche Filtergrundlagen 3 besitzen explizite Lesekompatibilität zu den bisher ausgelieferten Formaten. Rückfall auf ein älteres Programm benötigt dessen passenden gesicherten Daten-/Ergebnisstand.

Neue Adapter erweitern denselben Katalog. MULTI_SNAPSHOT/EVENT_HISTORY sind vertraglich darstellbar, derzeit ohne fachlich bestätigte Exporte nicht als Laufzeitfunktion freigeschaltet. Eine spätere Erweiterung muss atomare Übernahme sämtlicher Teilpartitionen und einmalige verifizierte Archivierung derselben Originaldatei nachweisen. Kein Vorgriff auf künftige Geschäftsschlüssel.

Der 0.4.8-REDTEAM-Befund beim breiten BASE-Test betraf übermäßigen Speicher für verkettete Einzelzeichen im Parser. Die vorhandene Parserfunktion nutzt jetzt zusammenhängende Textspannen und nur echte Quote-Escapes als Segmente. Schutzgrenzen und CSV-Verhalten bleiben bestehen; Messwerte vor/nach der Änderung stehen im P48-Prüfbericht. Das ist keine neue Speichertechnologie und keine betriebliche Kapazitätsfreigabe.

Fachboard-Oberflächen und Registry bleiben erhalten. Gemeinsame Kachelschriften passen sich der verfügbaren Breite an, ohne Werte abzuschneiden. Bei extremen Werten wird nach einer lesbaren Mindestschrift umgebrochen. Beschriftungen dürfen wachsen; Raster- und Schriftprüfung erfolgt im tatsächlich gerenderten Browser.

P5 und Produktivfreigabe bleiben gesperrt. Windows file://, native Dialoge/Zoom, SMB/ACL, Mehrleser und lokale Echtdaten sind separate externe Abnahmen.

## Ergänzung 0.4.9

Ein sichtbares Import Center und ein führender `runWeek`-Ablauf: Dateiprüfung, Batch-Kern, unveränderliche Revisionen, verifiziertes Archiv, Berechnung und automatische Veröffentlichung. Konkrete Korrekturen binden Dateiname, Quelle, Stichtag, Originalhash und Vorgängerrevision; unveränderte Quelle wird nochmals rückgelesen. Synthetische Datei-/Fenstertests verwenden denselben Ablauf und behalten ihre Quellen. Der zweite Admin-`runBatch`-Schreibpfad ist entfernt. Alte Journale bleiben lesbar.

Versions-/Rückfallfunktionen liegen im geschützten Data-Manager-Ausnahmebereich. Ein bewusster Rückfall erzeugt eine neue Freigabe mit Grundbeleg und sperrt die nächste automatische Wiederveröffentlichung bis zur ausdrücklichen dokumentierten Auflösung. Der Viewer bekommt keine privaten Handles/Pfade per URL. Stammordnerwahl öffnet ausschließlich das Kind 04_RELEASE im Lesemodus; direkte Reader-Handles bleiben als Ausnahme kompatibel. Arbeitsstandwechsel leert alte Daten/Filter/Versionsidentität.

Cube 4: Mehrfachfehler-Mengen pro Aggregatzelle, sichere gezählte Mitgliedschaftsmuster, getrennte Text-/Codewechsel, aktive Vertragsgewichte und endliche Endpotenziale, Register-Wertgültigkeit und Lieferbewegungen. Alte Cube-Formate 2/3 bleiben lesbar, private Partitionen/Marker werden nicht umgeschrieben. Quellen-, Ereignis- und Modellzeitbezüge bleiben getrennt. Details im Exportvertrag und P49-Entwicklung.

Reine Kategorien-/Vergleichs-/Definitionsmodule speisen moderne und Registry-Ansichten. Fehlerkatalog matcht ausschließlich freigegebene statische Kategorien/Überschriften; keine freien Benutzerregex und keine vertraulichen Detailtexte in öffentlichen Paketen. Unbekannte, sensible unbekannte und mehrdeutige Artikellisten getrennt privat prüfen. UI-Hilfe ist per Fokus/Klick/Enter, Escape/Schließen sowie Maus erreichbar.

Performance: Datumssuche und rückwärts indizierte gezählte Mitgliedschaftsmuster vermeiden wiederholte Vollscans. Bestandsvergleiche sind pro unveränderlicher öffentlicher Quelle gecacht; Caches sind temporäre WeakMaps, keine zusätzliche Datenspeicherung. Additive beobachtete Rechnungsartkurven werden in einem Durchlauf berechnet; Distinct/Median/P90 bleiben exakte gemeinsame Berechnungen. ECharts initialisiert Diagramme erst im/nahe dem sichtbaren Bereich und entsorgt sie bei Entfernung. Vollständige Tabellen/Diagrammauswahl bleiben sofort verfügbar; Screenshots werden nach tatsächlichem Zeichnen erstellt.

Kein neuer Designer: #28 und neue Turnusklassifikation/integrierte Schlussrechnungs-Ersetzungsregel sind ausdrücklich Folgeanforderungen. P5 bleibt gesperrt.

## Ergänzung 0.4.10

Die vorhandene Engine bleibt führend. Lauftelemetrie aus `io-metrics.ts` und privaten `ka-performance-<id>-(start|end).json` ergänzt die bestehenden WeekRun-/Batchbelege; performanceId verhindert doppelte Historieneinträge. Sicherungs-/Restore-Allowlist erhält die neuen Belege. Keine Telemetrie in öffentlichen Viewer-Freigaben. I/O-Wartezeit, bestätigte Anwendungsbytes und Worker-Verarbeitung sind getrennte Messgrößen, unbekannte Altwerte bleiben unbekannt.

Analyse/Kontrollprüfung übergeben komprimierte Partitionen mit geprüften Ledger-Einträgen an den bestehenden Blob-Worker; dort derselbe strenge Decoder. Keine entfernte SHA-/Rücklese-/Schema-/Archiv-/Releaseprüfung und keine neue persistente Echtdatenkopie. Reiterwechsel unabhängig vom Job; globale Anzeige und gezielte Schreibsperren, sicherer expliziter Abbruch, persistierte dateibezogene Endzustände.

Cube 4 bleibt kompatibel, Katalogrevisionen `.1` und `.2` ausdrücklich lesbar. Keine Altpartition oder alte Freigabe umschreiben. Aktueller Register-Periodenvergleich führt das Rechnungsboard, historische As-of-Basis bleibt. Neue Kernmodule `operational.ts`, `axis-format.ts`, `error-coverage.ts` und Portal-Hilfe ergänzen bestehende Filter-/KPI-/Chartfunktionen. Keine parallel entwickelte Importanwendung und kein Ausbau von #28. Details/Entscheidungen in P410_ENTWICKLUNG.md; externe Betriebs- und RC3.6.2-Referenzgates offen. P5 STOP.

## P5A 0.5.0 · freigegebene gemeinsame Erweiterung

Issue #33 hebt die früheren P5A-Startsperren ausdrücklich auf. Abgenommene Baseline 6d2712c. Der bestehende zentrale Exportkatalog, Parser, Queue, Worker, KaLedger, runWeek, Archiv, Performance Center, Backup und Releasepfad verarbeiten zusätzlich fünf LW-Legacy-Verträge. `types` bleibt aus Kompatibilitätsgründen der vierteilige KA-Katalog; `sourceTypes` bezeichnet die neun tatsächlich unterstützten Quellen. KA-Cube und Fachregeln bleiben unverändert. LW-Fachaggregate ergänzen dasselbe geprüfte KPI-/Releaseobjekt; alte Releases ohne LW-Feld bleiben lesbar. Keine zweite Import-/Schreibpipeline.

Private Kindidentitäten enthalten Quelle, Rolle, Elternschlüssel und Kind-ID. Hauptobjekte zählen unabhängig von Antworten; alle beobachteten Antwortstände bleiben im normalisierten Ledger und in der Wissenshistorie. Registerabwesenheit löscht nichts; tatsächliche Snapshotabwesenheit wird von fehlenden Beobachtungstagen getrennt. Veröffentlichte LW-Daten enthalten gezählte Zustandskohorten und sichere freigegebene Kategorien, keine Quell-IDs oder ID-Hashes. Kleine Kohorten und Differenzvergleiche benötigen weiterhin eine lokale Schutzbedarfsfreigabe; keine willkürliche Schwelle als bestätigte Fachregel.

Private `ka-platform-*`-Revisionen halten freigegebene Mappings, Georeferenzen und acht Themenverträge. Sie sind in Sicherung/Restore enthalten, nicht im Viewer. Änderungen während des Imports sperren die Veröffentlichung; Neuberechnung liest private normalisierte Partitionen ohne Original-CSV. Fehlende neue Datenrevisionen bleiben gesperrt. P6/P5B/Designer #28 bleiben STOP.


## Architektur – Ergänzung 0.5.1, Issue #35

Verbindliche endgültige LW/REF-Strukturen: P5A_051_QUELLEN_FELDKATALOG.json. Dieselbe Engine übernimmt abschnittsweise LW/REF-Dateien ohne 64-MiB-Originalgrenze; KA-Verträge bleiben erhalten. Registryrevision 3, 2-MiB-Leseblöcke, komprimierte immutable Abschnitte, SHA-/Readback-Prüfung und atomare Indexaktivierung. Logische technische Obergrenzen (eine Million Zeilen je Datei, 65.536 Zeichen je Feld, 32 MiB je CSV-Datensatz) bleiben ausdrücklich erhalten; keine unbegrenzte Kapazitätsbehauptung. Nominaldatum, tatsächlicher Kenntniszeitpunkt und geprüfter Snapshot getrennt. Alte normalisierte Daten bleiben lesbar, LW_005 Legacy66 wird nicht erneut als CSV angenommen. Referenz: P5A_051_ENTWICKLUNG.md, P5A_051_STATUSVERTRAG.md und P5A_051_WIEDERHERSTELLUNG.md. Geo-/Tarifmapping zurückgestellt, P6/P5B/Designer STOP.

## 0.5.2 · Privater Schlüsselabgleich beim Eingang

Der LW-/REF-Ordnerimport schreibt normalisierte Zeilen in temporäre Dateien unter `03_DATA/ewd-import-staging-<Laufkennung>`. Die Verteilung folgt dem SHA-256-Präfix des vollständigen Schlüssels. Die fachliche Gleichheit verwendet immer Schlüssel und normalisierte Felder. Bei Überschreitung des Blattbudgets wird anhand des nächsten Präfixes weiter unterteilt. Ein Blatt hält höchstens 12 MiB berechnetes Zeichenbudget plus die Objektverwaltung und maximal einen separat größenbegrenzten CSV-Datensatz. Je Verteilung sind höchstens 16 Dateischreiber mit jeweils 256 Ki Zeichen Puffer aktiv. Größe und SHA-256 jeder temporären Datei werden beim vollständigen Lesen geprüft.

Der Worker übergibt anschließend jeweils einen komprimierten, inhaltlich adressierten Abschnitt und wartet auf den bestätigten Schreib-/Lesevorgang. Der vorhandene Ledger aktiviert das Manifest erst nach Prüfung sämtlicher Abschnitte. Ohne privaten Dateiordner bleibt der bisherige begrenzte synthetische Weg bestehen. Ein harter Worker-/Tababbruch kann temporäre, unreferenzierte Ordner hinterlassen. Sie gehören weder zur aktiven Historie noch zur Auswahl des Viewers oder zur Vollsicherung. Der Begrenzungsnachweis gilt hier für die Eingangsverarbeitung. Historie, KPI und Freigabe erfordern getrennte Nachweise.

Mehrteilige LW_003-BASE-Dateien werden anhand von `PARTn_OFm` und dem gemeinsamen nominalen Tag gruppiert. Jeder normalisierte Teil erhält ein geprüftes Inhaltsverzeichnis und einen privaten, versiegelten Eingangsbeleg. Ein fehlender Teil bleibt inaktiv. Eine vollständige Gruppe durchläuft denselben dateibasierten Schlüsselabgleich nochmals über alle Teile und wird als ein Ledgereintrag übernommen. Der Lauf behält die Originale. Explizite Auswahl bindet die Teilkorrektur an Datei-Hash und erwartete Vorgängergruppe. Die Vollsicherung erfasst auch geprüfte noch nicht aktivierte Teile.

Der Routinepfad berechnet große normalisierte Register separat für jede der fünf LW-Quellen. Er routet die zusammengehörigen Hauptobjektverläufe in den geschützten Arbeitsordner. Die veröffentlichte Revision 2 verweist auf gehashte Ergebnisblöcke bis 8 MiB. Der Viewer liest die Blöcke der angezeigten Quelle nacheinander. Er bildet exakte Summen und gemeinsame Altersverteilungen über die Abschnitte. Geprüfte unveränderte Quellblöcke können aus einem privaten, abgeleiteten Cache erneut verwendet werden. Autoritativ bleiben Eingänge und Ledgereinträge. Kleine und ältere Daten sowie große KA-Bestände verbleiben im bisherigen Pfad. Frühere Freigaben bleiben lesbar.

Regel 3 des gemeinsamen Freigabevertrags bindet den Marker über einen privaten Eingangsbeleg an die bestätigten Datei- und Gruppenhashes. Kein Quellhash wird direkt in die öffentliche Versionsliste eingetragen. Statusmeldungen im Import Center beziehen sich auf den bestätigten Beleg zur geöffneten Generation.

Die manuelle Versionsprüfung liest bei segmentierten Freigaben auch die Blöcke. Nach dokumentierter Prüfung kann die Administration einen defekten Marker kennzeichnen. Der Beleg bindet sich an seine konkreten Bytes und wird nur angewandt, solange die Freigabe weiterhin fehlerhaft ist. Eine neu berechnete Freigabe kann einen unveränderten Ergebnisinhalt unter einer neuen Prüfsummenadresse speichern, wenn die ursprüngliche Blockadresse beschädigte Bytes enthält. Beschädigte Altbytes und frühere Marker werden aufbewahrt.

Vor den Hauptphasen speichert der Wochenlauf kleine versiegelte Phasenbelege im privaten Arbeitsordner. Die Belege enthalten Laufkennung, Zeit, Phase, Anzahl aktiver Ledgereinträge und den vorher geprüften Freigabestand. Ein endgültiger Laufbericht bindet seine Kennung an dieselbe Reihe. Beim Öffnen zeigt das Import Center einen jüngeren Lauf ohne Abschlussbeleg zusammen mit der zuletzt erreichten Phase. Der öffentliche Marker bleibt maßgeblich für die bestätigte Freigabe. Die Vollsicherung erfasst die privaten Phasenbelege.

Vor dem privaten Registercommit speichert und liest die Engine einen versiegelten Vorbereitungsbeleg mit derselben Transaktionskennung zurück. Fehlt die private Commitdatei, bleibt die Vorbereitung inaktiv. Hat die Commitdatei nach einem Abbruch null Byte, kann der nächste ausdrücklich gestartete Lauf den vorbereiteten Stand nach vollständiger Partitionsprüfung vervollständigen. Nichtleere fehlerhafte Belege bleiben prüfpflichtig. Die Vollsicherung erhält die Belege und überprüft die Registerkette auch bei einer unterbrochenen Transaktion.

Dateien mit SHA-256 im Namen dürfen nach einem unterbrochenen Anlegen nur bei null Byte mit exakt passendem Inhalt ergänzt werden. Der Schreibpfad liest die geschriebenen Bytes zurück. Diese Regel gilt für private Importabschnitte und abgeleitete private LW-Ergebnisblöcke. Fehlerhafte nichtleere Ergebnisdateien bleiben erhalten. Geprüfte Archivkopien und ihr Abschlussbeleg bleiben getrennt von der Freigabe verifiziert.

Die Größenprüfung klassischer Ergebnisdateien zählt die UTF-8-Bytes des v1-Paketumschlags abschnittsweise, einschließlich JSON-Escapes und Unicode-Paaren. Sie benötigt keine zweite vollständige Serialisierung des Ergebnisstrings. Vertragsgrenze und Leserformat für vorhandene klassische Ergebnispakete bleiben erhalten.
