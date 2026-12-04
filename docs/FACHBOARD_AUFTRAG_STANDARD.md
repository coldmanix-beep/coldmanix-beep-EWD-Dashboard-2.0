# Verbindlicher Auftragsrahmen für neue Fachboards

Gilt für KA, LW, MAKO, SDK, FM, NA und DA. Ein Auftrag für ein einzelnes Board autorisiert keine Entwicklung anderer Boards oder P5.

Vor Implementierung [EXPORTVERTRAG.md](EXPORTVERTRAG.md), [ARCHITEKTUR.md](ARCHITEKTUR.md) und AGENTS.md lesen. Bestehende Engine, Dateiauswahl, Queue, Worker, Ledger, Archiv, Sicherung und Veröffentlichung wiederverwenden. Keine zweite Importarchitektur.

Je neuem Export müssen fachlich bestätigt und im zentralen Katalog versioniert vorliegen: Kennung/vollständiger Name, exakter Header, Strategie, Schlüssel und Granularität, Zeitrollen/Beobachtungsfeld, BASE-Abdeckung und Wissensbezug, Umgang mit Wiederholung/Korrektur/Löschung, Validierung und Größenlimits. Ohne bestätigte Geschäftsregel keine Kennzahl erfinden.

Regulär und datiert BASE nach der zentralen Konvention erkennen; alte genehmigte Namensformen erhalten. Mehrstichtags- und Ereignisquellen benötigen ausdrücklich definierte Zeit-/Schlüsselspalten und eine geprüfte Erweiterung derselben Engine mit vollständiger atomarer Partitionübernahme und einmaliger Originalarchivierung. Bis dahin sicher ablehnen.

Abnahme muss Einzelquelle ohne BASE, späten BASE, Überlappungen, identische Lieferungen/verschiedene Stichtage, Korrekturkonflikte, fehlerhafte Quellen neben gültigen Quellen, Abbruch/Wiederanlauf, Neuberechnung ohne Original, Update/Restore/Rollback, Schutz privater Daten sowie gemessene Kapazität prüfen. Alle bestehenden KA-Funktionen und alten Releases regressionsprüfen. Typografie muss in Kacheln passen; Werte nicht verkürzen oder verdecken.

Nur synthetische Daten in Cloud/GitHub, versioniertes Voll-/Updatepaket und Prüfsummen, Offline-Anleitung, tatsächliche Testergebnisse und externe Abnahmen getrennt dokumentieren. Keine eigenständigen Merges, keine Produktivfreigabe. P5 STOP.
