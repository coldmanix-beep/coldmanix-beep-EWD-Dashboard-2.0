# P5A 0.6.0-alpha.1 – Korrektur 1: ein Import Center

Anwenderbefund A01/A02/A03, Issue #43: Strukturprüfung und private Bereitstellung der vier vorgesehenen LW-BASE-Dateien wurden lokal bestätigt. Die separate LW-Dateiauswahl führte zu Verwechslung mit dem KA-Ordnerlauf. Keine Geschäftsdaten oder Betriebszahlen werden in GitHub gespeichert.

## Änderungen

- K1-01 `src/ka/admin.ts`: Der normale Ordnerlauf scannt 02_IMPORT einmal unter demselben Schreiblock und Abbruchsignal. Zentrale Erkennung; LW verarbeitet der vorhandene Worker und stageLw, KA ausschließlich runWeek. LW/REF-only löst keine KA-Freigabe aus. Leerer Eingang behält die bisherige ausdrückliche KA-Neuberechnung. Gezielt bestätigte KA-Korrekturen und der synthetische Ausnahmeweg bleiben gesonderte Fachoperationen, keine zusätzlichen normalen Importwege. LW-Dateien werden nicht gelöscht; eine Quelle mit widersprüchlichem oder nicht prüfbarem Geschwister desselben Quelltags wird zurückgestellt. Referenzen bleiben im bestehenden versionierten Prozessstatus-Verfahren, nicht automatisch aktiviert. Gemeinsame Fortschrittsanzeige und Abbruch, lesbare Prüf-/Archiv-/Publikationszustände im Posteingang.
- K1-02 `templates/ka/Admin.html`: Neutrale Administration, ein Importknopf, offener Posteingang, LW-Ergebnis-/Bereitstellungsbereich ohne eigene Importaktion, klare KA-Freigabe- und REF-Hinweise. Keine Änderung der KA-Fachboards.
- K1-03 `test/lw-alpha1-browser.test.cjs`: Synthetischer Browsernachweis für reinen LW-Lauf, bestehende KA-Freigabe, Duplikate, Konflikte, Originalerhalt, Wiederöffnung, frische LW-only-Umgebung, REF/ungültige Namen/Größenlimit und gemischten Lauf. Offline-Start unverändert geprüft.
- K1-04 `templates/ka/START_HIER.html`, `templates/ka/UPDATE.html`, `scripts/package-ka.mjs`: Prüfbuild sichtbar Korrektur 1, eigene ZIP-Namen, Test- und Rückfallanleitung, keine Änderung der Daten-/Releaseschemata oder Programmversionsnummer 0.6.0-alpha.1.
- K1-05 `docs/PROJECT_STATUS.md` und dieses Dokument: Status und Entscheidungen.

## Grenzen und Abnahme

Alpha.1 bleibt die einzige freigegebene Entwicklungsstufe. Vor Auslieferung native Typprüfung, Build, 91 bestehende Kern-/Fachtests, bisherige LW-Komponenten- und neue Browser-Tests sowie synthetischer Lasttest, ZIP- und Inhaltsprüfung im CI-Zweig. Der tatsächliche Lauf ist maßgeblich; keine vorweggenommenen PASS-Angaben. Firmen-SMB/ACL, Wiederholungsimport und Wiederöffnung mit Echtdaten bleiben Anwenderabnahme. REF_001 muss im vorhandenen Prozessstatus-Verfahren gepflegt sein. LW_003 vollständiger Jahres-BASE bleibt Alpha.3. Keine LW-Aktivierung, Archivlöschung oder Freigabe; keine neue Phase, kein Merge.
