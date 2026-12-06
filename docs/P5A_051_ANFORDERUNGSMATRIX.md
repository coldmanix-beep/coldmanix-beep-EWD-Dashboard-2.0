# Anforderungsmatrix 0.5.1 – Issue #35

Technische Umsetzung und betriebliche Abnahme werden getrennt geführt. Tests ausschließlich synthetisch. Einzelne nicht bestätigte Fachregeln blockieren keine unabhängigen Bindungen. Vollständige78er-ID-Matrix: P5A_051_KPI_ABDECKUNG.md.

| ID | Anforderung | Stand | Nachweis / Grenze |
|---|---|---|---|
| A00.01.1 | Referenz/Live/Branch/KA-Erhalt | Geprüft | PR34 SHA4d7484d; eigener Branch, PR37; 207 Kernprüfungen, zehn KA-Browserfälle |
| A00.01.2 | Offline/Datenschutz/keine Folgephase | Geprüft | Gebündelte Offline-HTML, externe Requests gesperrt; Datenschutzbericht; P6/P5B/Designer STOP |
| A00.02.1 | LW_002/003 neue20 Felder, Legacy19 | Geprüft | Exakte Feldmengen/reorder; optionale alte Partitionen; getrennte Kurzbezeichnung/Schritt/Kommunikation |
| A00.02.2 | LW_005175, Legacy66 nur Bestand | Geprüft | Neue175 angenommen, neue66 zurückgewiesen, historischer eingefrorener050-Lesetest |
| A00.02.3 | LW_006133/optional42 | Geprüft | Header-/Schlüsselvertrag, Auftrags- und Antworttrennung |
| A00.02.4 | LW_00794 und erforderliche BASE93 | Geprüft | 93→94 gleicher Tag, Teilfenster verliert alte Hauptobjekte nicht |
| A00.02.5 | REF65, Dateinamen, Typen | Geprüft | Dreiwertige Flags, FK-Prüfung, Alias-/Reihenfolgetests, CP1252/UTF8 |
| A00.03.1 | ISO21-Tage-Fenster und spätere Antworten | Geprüft | Nominale Grenzen separat, tatsächliche Kenntniszeit, overlap/late/base-Tests |
| A00.03.2 | Keine Löschung durch Abwesenheit | Geprüft | Register-ID-Historie, Teilfenster und leere Kindfelder erhalten bekannte Kinder |
| A00.03.3 | Ältere BASE überschreibt keine neueren Felder | Geprüft | Chronologische Regel und Kindidentitäten; alte/neue BASE-/Folgeläufe |
| A00.03.4 | Snapshotbeobachtung/unklares Datum | Geprüft | Unbewiesener aktueller Bestand mit Warnung; kein fiktiver Trend; lokaler geprüfter Audit an Entry+Hash gebunden |
| A00.03.5 | Änderung nach Fensterende unbekannt | Geprüft | Letzte Beobachtung/Alter sichtbar; keine Erledigung aus Abwesenheit abgeleitet |
| A00.04.1 | BASE größer64MiB, mindestens1GiB | Geprüft | PERFORMANCE.json: vollständiger1.084.968.264-Byte-Pfad; kein manuelles Splitten |
| A00.04.2 | Inkrementelles Lesen/Hashen/Abschnitte | Geprüft | 2MiB, kontrollierte CSV-Recordgrenzen/Encoding, ACK mit einem Teil in Übertragung |
| A00.04.3 | Atomare Aktivierung/Quellschutz | Geprüft | Gestagte SHA-/Readback-geprüfte Teile, Registry3 letzter Commit; unveränderte letzte Freigabe |
| A00.04.4 | Abbruch/Crash/Wiederanlauf | Geprüft | Kernfehlerfälle, KA Worker-/Read/Write/Close/Archivgrenzen; zusätzlicher LW-Abschnittstest im Browserprotokoll |
| A00.04.5 | Segmentbackup/Restore/source-free | Geprüft | Vollständiger>=1GiB-Lauf inkl.Neuberechnung ohne Original, gleiche Ergebnisse |
| A00.04.6 | Differenzielle Wiederverwendung und Messwerte | Geprüft | KA-Aggregate beim reinenLW-Update unverändert, gleiche Freigabe bei Wiederholung; echte persistente Messwerte |
| A00.05.1 | Status-ID-Join und kontrollierter Namenfallback | Geprüft | REF-ID/FK/Mehrdeutigkeit; alte93 nur exakter Name+Prozess |
| A00.05.2 | Systemflags/Quelle/Widerspruch | Geprüft | True/False/-1/0/1/leer; Referenzkonflikte ohne willkürliche Auflösung |
| A00.05.3 | System positiv nicht Marktzustimmung | Geprüft | Unabhängige abgelehnte Testantwort trotz technisch positiver Referenz |
| A00.05.4 | Unbekannte Fachregeln | Bewusst ungeklärt | Keine Geschäftsregel erfunden; vorhandener Mappingvertrag plus lokale ausdrückliche Fachfreigabe |
| A00.05.5 | Referenzversion/Admin/Privatheit | Geprüft | Private Bibliothek und Versionen; keine Akteur-/Roh-ID-Daten im Viewer |
| A00.06.1 | LW_002 Snapshot/Alter/Bestandsbewegung | Geprüft | 14 unabhängige KPI-Sollwerte; Beobachtungs- statt Nominaltage |
| A00.06.2 | LW_003 Register/Aufkommen/Status | Geprüft | 13 verfügbare unabhängige Sollwerte, TS-Kapazität ausdrücklich Folgephase |
| A00.06.3 | LW_005 Hauptobjekt/Kindtypen/Funnel/Beginn | Geprüft | 18 Definitionen,17 verfügbare Sollwerte; bestätigteAA IDs, erreichte/zukünftige gemeldete Beginne |
| A00.06.4 | LW_006 E02/Mehrfachreferenz/Dauern | Geprüft | 14 Definitionen,12 verfügbare Sollwerte; kein Lieferende; leere Versandzeit nicht0 |
| A00.06.5 | LW_007 Eingangstyp/Antwortpflicht/Ende | Geprüft | 18 Definitionen,17 verfügbare Sollwerte; echteKündigung1/0, Zustimmung+endlichesDatum; Rollen nur bestätigt |
| A00.06.6 | Geo-Fanout vs echter Kernkonflikt | Geprüft | Geo-Kandidaten geschützt erhalten ohne Hauptmengenfanout; Kernkonflikte zurückgewiesen |
| A00.06.7 | 78 IDs/Filter/Metadaten/deutscheUI | Geprüft | KPI_ABDECKUNG und Sollmatrix; zwölfAnsichten, vierBreiten,100/125%; begrenzte such-/sortierbare Tabellen |
| A00.06.8 | Geomapping/Tarif-/Produktfamilienmapping | Ausdrücklich zurückgestellt | Originalfelder behalten, Originaltarif/Version als Filter; keine neue Mappingphase |
| A00.07.1 | Voll-/UpdateZIP/Hashes/Quellcode/Anleitung | Paketprüfung maßgeblich | Verification.json und Auslieferungsprotokoll; private Ordner nicht im Update |
| A00.07.2 | Lokaler großer echterBASE/alleWidgetreferenzen | Offene betriebliche Abnahme | Nur geschützt beim Produktverantwortlichen, keine Cloud-Echtdatenprüfung |
| A00.07.3 | FirmenEdge/Chrome/file/SMB/Backup | Offene betriebliche Abnahme | Linux-Chromium/OPFS ist kein Nachweis realer Firmenbrowser-/Netzlaufwerksbedingungen |
| A00.07.4 | Frühere Anwenderabnahmen getrennt | Dokumentiert | P2 Edge12/12, P3Chrome10/10 und weitere frühere Ergebnisse nur archivierte Anwender-Rückmeldung |
| A00.07.5 | STOP/keinMerge/keineProduktivfreigabe | Verbindlich | Nach051Lieferung gemeinsame lokale Echtdatenabnahme; keine weiteren Phasen |
