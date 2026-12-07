# Anforderungs- und Gate-Matrix · finaler lokaler Abnahmekandidat 0.5.2

**Technisch geprüfter lokaler Abnahmekandidat. Interne geänderte Pfade bestanden; G11 und betriebliche Echtdaten-/Windows-/SMB-/ACL-Abnahme bleiben BLOCKED/offen. Keine Produktivfreigabe.**

Nachweisbezug:Programmquelleb58d455, konkreteHTML-SHAs/Umgebung/Log-SHAs in[P5A_052_NACHWEISE.json](P5A_052_NACHWEISE.json); endgültigeZIP-SHAs in externerVerification.json. Historische Stressnachweise sind ausdrücklich als wiederverwendet und mit ursprünglichen SHAs gekennzeichnet. Kein Gate wird allein aus der Zahl der Kernfälle abgeleitet.

| Maßnahme | Umsetzung | Nachweis | Stand |
| --- | --- | --- | --- |
| P052-01 · Ungeteilter BASE und exakte globale Identität | csv-stream.ts, csv-spill.ts, ledger.ts | G01/G02; native 1.000.001/3.000.000; neuer kombinierter 3-Mio-Paketlauf | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-02 · Vollständige atomare BASE-Gruppen und geprüfte Zuordnung | ka/base-parts.ts, ka/base-assignment.ts, export-contract.ts | weekly.test.cjs; base-assignment-browser; multipart-Neustart; historischer 3-Mio-Dreiteilnachweis | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-03 · Begrenzte private Verarbeitung und Wiederberechnung | lw/sliced-history.ts, ka/analytical-input.ts, ka/worker.ts | G02/G06/G10; CP1252-BASE >192 MiB normalisierter Text; 480 Wochen KA | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-04 · Begrenzte Veröffentlichung/Viewer/Sicherung statt Gesamt-JSON | ka/cube-blocks.ts, publication.ts, full-backup.ts, viewer.ts | KA-Ergebnis >64 MiB in <=8 MiB-Blöcken; Wiederherstellung; LW-Projektionen | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-05 · Datenschutz und Integrität tatsächlicher LW-Ergebnisdateien | lw/public-contract.ts, public-projection.ts; Veröffentlichung und Rückfall | privacy052.test.cjs (6); 78 Sollwerte; öffentliche Blockaudits; geänderte Korrelationsdaten erzeugen gleiche Bytes | INTERN IMPLEMENTIERT UND GEPRÜFT; lokale Freigabe offen |
| P052-06 · Persistierter Laufzustand und sichere Wiederaufnahme | ka/weekly.ts, checkpoints.ts, ledger.ts, intake-archive.ts | lw052-upgrade-browser: CSV/Commit/Archiv/Worker/Phasenbeleg/Marker; leere Blöcke | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-07 · Tatsächliche gepinnte Eingänge und idempotente Freigabe | ka/weekly.ts, publication.ts | weekly.test.cjs; leere/Dubletten-Wiederholung, 0.5.1-Upgrade, alte Bytes | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-08 · Unabhängige Quellen, alte Quelle explizit kenntlich | ka/weekly.ts, lw/sliced-view.ts | Viermal66.000 ohne/mit defektem LW003, nachgelagerter Schreibfehler und stale-Retest | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-09 · REF65-Version, Uhrzeit, unabhängiger Import und Wahl | lw/status-library.ts, settings.ts; Admin Import Center | REF-only, ältere/neue/defekte Revision, Pin, gleicher Zeitkonflikt; Browser Referenz-Retest | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-10 · Status-/Prozess-/Gruppen- und EBD-Abdeckung | lw/status-library.ts, model.ts, registry.ts | lw051-core/kpi, weekly; private Joinprüfung, frisches REF/EBD-System ohne Testmappings | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-11 · 78 KPI-/Widgetbindungen, echte Zahlen und Gründe für n/a | lw/registry.ts, sliced-kpis.ts, sliced-view.ts | 78 unabhängige Browser-Sollwerte; Gas-Hauptmenge, Rücksetzung, Vergleich aus; Katalog052 | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-12 · Gruppierte Adminnavigation, Fortschritt, Rollen | templates/ka/Admin.html, ka/admin.ts | zwölf Ansichten, Tastatur/Zoom, Fortschritt, zehn Leser, zweiter Schreiber | INTERN IMPLEMENTIERT UND GEPRÜFT; lokale Freigabe offen |
| P052-13 · Kompakte Systemreferenz im Import Center | templates/ka/Admin.html, ka/admin.ts | Referenz- und gemeinsame Browserfälle; Auswahl bleibt prüfbar | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-14 · Tarifbereich getrennt vom vorhandenen Fachregelbestand | lw/settings.ts; ka/admin.ts | lw051-browser; vorhandene Regeln/Revisionen im technischen Bereich erhalten | INTERN IMPLEMENTIERT UND GEPRÜFT |
| P052-15 · REDTEAM, Paketbezug, Anleitungen, Gate-Matrix | P5A_052_*; package-ka/verify-ka-delivery; Quellcode im ZIP | Finale Paketprüfung, reproduzierbare ZIPs, SHA256, Prüfprotokolle, G01–G11 | INTERN IMPLEMENTIERT UND GEPRÜFT; lokale Freigabe offen |

## Gates

| Gate | Stand | Konkreter Umfang |
| --- | --- | --- |
| G01 | PASS | Historische gezielte0.5.1-Reproduktion und aktuelle Grenzwert-/Diagnosetests; konkrete ursprüngliche Firmen-Datei/OOM-Ursache nicht behauptet. |
| G02 | PASS | Neuer ungeteilter3-Mio-Paketpfad bis Viewer/Restore;1.000.001 historischer Großnachweis unverändert wiederverwendet. |
| G03 | PASS | Aktuelle Standardmultipart-/Zuordnungs-/Fehler-/Neustartfälle; historischer3-Mio-Dreiteilnachweis unter ursprünglichen SHAs. |
| G04 | PASS | Aktuelle REF-Revisions-/Pin-/Fehler-/EBD-Browserfälle und Kernabdeckung. |
| G05 | PASS | Viermal66.000 ohne/mit fehlerhaftem LW_003; nachgelagerte Schreibsperre/stale-Quelle und Wiederherstellung aktuell. |
| G06 | PASS | Neuer kombinierter3-Mio-Stand; aktuelle Mehrquellen-Generationen/Altbytes/Cachetests. Groß-Zwei-Generationen-Nachweis eddf7a3 historisch wiederverwendet. |
| G07 | PASS | Aktuelle sieben Upgrade-/Phasen-Neustartfälle, Write/Close, Leerblöcke, Quarantäne und Markerbindung. |
| G08 | PASS | 78 unabhängige sichtbare Sollwerte, Titel, Filter/Rücksetzen/Vergleich aus; fünf fachlich n/a, geschützte Details explizit n/a. |
| G09 | PASS | Aktuelle KA-Suite (11 Fälle),0.5.1-Upgrade/Restore/Altbytes, P2, großeKA-CSV/Ergebnisblöcke inkl.Restore. |
| G10 | PASS | Neues entpacktes Test-ZIP mit identischen finalen Programmbytes,3 Mio. bisBackup/Restore; echte Phasen-/Byte-/RSS-Protokolle. |
| G11 | BLOCKED | Loopback-UI/Offline-Struktur/Datengrenzen/zehn Leser/Schreibersperre PASS; direkter file://-Start administrativ blockiert. Firmen-Edge/Chrome/SMB/ACL und Echtdaten offen. |
