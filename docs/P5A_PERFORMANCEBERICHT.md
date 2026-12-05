# Performancebericht · P5A 0.5.0

Tatsächliche synthetische Entwicklerläufe, keine Firmenrechner-/SMB-Abnahme. Node v24.22.3 und Chromium 156.0.8078.79 Linux mit aktivierter Sandbox. Reine Kapazitätsprüfungen verwenden einen In-memory FileWriter, Browserprüfungen OPFS bzw. geprüfte Ergebnispakete auf Loopback. Bestätigte Anwendungsbytes sind kein tatsächlicher Netztransfer. Gepolsterter synthetischer Text ist keine Echtdaten-Kompressionsprognose.

## LW-BASE: dieselbe Engine mit Rückleseprüfung, Sicherung und Restore

| Originalbytes / Zeilen | Parse ms | Persistenz ms | Berechnung ms | Gesamt ms | Backup / Restore ms | Node-MaxRSS Byte |
|---|---:|---:|---:|---:|---:|---:|
| 29998022 / 20000 | 516,2 | 446,6 | 1.121,8 | 2.084,5 | 312,4 / 306,7 | 676327424 |
| 61458022 / 20000 | 1.154,9 | 904,3 | 1.148,9 | 3.208,2 | 365,4 / 487,7 | 1181995008 |

Messpunkte in P5A_PERFORMANCE.json inklusive tatsächlicher Original-SHA, privater/öffentlicher Bytes und Abfragezeiten. Rund 30 MB liegen im synthetischen Test unter dem 30-s-Ziel. Große Breitenreferenz rund 61 MB; höhere reale BASE-Umfänge nicht pauschal freigegeben. Node-Spitzenspeicher bis rund 1,18 GB bleibt für Firmenrechner relevant. Unverändert 64 MiB pro LW-Original, 1 Mio. logische Zeilen, 192 MiB normalisierte Partition, 64 MiB öffentlicher Umschlag. Bei Überschreitung sichere Ablehnung/Originalerhalt, keine Teilaktivierung oder erfundene Segmentfreigabe.

## Mehrjährige LW-Historie und Zustandspool

156 tatsächlich erzeugte Wochen / 156.000 Zeilen. Erster redundanter Versuch: 111.602.234 Byte öffentlicher JSON-Inhalt (P5A_HISTORY_BEFORE.json, interner Entwicklungsversuch, kein abgenommener Versionsstand). Nach Internierung gleicher vollständiger Zustände: 1606321 Byte. Aufbau 6.597,6 ms, reine kombinierte Abfrage p95 0,1 ms, MaxRSS 994091008 Byte. Wiederholte identische Abfragen enthalten den begrenzten flüchtigen Cache; kein ausschließlich ungecachter Perzentilnachweis. Keine Erhöhung der Freigabegrenze. Original-IDs bleiben privat; nur gezählte Zustandspositionen und Kohorten werden veröffentlicht.

## Tatsächliche Browseroberfläche

| Referenz | Paketbytes | Kalt ms | Warmer Wechsel p95 ms (6 Werte) | Filter p95 ms (24 Werte) |
|---|---:|---:|---:|---:|
| KA, drei Jahre | 30706389 | 1.990,7 | 333,2 | 162,2 |
| LW, drei Jahre | 1749123 | 313,5 | 116,9 | 89,3 |

Die dokumentierten Läufe erfüllen die vorläufigen Ziele kalt <=5 s, warm <=1 s und Filter p95 <=300 ms. Kein universelles Laufzeitversprechen. Der abschließende LW-Browserlauf wurde ohne parallel laufende Prüfungen wiederholt; diese Werte stehen in der Tabelle. Der erste LW-Filterlauf lag bei etwa 481 ms p95. Behoben durch einpassige Snapshotzeitreihe statt vollständiger Mehrfachberechnung je Beobachtungstag, begrenzte flüchtige Abfrage-/Trendcaches und bewusst geöffneten historischen Quellnachweis. Ein solcher Cache ist weder zusätzliche Rohdatenspeicherung noch Schutz vor unzureichenden ACLs. Tabellen, Filterwerte und historische exakte Abgleichswerte bleiben vorhanden.

## Kontrollierter Versions-/I/O-Vergleich gegen abgenommenes 0.4.10

Je zwei identische synthetische CSVs / 13.000 Zeilen, separate leere OPFS-Stämme, gleiche Originalbytes und Hashes. Parent-I/O-Probe mit und ohne ausdrücklich künstliche 5-ms-Pause. Keine reale Netzlaufwerksmessung; Probe zählt nicht sämtliche Worker-/Iteratoroperationen. Beide Programme veröffentlichen jeweils genau eine gültige Version.

| Version | Künstliche Parent-Pause ms | Gesamtwandzeit ms |
|---|---:|---:|
| 0.4.10 | 0 | 3454,8 |
| 0.5.0 | 0 | 3600,3 |
| 0.4.10 | 5 | 4827,9 |
| 0.5.0 | 5 | 4721,0 |

Die neue Version ist in diesem begrenzten KA-Importvergleich nicht generell schneller. Keine isolierte Kausalbehauptung aus wenigen Läufen. I/O-Wartezeit, Worker-Verarbeitung, überlappende Summenzeiten und unbekannte echte Netztransferzeit bleiben getrennt. Normalisierung/Hash/Kontrolllesen/Archiv/Marker wurden nicht entfernt. Exakte Phasen und Bytes in P5A_IMPORT_PERFORMANCE.synthetic.json.

Windows file://, echte Ordnerdialoge, nativer Zoom, realer SMB-/Scanner-/ACL-/Mehrleserbetrieb und größere reale historische BASE bleiben externe Nachweise. Keine produktiven Daten in Cloud/GitHub, keine Produktivfreigabe. P6/P5B/Designer STOP.
