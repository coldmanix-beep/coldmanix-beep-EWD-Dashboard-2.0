# Verbindliche Engineering-Regeln
Vor Beginn README.md, docs/KA_PILOT.md, docs/ACCEPTANCE.md, docs/PROJECT_STATUS.md und docs/KA_005_RULES.md lesen. Live-Stand von main, Branches, Issues und PRs prüfen; bestehende Arbeit erhalten. Pro Issue eigener Branch, klare Dateigrenzen, keine direkten main-Änderungen, kein Force Push, kein Merge ohne Freigabe. Keine produktiven CSVs, Kunden-IDs, internen SQLs, Zugangsdaten, Datenbanken oder Logs in Repository oder Cloud. Nur synthetische Fixtures. Keine Browser-Sicherheitsumgehung, keine EXE, kein Server und keine Installation auf Anwenderrechnern. Trenne Admin/Viewer, Import, Datenhaltung, KPI, Widgets, Board und Release. Keine erfundenen Testresultate oder Geschäftsregeln. Ungeklärte KPIs als Entwurf kennzeichnen. Reproduzierbare Tests, dokumentierte Fehler und offene Abnahmen. Originaldateien erst nach verifizierter Speicherung und Wiederherstellung löschen; im Pilot ausschließlich selbst erzeugte Testdateien löschen. Bei blockiertem Dateizugriff Architekturentscheidung aussetzen und manuelle Paketlösung prüfen. Projektstatus und Entscheidungen bei jedem Arbeitspaket aktualisieren.

## Abnahme durch Fachanwender

Für anwenderseitige Lieferungen eine offline lesbare deutsche Anleitung bereitstellen. Dateinamen und Schaltflächen exakt nennen, die Reihenfolge und erwartete Ergebnisse erklären und bei Fehlern erlaubte nächste Schritte angeben. Der normale Prüflauf braucht weder Kommandozeile noch Entwicklerwerkzeuge und arbeitet mit erzeugten Testdaten. Fortschritt und bestandene, fehlgeschlagene sowie offene Prüfungen sichtbar machen. Einen lesbaren Bericht mit Browser, Testort ohne vertraulichen Pfad, Ergebnissen und Messwerten sowie ein getrenntes technisches Protokoll bereitstellen. Sicherheits- und Integritätsprüfungen für technische Verantwortliche kennzeichnen. Anwender-Rückmeldungen, automatisierte Tests und nicht ausgeführte Prüfungen getrennt dokumentieren. Eine Anwender-Rückmeldung ersetzt keine Architektur- oder Merge-Freigabe.

## Anzeige, Import und Updates ab 0.3.1

Sichtbare Zeit- und Zahlenwerte über den deutschen Formatierungsservice ausgeben. Maschinenlesbare ISO-Daten, CSV-Dateinamen und bestehende Speicherformate erhalten. Sammelläufe nur nach ausdrücklicher Quellwahl starten. Jede Datei einzeln bestätigen, Konflikte einzeln entscheiden lassen, Quellen erhalten und keine automatische Freigabe auslösen. Updates enthalten nur zugelassene Programmdateien und eine Sicherungs- und Rückfallanleitung. Änderungen an der Oberfläche mit Aufnahmen der laufenden Anwendung und synthetischen Testdaten belegen. Boarddefinitionen bleiben bis zur Freigabe einer anderen Lösung im Code.

## P4 · KPI Engine und verwaltete Layouts

KPI-Berechnung und Darstellungsparameter sind getrennt. Der kontrollierte Layoutdesigner erlaubt ausschließlich registrierte Widget-IDs im 12-Spalten-Raster. Bearbeitungen werden vor Freigabe gegen Kollisionen und das erlaubte Schema geprüft. Es gibt keine freie Codeausführung. Programmpakete und frühere Freigaben bleiben versioniert. Issue #14 erteilt die Entwicklungsfreigabe für P4A und P4B. P5 bleibt gesperrt. Betriebliche und fachliche Freigaben erfordern gesonderte Nachweise.

## 0.4.1 · Automatischer Wochenlauf im kontrollierten Profil

Issue #17 autorisiert die automatische Freigabe ausschließlich für einen ausdrücklich gestarteten Wochenlauf mit verbundenem Daten-, Eingangs- und Ergebnisordner. Die frühere manuelle Freigaberegel gilt weiter für den separaten Ausnahmeimport. Kritische Fehler und unbestätigte Korrekturen sperren den neuen Marker. Die Profilkennung des lokalen Echtdatenpiloten muss zwischen privaten Daten und Ergebnissen übereinstimmen. Pilotdaten dürfen ausschließlich im intern genehmigten geschützten Firmenbereich verarbeitet werden. Auswertungen gelangen nur als geprüfte Aggregate in den geschützten Pilot-Viewer. P5 bleibt gesperrt.

## 0.4.2 · Stammordner und Archiv

Issue #19 erlaubt die Übertragung aus 02_IMPORT nach 06_ARCHIV im ausdrücklich gestarteten Wochenlauf. Vor dem Entfernen sind die persistierte Partition, die eingelesene Archivkopie, der geschriebene Archivbeleg und die aktuelle Eingangsdatei zu prüfen. Ohne bestätigte Exklusivität bleibt die Eingangsdatei erhalten. Datenordner und Roharchiv haben getrennte Sicherungspfade. Offene Korrekturen und fehlgeschlagene Dateien bleiben im Eingang. P5 bleibt gesperrt.

## 0.4.6 · Quellenunabhängiger Import

Issue #21 ersetzt die verpflichtenden Wochenlieferungen und die Trennung von Erst-, Folge- und Nachimport. Ein ausdrücklich gestarteter Ordnerimport darf jede gültige Quelle eigenständig übernehmen, prüfen und veröffentlichen. Fehlende und ältere Quellen werden im Ergebnis kenntlich gemacht. Datei- und Korrekturkonflikte halten die jeweilige Quelle zurück. Systemische Integritätsfehler verhindern eine neue Freigabe. Die verifizierte Archivierung erfordert weiterhin bestätigte Exklusivität für die Entfernung aus dem Eingang. P5 bleibt gesperrt.
