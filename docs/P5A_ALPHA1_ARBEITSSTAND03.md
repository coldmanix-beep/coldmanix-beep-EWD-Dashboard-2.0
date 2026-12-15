# P5A Neustart - Arbeitsstand 03 / 15.12.2026

Status: `LOCAL_INTEGRATION_CANDIDATE / G0_PARTIAL / NOT_A_BUILD`.
Issue #43, Ziel 0.6.0-alpha.1. Basis 0.4.12, PR #42, Commit
`3c0f211fc4f5ed886fa3ee0552decefbc8b38fe8`, Tree
`859ba7454644fe392e0d415a2dc987de0f60f793`. P6 #31 verworfen, alter 0.5-Strang verworfen; Alpha.2, Folgephasen und P5B gesperrt.

## Basis und Gate

Das vom Produktverantwortlichen gelieferte GitHub-Archiv wurde vollstaendig geprueft: 667 Dateien, Git-Tree exakt identisch mit der live verifizierten Basis. ZIP-SHA-256 `fc43bc6da76580fd023bc6c4d877eeab63be60921ec454eda7299bc134a23a9b`; enthaltenes 0.4.12-Update SHA-256 `85cfcb2e3eccc70948905cba43cf53ea596c1c5857885700b823f8e728dfaf9c` stimmt mit der Soll-Pruefsumme ueberein. Keine Git-Historie im Archiv. Keine alte 0.5-Implementierung verwendet.

`npm ci` offline scheitert an fehlenden Paketen (ENOTCACHED), regulaer an DNS (`EAI_AGAIN registry.npmjs.org`). Festgeschriebene Versionen esbuild 0.27.3, TS 5.9.3, ECharts 6.1.0, Playwright 1.61.1 nicht installiert. Verwendet wurden Node 22.16.0, globale TS 5.8.3, alternative CJS-Testtranspilation ohne Aenderung der Originaltestbehauptungen. Originalbrowser-Test mit vorhandenem Playwright 1.57.0-beta / Chromium 144, Sandbox aktiviert, Loopback: `ERR_BLOCKED_BY_ADMINISTRATOR`. Keine Umgehung, kein nativer Build, kein lauffaehiges Alpha.1-Update. Programmversionsnummer 0.4.12 und Lockfile unveraendert. Kein Remote-Branch/Commit/PR vor bestandenem G0.

## Konkrete Aenderungen

| ID | Pfad (unter application-core, sofern nicht anders angegeben) | Aenderung |
|---|---|---|
| A03-01 | src/csv-records.ts | Patch 0001 integriert: gemeinsamer CSV-Chunk-Scanner und kompatibler records()-Wrapper. Generator-Rueckgabetyp explizit void/unknown, um implizites any bei bisherigen next().value-Nutzern zu verhindern. |
| A03-02 | src/ka/schema.ts | Bisherigen Record-Scanner durch gemeinsamen Import/Export ersetzen; KA-Fachlogik, Grenzen und parseCSV unveraendert. |
| A03-03 | src/csv-encoding.ts | Patch 0001+0002: begrenzte Dekodierung, exakte Slice-Laengen, Originalhash beider Durchlaeufe, Fehler/Abbruch. |
| A03-04 | src/csv-sha256.ts | Patch 0002: inkrementeller SHA-256, weiterhin Review-Kandidat und kein Herkunftsnachweis. |
| A03-05 | src/lw-import-profiles.ts | Fuenf Zielprofile 20/20/175/133/94, LW007 Altversionen 89/93, 12 Statusfelder, Schluessel und Zeitrollen; keine Aktivierung in KA-Katalog. |
| A03-06 | src/export-contract.ts | Export der LW-Staging-Vertraege aus dem zentralen Katalog. Native identifyExport/validateExportContract verwendet; KA-Defaultkatalog unveraendert. |
| A03-07 | src/ka/lw-preview.ts | Private, verwerfbare Vorschau: Dateiname, registrierter Header, SHA, logische Records, Text-IDs, Mengen, Kopffeldkonflikte, Zeitrollen, getrennte Eltern-/Ausgangs-/Antwortbeziehungen, aktive REF_001 resolveStatus, PLZ/Ort-Paare, E02-/IST_KUENDIGUNG-Kontrollmengen und Vergleich innerhalb gleicher Quelle/Stichtag. Keine Persistenz, keine Rohdaten im Ergebnis. |
| A03-08 | src/ka/worker.ts | Neuer read-only Nachrichtentyp previewLwFile im bestehenden Worker; unveraenderter KA-file-Zweig. |
| A03-09 | src/ka/admin.ts | Bestehende action()/worker()-Steuerung nutzen, Dateiauswahl nacheinander pruefen, aktive private Referenz versioniert lesen, Abbruch, Auswahl/Arbeitsstandswechsel loescht Vorschau. Kein Schreibpfad fuer LW. |
| A03-10 | src/ka/lw-preview-ui.ts | Aggregierte private Ergebnisdarstellung, Fehler/Warnungen, REF, Zeit, Beziehungen, GEO-Kandidaten, fachlicher Geltungsbereich und Hash-Konfliktgruppen; native table()/deutsches Zahlenformat, textContent statt HTML aus Quelldaten. |
| A03-11 | templates/ka/Admin.html | Eigene LW-Pruefkarte im vorhandenen Import Center mit klarer Vorschau-/Nichtuebernahme-Kennzeichnung. Keine zweite Anwendung. |
| A03-12 | scripts/build-ka.mjs | Native Testbundles um neue Module und Worker erweitern, kein Versionsbump. |
| A03-13 | package.json | Nur test:lw-alpha1 und benchmark:lw-alpha1 ergaenzt, Abhaengigkeiten/Version unveraendert. |
| A03-14 | test/lw-alpha1-components.test.cjs | 11 bisherige Tests auf native Artefaktpfade portiert; echte zentrale identifyExport/validateExportContract statt rekonstruierter Vertragsreferenz. |
| A03-15 | test/lw-alpha1-verified.test.cjs | 8 bisherige Originalbyte-/Hash-Tests auf native Artefaktpfade portiert. |
| A03-16 | test/lw-alpha1-preview.test.cjs | 12 neue Tests: alle Profile, native REF, Altversionen, Geo, Beziehungen, Zeit, Fehler, Kodierung, Abbruch/Limit, Worker-Routing, Scope, Lieferkonflikte. |
| A03-17 | scripts/benchmark-lw-alpha1.cjs | Reproduzierbarer synthetischer Lasttest der tatsaechlichen Vorschau, nativer erwarteter Hash als Referenz. |
| A03-18 | docs/P5A_ALPHA1_ARBEITSSTAND03.md | Vollstaendiger Arbeitsstand und Grenzen. |
| A03-19 | docs/PROJECT_STATUS.md | Neuer Kandidatenstatus, unveraenderte Historie. |
| A03-20 | docs/EXPORTVERTRAG.md | Staging-only-Vertrag und explizite Grenzen, bestehende KA-Vertraege bleiben erhalten. |

## Fachliche/technische Entscheidungen

- Kandidatenlimits: LW002/003/006 64 MiB, LW005/007 96 MiB, je 1 Mio. logische Zeilen. Der grosse LW003-Jahresbestand (Alpha.3) bleibt ausserhalb des Lastnachweises. Keine globale Lockerung der KA-Grenzen.
- Dateiname gemaess 0.4.8, Stichtag nicht aus TAG erfinden. Vollstaendigkeit NOT_PROVEN. Alte LW007-Revisionen 1=89, 2=93, 3=94. Fehlende Spalte vs leerer Wert getrennt.
- Hauptschluessel: getrimmte numerische Text-ID mit 1-64 Stellen; fuehrende Nullen bleiben erhalten. Ungueltiger Pflichtschluessel sperrt die Vorschau. Neue 64-Stellen-Schutzgrenze als bewusst vorgeschlagene, vor Echtdatenabnahme zu bestaetigende Regel. Keine numerische Umwandlung. Mehrfachzeilen sind keine Mehrfachgeschaeftsvorfaelle; keine Loeschung oder willkuerliche Zeilenwahl. Kopffeldkonflikt prueft ausgewaehlte Zeit-, Kategorie-, Status- und Spartenfelder, nicht alle Rohspalten. Beziehungen mit ungueltiger ID/fehlendem Ausgang als Warnung, nicht als akzeptierte Beziehung. Keine komplette Normalisierung oder Historisierung.
- Status- und Datumsqualitaet je logischer CSV-Zeile, nicht je Geschaeftsvorfall. Pinned aktive REF_001-Referenz je Auswahl; historische Anzeige wird nicht als aktive Version verwendet. Unbekannt, fehlt, nicht erhoben, ohne Referenz, Konflikt und Treffer getrennt. Nur bei LW002/003 gelieferte Prozess-/Gruppen-IDs mitpruefen. Keine EBD-Auswertung.
- GEO nur formale 5-stellige PLZ und nichtleerer Ort, Schreibweise fuer Vergleich getrimmt/NFC/Whitespace/kleingeschrieben. Leerer Kandidat plus gueltiger Kandidat gilt nicht als Konflikt; mehrere verschiedene gueltige Paare bleiben Konflikt. Keine Kartenverortung oder Zuordnung zu einer echten Gemeinde. Keine genaue Kundenadresse.
- Scope LW006 E02, LW007 IST_KUENDIGUNG=1, keine Doppelsumme; sonstige/fehlende/widerspruechliche IDs getrennt. E02-Kontrollmenge ohne Filterung/Loeschung von Rohzeilen. Kein KPI aus Vorschau als final bewerten.
- Zwei verifizierte Lesedurchlaeufe; Vorschau nur nach Abschluss von Hash- und Record-Validierung. Kopffelder und Beziehungs-/GEO-Kandidaten temporaer als Maps/Sets im Worker; kein vollstaendiges Rohzeilenregister im Speicher. Mehrfachdatei-Konflikte gelten nur innerhalb der aktuellen Auswahl, noch kein Ledger-/Korrekturgate.
- Ausschliesslich bestehende KA-Engine fuer operative Importe. Neue LW-Karte nur private Strukturpruefung, bestehender Ordnerlauf bleibt KA-only. Keine LW-Partition, kein Roharchiv, keine Datenuebernahme, kein Release, kein Speichern der Vorschau im lokalen Anwendercache. Sichere Staging-Persistenz, Wiederanlauf und Korrekturen bleiben offen; keine Alpha.2-Freigabe.

## Ausgefuehrte Pruefungen

- Vollstaendige Patch-Anwendung 0001/0002 gegen exakten Quell-Tree PASS. Alternative Quelle-zu-CJS-Tests der 12 vorhandenen Core-/Fachtestdateien: 91/91 vor Aenderung, 91/91 nach 0001/0002, 91/91 nach finaler Integration. Keine native esbuild-/Browser-Regression behauptet.
- 31/31 Alpha.1-Tests: 19 wiederholte + 12 neue, echter zentraler Katalog und native REF_001-Implementierung, Worker-Handler unter Node simuliert (kein echter Browser-Worker).
- Strikte gezielte Typpruefung der neuen Module einschliesslich Worker und UI PASS. Vollstaendige Typpruefung vor/nach jeweils dieselben 5 Fehler wegen fehlender ECharts-Typen (4 Modulfehler, 1 implizites any). Nicht bestanden als Gesamtprojekt.
- Finaler synthetischer Lasttest 205.340.250 Bytes (195,83 MiB), 142.336 logische Datensaetze/Haupt-IDs; 19.576 ms Summe, 172 MiB stichprobenartiger Spitzen-RSS. Vorherige Wiederholung 17.883 ms / 169 MiB. Node/Linux, dateigebundene Blobs, SHA-256 beider Lesedurchlaeufe gegen native Referenz, Struktur/Identitaet/Beziehungen/Zeiten/REF/GEO. Keine Firmenperformance-Zusage, keine Speicherung/Freigabe oder Browserpruefung. Fixture-Erstellung und native Referenzhashberechnung nicht gemessen.

## STOP

G0 teilweise erfuellt, native Toolchain und Browser-Gate weiterhin blockiert. Lokaler Integrationskandidat, kein Produktbuild. Nach verfuegbaren Originalabhaengigkeiten: unveraenderte Basis nativ bauen/testen, dedizierten Branch auf exaktem SHA erstellen, Patch gegen Bestand pruefen/anwenden, Browser-/Offline-/P4-/Update-Regression und verbleibende Alpha.1-Integrationsanforderungen (insbesondere sichere Staging-/Ledger-/Wiederanlauf-/Archiv-/Release-Grenzen) abschliessen. Nicht als Version 0.6.0-alpha.1 fertig markieren. Kein Merge oder Produktiv-GO, keine Alpha.2/P5B/P6-Umsetzung.
