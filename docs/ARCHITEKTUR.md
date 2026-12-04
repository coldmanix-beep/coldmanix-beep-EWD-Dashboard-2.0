# EWD-Projektarchitektur ab 0.4.8

Verbindlicher [Exportvertrag](EXPORTVERTRAG.md) für alle sieben Fachfamilien. Technische Abhängigkeit: bestehende 0.4.7-Architektur aus PR #24; keine parallele Anwendung oder Import Engine.

CSV → zentraler Adapterkatalog (`src/export-contract.ts`) → bestehender validierender Parser/Worker (`ka/schema.ts`, `ka/worker.ts`) → Queue/Konfliktprüfung (`ka/batch.ts`) → komprimierte normalisierte Partition + unveränderliche Ledgertransaktion (`ka/ledger.ts`) → bestehende KPI-/Business-/Filtermodelle → geprüfte öffentliche Freigabe, Marker zuletzt. Roharchiv und Vollsicherung bleiben getrennte Pfade. Admin/Viewer und Pilotprofile bleiben getrennt.

Private Exportbelege speichern Originalname, Lieferrolle, deklarierten Stichtag und tatsächliche Datumsbereiche. Importzeit wird gesondert erfasst. Öffentliche Abdeckung enthält ausschließlich zulässige Zeit-/Rollenaggregate. Alte Dateien werden nicht umgeschrieben; alte CSVs sind zur Neuberechnung nicht erforderlich. Neue Registertransaktionen 2 und öffentliche Filtergrundlagen 3 besitzen explizite Lesekompatibilität zu den bisher ausgelieferten Formaten. Rückfall auf ein älteres Programm benötigt dessen passenden gesicherten Daten-/Ergebnisstand.

Neue Adapter erweitern denselben Katalog. MULTI_SNAPSHOT/EVENT_HISTORY sind vertraglich darstellbar, derzeit ohne fachlich bestätigte Exporte nicht als Laufzeitfunktion freigeschaltet. Eine spätere Erweiterung muss atomare Übernahme sämtlicher Teilpartitionen und einmalige verifizierte Archivierung derselben Originaldatei nachweisen. Kein Vorgriff auf künftige Geschäftsschlüssel.

Der 0.4.8-REDTEAM-Befund beim breiten BASE-Test betraf übermäßigen Speicher für verkettete Einzelzeichen im Parser. Die vorhandene Parserfunktion nutzt jetzt zusammenhängende Textspannen und nur echte Quote-Escapes als Segmente. Schutzgrenzen und CSV-Verhalten bleiben bestehen; Messwerte vor/nach der Änderung stehen im P48-Prüfbericht. Das ist keine neue Speichertechnologie und keine betriebliche Kapazitätsfreigabe.

Fachboard-Oberflächen und Registry bleiben erhalten. Gemeinsame Kachelschriften passen sich der verfügbaren Breite an, ohne Werte abzuschneiden. Bei extremen Werten wird nach einer lesbaren Mindestschrift umgebrochen. Beschriftungen dürfen wachsen; Raster- und Schriftprüfung erfolgt im tatsächlich gerenderten Browser.

P5 und Produktivfreigabe bleiben gesperrt. Windows file://, native Dialoge/Zoom, SMB/ACL, Mehrleser und lokale Echtdaten sind separate externe Abnahmen.
