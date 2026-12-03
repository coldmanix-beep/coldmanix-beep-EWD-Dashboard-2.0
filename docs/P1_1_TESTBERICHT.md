# Technischer Testbericht zu P1.1

Paketversion 1.1.0 · Testdatum 03.12.2026 · Linux (Debian 13), Node.js 24.22.3, Chromium 156.0.8078.79, sql.js 1.14.1. Ausschließlich erzeugte Testdaten.

## Automatisierte Laufprüfungen

| Prüfung | Ergebnis | Umfang |
|---|---|---|
| Entwicklungsbuild | Pass | HTML und separate Offline-Anleitung generiert. Paketversion wird aus package.json eingebunden. |
| Node-Kerntests | 6 Pass | Referenzwerte, JSON- und SQLite-Abfragen, Reihenfolge und Übereinstimmung der Vergleichsmessungen, zehn simulierte Leser, Rückfall, beschädigte und mehrdeutige Releases, manipuliertes Paket. |
| Chromium am lokalen Testursprung, mit Browser-Sandbox | 1 Integrationstest bestanden | Geführte Reihenfolge, Wiederholung nach abgebrochener Ordnerwahl, Worker/WASM mit Ergebnis 42, Schreib-/Lesetest in zwei Tabs, Folge 1→1→2, Fortschritt, 312.000 Zeilen im RAM und Ordnerlauf mit 1.200 Zeilen, Schutz geänderter Testdateien, Entfernung von 19 eigenen Dateien, Cache und Prüfstand über Prozessneustart, intaktes und manipuliertes Paket, lesbarer TXT-Export und technischer JSON-Export. |
| Chromium mit echter `file://`-Navigation | Blockiert, Anwendung nicht ausgeführt | Verwaltetes Chromium blockierte den Seitenaufruf mit `ERR_BLOCKED_BY_ADMINISTRATOR`. Richtlinie und Browser-Sandbox blieben aktiv. |
| ZIP und Prüfsummen | Pass | ZIP-Integrität, sämtliche eingebetteten Prüfsummen, äußere SHA-256 und bytegleicher Paket-Wiederholungsbuild. Enthaltene HTML entspricht dem getesteten Build. |

Der Browsertest verwendet für die Ordnerabläufe Chromiums browserinternes Dateisystem (OPFS) als Ersatz für den nativen Ordnerdialog. Die tatsächliche Nutzung auf Windows, SMB, Unternehmensrichtlinien und produktive ACLs werden damit nicht abgenommen. Die Testumgebung blockierte externe HTTP(S)-Anfragen. Der bestehende [P1-Referenzlauf](P1_BENCHMARK_CLOUD.json) bleibt als Vergleich nachvollziehbar. Aus P1.1 wird keine Speicherempfehlung abgeleitet.

## Betriebliche Anwender-Rückmeldung zum bisherigen P1-Paket

| Browser und Testort | Gemeldet |
|---|---|
| Microsoft Edge lokal | 9/9 vereinfachte Schritte bestanden |
| Microsoft Edge Netzlaufwerk | 0/9 geprüft |
| Google Chrome lokal | 0/9 geprüft |
| Google Chrome Netzlaufwerk | 0/9 geprüft |

Das sind 9 von 36 vereinfachten Prüfschritten laut Produktverantwortlichem. Rohprotokolle, konkrete Laufzeiten und unabhängige Reproduktion stehen aus. Die Rückmeldung gilt für das bisherige P1-Paket und wird nicht auf Version 1.1.0 übertragen. Echte SMB-Unterbrechungen, produktive ACLs und zehn reale Leser sind weiterhin nicht geprüft. [Rückmeldung in Issue #2](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/issues/2#issuecomment-7377821494)

Für Version 1.1.0 sind Firmenläufe ausstehend. Als Nächstes Microsoft Edge auf dem freigegebenen Netzlaufwerk prüfen, danach Chrome lokal und auf dem Netzlaufwerk. Das Architektur-Gate bleibt offen.
