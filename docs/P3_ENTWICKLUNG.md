# P3 · Entwicklung und Betrieb

## Werkzeuge und Build

Im Ordner `application-core` mit Node.js 24 arbeiten. Die ZIP-Erzeugung nutzt Python 3. Tests verwenden ein vorhandenes Chromium mit aktiver Sandbox. Die Windows-Anwendung selbst benötigt nur einen passenden Browser.

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build:ka
npm run test:ka
npm run test:ka:browser
npm run benchmark:ka
npm run package:ka
```

Der Browser-Runner versucht standardmäßig den direkten Start per `file://`. Für getrennte Entwicklungsprüfungen `EWD_P3_MODE=loopback` setzen. Der Ordnerzugriff wird dabei im Test durch Chromiums OPFS simuliert. `EWD_P3_DIST` kann auf ein entpacktes ZIP zeigen, `EWD_CHROMIUM` auf ein installiertes Browserprogramm. `node scripts/fixtures-ka.cjs` regeneriert nach dem Build ausschließlich die synthetischen KA-Beispiele. P2s vorhandene Build- und Testbefehle bleiben unverändert.

## Arbeitspakete

| Paket | Lieferumfang |
|---|---|
| P3.1 | Wurzel mit START_HIER.html und acht tatsächlichen Ordnern; Rollenwahl; manuelles Updatepaket mit ausschließlich freigegebenen Programmdateien. |
| P3.2 | Vier formatgebundene Adapter mit Namensvertrag und Hash der ursprünglichen Bytes. Parser und Kompression im Admin-Worker. |
| P3.3 | Delta- und Snapshotsemantik, bekannte Sonderfristen, getrennte Datumsrollen, Qualitäts- und Zuordnungsdaten. |
| P3.4 | Versionierte komprimierte Partitionen, append-only Register, Korrekturkette, geprüfte Wiederöffnung und Sicherung, gemessener Vergleich mit Vollkopien. |
| P3.5 | Naturstrom-CI, Adminmodule, gemeinsames Board-Register, kontrollierter Viewer, Berichtsexporte und Anwenderprüfung. |

## Datenverträge und Zuordnung

- `src/ka/schema.ts` ist der Importvertrag. Die vier vollständigen, positionsgebundenen Kopfzeilen entsprechen Issue #4. CSV-Quoting, UTF-8/BOM und Semikolon werden unterstützt. Leere Felder bleiben null, Header ohne Zeilen ist ein vorhandener Nullbestand. IDs bleiben Strings inklusive führender Nullen. Datumsfelder werden strikt in ISO normalisiert. Zeitstempel haben keine erfundene Zeitzone. Deutsches Dezimalkomma wird in einen Dezimalstring konvertiert. Summen nutzen BigInt mit gemeinsamer Dezimal-Genauigkeit. Das Berichtszeitfenster bleibt unbekannt, bis es aus einer bestätigten Quelle stammt. VON/BIS bleiben unveränderte Rechnungsperioden in normalisierter Darstellung.
- Dateityp und ISO-Ausführungsdatum stehen im Namen. Suffixe wie „ (1)“ werden erkannt. Für die Snapshots dient das Ausführungsdatum als beobachteter Stichtag, weil das Format keinen eigenen Snapshot-Zeitpunkt liefert. Importzeit, Ereignis-, Rechnungs-, Fälligkeits- und Publikationsdatum sind getrennt. SHA-256 verwendet die unveränderten Originalbytes. Wird ein identischer Inhalt unter anderem Ausführungsdatum abgelegt, verlangt die Oberfläche zuerst eine Klärung beim Export. Identische Zeilen innerhalb eines gelieferten Schlüssels werden gezählt und entdoppelt. Widersprüche am selben Schlüssel werden abgewiesen.
- `analysis.ts` führt KA_001 pro Rechnungs-ID chronologisch zusammen. Ein älterer Export ersetzt keinen bekannten neueren Rechnungsstand. KA_003/006 vergleichen den jeweils vorherigen tatsächlich beobachteten Stand. Fehlende Wochen erscheinen als Lücke. Ein Rückgang belegt keinen fachlichen Erfolg. Altersprüfungen vergleichen gelieferte Tage mit der Datumsdifferenz und ändern keine ausgewiesenen Altersfelder.
- KA_003 verknüpft zuerst über Auftrag, dann geprüft über Vertrags-ID. Für die Treffer zählt je Zieltyp höchstens ein Treffer pro Auftrag. Mehrfachrechnungen, unpassende Zeitpunkte, fehlende/abweichende Verträge und ungeklärte Zuordnungen bleiben getrennt. KA_001/006 werden zusätzlich direkt über Rechnungs-ID verglichen, mit Status-, Datums-, Vertrags- und Auftragswidersprüchen. KA_005 hat keine Einzelzuordnung. Gesellschaft und Sparte werden nur in der KA_003-Validierung aus der Quelle angezeigt. Andere Typen bekommen keine abgeleiteten Gesellschaften.
- `forecast.ts` bewahrt Fristtext und Fristart Standard/FIX/SA. Vollständiges Datum oder eindeutiger jährlicher Tag/Monat gilt bei diesen Arten terminlich gleich. Der Schaltjahresrandfall 29.02. bleibt offen. „unendlich“ liefert getrennt Zeilenzahl und Gewicht. Monatsende zählt je voller berechtigter Monat und Gewicht. Teilmonate, exakte Vertragsendgrenzen, fehlende Laufzeit, 31.12.4999 und sonstige Sonderfristen erscheinen offen. Die Monatsvorschau enthält ausschließlich regelbekannte Fälle und ist eine technische Vorschau. Die Admin-Auswertung kann Standard, FIX oder SA getrennt zeigen. Freigaben enthalten den ungeteilten Vorschau-Stand für den explizit gewählten Monat.
- `publication.ts` prüft eine feste Feldliste für reine Aggregate. Ergebnis und Marker werden getrennt geschrieben; Prüfung vor Anzeige. Versionswechsel im Viewer ist bewusst. Rückfall ist neue Version mit Verweis. Die P2-Einstiege verwenden weiterhin die alten Formate. Kein Import-, Kompressions- oder privater Sicherungscode im P3-Viewer. Boards und Widgets werden in `boards.ts` registriert. P3 hat dieselben Grundlagen- und Layoutoptionen auf beiden aktiven Boards; P2s frühere Anwendungswege bleiben separat enthalten.

## Ordner und spätere ACL-Matrix

| Ordner | Zweck | Vorgesehener Zugriff, noch einzurichten |
|---|---|---|
| 01_ADMIN | Adminprogramm | Nur autorisierte Admins und Herausgeber. Normale Bedienung benötigt Leserechte an Programmdateien. |
| 02_IMPORT | Eingang für freigegebene Quellen | Import durch Admin lesend; separate Stelle liefert freigegebene Exporte. |
| 03_DATA | Historie, Entwürfe, kompakte Logs und Konfiguration | Ein aktiver Admin lesend/schreibend; keine Viewer. |
| 04_RELEASE | Anwenderprogramm, reine veröffentlichte Aggregate und Freigabe-Dateien | Fachanwender lesend; nur Herausgeber schreibend. |
| 05_UPDATE | Geprüfte Programm-Updates | Nur zuständige Stelle legt Updates ab; keine Laufzeitdaten. |
| 06_ARCHIV und 07_BACKUP | Geschützte Archiv-/Sicherungsablage | Autorisierte Stelle, getrennt von Viewer. |
| 08_DOKUMENTATION | Anleitung und ausschließlich synthetische Beispiele | Lesend für Testpersonen. |

In getrennten Stammordnern kann derselbe Dateiname vorkommen. Die Rolle wird erst nach Auswahl validiert. Rollenmarker und UI sind keine Zugangskontrolle. Start oder Update ändert keine Windows-Berechtigungen. Bei Beta-Updates die ausdrückliche Sicherung, Wiederöffnung und Rückfallanleitung in UPDATE.html ausführen. Für Produktion bleiben Windows-/SMB-/ACL- und fachliche Prüfungen erforderlich.
