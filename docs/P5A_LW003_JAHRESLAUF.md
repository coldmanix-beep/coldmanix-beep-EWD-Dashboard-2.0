# LW003 im Admin · Jahresprüfung mit REF und Wiederanlauf

Prüfstand ae0145e, Linux, Chromium mit aktiver Sandbox, Loopback und OPFS als synthetisches Dateisystem. Keine produktiven Daten. Kein Nachweis für native Windows-Ordnerdialoge oder das Netzlaufwerk. Gesamtzeit des Testfalls 1.446.953 ms. [GitHub-Jahresprüfung](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50313225284) separat erfolgreich.

Nach npm ci und npm run build:ka in application-core lief die Probe mit `EWD_P31_MODE=loopback EWD_LW_ADMIN_ROWS=1060000 node --test --test-name-pattern='LW003 Admin' test/lw-alpha2-browser.test.cjs`. Vor dem Import wurde eine echte synthetische KA-Freigabe und ein LW002-Stand erzeugt. Die Jahresdatei umfasst 632.820.264 Byte. Jeder 22. Datensatz wiederholt seinen Vorgänger. 1.060.000 Zeilen ergeben 1.011.819 eindeutige Vorgänge. Die Folgequelle mit 1.458 Byte aktualisiert einen Status und ergänzt einen Vorgang.

| Phase | Dauer ms | Größter Tickabstand ms | Chromium RSS KiB | Zusätzlicher Plattenplatz Byte |
|---|---:|---:|---:|---:|
| Abbruch | 71.346 | 176 | 3.230.252 | 880.259.072 |
| Simulierter Speicherplatzfehler | 72.511 | 172 | 3.082.560 | 731.537.408 |
| BASE mit Historie und Archiv | 826.205 | 590 | 3.130.208 | 2.551.545.856 |
| Folgeimport | 53.265 | 692 | 1.271.464 | 103.186.432 |
| Regelentwurf | 74.458 | 466 | 1.139.656 | 477.110.272 |
| Jahr | 76.004 | 236 | 1.065.528 | 477.110.272 |
| Februar | 72.209 | 274 | 1.914.344 | 474.161.152 |
| Jahr erneut | 74.495 | 233 | 1.099.068 | 476.868.608 |

Die Seite misst den Abstand eines 100-ms-Timers. Speicher und freier Platz sind Stichproben zu Beginn, sekündlich und am Ende. Die RSS-Summe umfasst alle Chromium-Prozesse des Systems und kann gemeinsame Seiten mehrfach zählen. Plattenplatz bezeichnet den größten beobachteten Rückgang des freien Speichers auf dem temporären Dateisystem ab Phasenstart. Gleichzeitig laufende Tests beeinflussen beide Messungen. Für einzelne Schritte innerhalb des BASE-Imports gibt es keine isolierten Browser-Spitzenwerte.

| Kontrolle | Soll | Ist |
|---|---|---|
| Abbruch beim ersten Staging-Schreibstrom | Original blockweise identisch, bestehende Belege und Archivliste unverändert | bestanden |
| QuotaExceededError beim Öffnen des Schreibstroms | gleicher Schutz nach erneutem Laden des Admin | bestanden |
| Wiederanlauf | je Quelle genau ein neuer Abschlussbeleg und ein aktives Manifest, KA unverändert | bestanden |
| Wiederöffnung | 1.011.820 Vorgänge | 1.011.820 |
| M013 ohne Freigabe | Keine Daten | Keine Daten |
| M011, M012, M014 je Kennzahl | 1.011.820 / 84.319 / 1.011.820 | 1.011.820 / 84.319 / 1.011.820 |
| M013 mit freigegebener Klasse | 505.908 / 84.318 / 505.908 | 505.908 / 84.318 / 505.908 |

Die Regel gilt für Status 101, Prozess 11 und Gruppe 10. Die ungeraden Schlüssel tragen Status 101. Schlüssel 1 wechselt auf den unbekannten Status 102, Schlüssel 3 hat einen widersprüchlichen Prozess. Im Februar sind alle Schlüssel ungerade und nur Schlüssel 1 entfällt. Der eigenständige Node-Test enthält keinen Prozesskonflikt für Schlüssel 3. Sein Jahreswert liegt deshalb um eins höher.

Die spätere Erweiterung ec91e4d prüft zusätzlich die Dublette und den abweichenden Hash der Folgequelle sowie die sichtbaren Richtungen und Rohstatusgruppen. Diese Kontrollen gehören zu einem eigenen Prüflauf.
