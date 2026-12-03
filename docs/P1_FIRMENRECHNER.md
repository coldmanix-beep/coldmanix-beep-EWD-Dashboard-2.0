# Technische Prüfanleitung für P1.1

Die Anwenderprüfung startet nach dem Entpacken mit **START_HIER.html**. Die folgenden Aufgaben sind für technische Verantwortliche. Verwenden Sie ausschließlich einen freigegebenen isolierten Testbereich und synthetische Dateien. Browser- oder Unternehmensrichtlinien bleiben aktiv.

## Abnahmematrix

Je einen getrennten Anwenderlauf ausführen und die Prüfergebnisse samt Laufzeitrohdaten sichern. HTML-Datei und Testordner müssen auf dem jeweils angegebenen Medium liegen. In jeder Matrixzelle Browserversion, Windows-Version, Zeitpunkt, Cache-/Profilstatus und gegebenenfalls VPN festhalten. Keine internen Pfade oder vertraulichen Angaben in GitHub oder die Cloud übertragen.

| Browser | Lokal | Netzlaufwerk |
|---|---|---|
| Microsoft Edge | 9/9 für P1 zum 03.12.2026 laut manueller Rückmeldung. Wiederholung mit Paket 1.1.0 ausstehend. | Offen, als Nächstes durchführen |
| Google Chrome | Offen | Offen |

Die Meldung zu Edge lokal enthält keine Rohprotokolle und keine Laufzeiten. Sie bestätigt keinen kontrollierten Test von ACLs, SMB-Unterbrechungen oder zehn realen Lesern.

## Vertiefte technische Prüfungen

1. SHA-256 des ZIP mit der separaten `.zip.sha256` vergleichen. Nach Entpacken die enthaltenen Dateien gegen `SHA256SUMS.txt` prüfen. Beispiel für technische Verantwortliche unter Windows PowerShell: `Get-FileHash .\EWD-Technical-Lab-1.1.0.zip -Algorithm SHA256`.
2. Adresszeile muss beim Lab-Start `file://` anzeigen. Anwendung bei verbundenem Testlaufwerk ohne Internet prüfen, soweit die Unternehmensumgebung das zulässt. Browser-Entwicklertools dienen optional zur Beobachtung von Runtime-Anfragen.
3. Ordnerdialog abbrechen. Im dafür vorgesehenen Ordner darf keine Datei angelegt werden. Mit freigegebenen Test-ACLs getrennte Schreib- und Leseidentitäten prüfen. Lesende Sitzungen dürfen ausschließlich lesen.
4. Über „Version 1 speichern“, „Speichern absichtlich abbrechen“ und „Version 2 speichern“ den Zustand von Nutzlast und Integritätsmarker beobachten. Prüfen, dass ein Begleiter in einem zweiten Fenster erst Version 1 und nach vollständiger Veröffentlichung Version 2 liest. Version 1 bleibt gültig. Für Pilotlast mit zehn Lesern wiederholen.
5. Mit IT-Freigabe isoliert einen realen Verbindungsabbruch während einer synthetischen Testveröffentlichung prüfen. Nach Wiederverbindung muss die letzte intakte Version auffindbar sein. Das UI-Szenario simuliert ausschließlich den Abbruch vor dem Marker.
6. In einem getrennten Lauf eine selbst erzeugte Datei verändern und „Eigene Testdateien entfernen“ ausführen. Die veränderte Datei muss erhalten bleiben. Fremde Dateien werden nicht rekursiv entfernt. Falls die ursprüngliche Schreibseite geschlossen wurde, den Ordner anhand Prüfnummer manuell sichten und nur eindeutig eigene Testdateien entfernen.
7. Über „Testdatei herunterladen“ den manuellen Ersatzweg prüfen. In einem getrennten technischen Negativtest nur eine Kopie der erzeugten synthetischen Datei verändern und unter „Heruntergeladene Testdatei auswählen“ laden. Die Kopie muss abgelehnt werden.
8. Alle drei Datengrößen je Medium messen und das technische Protokoll pro Messlauf nach Datenschutzprüfung speichern. Median und p95 sowie Bedingungen pro Browser und Testort festhalten. Bei Dateisperre den manuellen Ablauf separat dokumentieren.
9. Cache mit derselben Datei am selben Ort und im selben Profil testen. „Testwert und Prüfstand merken“, Browser vollständig schließen, Datei erneut öffnen, „Nach Browser-Neustart fortsetzen“ und Testwert lesen. Im Rohprotokoll muss dieselbe Test-ID zurückkehren. Die Wiederaufnahme übernimmt frühere Prüfergebnisse ohne Schreibberechtigungen im Testordner.

Je Kriterium **Pass**, **Fail** oder **Nicht ausgeführt** und den beobachteten Befund erfassen. Das Architektur-Gate bleibt offen bis zur dokumentierten betrieblichen Bewertung.
