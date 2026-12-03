# P1-Testbericht

Stand 03.12.2026 (Europe/Berlin). Testdaten wurden deterministisch im Lab erzeugt. Laufumgebung Linux (Debian 13), Node.js 24.22.3, Chromium 156.0.8078.79, sql.js 1.14.1.

| Prüfung | Ergebnis | Beobachtung |
|---|---|---|
| Build und sechs Node-Kerntests | Pass | Referenzwerte der Fixture, Benchmarkvergleich, zehn parallele Leser im RAM-Modell, Abbruch, beschädigte Nutzlast und Marker, Versionskonflikt, ungültiges manuelles Paket. |
| Chromium mit Sandbox und `file://` | Blockiert, Funktionstest nicht ausgeführt | Browser startete mit aktiver Sandbox nach Freigabe auf Host-Ebene. Navigation endete mit `ERR_BLOCKED_BY_ADMINISTRATOR`. Cloud-Richtlinie blieb aktiv. |
| Chromium mit Sandbox am lokalen Testursprung | Pass (1 Integrationstest) | Worker führt SQLite/WASM-Abfrage mit Ergebnis 42 aus. Beide Kandidaten liefern bei 312.000 Zeilen die erwarteten Ergebnisse. Export/Import funktionieren, verändertes Paket wird abgelehnt. Derselbe Cache-Testwert wurde nach Browserneustart gefunden und danach gelöscht. Keine externen HTTP(S)-Anfragen beobachtet. |
| Dateiadapter im Chromium-Integrationstest | Pass im browserinternen Testordner (OPFS) | Schreib-/Lesetest über separate Tabs, Versionen 1→1→2, Rückfallversion, verweigerte Schreibaktion im Leser, fünf Ordnerbenchmark-Durchläufe bei 1.200 Zeilen und Entfernung von 19 eigenen Dateien. |
| Offline-ZIP und Prüfsummen | Pass | ZIP-Integrität, innere und äußere SHA-256-Prüfsummen und bytegleicher Wiederholungsbuild geprüft. Enthaltene HTML entspricht dem getesteten Build. |
| Nativer Ordnerdialog, Edge/Chrome unter Windows, SMB, ACLs und echter Publikationsabbruch | Nicht ausgeführt | Firmenrechner, Netzlaufwerk und freigegebene Test-ACLs stehen für diese Cloud-Prüfung nicht zur Verfügung. |

## Speichervergleich im Chromium-RAM-Referenzlauf

312.000 Zeilen, fünf Stichproben, abwechselnde Reihenfolge, frisch geöffnetes Browserprofil, SQLite-Runtime einmal je Batch gestartet (125,60 ms). JSON schreibt 31.106.247 Byte und liest je ca. 2,59 MB. SQLite schreibt und liest je 33.533.952 Byte. Aufbereitung enthält Formatierung bzw. SQLite-Import, Indexerstellung und Export. Warmmessung ist die unmittelbar wiederholte Abfrage auf derselben geöffneten Repräsentation. Zeiten in Millisekunden. [Rohmessungen](P1_BENCHMARK_CLOUD.json)

| Phase | JSON Median / p95 | SQLite Median / p95 |
|---|---:|---:|
| Aufbereitung | 309,60 / 758,98 | 854,80 / 901,00 |
| Schreiben | 17,00 / 50,14 | 20,00 / 30,90 |
| Lesen | 1,50 / 7,88 | 21,30 / 33,74 |
| Öffnen | 6,00 / 14,36 | 21,40 / 24,18 |
| Erste Abfrage | 0,50 / 0,68 | 22,80 / 23,40 |
| Warme Abfrage | 0,40 / 0,50 | 19,30 / 25,54 |

Das Ergebnis gilt für den Cloud-Referenzlauf mit selektiver Partitionsabfrage. Das Architektur-Gate bleibt offen bis zur dokumentierten Windows-/Netzlaufwerk-Matrix. Für die spätere Auswahl zählen auch betriebliche Berechtigungen, Cache/Wiederanlauf, reale Veröffentlichungsfehler und die manuelle Rückfalloption.
