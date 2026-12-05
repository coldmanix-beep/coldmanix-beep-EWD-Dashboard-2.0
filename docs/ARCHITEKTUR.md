# EWD-Projektarchitektur ab 0.4.8

Verbindlicher [Exportvertrag](EXPORTVERTRAG.md) für alle sieben Fachfamilien. Technische Abhängigkeit: bestehende 0.4.7-Architektur aus PR #24; keine parallele Anwendung oder Import Engine.

CSV → zentraler Adapterkatalog (`src/export-contract.ts`) → bestehender validierender Parser/Worker (`ka/schema.ts`, `ka/worker.ts`) → Queue/Konfliktprüfung (`ka/batch.ts`) → komprimierte normalisierte Partition + unveränderliche Ledgertransaktion (`ka/ledger.ts`) → bestehende KPI-/Business-/Filtermodelle → geprüfte öffentliche Freigabe, Marker zuletzt. Roharchiv und Vollsicherung bleiben getrennte Pfade. Admin/Viewer und Pilotprofile bleiben getrennt.

Private Exportbelege speichern Originalname, Lieferrolle, deklarierten Stichtag und tatsächliche Datumsbereiche. Importzeit wird gesondert erfasst. Öffentliche Abdeckung enthält ausschließlich zulässige Zeit-/Rollenaggregate. Alte Dateien werden nicht umgeschrieben; alte CSVs sind zur Neuberechnung nicht erforderlich. Neue Registertransaktionen 2 und öffentliche Filtergrundlagen 3 besitzen explizite Lesekompatibilität zu den bisher ausgelieferten Formaten. Rückfall auf ein älteres Programm benötigt dessen passenden gesicherten Daten-/Ergebnisstand.

Neue Adapter erweitern denselben Katalog. MULTI_SNAPSHOT/EVENT_HISTORY sind vertraglich darstellbar, derzeit ohne fachlich bestätigte Exporte nicht als Laufzeitfunktion freigeschaltet. Eine spätere Erweiterung muss atomare Übernahme sämtlicher Teilpartitionen und einmalige verifizierte Archivierung derselben Originaldatei nachweisen. Kein Vorgriff auf künftige Geschäftsschlüssel.

Der 0.4.8-REDTEAM-Befund beim breiten BASE-Test betraf übermäßigen Speicher für verkettete Einzelzeichen im Parser. Die vorhandene Parserfunktion nutzt jetzt zusammenhängende Textspannen und nur echte Quote-Escapes als Segmente. Schutzgrenzen und CSV-Verhalten bleiben bestehen; Messwerte vor/nach der Änderung stehen im P48-Prüfbericht. Das ist keine neue Speichertechnologie und keine betriebliche Kapazitätsfreigabe.

Fachboard-Oberflächen und Registry bleiben erhalten. Gemeinsame Kachelschriften passen sich der verfügbaren Breite an, ohne Werte abzuschneiden. Bei extremen Werten wird nach einer lesbaren Mindestschrift umgebrochen. Beschriftungen dürfen wachsen; Raster- und Schriftprüfung erfolgt im tatsächlich gerenderten Browser.

P5 und Produktivfreigabe bleiben gesperrt. Windows file://, native Dialoge/Zoom, SMB/ACL, Mehrleser und lokale Echtdaten sind separate externe Abnahmen.

## Ergänzung 0.4.9

Ein sichtbares Import Center und ein führender `runWeek`-Ablauf: Dateiprüfung, Batch-Kern, unveränderliche Revisionen, verifiziertes Archiv, Berechnung und automatische Veröffentlichung. Konkrete Korrekturen binden Dateiname, Quelle, Stichtag, Originalhash und Vorgängerrevision; unveränderte Quelle wird nochmals rückgelesen. Synthetische Datei-/Fenstertests verwenden denselben Ablauf und behalten ihre Quellen. Der zweite Admin-`runBatch`-Schreibpfad ist entfernt. Alte Journale bleiben lesbar.

Versions-/Rückfallfunktionen liegen im geschützten Data-Manager-Ausnahmebereich. Ein bewusster Rückfall erzeugt eine neue Freigabe mit Grundbeleg und sperrt die nächste automatische Wiederveröffentlichung bis zur ausdrücklichen dokumentierten Auflösung. Der Viewer bekommt keine privaten Handles/Pfade per URL. Stammordnerwahl öffnet ausschließlich das Kind 04_RELEASE im Lesemodus; direkte Reader-Handles bleiben als Ausnahme kompatibel. Arbeitsstandwechsel leert alte Daten/Filter/Versionsidentität.

Cube 4: Mehrfachfehler-Mengen pro Aggregatzelle, sichere gezählte Mitgliedschaftsmuster, getrennte Text-/Codewechsel, aktive Vertragsgewichte und endliche Endpotenziale, Register-Wertgültigkeit und Lieferbewegungen. Alte Cube-Formate 2/3 bleiben lesbar, private Partitionen/Marker werden nicht umgeschrieben. Quellen-, Ereignis- und Modellzeitbezüge bleiben getrennt. Details im Exportvertrag und P49-Entwicklung.

Reine Kategorien-/Vergleichs-/Definitionsmodule speisen moderne und Registry-Ansichten. Fehlerkatalog matcht ausschließlich freigegebene statische Kategorien/Überschriften; keine freien Benutzerregex und keine vertraulichen Detailtexte in öffentlichen Paketen. Unbekannte, sensible unbekannte und mehrdeutige Artikellisten getrennt privat prüfen. UI-Hilfe ist per Fokus/Klick/Enter, Escape/Schließen sowie Maus erreichbar.

Performance: Datumssuche und rückwärts indizierte gezählte Mitgliedschaftsmuster vermeiden wiederholte Vollscans. Bestandsvergleiche sind pro unveränderlicher öffentlicher Quelle gecacht; Caches sind temporäre WeakMaps, keine zusätzliche Datenspeicherung. Additive beobachtete Rechnungsartkurven werden in einem Durchlauf berechnet; Distinct/Median/P90 bleiben exakte gemeinsame Berechnungen. ECharts initialisiert Diagramme erst im/nahe dem sichtbaren Bereich und entsorgt sie bei Entfernung. Vollständige Tabellen/Diagrammauswahl bleiben sofort verfügbar; Screenshots werden nach tatsächlichem Zeichnen erstellt.

Kein neuer Designer: #28 und neue Turnusklassifikation/integrierte Schlussrechnungs-Ersetzungsregel sind ausdrücklich Folgeanforderungen. P5 bleibt gesperrt.
