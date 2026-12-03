# P1-Architektur und Entscheidungskriterien

| Entscheidung für das Lab | Begründung und Grenze |
|---|---|
| Eine lokale HTML-Datei mit eingebettetem JavaScript, sql.js 1.14.1 und SQLite-WASM | Doppelklick auf `file://`, ohne Installation, eigene EXE, Server oder Internet auf dem Firmenrechner. Nur der Entwicklungsbuild benötigt npm. CSP sperrt Netzwerkzugriffe. Der Worker verwendet eingebetteten Code über eine Blob-URL. |
| Partitionierte UTF-8-JSON-Dateien und vollständiges SQLite-Abbild aus WASM | Beide erhalten die gleichen deterministischen Zeilen und liefern Zeilenzahl, Betragssumme und ID-Summe für dieselbe Partition. JSON öffnet eine passende Partition. SQLite lädt das vollständige exportierte Abbild und nutzt einen Index. Gemessen wird kein SQLite-Netzdateisystem und kein direkter SQLite-Mehrschreiberbetrieb. |
| Zwei Messmedien | RAM dient als reproduzierbare Referenz mit Kopien. Das Dateimedium nutzt ausschließlich den ausdrücklich ausgewählten Testordner und misst inklusive der Lab-Schutzprüfungen, etwa Hashprüfung beim erneuten Schreiben. Ergebnisse nach Medium getrennt auswerten. |
| Versionen als Nutzlast + zuletzt gespeicherter Integritätsmarker | Eindeutige Versions-ID und Integritätsprüfung beider Ebenen. Ohne gültigen Marker bleibt die Nutzlast unveröffentlicht. Alte Version bleibt erhalten. Bei gleicher höchster Generation meldet das Lab einen Konflikt. Das Lab hat keinen gemeinsam überschreibbaren Live-Zeiger und keine Schreibsperre. Es setzt einen aktiven Schreiber pro Ordner voraus. |
| IndexedDB als Cache-Probe | Ein eigener Datenbankname und genau ein synthetischer Testwert. Wiederauffinden nach Neustart sagt nur etwas über dieses Browserprofil und diesen Pfad aus. Verschieben, Löschen, Quoten und dauerhafte Freigabe bleiben getrennt zu prüfen. |
| Manueller Download und direkter Dateiimport | Synthetisches JSON-Paket mit SHA-256 und Schema-Prüfung. Bei gesperrtem Ordnerzugriff wird der manuelle Ablauf erprobt. Eine Prüfsumme ist keine Signatur. |
| Dateilöschung nur im erstellenden Tab | Der Tab kennt die selbst geschriebenen Dateinamen und SHA-256-Werte. Die Wiederöffnung nach Neustart ist lesend. Bei geänderten Dateien wird abgebrochen, fremde Einträge werden ausgelassen und der Ordner wird nur ohne Rekursion gelöscht. Ein Browserabbruch kann ein leeres oder unvollständiges eigenes Artefakt hinterlassen. Die Prüfanleitung beschreibt dessen manuelle Sichtung. |

## Benchmark-Protokoll

1. Größen 1.200, 24.000 und 312.000 Zeilen wählen. Das größte Profil erzeugt etwa 30 MB JSON-Nutzdaten.
2. Fünf Durchläufe pro Batch. Die Kandidaten wechseln die Reihenfolge. Die Abfragepartition wechselt deterministisch.
3. Je Kandidat getrennt messen: Aufbereitung, Schreiben, Lesen, Öffnen/Parsen, erste und zweite Abfrage. SQLite-Initialisierung wird separat protokolliert. Rohdaten enthalten auch die Bytezahlen, Erwartungswerte und Ergebnisse.
4. „Erste Abfrage“ bedeutet neu geparste Partition bzw. neu geöffnetes Datenbankabbild. Ein Betriebssystem-/SMB-Kaltcache wird nicht erzwungen. Cache und Erst-/Wiederholungslauf zusätzlich nach Prüfanleitung dokumentieren.
5. Median und p95 per linearer Interpolation anzeigen. Fünf Wiederholungen sind ein Lab-Signal, kein stabiler Produktions-p95. Für die Abnahme mehrere getrennte Batches je Zielumgebung aufzeichnen.

Die Performanceziele aus ACCEPTANCE.md bleiben Ziele für den späteren Pilot. Weder Board-Rendering noch produktive Importlogik gehören zum Lab. Vor der Speicherentscheidung müssen die Windows-/Edge-/Chrome-Matrix, das echte Netzlaufwerk, Wiederanlauf, Rollen/ACLs und der manuelle Rückfall bewertet werden. P2–P5 beginnen nach dokumentiertem Gate.

## P1.1 · Geführte Prüfung und Wiederaufnahme

Die Oberfläche leitet den Status aus den erforderlichen Aktionen ab. Ein neu erstellter Testordner setzt die Bewertung der ordnerbezogenen Schritte auf den neuen Lauf. Bei der Geschwindigkeitsprüfung wird dieselbe Zeilenzahl in beiden Messmedien erwartet. Die Aussagen über das zweite Fenster und den Neustart werden im Protokoll als Anwenderbestätigungen geführt; der technische Nachweis zum Neustart ist die wieder gelesene Test-ID.

Das Merken des Testwerts speichert Test-ID, Paketversion, ausgewählten Testort und bisherige Prüfereignisse gemeinsam mit dem synthetischen Testwert in IndexedDB. Die ausdrückliche Wiederaufnahme in einer frischen Seite prüft Paketversion und Test-ID. Pfade, Dateihandles und Schreibberechtigungen werden dabei nicht übernommen. „Testwert entfernen“ löscht den Testwert und den gemerkten Prüfstand. Pro Browserprofil und Datei ist für die Neustartprüfung ein aktiver Prüfstand vorgesehen.
