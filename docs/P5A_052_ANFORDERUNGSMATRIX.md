# Anforderungs- und Gate-Matrix · 0.5.2

Arbeitsstand der accountübergreifenden Finalisierung. Maßgeblich sind der abschließende Prüfbericht und seine Paket-/Programmhashes; laufende Prüfungen sind kein PASS.

| ID | Anforderung | Umsetzung / Nachweis | Stand |
| --- | --- | --- | --- |
| P052-01 | Ungeteilter BASE und exakte globale Identität | `csv-stream.ts, csv-spill.ts, ledger.ts` · G01/G02; native 1.000.001/3.000.000; neuer kombinierter 3-Mio-Paketlauf | PASS / Paket-Großlauf läuft |
| P052-02 | Vollständige atomare BASE-Gruppen und geprüfte Zuordnung | `ka/base-parts.ts, ka/base-assignment.ts, export-contract.ts` · weekly.test.cjs; base-assignment-browser; multipart-Neustart; historischer 3-Mio-Dreiteilnachweis | PASS |
| P052-03 | Begrenzte private Verarbeitung und Wiederberechnung | `lw/sliced-history.ts, ka/analytical-input.ts, ka/worker.ts` · G02/G06/G10; CP1252-BASE >192MiB normalisierter Text; 480 Wochen KA | PASS / kombinierter Lauf läuft |
| P052-04 | Begrenzte Veröffentlichung/Viewer/Sicherung statt Gesamt-JSON | `ka/cube-blocks.ts, publication.ts, full-backup.ts, viewer.ts` · KA-Ergebnis >64MiB in <=8MiB-Blöcken; Wiederherstellung; LW-Projektionen | PASS / Paket-Restore läuft |
| P052-05 | Datenschutz und Integrität tatsächlicher LW-Ergebnisdateien | `lw/public-contract.ts, public-projection.ts; Veröffentlichung und Rückfall` · privacy052.test.cjs (6); 78 Sollwerte; öffentliche Blockaudits; geänderte Korrelationsdaten erzeugen gleiche Bytes | PASS / finaler Großaudit läuft; keine Rechts-/ACL-Freigabe |
| P052-06 | Persistierter Laufzustand und sichere Wiederaufnahme | `ka/weekly.ts, checkpoints.ts, ledger.ts, intake-archive.ts` · lw052-upgrade-browser: CSV/Commit/Archiv/Worker/Phasenbeleg/Marker; leere Blöcke | PASS / letzte Regression läuft |
| P052-07 | Tatsächliche gepinnte Eingänge und idempotente Freigabe | `ka/weekly.ts, publication.ts` · weekly.test.cjs; leere/Dubletten-Wiederholung, 0.5.1-Upgrade, alte Bytes | PASS |
| P052-08 | Unabhängige Quellen, alte Quelle explizit kenntlich | `ka/weekly.ts, lw/sliced-view.ts` · Viermal66.000 ohne/mit defektem LW003, nachgelagerter Schreibfehler und stale-Retest | PASS / letzter Retest läuft |
| P052-09 | REF65-Version, Uhrzeit, unabhängiger Import und Wahl | `lw/status-library.ts, settings.ts; Admin Import Center` · REF-only, ältere/neue/defekte Revision, Pin, gleicher Zeitkonflikt; Browser Referenz-Retest | PASS |
| P052-10 | Status-/Prozess-/Gruppen- und EBD-Abdeckung | `lw/status-library.ts, model.ts, registry.ts` · lw051-core/kpi, weekly; private Joinprüfung, frisches REF/EBD-System ohne Testmappings | PASS |
| P052-11 | 78 KPI-/Widgetbindungen, echte Zahlen und Gründe für n/a | `lw/registry.ts, sliced-kpis.ts, sliced-view.ts` · 78 unabhängige Browser-Sollwerte; Gas-Hauptmenge, Rücksetzung, Vergleich aus; Katalog052 | PASS; unsichere Details ausdrücklich nicht veröffentlicht |
| P052-12 | Gruppierte Adminnavigation, Fortschritt, Rollen | `templates/ka/Admin.html, ka/admin.ts` · zwölf Ansichten, Tastatur/Zoom, Fortschritt, zehn Leser, zweiter Schreiber | PASS im Loopback; betrieblicher Teil G11 BLOCKED |
| P052-13 | Kompakte Systemreferenz im Import Center | `templates/ka/Admin.html, ka/admin.ts` · Referenz- und gemeinsame Browserfälle; Auswahl bleibt prüfbar | PASS |
| P052-14 | Tarifbereich getrennt vom vorhandenen Fachregelbestand | `lw/settings.ts; ka/admin.ts` · lw051-browser; vorhandene Regeln/Revisionen im technischen Bereich erhalten | PASS; kein fachlicher Mappingausbau |
| P052-15 | REDTEAM, Paketbezug, Anleitungen, Gate-Matrix | `P5A_052_*; package-ka/verify-ka-delivery; Quellcode im ZIP` · Finale Paketprüfung, reproduzierbare ZIPs, SHA256, Prüfprotokolle, G01–G11 | LÄUFT; G11 extern BLOCKED |
