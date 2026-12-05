# Technischer Prüfbericht · EWD Dashboard 0.4.10

Stand 05.12.2026 (Europe/Berlin). Issue #30 vollständig gelesen einschließlich der sechs Fachentscheidungen, Live-Kopf PR #29 `34f48cb067788071396fc0368c65179fa6b65dd7` verifiziert. Eigener Branch `p4/ka-stabilization-0410`, keine Main-Änderung und kein Merge. Ausschließlich synthetische Entwicklerdaten. Die lokale Rückmeldung 0.4.9 bestätigt Import/Veröffentlichung mit Hinweisen; keine vollständige Fach- oder Netzlaufwerksabnahme daraus abgeleitet.

## Gemeinsames technisches Ergebnis

Alle sechs KA-Bereiche gemeinsam weitergeführt. Ein führendes Import Center mit dauerhaftem Performance Center, tatsächlichen Datei-Endzuständen, Navigation während laufender Arbeit, globalem Fortschritt und sicherem Wiederanlauf. Komprimierte historische Partitionen werden durch denselben strengen Decoder im bestehenden Worker ausgewertet; Sicherheits-/Integritätsprüfungen bleiben. Keine zweite Importanwendung, kein Server, keine Installation und keine neue persistente Echtdatenkopie.

Kalenderleistung aus aktuellem dedupliziertem Rechnungsregister, abgeschlossene ISO-Wochen/Monate nach Quellstichtag, ausdrückliche Teilperioden und transparente unbestätigte Abdeckung. Lieferbewegungen nur im privaten Data Manager sichtbar. Disjunkte Latenzklassen, durchgängige Snapshotvergleiche einschließlich Vorbestand-only Kategorien, kompakte Fehlerdetails/Salden und Quellen-/Filtergruppenwechsel. Prognoserechnungen in Dimensionssalden getrennt neutral, operative Zu-/Abnahme mit festen passenden Legendenfarben; gemischte Gesamtbilanz neutral. Genau zwei KA_003-Alterswidgets, gezielt absteigender Planmonat, integrierte überlappende Abrechnungsnachweise. Schwebende kontextbezogene Hilfe, vollständige Werte und kompakte skalierte numerische Achsen.

Neue Fehlerkatalogrevision `.2` mit erhaltenen EWD-Codes/Labels, bestätigten Präfix-/Satz-/Wortfolge-/Kategorievarianten und Meldungsgrenzen. Teilbekannt ist nicht vollständig erkannt; unbekannt/nicht freigegeben/leer getrennt. Exakte Mehrfachfehler-Union/Distinct bleibt. Originale privat. Alte Cube-2/3/4-, Finance- und Katalogrevision-1-Releases bleiben unverändert lesbar; neue Regeln nur nach Neuberechnung aus normalisierter Historie, ohne Original-CSV-Reimport. Kein Umschreiben alter Partitionen/Releases oder eingefrorener Prognosen.

**Referenzgrenze:** Ein versionierter freigegebener RC3.6.2-Katalog/Parser liegt im verfügbaren Projekt-/Git-/Dateibestand nicht vor. Kein vollständiger historischer Regelabgleich oder vollständige aktuelle Echtdatenabdeckung behauptet. Lokale Abdeckungsprüfung pro Meldung, Objektbeobachtung und eindeutigem Objekt einschließlich Vergleich zum tatsächlich verfügbaren 0.4.9-Katalog geliefert. Diese externe Referenzlücke ist in Matrix/Projektstatus ausgewiesen; keine Sonstige-Sammelzuordnung oder erfundene FirstSale-Nummer als Ersatz.

[Matrix sämtlicher 23 Auftragsabschnitte / A–G](P410_ANFORDERUNGSMATRIX.md) · [Entwicklungsentscheidungen](P410_ENTWICKLUNG.md) · [Vergleichsdefinitionen](P410_VERGLEICHSDEFINITIONEN.md).

## Tatsächlich ausgeführte automatisierte Prüfung

**114 unterschiedliche aktuelle Prüfungen bestanden:** 88 Kern-, 6 Lab-Kern-, 4 P1/P2-Browser-, 10 aktuelle KA-Browser-, 3 BASE/Update/Schrift-, 2 Profil/Finanz/Großhistorienprüfungen und 1 kontrollierter Versions-/I/O-Vergleich mit vier Läufen. Schleifenfälle und Wiederholungen nicht zusätzlich gezählt. Zusätzlich 14 historische UI-Szenarien gegen unverändertes 0.4.8 und 6 gegen unverändertes 0.4.9, separat von heutiger UI. Endgültige aktuelle Browserfälle laufen gegen die entpackte 0.4.10-Lieferung; spätere Dokumentationspaketierung ändert deren Programme nicht.

Unabhängige Sollwerte: abgeschlossene KW/Monat, Sonntag/Monatsende/ISO-Jahreswechsel, BASE mit älteren Rechnungsdaten, DELTA-Korrektur, Prozent bei Vorwert 0, Lücken/Teilperiode, Distinct und Finanzwerte. Latenz 0/30/31/60/61/90/91 plus fehlend/negativ. Snapshotkategorien nur im Vorbestand, Statuswechsel derselben ID und neutraler Prognosesaldo, Mehrfachfehler/negative Kontrollen/Präfix-/Kategoriealiase, meldungsbezogene Teilabdeckung und eindeutige Objekte über Historie. Große/negative Geldachsen mit unveränderten exakten Centwerten. Vorhandene Kalender-/Finanz-/4999-/Gewichts-/Lifecycle-/Freeze-/Sicherungs-/Rollback-Referenzen bleiben abgesichert.

Wiederanlauf: sechs unabhängige Fault-Boundaries im Kerntest (Partition Create/Read, Register Create/Read, Release-Payload/Marker). Native Browser-APIs gezielt angehalten bei Read/Write/Close und Archiv-Close; bewusster Abbruch, sichere Bestätigung, Originalerhalt, letzte gültige Freigabe und deduplizierter Wiederanlauf tatsächlich geprüft. Zusätzlich Worker-Abbruch bei 65.000 synthetischen Aufträgen. Erfolgreicher, abgebrochener und unveränderter Lauf im Performance Center, Neustart und Vergleich zweier Läufe geprüft. Alte Dateien/Releases/Freeze bei echtem Programmupdate aus unverändertem 0.4.9-ZIP bytegleich; ohne erneuten Original-CSV-Import neu veröffentlicht. Ältere Update-/Restore-/Rückfallpfade in vorhandenen Regressionen.

Chromium 156.0.8078.79 Linux mit aktiver Sandbox, Loopback-Testhost und kontrollierten OPFS-Ordnern als nativer Dialogersatz, externe Requests blockiert. Kein Produktserver, keine Browserumgehung und kein angeblich bestandener Cloud-file://-Firmentest. Genaue Befehle/Einzelergebnisse in [P410_TESTPROTOKOLL.txt](P410_TESTPROTOKOLL.txt).

## Tatsächliche Oberfläche

54 echte synthetische PNGs: sechs Ansichten bei 1366×768 / 1920×1080 / 2560×1080 / 3440×1440 und 100/125 % CSS-Zoom, zusätzlich schmale 740-px-Breite, dynamischer Resize, Kachelgeometrie und erhaltene 140-px-/200-%-Schriftprüfung. Diagramme vor Aufnahmen tatsächlich gezeichnet. Zusätzliche Diagramme mit langen Gesellschaftsnamen, unterschiedlichem Ø/Median/P90 und Milliardenbeträgen samt exakten Centwerten. Portalhilfe bei 125 % CSS-Zoom in drei Viewportbreiten innerhalb des Fensters; echte Hoververzögerung, Verlassen, Klick/Enter/Escape und unveränderte Kachelgröße geprüft. Ein zunächst entdeckter Zoom-/Scroll-Randfall ist behoben. Native Windows-Browserzoomprüfung ist hiervon getrennt offen.

## Gemessene Laufzeiten und Kapazität

Einzelne tatsächliche synthetische Cloudläufe, keine statistische Firmenrechner- oder SMB-Zusage. Node v24.22.3, Linux. Der Node-Kapazitätstest nutzt den FileWriter-Testadapter im Speicher und misst Berechnung/Engine-Datenmengen, keine physische Netzübertragung. Der Browservergleich nutzt echte OPFS-Operationen mit expliziter zusätzlicher Wartezeit.

| Mehrjähriger BASE-Kapazitätstest | Ergebnis |
|---|---:|
| Original / Rechnungen | 98.553.793 Byte (rund 94 MiB) / 25.000 |
| Parsen / Partition speichern | 2026,9 / 1698,7 ms |
| KPI berechnen / Freigabe | 2454,8 / 1014,7 ms |
| Sicherung / Restore | 1638,8 / 1604,4 ms |
| Partition / private Historie | 984.540 / 986.024 Byte |
| Öffentliche Freigabe / Sicherung | 10.175.645 / 11.162.670 Byte |
| Node Prozess-MaxRSS | 1.302.618.112 Byte |
| BASE-Abfragen p95 | 11,7 ms |
| Wiederhergestellte Rechnungen | 25.000, Wiederholung idempotent, keine Original-CSV nötig |

Der Breitentest enthält absichtlich gepolsterten synthetischen Text; dessen gute Kompression ist keine Echtdatenprognose. Rund 1.30 GB Prozessspeicher bleibt für kleine Firmenrechner relevant. Unverändert 96 MiB KA_001 (über 64 nur BASE-Inhalt), andere 64 MiB, 1.000.000 logische Zeilen, 192 MiB normalisierte Partition, 64 MiB öffentliches Paket; keine stillen Kürzungen oder unbegrenzte Zusage.

| Große Historie | Ergebnis |
|---|---:|
| Tatsächliche Wochen / Zeilen | 156 / 156.000 |
| Aufbau / reine Abfrage p95 | 7765,2 / 3,4 ms |
| Großes geprüftes Browserpaket | 30.706.389 Byte |
| Kaltöffnung | 1513,5 ms |
| Warmer Boardwechsel p95 | 248,8 ms |
| Filter p95 | 170,4 ms |

| Kontrollierter Versionsvergleich · 2.090.810 CSV-Byte / 13.000 Zeilen | Zusatzpause pro instrumentierter Elternoperation ms | Wandzeit ms | Eltern-Probe: Operationen | Max. gemessene UI-Timerverzögerung ms |
|---|---:|---:|---:|---:|
| 0.4.9 | 0 | 2092,7 | 158 | 31,9 |
| 0.4.10 | 0 | 2570,4 | 172 | 22,3 |
| 0.4.9 | 5 | 3126,9 | 158 | 34,9 |
| 0.4.10 | 5 | 3524,8 | 172 | 31,7 |

Gleiche CSV-Bytes/SHA-256, separate leere Ausgangsstämme, gleicher Browser und gleiche Archivoption. Eltern-Probe zählt die instrumentierten Methoden im Hauptfenster, nicht sämtliche Iterator-/Workeraufrufe; Produktionstrace erfasst zusätzlich diese Phasen/Zugriffe. Letzter verzögerter 0.4.10-Lauf: 578 gemessene Operationen, 9.891.578 bestätigte gelesene und 2.786.497 geschriebene Anwendungsbytes. Summen von Dateien/überlappender Wartezeit nicht als Wandzeit oder tatsächlichen Netzwerktransfer interpretieren.

**Keine pauschale Beschleunigung der Gesamtlaufzeit belegt.** Neue Messbelege und genaueres Rendering kosten zusätzliche Arbeit. Die Verlagerung der Partitionsvalidierung reduziert Hauptfensterarbeit; der kontrollierte Vergleich misst das gesamte Versionspaket mit geänderten Regeln/Instrumentierung, keinen isolierten kausalen Einzeloptimierungsbeweis. Erster realer Firmen-Netzlaufwerkbefund bleibt ohne lokale Phasenmessung ungeklärt. Künstliche 5-ms-Pausen sind kein realer Netzlaufwerktest.

Instrumentierungsmikrotest an 20.000 Promise-Aufrufen ohne Datei-/Netz-I/O: deaktiviert 4,9 ms, aktiviert 10,7 ms; tatsächliche 20000 gezählte Operationen. Separater eng begrenzter Mikrotest, keine Übertragung auf SMB. Start-/Abschlussbeleg mit Rückleseprüfung erzeugt zusätzlich zwei private Dateien pro Lauf. Vollständige Messdateien liegen neben diesem Bericht.

## Lieferung, lokale Gates und STOP

Voll-/Update-ZIP mit acht Betriebsordnern, START_HIER.html, separatem Admin/Reader, Quellcode, Katalogen/Definitionen, Berichten, Screenshots und SHA-256. Neue Offline-Anleitung hat zehn Schritte für die geschützte lokale Echtdatenabnahme, keine erneute fiktive Pflichtabnahme. Historische synthetische Beispiele sind für Entwickler erhalten. Update enthält ausschließlich Programm-/Dokumentationsdateien; Daten, Ergebnisse, Archiv und Sicherungen nicht ersetzen. Neue Messbelege werden mit der Daten-/Ergebnissicherung erhalten. Alte 0.4.9-Programme kennen Katalogrevision `.2` nicht; Rückfall mit passendem vollständigen Sicherungsstand.

ZIP-CRC, eindeutige sichere Mitgliedsnamen, sämtliche internen/externalen SHA-256, enthaltene Quellen und bytegleiche getestete Programme geprüft. Zwei Paketierungen bytegleich. Screenshots einmal als Dokumentation, nicht als doppelte Quellcode-Artefakte; vollständiger Code bleibt enthalten. Alte ZIPs/Berichte unverändert.

**Extern offen:** RC3.6.2-Referenzregeln und lokaler fachlicher Fehler-/Echtdatenabgleich; Windows Edge/Chrome mit echtem file://-Start, native Dialog-/Zoom-/Richtlinienprüfung, SMB/ACL und mehrere Leser. Diese Prüfungen wurden hier nicht ausgeführt. Anleitung für gleiche lokale/Netz-Ausgangslage sowie sicheren Wiederanlauf liegt bei. Keine spezifische SMB-Ursache, Vollständigkeit des historischen Fehlerkatalogs oder Produktivfreigabe behauptet. Designer #28, neue tatsächliche Turnusklassifikation, Schlussrechnungs-Ersetzungsregel und neues Mehrmonatsmodell zurückgestellt. P4 bis Fach-/Betriebsabnahme offen. **STOP nach Lieferung zur gemeinsamen lokalen Echtdatenabnahme; P5 bleibt ausdrücklich gesperrt.**
