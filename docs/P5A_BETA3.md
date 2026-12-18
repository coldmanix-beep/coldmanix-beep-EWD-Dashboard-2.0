# 0.6.0-beta.3 · Technischer Prüfstand

Gemeinsamer Admin und Viewer. Nur synthetische Belege. Keine Abnahme von Windows, Edge, S:, SMB, Ordnerrechten, Parallelbetrieb oder realen Quelldateien. Keine Produktivfreigabe. Die Programmversion allein belegt keine bestandene Prüfung. Der separate Prüfbericht nennt Commit und Abschlussläufe.

## Nachweise

- [Kennzahlen](P5A_KPI_PRUEFUNG.md), [Bindungen und Abmessungen](P5A_LW_ABNAHME.md), [57 Plätze](P5A_PLAETZE.md), [Jahresprobe](P5A_LW003_JAHRESLAUF.md) und [Offline-Karte](P5A_GEO.png).
- Die Prüffelder unten ordnen die Aufgaben der Issues nach Themen. Der vollständige Originaltext der nummerierten Prüffälle aus dem externen Revisionspaket lag im Checkout nicht vor. Kein Nachweis einer wortgleichen Zuordnung.

| Bereich | Reproduzierbare Kontrolle in application-core | Beobachtung |
|---|---|---|
| R01–R19 | lw-alpha1-, lw-alpha2-, lw-alpha3-, lw-beta1-, ref412- und stabilization-Tests | BASE, Folgeimport, Archiv, Historie, Regeln, Freigabe, Rückfall, KA und Designer. Jahreslauf getrennt prüfen. |
| R20–R26 | lw-alpha2-browser, „publish approved aggregates“ | Sechs Fachansichten, Wechsel, Vergleich, Detail und Rückweg. Planung mit manuellem Zufluss. 740 und 1.366 Pixel. |
| R27–R28 | lw-geo, „GEO register“ | GeoNames DE, GISCO GeoJSON, BKG CSV und JSON-LD synthetisch. DE-Filter, ungültiges CRS, Dateigröße, Prüfsummen und ZIP-Pfad. |
| R29 | lw-geo, „GEO archive“ | Veraltete Vorschau und Dublette abgewiesen. Vollständige Korrektur Nord zu Ost, Rückfall auf Nord, Restore mit drei Versionen. Beschädigter Beleg abgewiesen. |
| R30–R31 | lw-geo, „M039 and M049“ | Gemischte Güten, Dubletten, falsche Ortsangabe, fehlende Referenz und unterdrückte Restzelle. |
| R32–R34 | lw-alpha2-browser, „publish approved aggregates“ | Siebte Ansicht mit fünf Plätzen. Zwei Suchtreffer, Zoom, Verschieben per Tastatur, Reset, Cluster, Dichte, Layerwechsel und Saldo. Keine externen Anfragen. |

## Quellgrenzen

GEO_001 bis GEO_004 sind lokal wählbare Plätze. Die Testbelegung in der obigen Reihenfolge ist keine verbindliche Zuordnung für Echtdaten. Dateien lokal in UTF-8 bis 32 MiB, ZIP mit genau einer regulären Datei (gespeichert oder Deflate ohne Daten-Deskriptor), höchstens 200.000 Punkte. GeoNames erwartet das zwölfspaltige Postleitzahlenformat. GISCO erwartet eine Punkt-FeatureCollection mit Feldern für Land, PLZ und Ort. BKG erwartet zusätzlich Länge und Breite in einer Semikolondatei. DE-Ländercode, fünfstellige Text-PLZ, WGS84 und Plausibilitätsbereich 5–16 Grad Ost, 47–56 Grad Nord. Das ersetzt keine Grenzprüfung. JSON-LD wird lokal strukturell geprüft, ohne Auflösung externer Kontexte. GEO_005/006 sind mangels geprüfter Polygone gesperrt. Keine erfundenen Umrisse.

Stand, Lizenz und öffentlicher Quellenvermerk müssen zum gelieferten Datensatz passen. Der Hash schützt vor unbeabsichtigter Änderung, er beglaubigt keine Herkunft. Neue vollständige Fassung oder geänderte Feldzuordnung als eigene Version archivieren. Keine stille Ortskorrektur. Die PLZ allein zählt nur bei fehlendem Ort und eindeutigem Referenzpunkt. Ein abweichender Ort wird nicht durch einen PLZ-Treffer ersetzt.

Die Administration verlangt eine bestätigte Schutzregelversion und Mindestmenge vor Veröffentlichung der Karte. Ohne Bestätigung bleibt das Matching privat. Kleine Zellen und gegebenenfalls eine weitere Zelle bleiben verborgen. Bei ungeschützten Teilmengen entfällt die Qualitätsaufschlüsselung. Der Saldo verwendet nur beidseitig ausgewiesene Orte. Schutz gegen beliebige Kombinationen früherer Freigaben ist damit nicht bewiesen. Die fachliche Regel, die konkrete Quellbelegung und die Lizenz der Originalquellen sind extern zu prüfen. TEST-2 ist keine Pilotregel.

## Fehlerkorrekturen und Betrieb

Die frühe Sicherungsprüfung setzte einen KA- oder LW-Import voraus. Jetzt reicht ein geprüftes GEO-Archiv. Kartentexte erhalten kollisionsfreie Positionen oder bleiben per Suche und Tooltip zugänglich. Bestandsabgänge, Verbrauch und Lieferbeginnrisiko bleiben ohne belegte Grundlage offen. Für die Anwenderprüfung START_HIER.html und UPDATE.html verwenden. Bei Zugriffsfehlern keine Sicherheitsvorgaben ändern. Technischer Betrieb prüft den gesicherten Ordner und stellt die vollständige Kopie wieder her.
