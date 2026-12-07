# Wiederanlauf und lokale Abnahme · 0.5.2

Die Cloud kann Chromium mit aktivem Sandbox-Schutz im automatisierten OPFS-/Loopback-Harness prüfen. Der dort ausgewählte Chromium blockiert bereits den Aufruf von `file:///…/START_HIER.html` mit `ERR_BLOCKED_BY_ADMINISTRATOR`. Dieser Weg muss auf einem freigegebenen Firmenrechner mit der regulären IT-Richtlinie nachgewiesen werden. Für den Test gelten die vorgesehenen Rollen und Firmenrechte.

1. Vollständige getrennte Sicherung aus dem vorhandenen 0.5.1-Bestand erstellen. Programmdateien, privates Datenverzeichnis, Ergebnisordner und Roharchiv geschützt aufbewahren. Alte Programm- und Datenversion für einen Rückfall zusammenhalten.
2. Programm-ZIP in einen leeren Testordner entpacken und Prüfsumme kontrollieren. Für den Bestandswechsel ausschließlich die im Update aufgelisteten Programmdateien ersetzen.
3. `START_HIER.html` aus dem Dateisystem in Firmen-Edge oder Chrome öffnen. Administration und Anwenderdashboard ohne Server öffnen. Bei einem Netzwerkpfad denselben Vorgang im genehmigten freigegebenen Ordner wiederholen.
4. Über „Dashboard-Stammordner auswählen“ auf den geprüften Teststand verbinden. Im Import Center zuerst REF_001 einlesen, die aktive Zeitstempelrevision prüfen und bei Bedarf mit „Aus gespeicherten Daten neu berechnen und veröffentlichen“ freigeben. Wiederholung desselben Stands ergibt dieselbe Freigabe.
5. Vier LW-Fachquellen ohne LW_003 importieren, anschließend den ungeteilten großen LW_003-BASE und einen Wochenimport. Im Laufbericht aktive Quelle, Original-/Archivbeleg, Stand und Freigabe kontrollieren. Mengen und Null/n/a gegen die vorab definierten Sollwerte abgleichen.
6. In einem zweiten Test den unterbrochenen Stand nach erfolgreicher Speicherung vor dem Marker wieder öffnen. Im Import Center den Lauf ohne Abschluss und seine zuletzt gespeicherte Phase prüfen. „Aus gespeicherten Daten neu berechnen und veröffentlichen“ wählen. Unvollständige BASE-Teile bleiben inaktiv. Eine frühere gültige Freigabe bleibt beim Abbruch sichtbar. Originale, Archiv- und Ergebnisdateien bleiben erhalten.
7. Alle sechs KA- und sechs LW-Ansichten bei 100 % und 125 % Zoom, Quellenwechsel, Zeitraum und zulässige Fachfilter prüfen. LW veröffentlicht feste Gesamtergebnisse; feine Merkmalskombinationen und freie Zeit-/Differenzabfragen müssen ausdrücklich nicht verfügbar bleiben. Ein Spartenfilter liefert nur die Hauptmenge, keine fiktiven weiteren Kennzahlen. Zehn Leser können denselben freigegebenen Ergebnisordner öffnen. Nur die autorisierte Person arbeitet im privaten Daten- oder Archivordner. Die IT prüft tatsächliche SMB-/ACL- und Rechnergrenzen getrennt.
8. „Vollständige Sicherung wählen“ ausführen und in leeren getrennten Zielordnern wiederherstellen. Ohne erneutes CSV-Einlesen den wiederhergestellten Viewerstand und die Neuberechnung prüfen. Für einen Rückfall das alte Programm mit seiner zuvor geprüften vollständigen Sicherung in separaten Ordnern öffnen.

Vertrauliche Prüfdaten und Befunde verbleiben im geschützten Unternehmensbereich. Das GitHub-Protokoll kann die anonymisierten Ergebnisse, Versionskennung und Gate-Entscheidung aufnehmen.

### Beschädigter veröffentlichter Abschnitt

Im Datenmanager „Freigabe und Rückfall“ öffnen und „Versionen prüfen“ wählen. Vor jeder Änderung die letzte verwendbare Version, die Ergebnisse der Prüfung und die Sicherung kontrollieren. Unter „Fehlerhaften Freigabemarker kennzeichnen“ den konkret geprüften Marker auswählen, den Befund begründen, die Prüfung bestätigen und „Marker kennzeichnen“ wählen. Danach kann das Import Center aus den gespeicherten Daten neu freigeben. Die Originaldatei des Markers sowie beschädigte Abschnitte bleiben für die Wiederherstellung erhalten.

### Unterbrochener Import oder Archivierung

Nach dem erneuten Öffnen des Stammordners zeigt das Import Center den unterbrochenen Lauf und die zuletzt bestätigte Phase. Liegt die Eingangsdatei noch unter `02_IMPORT`, „Import starten – prüfen und veröffentlichen“ verwenden. Der Lauf prüft den Originalinhalt sowie den vorhandenen Speicher- und Archivbeleg. Bei einem bereits archivierten Eingang „Aus gespeicherten Daten neu berechnen und veröffentlichen“ verwenden. Für den geprüften neuen Stand muss die bestätigte Freigabe im Anwenderdashboard sichtbar sein. Ordner und Belege für eine separate Wiederherstellung aufbewahren, falls die neue Prüfung eine nichtleere beschädigte Datei meldet.


## Alte feine LW-Ergebnisse schützen und neue Ergebnisse getrennt erzeugen

Vor dem Update die zuständige IT-/Datenschutzperson einbeziehen: bisherigen Ergebnisordner und dessen Sicherungen geschützt archivieren und bisherige Leserrechte prüfen. Das Update löscht oder anonymisiert diese Dateien nicht nachträglich. Keine ungeprüfte Löschung.

1. Nach vollständiger Sicherung in der Administration im Cockpit „Ausnahmeweg mit getrennten Ordnern“ öffnen.
2. Mit „Datenordner auswählen“ den bestehenden geschützten03_DATA-Ordner verbinden. Mit „Ergebnisordner auswählen“ einen neuen leeren, intern genehmigten Ergebnisordner wählen. Die Anwendung prüft/erstellt die Rollenkennung; keine JSON-Datei manuell bearbeiten. Bei einem Echtdatenpilot die übereinstimmende Profilkennung beibehalten.
3. Im Import Center „Aus gespeicherten Daten neu berechnen und veröffentlichen“ starten. Dafür die normalisierte Historie behalten; keine produktive CSV in Cloud oder GitHub laden.
4. Im Viewer den neuen Ergebnisordner wählen. Feste Gesamtmengen und zulässige Spartenmengen gegen lokale Sollwerte prüfen; geschützte Detailauswertungen müssen nicht verfügbar sein.
5. Erst nach dieser Prüfung die neuen sicheren Ergebnisse an berechtigte Leser bereitstellen. Alte Archive nur im genehmigten geschützten Bereich aufbewahren. Alte Programme und passende Sicherungen getrennt für einen Rückfall behalten.

## Ergebnisprotokoll für die zuständige Person

Version052, Paket-SHA256, Datum, Browser/Version, lokaler/Netzlaufwerk-Testort ohne vertraulichen Pfad, Prüfnummer, Soll/Ist, PASS/FAIL/BLOCKED und erlaubter nächster Schritt lokal festhalten. Keine IDs, Originaltexte oder Geschäftszahlen in ein öffentliches Ticket kopieren. Die örtliche Echtdatenabnahme ist keine bereits ausgeführte automatisierte Cloudprüfung.
