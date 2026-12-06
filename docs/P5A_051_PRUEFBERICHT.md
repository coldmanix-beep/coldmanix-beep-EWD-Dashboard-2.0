# Technischer Prüfbericht 0.5.1 · Issue #35

06.12.2026. Referenz PR #34 / 4d7484d3faa27f5fd478f23686cec850b045bd0b; eigener Branch p5a/lieferantenwechsel-051, PR #37 gegen den Referenzbranch. Kein Merge, keine Änderung an main, keine Produktivfreigabe. Ausschließlich synthetische Entwicklerdaten. Die vollständige verbindliche Aufgabenfassung ist in P5A_051_AUFTRAG.md erhalten.

## Ergebnis

Endgültige fünf LW-Exportverträge und REF65 sind in derselben vorhandenen Pipeline implementiert. LW_007 BASE93 und Folgelauf94 desselben Nominaltags bleiben gemeinsam erhalten. LW_005175 ersetzt ausschließlich den neuen CSV-Eingang; gespeicherte Legacy66 bleibt lesbar. Keine zusätzliche Export-/SQL-Voraussetzung. Geo-/Tarif-/Produktfamilienmapping zurückgestellt. Bestehende KA-Definitionen und sechs Ansichten erhalten.

Streaming in 2-MiB-Leseblöcken mit inkrementeller SHA-256, konservativer UTF8/Windows1252-Erkennung und CSV-Recordgrenzen über Blockgrenzen. Jeder komprimierte Abschnitt wird gespeichert und rückgelesen; Worker wartet auf ACK, Index aktiviert zuletzt. Originale, letzte Freigabe und sichere Wiederanlaufregeln bleiben erhalten. Nur erreichbare committed Abschnitte kommen in die Vollsicherung. Registryrevision 3 liest Revision1/2 weiter. Keine manuellen BASE-Teile oder erhöhte Originaldateigrenze als Scheinlösung.

Register folgen tatsächlicher Kenntniszeit, nicht nominaler Fenstergrenze. Fehlende Folgezeilen löschen nichts, ältere BASE setzt bekannte neuere Eltern-/Kinddaten nicht zurück, spätere Antworten werden typisiert erhalten. LW_002-Vergleiche benötigen belegte tatsächliche vollständige Beobachtungen; lokale Adminbestätigung bindet Entry+Originalhash und Begründung. Aktueller ungeprüfter Bestand bleibt mit Warnung verfügbar. Statusbibliothek verbindet IDs und dreiwertige Systemflags, prüft redundante FK und Quellenkonflikte. Technisch positiv wird nicht zu fachlicher Marktzustimmung umgedeutet.

78 bestehende KPI-/Widget-IDs bleiben erhalten. 73 verfügbare Bindungen wurden mit unabhängig manuell gezählten synthetischen Sollwerten und explizitem synthetischem Fachprofil geprüft. Fünf bewusste Ausnahmen: LW3-K14 TS-Kapazität, LW5-K18/LW6-K13/LW7-K17 Geo, LW6-K14 nicht beauftragtes Lieferende. Betriebliche nicht bestätigte Markt-/Eingangsart-/Rollen-/Antwortpflichtregeln bleiben separat ungeklärt; Testfreigaben werden nie als Betriebsstandard geladen. Vollständige ID-Matrix und Definitionsrevision2 im Katalog.

## Ausgeführte Prüfungen

235 bestandene Fälle in den sieben ausgewiesenen finalen Prüfsätzen:208 Kern/Wochenlauf,6 P1-Kern,4 P1/P2-Browser,10 KA-Browser,3 BASE,2 Profil/Mehrjahre und2 LW051. Kein Fehler und kein übersprungener Fall in diesen Prüfsätzen. Frühere Wiederholungen und die zusätzliche0410-Referenz werden nicht addiert.120 tatsächliche Aufnahmen sind enthalten.

Maßgeblich sind die tatsächlichen mitgelieferten Einzelprotokolle P5A_051_TESTPROTOKOLL.txt und die maschinenlesbaren Messdateien. Kernlauf umfasst bestehende P2/P3/P4/KA/LW, Wochenläufe, endgültige Header, Legacybestand, Statusreferenz, Quelle-/Kenntniszeit, alle78 unabhängigen KPI-Sollwerte, Abschnittsbackup und Fehlerfälle. P1-Kern separat. Browserläufe umfassen P1/P2, zehn KA-Stabilisierungsfälle einschließlich Fehler-/Read-/Write-/Close-/Archivgrenzen, BASE-Import und Updates aus0.4.7, Finanz-/Filter-/Mehrjahreshistorie aus0.4.6, zusätzlich tatsächliches0.5.0→0.5.1-Update ohne Original-CSV, zwei neue LW051-Fälle mit Abschnittsabbruch Write/Close, sicherem Wiederanlauf und unveränderter Freigabewiederholung.

Alle zwölf KA/LW-Ansichten bei1366/1920/2560/3440 Pixeln und100/125% CSS-Zoom gerendert und auf Seiten-/Wertüberlauf geprüft. Tatsächliche Screenshots inklusive Inhaltsansichten werden mitgeliefert. Überschriften historischer Testfälle behalten ihre ursprüngliche Anforderungsversionsnummer; die Environment-Zielversion und aktuellen Programme sind0.5.1. Testwiederholungen werden nicht als zusätzliche fachliche Fälle addiert.

Browser: Chromium156.0.8078.79 unter Linux, aktive Sandbox, Loopback-Testhost und native OPFS als Ordnerdialogersatz, keine externen Requests. Produkt selbst sind vollständig gebündelte Offline-HTML-Dateien ohne Server/EXE/Installation. Testhost ist kein Beweis für Windows-file://-Richtlinien oder Netzlaufwerksleistung. Voll-/Updatepaket werden zusätzlich auf CRC, sichere Pfade, interne/externeSHA256, Quellgleichheit und Gleichheit der tatsächlich getesteten Programme geprüft. Verification.json dokumentiert die finalen Pakete.

## REDTEAM-Befunde und Korrekturen

CSV-Header-Substrings konnten ganze decodierte Blöcke festhalten. Kanonische bestätigte Headernamen beseitigen dies; Vorhermessung separat erhalten. Erster vollständiger1GiB-Lauf hatte rund1,70GB RSS; optimierter Wiederholungslauf rund586MB. Zusätzlich kompakte analytische Projektion, referenzierte identische Zustände und exakte typisierte Mappingindizes; Originalfelder bleiben unverändert gespeichert. Kardinalität wächst weiterhin mit eindeutigen Objekten, keine Behauptung konstanten RAMs.

Ein Benchmark-Harness verwendete zunächst falsche prepare-Rückgabefelder. Harness korrigiert, erst danach vollständige Durchläufe als bestanden protokolliert. Keine erfundenen Ergebnisse. Ein Session-Cache erzeugte wegen Objekt-Reihenfolge unnötige Releaseversionen; feste Quellenreihenfolge und Browsernachweis korrigieren dies. Gleicher Dateiinhalt an verschiedenen Snapshot-Tagen darf nicht global nach Hash zusammenfallen; Audit bindet Entry/nominalen Kontext plus Hash. Negative Dauerfelder bleiben im privaten Originalnachweis, zählen als QS-Fehler und werden nicht als negative Durchschnittslaufzeit ausgegeben. Explizite Mehrfachreferenz-DQ-Flags gelten auch ohne ausgefüllte Referenzanzahl.

## Grenzen und lokale Abnahme

Technische Ressourcenbegrenzungen bleiben sichtbar:1.000.000 logische Zeilen je Datei,65.536 Zeichen je Feld,32MiB je CSV-Datensatz,64MiB öffentliches Ergebnisformat. Die entfernte64MiB-Grenze betraf LW/REF-Originaldateien; bestehende KA-Verträge wurden nicht pauschal verändert. Sicherung/Restore und Berechnung benötigen freien lokalen Speicher. Fernjahres-Endwerte ab2100 bleiben im technischen Auswertungsbereich gesondert n/a, unverändert privat gespeichert; keine zusätzliche fachliche Endregel erfunden.

Offen ausschließlich betriebliche Echtdaten-/Firmenrechnerabnahme, insbesondere großer echter LW_003-BASE, lokale Sollmengen/Statusregeln, file://, Edge/Chrome im tatsächlichen Firmenprofil, SMB/Mehrleser/Dateirechte und Wiederherstellung aus betrieblichen Sicherungen. Frühere Anwenderabnahmen sind historische Nutzer-Rückmeldungen, keine automatisierten0.5.1-Resultate. Keine Originale oder geschützte Berichte in Cloud/GitHub übertragen. Nach Lieferung STOP zur gemeinsamen lokalen Abnahme. P6/P5B/Designer gesperrt.
