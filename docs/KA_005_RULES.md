# KA_005: Fachentscheidung 03.12.2026
- FIX zum und SA zum terminlich genauso behandeln wie das eigentliche Datum. Originalwert und normalisierte Fristart Standard/FIX/SA für separate Filter erhalten.
- unendlich ist ein Datenqualitätsfehler: Zeilenzahl und gewichtete Anzahl getrennt ausweisen, aus regulärem Forecast ausschließen. SQL-Datenermittlung durch Fachteam verbessern.
- zum Monatsende bedeutet monatliche Abrechnung: pro Monat ein Auftrag pro berechtigtem Vertrag, gewichtet mit ANZAHL_VERTRAEGE. Vertragslaufzeit beachten.
- Keine direkte Verknüpfung einzelner Verträge mit KA_001/003/006; KA_005 ist aggregiert. Gesellschaftsfilter erst mit geprüfter Zuordnung.
Tests: identisches Datum für Standard/FIX/SA, getrennte und gemeinsame Filter ohne Doppelzählung; Monatsende, Februar/Schaltjahr, Jahreswechsel, Vertragsbeginn/-ende; unendlich separat. Regeln zu Teilmonaten, Jahresfrist 29.02., Vertragsende und übrigen Sonderfristen fachlich noch offen. Keine ungeprüfte Annahme als freigegebene KPI. Umsetzung in P3/P4; kein P1-Blocker.
