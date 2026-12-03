# P3.1 · Build, Importablauf und Kompatibilität

In `application-core` mit Node.js 24 arbeiten. Die ZIP-Erzeugung nutzt Python 3. Das ausgelieferte Paket benötigt nur den Browser.

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build:ka
npm run test:031
npm run test:031:browser
npm run package:ka
```

Der Browserlauf lädt standardmäßig `file://`. Der Modus `EWD_P31_MODE=loopback` verwendet eine lokale Testadresse und Chromiums OPFS als Testadapter für die Ordnerwahl. `EWD_P31_DIST` zeigt auf einen entpackten Build, `EWD_P30_DIST` auf das vorhandene ZIP 0.3.0 nach dem Entpacken. `EWD_P31_SCREENSHOTS` und `EWD_P31_MEASUREMENTS` sind optionale Pfade für die Browseraufnahmen und Messwerte. Für den Mischordner `node scripts/fixtures-031.cjs` im App-Ordner ausführen. Regressionen der ursprünglichen Pakete verwenden die P1-, P2- und P3-Runner. `npm run test:ka:browser` entpackt standardmäßig das gespeicherte 0.3.0-ZIP und prüft diesen Stand. Für die Cloud den Modus `EWD_P3_MODE=loopback` wählen. `npm run test:031:browser` prüft die aktuelle Anwendung. `EWD_P3_DIST` kann für den Alt-Runner auf ein anderes bereits entpacktes 0.3.0-Paket zeigen.

## Sammellauf

1. Der Admin bestätigt eine ausdrücklich als Importquelle bezeichnete Ordnerwahl. Ausschließlich direkt enthaltene CSVs werden mit dem gelesenen Namen, Typ, Ausführungsdatum und Dateiumfang in die Warteschlange aufgenommen. Die Vorschau startet keinen Import. Die Mehrfachdateiauswahl verwendet dieselbe Warteschlange.
2. Die Reihenfolge ist Ausführungsdatum, Typ, Name. Bis zu 2.000 Dateien und 64 MiB je Datei werden angeboten. Die App prüft bei mehreren gleichdatierten Kandidaten die Original-Hashes nacheinander. Nur ein Worker verarbeitet eine Datei zur Zeit. Identische registrierte Inhalte werden übersprungen. Unterschiedliche Kandidaten oder ein abweichender vorhandener Stand bleiben als Konflikt stehen. Die Bestätigung gilt nur für den gewählten Hash und weist seitdem geänderte Bytes ab.
3. Das bestehende Register übernimmt einen Datensatz erst nach Bestätigung von Partition und Importbeleg. Eingabefehler stoppen nur ihre Datei. Ein Speicher-/Registerfehler hält den Lauf an; vor dem nächsten Start ist eine Wiederöffnung erforderlich. Abbrechen beendet die Worker-Phase oder lässt eine laufende kritische Speicherung samt Prüfung zu Ende gehen. Bereits bestätigte Stände bleiben erhalten; ein neuer Scan erkennt sie als Dubletten. Der Import veröffentlicht nie automatisch.
4. Eine neue Belegfamilie im privaten Ordner ergänzt die bestehenden Formate. Der Sammellauf hat einen Startbeleg, unveränderliche Dateiergebnisse und einen Abschluss. Fehlender Abschluss bleibt als unterbrochen sichtbar. Ein unbekannter Wert wird nicht als Null angezeigt. Ein bestätigter Import kann erhalten sein, auch wenn der separate Messbeleg nicht bestätigt werden konnte. Durch erneutes Öffnen der Historie lässt sich der Status klären.

## Messgrenzen

Dateidauer: bei gleichdatierten Kandidaten zusätzlich die Zeit des Hash-Vorvergleichs, danach Lesen, Prüfen, Kompression, Speicherung und Rücklesen bis zum Ergebnis. Dateigröße ist die Originalgröße. Gelesene CSV-Zeilen zählen die tatsächlich verarbeiteten Datensätze inklusive erkannter Dubletten, ohne Kopfzeile und Leerzeilen. Bei einem Fehler kann die Zahl nur den bis zur Fehlermeldung erreichten Stand zeigen. Übernommene Zeilen zählen nur bestätigte eindeutige Zeilen.

Batchdauer: von Beginn des Sammellaufs nach Einlesen der Ordnerliste bis zum Abschluss der Dateiergebnisse und deren Messbelegen, inklusive der Vorprüfung. Die nachgelagerte Ausgabe des Abschlussbelegs und der zusätzlichen Phasenlogs ist nicht enthalten. Gelesene/geschriebene Bytes umfassen Originallesungen, Mehrfachlesungen zur Prüfung sowie verifizierte Partitionen/Registerbelege; gezählt werden Dateioperationen der App. Die Messbelege selbst sind von der I/O-Summe getrennt. Es gibt keine geschätzten Prozentwerte oder ETAs.

## Erhalt bestehender Daten

CSV-Verträge, Partitionen, Hashes, Register, Layout, Entwürfe, ISO-Datumswerte und Ergebnisfreigaben bleiben kompatibel. Messdateien werden zusätzlich gespeichert; für alte 0.3.0-Importe fehlen diese Messwerte. Der neue Viewer lädt ausschließlich aggregierte Freigaben. Quellnamen erscheinen nur während der aktuellen Auswahl, in den gespeicherten Messdaten nur Typ, Ausführungsdatum und laufende Position. Exporte enthalten keine Quelldateinamen, Pfade oder Zeilenwerte. Ein vollständiges privates Ordnerbackup erhält zusätzlich zu den bisherigen Daten auch die neuen Messbelege. Der separate Updatepfad ändert ausschließlich die in UPDATE.html genannten Programmdateien. Bestandsordner und Rolle werden beim nächsten Start ausdrücklich gewählt.

Für den Vergleich möglicher spätere KPI-Ansichten siehe DESIGNSYSTEM.md. Keine Fachlogik aus P4 wurde freigegeben oder vorgezogen.
