# Technischer Abschlussbericht · EWD Dashboard 0.5.2

**Arbeitsstand: abschließender kombinierter Paket-Großlauf läuft. Kein finales PASS vor dessen Auswertung.**

## Übernahme und Umfang

Führend bleiben Issue #38, Finalisierungsauftrag7460176991 und PR #39 auf `p5a/lieferantenwechsel-052`. Übernahme von exakt `b931069f72cd4a0b0808ad7842d41fe4e04a53b8`, kein konkurrierender Remote-Commit bei Übernahme. Baseline0.5.1 bleibt370fc33, main bleibtfe46504. Kein Reset, Force Push, Merge oder Parallelzweig. Die Implementierung wurde in08efa15, dc05650 und b58d455 gesichert; aaec894 enthält Prüfungen, Architektur-/Vertragsdokumentation, Katalog und Screenshots. Keine produktiven Daten, keine SQL-/Exportänderung, kein Geo-/Tarifmapping-Ausbau und keine Folgephase.

## Behobene Restpunkte

- Neue LW-Veröffentlichungen enthalten `lw-fixed-kpi-1` statt verknüpfbarer Zustands-/Kind-/Merkmalskohorten. Schutz gilt an der Dateigrenze, nicht nur in der Oberfläche. Exakte registrierte globale KPI-Formeln bleiben erhalten. Nicht sicher veröffentlichbare Detail-/Zeit-/Differenzabfragen sind n/a mit Grund. Grobe Sparten nur für Hauptmengen und als vollständig sichere Partition ohne Einzelzelle/Einzelrest. Kein behaupteter rechtlicher Anonymitätsnachweis.
- Private persistierte Historie bleibt berechenbar. Abgeleitete Caches sind nicht autoritativ und an Quellcode-/Abhängigkeitsfingerabdruck und Inputindex gebunden. Beschädigte Ergebnisdateien werden nicht überschrieben; eine neue geprüfte Freigabe kann eine alternative SHA-Adresse verwenden.
- Anders datierte erkennbare LW003-Originale können nach ausdrücklicher lokaler Prüfung als vollständige BASE-Gruppe zugeordnet werden. Vollständige Originalhashes, Namen, Stichtage, Teilfolge, gemeinsamer bestätigter Stichtag, Grund und Zeitpunkt bleiben prüfbar. Die logische Gruppe behauptet keinen erfundenen Originaldateinamen. Teilmengen bleiben bis Vollständigkeit inaktiv.
- Neue große KA-Eingänge verwenden im bisherigen Vertrag Segment-/Spillverarbeitung und schmale private analytische Gleichheitsbelege für statisch ungenutzte Anzeigefelder. Originalfelder bleiben im Ledger. KA005 identische SQL-Aggregate werden exakt einmal gezählt, nicht summiert.
- Neue große KA-Ergebnisgrundlagen werden in <=8MiB-Blöcken transportiert, veröffentlicht, verifiziert und gesichert. Der Viewer lädt die gewählte Quelle. Oberhalb seines128MiB-Detailbudgets keine Teilmengen als vollständiges Ergebnis; exakte globale KPI-Zeitreihen bleiben erhalten. Geschätztes256MiB-Analyseeingangsbudget und alte KA-Originalgrenzen bleiben wirksam. Kein Versprechen beliebiger Kapazität.
- Systemstatusbibliothek, Prozessgruppen-/Statusrollen, EBD-Logik, 21-Tage-/Snapshotregeln, versionierte manuelle Fachregeln, die sechs KA- und sechs LW-Ansichten bleiben erhalten. Neue sichere öffentliche Dateien bieten aus Datenschutzgründen bewusst keine feinen Status-/Partner-/Tarifkombinationen. Der private Fach-/Quellenkatalog bleibt vorhanden.

## Nachweisführung

Maßgeblich sind [Anforderungs-/Gate-Matrix](P5A_052_ANFORDERUNGSMATRIX.md), [Rohprotokolle/Programmhashes](P5A_052_NACHWEISE.json), [Performance](P5A_052_PERFORMANCE.md), [REDTEAM](P5A_052_REDTEAM.md) und [Datengrenzen](P5A_052_DATENSCHUTZ_INTEGRITAET.md). Wiederholte Läufe werden nicht als zusätzliche unabhängige Tests gezählt. Historische Nachweise behalten ihren tatsächlichen Commit; sie sind keine angeblich erneut ausgeführten finalen Großtests.

234 Kernfälle und sechs gesonderte Datenschutzfälle bestanden. Dazu sechs Technical-Lab-Kernfälle. Der tatsächliche Viewer bestätigt78 unabhängige Widget-Sollwerte (73 Zahlen, fünf begründete Nichtverfügbarkeiten), Titel, Sparten-Hauptmengenfilter, Rücksetzung und Vergleich aus. Der frische REF/EBD-Browserfall ohne vorbereitete Testmappings bestätigt die fachlichen Ergebnisse getrennt von technischen Statusflags. Private Status-/Gruppenbelege werden privat nachgerechnet; öffentliche Zustandslisten müssen leer sein.

## Wiederverwendung vorhandener Großnachweise

Der bestehende1.000.001-Nachweis, der3-Mio-Dreiteilnachweis und die große Zwei-Generationenprüfung bleiben mit ihren ursprünglichen Programm-/Paket-SHAs erhalten. Der LW-Parser/Spill-/Identitäts- und private Historisierungsalgorithmus wurde bei der Übernahme nicht grundlegend ersetzt. Geänderte Veröffentlichungsgrenze und Cachebindung werden im neuen ungeteilten kombinierten3-Mio-End-to-End-Lauf sowie aktuellen kleinen Multipart-, Fehler-, Wiederanlauf- und Mehrquellenfällen erneut geprüft. Die neuen KA-Transportpfade erhalten eigene tatsächliche Grenzfall-/Restore-Nachweise. Die früheren5,4GB entpackten feinen öffentlichen LW-Daten sind ein historischer Stress-/Fehlernachweis; sie werden nicht erneut als gewünschtes öffentliches Format erzeugt. Die Fixture wurde nicht vereinfacht, sondern die öffentliche Abfragemenge aus Schutzgründen beschränkt.

## Grenzen und lokale Abnahme

G11 bleibt für den tatsächlichen direkten Dateistart in der Cloud BLOCKED: `ERR_BLOCKED_BY_ADMINISTRATOR` vor Programmladen. Chromium-Sandbox bleibt aktiv. OPFS/Loopback-Entwicklertests beweisen keine Windows-/SMB-/ACL-/Mehrprofilfreigabe. Daten bleiben autoritativ im gewählten privaten Firmenordner; OPFS ist ausschließlich Testadapter, kein neuer Betriebsdatenbestand. Kein Abschalten einer Sicherheitseinstellung, keine Installation, EXE oder Servervoraussetzung.

Frühere feingranulare LW-Ergebnisse und Sicherungen bleiben unverändert und benötigen geschützte Archivierung/Rechteprüfung. Für neue Leser einen getrennten sicheren Ergebnisordner verwenden. Die neue Projektion ist keine nachträgliche Bereinigung bereits verteilter Dateien, kein Schutz gegen beliebiges externes Zusatzwissen und keine pauschale Datenschutz-/Rechtsfreigabe. Der bestehende KA-Aggregatvertrag wurde nicht fachlich erweitert und bleibt unter seiner bisherigen lokalen Schutzbedarfsprüfung.

[Lokaler Prüfweg](P5A_052_ABNAHME_LOKAL.md) und `08_DOKUMENTATION/052_ANWENDERANLEITUNG.html` benötigen für Anwender weder Konsole noch Entwicklerwerkzeuge. Lokale geschützte Echtdatenabnahme bleibt offen. Issue #35 bleibt als nicht bestandene historische Abnahme dokumentiert. Nach konsistenter technischer Kandidatenlieferung STOP. Kein Merge, Produktivstart, P6/P5B/Designer oder weiterer Mappingausbau.
