# Entwicklung · 0.4.9

Eigenständiger Folgebranch `p4/ka-usability-and-analysis`, Basis PR #26 / `57ae4df77a3fca2ab81f9bd4115395cb79ecd2e0`. Keine Main-Änderung, kein Merge. Ausschließlich synthetische Testdaten. Die technischen Entscheidungen erweitern die bestehende Anwendung; kein zweites Produkt und keine parallele Importarchitektur.

## Import und Freigabe

Der bestehende Queue-/Worker-/Ledger-/Archivkern bleibt erhalten. `runWeek` steuert den gesamten normalen Arbeitsablauf und den ausdrücklich synthetischen Datei-/Fensterausnahmeweg. Der zweite Admin-runBatch-Aufrufpfad ist entfernt. Ein konkretes Korrekturgesuch enthält Typ, Stichtag, Originalhash, Name und Vorgänger-ID; alle werden nochmals geprüft, Originaldatei rückgelesen, Revision unveränderlich gespeichert und wie jede andere Quelle archiviert/ausgewertet/veröffentlicht. Andere gültige Quellen bleiben unabhängig. Speicher-/Integritätsfehler stoppen sicher.

Versions-/Rückfallfunktionen liegen im Data Manager. Rückfall ist eine neue Releaseversion und braucht Grund/Bestätigung. Er ändert keine privaten Quellen. `runWeek` blockiert nach einer Rückfallversion bis zur ausdrücklich eingegebenen Auflösung; der Grund wird privat mit aktuellem Fingerprint belegt. Ein leerer Lauf berechnet geänderte Zuordnungen, Layouts oder Freeze erneut; unveränderter Lauf hält die Version. Historische Batchbelege bleiben lesbar.

Viewer: Stammordnerwahl nur im Lesemodus, ausschließlich getDirectoryHandle('04_RELEASE'), kein privates Root-Listing/03_DATA/Archiv. Vor jeder Dateiauflistung wird ausschließlich der exakte Rollenmarker gelesen; ein falscher/privater Rollenordner wird nicht enumeriert. Profil und Releaseintegrität bleiben verbindlich. Direkter Ergebnisordner und erlaubtes Merken ausschließlich des Readers bleiben kompatibel. Ein Arbeitsstandwechsel leert alte Daten, Filter und Versionsidentität. Relative Adminlinks übertragen keine privaten Handles/IDs/Pfade.

## Sichere Auswertungsgrundlage 4

Alte Cube 2/3 und Report 1/2 bleiben unverändert lesbar. Neue Cube 4 markieren die verfügbare getrennte Planberechnung ausdrücklich; alte Freigaben ohne diese Fähigkeit zeigen neue Maße als n/a statt 0. Neue Cube 4 speichern nur zugelassene Dimensionen, aggregierte Messwerte und gezählte Mitgliedschaftsmuster, keine IDs/Hash-IDs. Fehlerlabels/Obergruppen sind Mengen je Aggregatzelle. Gesamtbestand und gefilterte Verträge verwenden exakte Vereinigungsmengen, Fehlergruppensummen dürfen überlappen. Codes sind intern als EWD gekennzeichnet, keine behaupteten FirstSale-Nummern. Katalogmetadaten und Formaterweiterungen werden strikt validiert. Globale safeLabel-Prüfung bleibt bestehen; `<>` wird nur in der bestätigten sicheren Fehlerkategorie zu ≠ normalisiert.

Originaltexte bleiben in normalisierten privaten Partitionen unverändert. Parser verwendet nur freigegebene statische Kategorien/Überschriften an Meldungsgrenzen. Variable Detailzeilen und Zahlen werden nicht als freie Codes veröffentlicht. Artikel-/Positionsdetails erzeugen nicht pauschal neue Codes; mehrdeutige isolierte Familiennamen in Artikellisten werden zur lokalen Prüfung zurückgestellt. Unbekannte, sensible unbekannte, leere und explizit sonstige Meldungen sind getrennt. Lokale exakte Zuordnungen haben weiterhin unveränderliche Freigabebelege. Neue Muster-/Katalogrevisionen brauchen technische/fachliche Prüfung; keine freien Benutzerregex. Der Altparser RC3.6.2 ist nicht als identisch rekonstruiert behauptet.

KA_001 ergänzt normalisierte historisierte Wertgültigkeiten: Beobachtung origin und exklusiver Folgestichtag until, Rechnungsdatum separat. Query nach damals deklarierter Kenntnis nutzt keine spätere Korrektur. Ein weiterer Aggregatbereich zählt erste Beobachtung, echte Fachänderung und unveränderte Wiederbeobachtung je ID/Lieferstichtag. Exporttyp/-grund allein zählen nicht als Fachänderung. Fehlende ID im DELTA ist kein Abgang. Keine produktiven IDs verlassen die private Berechnung.

KA_005: aktive Gewichte am Planstichtag aus gültiger Laufzeit, einschließlich 4999. Endliche künftige Enden unabhängig von regulärer FRIST separat gewichtet. Reguläre Termine und Endpotenziale werden nie addiert. Planvergleich nur im gemeinsamen Zielhorizont mit kompatiblen Filtern; positive/negative Gewichte pro Terminzelle sind keine individuellen Vertragsbewegungen. Keine jährliche/monatliche Neuklassifikation tatsächlicher Rechnungen.

## Oberfläche und Performance

Gemeinsame Kategorienfunktion sortiert interne Zeit-/Alterschlüssel, deutsche Labels werden getrennt formatiert. Checkboxfilter mit Suche und vollständigen Labels, exakte Gruppierungsmaße und sichtbare Kategorienbindung. Latenz bleibt exaktes Histogramm: gerader Median mittelt zwei Werte, P90 nearest rank. Linien haben keine Interpolation über unbeobachtete Wochen. Gleiche fachliche Rechnungsarten erhalten feste CI-Farben; Bewertungsfarben getrennt erläutert.

Versionierte Hilfen decken tatsächlich gerenderte moderne Widgets/Spalten und Registry ab. Fokus/Klick/Enter, Maus und Escape/Schließen; nicht nur title-Attribute. Alte Finance-v1-/Fehlerstände werden ausdrücklich als historisch erklärt. Neue Modelle oder Designer werden nicht behauptet.

Ein realer großer Browsertest deckte zu langsame Filter auf. Optimiert wurden temporäre Datumsindizes, rückwärts indizierte gezählte Mitgliedschaftsmuster, positionsbasierte/cachierte Snapshotvergleiche und additive Rechnungsartkurven in einem Durchlauf. Caches hängen an unveränderlichen Sourceobjekten (WeakMaps) und schreiben keine Daten. ECharts initialisiert sichtbare/nahe Diagramme bei Bedarf und entsorgt entfernte Instanzen. Inspektor und Tabellen bleiben verfügbar. Screenshots werden nach echtem Zeichnen der sichtbaren Diagramme erstellt. Distinct, Median und Durchschnitt werden nicht addiert. Messwerte und Grenzen stehen im Prüfbericht, keine Zusage unbegrenzter Kapazität.

## Reproduzieren für technische Verantwortliche

Node 24, Python 3, vorhandenes Chromium, festgeschriebene npm-Abhängigkeiten. `npm ci --ignore-scripts`, `npm run typecheck`, `npm run build`, `npm run build:ka`. `node scripts/fixtures-usability.cjs` erzeugt synthetische Anwenderdaten. Der ZIP-Builder übergibt das Dateimanifest über stdin statt als überlanges Betriebssystemargument; der gewachsene Lieferumfang hatte sonst reproduzierbar E2BIG ausgelöst. `npm run package:ka` erstellt deterministische Voll-/Updatearchive mit internen und externen SHA-256. Testbefehle/Umgebungsvariablen stehen im P49-Testprotokoll. Kein Server/Entwicklerwerkzeug im ausgelieferten Anwenderbetrieb.

Betriebliche Windows/file://-, SMB-, ACL-, Mehrleser- und Echtdatenabnahmen bleiben extern. Neue Turnusklassifikation, integrierte Schlussrechnungs-/Ersetzungsregel und neuer Designer #28 sind ausdrücklich zurückgestellt. P5 STOP; keine Produktivfreigabe.
