# EWD Dashboard 0.6.0-beta.3 · Paketprüfung vom 18.12.2026

Geprüfter Programmstand [bb833773e89c65eddb728cf2b910b38ae6a68717](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/commit/bb833773e89c65eddb728cf2b910b38ae6a68717). Der anschließende Ablagecommit enthält ausschließlich Lieferdateien und Dokumentation. Keine Änderung des geprüften Programms.

- [Technischer Prüfbericht mit Messwerten](P5A_BETA3_PRUEFBERICHT.txt)
- [Jahresprüfung](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50326318646) mit verify und admin bestanden
- [Offline-, REF-, KA- und Updateprüfung](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50326321946) bestanden
- [Abnahmematrix](P5A_LW_ABNAHME.md), [Kennzahlen](P5A_KPI_PRUEFUNG.md), [Platzierungen](P5A_PLAETZE.md) und [Grenzen](P5A_BETA3.md)

## Paketintegrität

Beide ZIPs mit npm run package:ka aus dem sauberen Programmstand und dem konsolidierten Prüfbericht erstellt. scripts/verify-beta3.py verglich die Dateiliste mit der Positivliste, alle Einzelprüfsummen und die Programme mit einem zweiten Build. Alle 28 gemeinsamen Nutzdateien sind bytegleich. Das Vollpaket enthält zusätzlich acht Ordner und zwei Rollenmarker. Jedes ZIP hat eine eigene SHA256SUMS.txt. Keine Testfixtures, Importbestände, Freigaben, Archive oder Sicherungen enthalten. unzip -t und sha256sum -c bestanden. Alle Verweise auf der Startseite des frisch entpackten Vollpakets wurden auf vorhandene Ziele geprüft.

| Datei | Byte | SHA-256 |
|---|---:|---|
| EWD-Dashboard-0.6.0-beta.3.zip | 1.193.966 | cda0f576fc825b31eb0ab1af2bf7273d0c525b9aa096b134de7f080d50f67ddf |
| EWD-Dashboard-0.6.0-beta.3-Update.zip | 1.192.725 | c565a9c2d0c54da1cc79b719b7d151e3997e56a766b7b21283a27ab9fd502c20 |

## Leeres Ziel, Update und Rückfall

Aus dem neu entpackten Vollpaket lief der Test „publish approved aggregates“ mit sieben Ansichten und 57 Plätzen in 20,6 Sekunden erfolgreich. Die getrennte Updateprüfung verwendete die entpackten aktualisierten Programme. Die Installation auf der Kopie beließ alle geschützten Dateien unverändert. Die vier zusätzlichen Prüfmarken in Eingang, Updateordner, Dokumentation und Ergebnissen erklären die Differenz gegenüber dem Browserlauf.

| Ausgangsstand | Browserbestand bytegleich | Davon Roharchiv | Verwaltete Dateien wiederhergestellt | Auf Dateisystem mit vier Prüfmarken erhalten |
|---|---:|---:|---:|---:|
| 0.4.12 aus 3c0f211 | 142 | 10 | 67 | 146 |
| Alpha.3 aus 32c30f0 | 217 | 15 | 107 | 221 |

Für beide Versionen wurden auch eine gesicherte ursprüngliche Ordnerkopie geöffnet und sämtliche Vorher-Dateien erneut verglichen. Die Browserläufe mit den aktualisierten Programmen dauerten 11,9 und 17,4 Sekunden. Ausschließlich synthetische Daten unter Linux mit Chromium, aktivierter Sandbox und simuliertem Ordnerdialog.

Zusatzprüfung mit archiviertem 0.4.10-Vollpaket plus archiviertem 0.4.12-Update. Beide historischen ZIP-Prüfsummen wurden geprüft. Die damalige Admin-Datei unterscheidet sich im SHA-256 vom Neubau des historischen Quellstands. Deshalb erfolgte ein gesonderter Durchlauf mit der archivierten Datei. Im Browser blieben 142 Dateien erhalten, 67 wurden wiederhergestellt. Auf der vollständigen synthetischen Testkopie blieben alle 920 Dateien außerhalb der 29 Updatepfade bytegleich. Die unabhängige Rückfallkopie blieb vollständig unverändert.

## Grenzen und Stopp

Der native Offline-Dateistart ist geprüft. Die OPFS-Simulation ist bei file:// gesperrt, die automatisierten Importe verwenden deshalb einen lokalen Testserver. Keine Browser-Sicherheitseinstellungen ändern. Windows, S:, echte Ordnerdialoge, Berechtigungen und fachliche Abnahme stehen aus. Die lokalen GEO-Quellen und die verbindliche Schutzregel lagen nicht vor. Karten nur nach Prüfung dieser Voraussetzungen freigeben. Ohne geprüfte Polygone keine Flächen. Keine Produktivfreigabe. Stopp bei Beta.3.
