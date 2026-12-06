# Messprotokoll · Version 0.5.2

Die Eingangsprüfung und der Browserlauf verwenden ausschließlich deterministisch erzeugte synthetische Vorgänge. Der Browser öffnet die tatsächlich entpackten Programmdateien. Linux-Chromium läuft mit Browser-Sandbox, OPFS und einem Loopback-Testhost. Für die native Ordnerauswahl, Windows und SMB gelten getrennte Prüfungen.

| Szenario | Eingangsgröße | Gemessener Ablauf |
| --- | ---: | --- |
| 1.000.001 LW_003-Vorgänge · nativer Datei-/Ledgerlauf | 482.858.489 Byte | 91,378 s bis nach Wiederöffnung, 254 gespeicherte Abschnitte, 376.291.328 Byte Node-Spitzen-RSS. |
| 3.000.000 LW_003-Vorgänge · nativer Datei-/Ledgerlauf | 1.448.584.050 Byte | 306,820 s bis nach Wiederöffnung, 762 gespeicherte Abschnitte, 390.844.416 Byte Node-Spitzen-RSS. |
| 66.000 LW_003-Vorgänge · früher Paketbrowserlauf | eigene Seed-385052-Teilfixture | 256 Ergebnisblöcke, 532.701 Byte maximal je Block, 25.029 Byte Manifest. Sichtbare Werte 66.000 gesamt und 21.901 für Gas. |
| Vier große LW-Quellen mit je 66.000 Hauptobjekten · Paketbrowserlauf | 120.414.087 Byte LW-Originale | 152,142 s bis zur ersten Freigabe. 225,251 s vom Start bis nach Fehlerwiederholung und Wiederherstellung. LW_005, LW_006 und LW_007 enthalten je 8.250 Folgebeobachtungen. |
| 1.000.001 LW_003-Vorgänge · Paketbrowserlauf `0614acd` | 482.858.489 Byte | 845,702 s bis zum Marker, weitere 84,739 s bis zur ersten sichtbaren Kennzahl. Insgesamt 1.013,573 s bis zum bestätigten Gasfilter 333.628 und Abschluss. 256 Blöcke mit maximal 236.864 Byte, Manifest 29.639 Byte, zusammen 58.360.112 gespeicherte beziehungsweise 1.798.871.336 entpackte Ergebnisbytes. Spitzen-RSS 417.751.040 Byte für den größten Renderer und 999.657.472 Byte als Summe der erfassten Chromium-Prozesse. |

Die vollständigen nativen Messwerte und Erwartungswerte stehen in [Grenzfall](P5A_052_GRENZFALL_LEDGER.json) und [Großlauf](P5A_052_GROSSIMPORT_LEDGER.json). Im Browser werden verknüpfte Chromium-Prozesse in einem Intervall von 15 Sekunden über `ps` abgetastet. Der größte Renderer-RSS umfasst Browser und Worker derselben Rendererinstanz. Die Summe aller ausgewählten RSS-Werte kann geteilten Speicher mehrfach erfassen und liegt dann über dem exklusiv belegten Speicher. Kurzzeitige Spitzen zwischen zwei Stichproben sind unbekannt. Die Laufzeit umfasst private Dateioperationen, Verarbeitung und Rücklesen im jeweiligen Harness.

## Reproduktion aus `application-core`

1. `npm ci`, `npm run build:ka` und `npm run package:ka` auf dem angegebenen Commit ausführen und das Vollpaket separat entpacken. Den Pfad des entpackten Programmpakets über `EWD_P31_DIST` setzen.
2. `node scripts/fixtures-lw052-volume.cjs <Ziel>/LW_003_VERSORGERWECHSEL_BASE_2026-12-07.csv 3000000 385052` erzeugt das ursprüngliche Datenprofil. Für die mitgelieferte FirstSale-Variante `EWD_LW052_MATCH_REFERENCE=1` setzen. Diese hat 1.334.085.178 Byte und SHA-256 `8acafe0a58ff0c08d2c175c1e0fdca5db5fcdcf1b6159dc6c65e717db37dd961`. Der Generator gibt die exakte Gas-Population 1.000.062 aus.
3. `node scripts/fixtures-lw052-mixed.cjs <Ziel>` erzeugt die zusätzlichen LW-Fachquellen. Mit `EWD_LW052_MATCH_REFERENCE=1` enthalten sie zu den REF65-Testdaten passende Statusrollen und explizit geprüfte sowie offene EBD-Ergebnisse. `EWD_LW052_COMBINED=1`, `EWD_LW052_MIXED_DIR=<Ziel>` und `EWD_LW052_BACKUP=1` aktivieren die kombinierte Freigabe- und Wiederherstellungsprüfung. `EWD_LW052_VOLUME` zeigt auf das ungeteilte CSV-Original. Im synthetischen Harness `EWD_P31_MODE=loopback node --test test/lw052-volume-browser.test.cjs` ausführen.
4. Für den vollständig getrennten BASE-Gruppenlauf `node scripts/fixtures-lw052-volume.cjs --multipart <synthetische-Datei> <leeres-Teilverzeichnis>` verwenden und im Browserlauf `EWD_LW052_PARTS_DIR` auf das Teilverzeichnis setzen. Diese Funktion erzeugt ausschließlich Prüffälle aus zuvor erzeugten synthetischen Dateien. Der Test übergibt zuerst Dateien 3 und 1, startet den Browser neu und liefert dann Datei 2 nach. Die absichtlich überlappenden Vorgänge müssen in der Gesamtsumme genau einmal auftreten.

Die native Dauer endet nach dem Kontrolllesen der gespeicherten CSV-Partitionen. Der End-to-End-Nachweis umfasst zusätzlich Historisierung, Berechnung, Freigabe, Viewerabfrage, Filter, Sicherung und Wiederherstellung. Maßgeblich für dessen Stand ist die [Gate-Matrix](P5A_052_PRUEFSTAND.md).
