# Entwicklung und REDTEAM · 0.4.10

Ausgangspunkt unverändert PR #29 / `34f48cb067788071396fc0368c65179fa6b65dd7`; eigener Branch `p4/ka-stabilization-0410`. Auftrag #30 und sechs Entscheidungen vom 05.12.2026 gelten gemeinsam für alle sechs KA-Bereiche. Bestehende Pakete, historische Berichte und Datenformate werden nicht überschrieben. Kein Merge/main-Eingriff. P5 STOP.

## Tatsächlich festgestellte Ursachen und Grenzen

Die fachliche Rückmeldung lautet: lokaler Echtdatenimport erfolgreich mit Veröffentlichung/Hinweisen, Performance Center danach leer; Netzlaufwerkversuch wegen langer Laufzeit und zeitweilig blockierter Oberfläche abgebrochen. Dies ist eine Anwender-Rückmeldung, keine automatisiert reproduzierte Betriebsabnahme. Echte Dateien, Pfade, Zahlen und Logs blieben lokal. Aus dieser Rückmeldung lässt sich keine alleinige SMB-, Scanner- oder Browserursache beweisen.

Codebefund: `action(..., false)` protokollierte erfolgreiche automatische Läufe nicht in der allgemeinen Messhistorie. Detaillierte WeekRun-Phasen lagen separat. Der Aktionsrahmen sperrte fast alle Eingaben/Knöpfe, unabhängig von Schreibwirkung. `displayIntake` setzte erkannte Quellen immer auf Warteschlange. Historische Partitionen wurden im Hauptfenster dekomprimiert, geparst und semantisch validiert, bevor normalisierte Datensätze an den schon bestehenden Analyseworker gingen. Das erzeugt Hauptthreadarbeit und zusätzliche große strukturierte Übergaben. Die bisherigen Fehlerregeln waren eng und die Inline-Erklärung vergrößerte Karten. Diese Befunde sind durch Code und technische synthetische Prüfungen belegt; kein Nachweis der spezifischen Firmen-Netzlaufwerkursache.

## ADR-410-01 · Gemeinsame Messung und sichere Persistenz

`io-metrics.ts` sammelt tatsächlich erwartete instrumentierte Datei-/Metadatenoperationen, bestätigte gelesene/geschriebene Anwendungsbytes, maximale Einzelwartezeit, verschiedene Dateien je Phase und Worker-Verarbeitung. `File`-Objekte werden nur temporär mit ihrer relativen privaten Position markiert; öffentliche Freigaben enthalten keine Laufbelege oder Dateinamen. Teilwrites ohne Bestätigung sind unbekannt. I/O-Wartezeit enthält Browser/Dateisystem/Cache und eventuell Netzwartezeit, kein tatsächliches SMB-Transfermaß. Verstrichene Workerzeit ist kein Betriebssystem-CPU-Zähler. Nichtadditive Datei-/Summenzeiten klar kennzeichnen.

Pro Lauf ein privater verifizierter Start- und ein Abschlussbeleg, keine neue Datei pro UI-Tick. Ohne Ende bleibt der Lauf nach Neustart ausdrücklich unterbrochen; nicht erfasste Dauer/Schritte werden nicht erfunden. `performanceId` verknüpft WeekRun und neue Messung. Alte WeekRun-Phasen bleiben lesbar, unbekannte neuere Messfelder fehlen ausdrücklich. Keine doppelte generische Importmessung. Gemeinsame Sicherungs-/Restore-Allowlist nimmt genau `ka-performance-<32hex>-(start|end).json` auf. Die Ansicht zeigt die letzten 200 Teilphasen; vollständige Belege bleiben privat, der Vergleich summiert alle Phasen. Während Auswahl eines Laufes wird das aktive Auswahlfeld nicht durch Live-Neurendern ersetzt.

## ADR-410-02 · Bestehender Worker statt neuer Importarchitektur

Parsing/Normalisierung und Analyse bleiben im vorhandenen Blob-Worker. Neu werden komprimierte Partitionstexte mit den geprüften Ledger-Einträgen an denselben Analyseworker übergeben. Er verwendet die unveränderte strenge `decodePartition`-Prüfung einschließlich Länge/SHA-256/Schema/Exportbeleg. Semantische Validierung wird verlagert, nicht entfernt. Kontrollprüfung vor Archivierung und inaktiver Revision nutzt denselben Decoder im Worker. Keine persistente lokale Echtdatenkopie, kein Server, keine zusätzliche Runtime, keine Aufweichung der Grenzen. Kein stiller Fallback auf ungeprüfte Verarbeitung bei Workerfehler; sicher anhalten und bereits gespeicherte Historie erhalten.

KPI-, Register-/Finanz-, Forecast- und Cube-Teilphasen liefern tatsächliche Workerzeiten. Weitere Ergebnisvalidierung/Übergabe und reale Dateiwartephasen bleiben getrennt. Hash-, Rücklese-, Ledger-, Konfigurations- und Releaseprüfungen bleiben auch bei vielen kleinen langsamen Zugriffen erhalten. Publikationsvalidierung kann weiterhin Hauptthreadarbeit verursachen; die gemessene Reaktionsfähigkeit wird nicht als Garantie für beliebige Firmendaten ausgegeben.

## ADR-410-03 · Laufunabhängige Navigation und Dateizustände

Reiterwechsel ändert nur die sichtbare Ansicht und beendet keinen Job. Globale Phase/Datei/Zähler/Zeit/letzter Fortschritt bleiben sichtbar. Quelle, Profil, Einstellungen, Restore, Backup und konkurrierende Schreibaktionen sind während der Transaktion gesperrt. Bereits konsistente Historien und Reader bleiben erreichbar. Vor Reload/Schließen warnt der Browser; keine Hintergrundarbeit im geschlossenen Fenster versprochen.

Echte File-Objektidentität im aktiven Lauf, Batch-ID und Dateiordinal in Belegen sowie private gespeicherte Dateirecords unterscheiden Kopien/Konflikte. Konkrete Korrektur zusätzlich mit relativem Pfad bei Namensgleichheit, Originalhash und Vorgängerrevision binden. Gedrosselte Anzeige liest das Netzverzeichnis nicht erneut je Tick. Jede CSV hat einen Endstatus, auch unberührte Restdateien nach Abbruch/Speicherfehler. Archiv- und Publikationsbestätigung sind dateibezogen getrennt; Dublette einer älteren Revision behauptet nicht, selbst die aktive veröffentlichte Revision zu sein.

## ADR-410-04 · Versionierte Fehlerregeln und lokale Referenz

Katalog `.2` ergänzt explizite freigegebene Kategorien-/Satzvarianten, optionale TK-/Fehlermeldungspräfixe und kontrollierte Meldungsgrenzen. Artikelnummern/Detailzeilen werden nicht als neue Fehlercodes interpretiert; keine globale Entfernung technischer Ziffern. Bekannte Teilmeldung plus unbekannte Meldung ergibt teilweise, sensible unbekannte Meldung zusätzlich gesperrt. Interne stabile EWD-Codes bleiben klar von FirstSale-Nummern getrennt. Originale bleiben privat.

Der tatsächlich vorhandene 0.4.9-Regelstand bleibt als `error-catalog-v1.ts` für den Versionsvergleich erhalten. Cube 4 akzeptiert ausdrücklich beide Katalogrevisionen; alte Releases werden nicht umgedeutet. Neue Regeln wirken nur bei einer ausdrücklich neuen Berechnung aus normalisierten historischen Daten. Der lokale Abdeckungsdienst trennt Meldungen, Objektbeobachtungen und jeweils letzten Zustand pro eindeutiger privater ID; ausgegebene Summen enthalten keine IDs/Originaltexte, sind als betriebliche Zahlen trotzdem geschützt lokal zu halten. Exakte lokale Mappings bleiben kontrolliert versioniert.

**Externe Referenzlücke:** Im verfügbaren Repository/Git-Dateibestand und den verfügbaren Projektdateien liegt kein versionierter RC3.6.2-Katalog/Parser mit freigegebenen vollständigen Erkennungsregeln vor. Kein vollständiger historischer Abgleich oder vollständige aktuelle Echtdatenabdeckung ist nachgewiesen. Die lokale Abdeckungs-/Referenzprüfung ist ausdrücklich erforderlich. Dies hält die übrigen Funktionen nicht an; fehlende Referenz wird nicht durch erfundene Codes oder Sonstige ersetzt.

## ADR-410-05 · Kalenderleistung und operative Population

Neue führende Rechnungsleistung verwendet den aktuell bekannten deduplizierten Registerstand und RECHNUNGSDATUM. Letzte abgeschlossene ISO-Woche/Monat nach tatsächlichem Quellstichtag; Sonntag/Monatsende inklusiv. Gleiche Fachfilter für beide Perioden, Zeitfilter nicht einseitig clippen. Teilperioden nur ausdrücklich und gleich lang soweit möglich. Fehlende Vollständigkeit bleibt ausdrücklich unbewiesen. Historische As-of-Wertgültigkeit/Prognose-/Auditgrundlagen bleiben erhalten, Lieferbewegungen stehen nur privat zur Verfügung.

Snapshotvergleich vereinigt Kategorien beider tatsächlicher Stände, zeigt fehlenden Vergleich als unbekannt, nie Null. Quell- und Filtergruppenbewegung getrennt; Rechnungsstatuswechsel gleicher ID nicht als neue/entfallene Rechnung. Mehrfachfehler bleiben Vereinigungsmengen. Dimensionssalden trennen operativen Zuwachs/Rückgang und Prognosesaldo mit festen tatsächlich passenden Legendenfarben. Neutral für Prognosen, Rot für operativen Anstieg, Grün für Rückgang; gemischter Gesamtbestand einschließlich Prognosen neutral erläutert. Keine Erledigungsbehauptung aus Abgang. Übergreifende Nachweise ausdrücklich überlappende Indikatoren statt erfundener disjunkter Prozessstufen.

## ADR-410-06 · Darstellung und paketierte Nachweise

Versionierte Hilfen in schwebendem Portal, 450-ms-Hover, gezieltes Fixieren und technische Details, Enter/Escape/Schließen. Kein Kartenfluss und keine Größenänderung. Gemeinsame Achsenformatierung trennt kompakte Skalen von exakten Centwerten. Vorhandenes responsives Raster nutzt die verfügbare Breite; kein Ausbau des Designers #28. Native Windows-Zoom-/Dateistartprüfung bleibt getrennt von tatsächlichen CSS-Zoom-/Resize-Entwicklertests.

ZIP-Builder erhält bestehende Betriebsstruktur/Quellcode/Anleitungen und neue Nachweise. Screenshots werden im neuen Paket einmal als Dokumentationsartefakte abgelegt, nicht zusätzlich im Quellcode-Dokumentationsspiegel verdoppelt; Quellcode bleibt vollständig. Alte ZIPs unverändert. Update nur Programm-/Dokumentationsdateien, keine Daten-/Archiv-/Sicherungsordner. Externe SHA-256 und vollständiges internes Manifest; kein Selbsthash-Zirkelschluss.

Technische Paketprüfung: `EWD_PACKAGE_TESTED_DIR=/tmp/ewd410-delivery-test node application-core/scripts/verify-ka-delivery.cjs` prüft CRC, interne/externe SHA-256, sichere/eindeutige Mitgliedsnamen, sämtliche Quellen, Betriebsordner, Dokumentation/Screenshots, ausgeschlossene Datenordner im Update und Identität zu den entpackt getesteten Programmen. Diese Entwicklungsprüfung benötigt Node/Python; die Anwenderabnahme weiterhin ausschließlich HTML/Ordnerdialoge, keine Kommandozeile.
