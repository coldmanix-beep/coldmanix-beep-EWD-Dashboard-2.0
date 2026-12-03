# EWD Technical Lab auf dem Firmenrechner prüfen

Nur mit synthetischen Testdateien und im von der Firma freigegebenen Testbereich arbeiten. In jedem Durchlauf Windows- und Browserversion, Browserprofiltyp, lokales Laufwerk oder Netzlaufwerk, gegebenenfalls VPN, Zeitpunkt, Cache-Zustand und abweichende Richtlinien festhalten. Keine internen Pfade, Profile, echten Dateien oder anderen vertraulichen Angaben in GitHub oder die Cloud übertragen.

## Paket und Start

1. ZIP und separat veröffentlichten SHA-256-Wert vergleichen. Windows PowerShell: `Get-FileHash .\EWD-Technical-Lab.zip -Algorithm SHA256`. ZIP mit dem Windows-Explorer entpacken und bei Bedarf die Dateien gegen `SHA256SUMS.txt` prüfen.
2. Je einen Lauf mit der HTML auf lokalem Datenträger und auf freigegebenem Netzlaufwerk in **Edge und Chrome** durchführen. Die entpackte HTML durch Doppelklick öffnen oder direkt über „Datei öffnen“ im vorgesehenen Browser laden. Adresszeile muss `file://` zeigen.
3. Erneut mit verfügbarer Netzlaufwerk-Verbindung und gesperrtem Internet prüfen, soweit die Unternehmensumgebung das zulässt. Browser-Entwicklertools können nur zur Beobachtung von Runtime-Anfragen verwendet werden. Keine Sicherheitsrichtlinie, Flags oder Ausnahmen verändern.

## Ablauf je Matrixzelle

| Nr. | Aktion | Erwartung |
|---|---|---|
| 1 | „Worker und SQLite/WASM prüfen“ | Pass und SQL-Ergebnis 42. |
| 2 | Selektordialog zunächst abbrechen. Danach „Testordner wählen und Lauf erstellen“ und einen leeren, freigegebenen Elternordner wählen. Lauf-ID notieren. | Beim Abbruch ein sichtbarer Fail ohne Schreibvorgang. Bei Freigabe entsteht genau ein eigener Unterordner. |
| 3 | Im Schreiber „Version 1 veröffentlichen“. In einem weiteren Tab „Elternordner wählen und Lauf lesend öffnen“, dieselbe Lauf-ID samt Elternordner angeben. | Version 1 in beiden Tabs. Schreibaktionen im lesend geöffneten Tab werden abgewiesen. |
| 4 | Im Schreiber „Version 2 vor Freigabe abbrechen“. Im Leser „Versionen erneut prüfen“. Leser vollständig schließen und denselben Lauf erneut lesend öffnen. | Version 1 bleibt auswählbar. Im eigenen Laufordner existiert der vorbereitete Entwurf ohne Freigabemarker. |
| 5 | Im ursprünglichen Schreiber „Neue Version 2 veröffentlichen“. In mindestens einem eigenständigen zweiten Browserfenster prüfen. Für Pilotlast den Check mit zehn lesenden Sitzungen wiederholen. | Version 2 ist gültig, Version 1 bleibt im Prüfprotokoll als gültige Rückfallversion sichtbar. Leser dürfen vor Abschluss weiterhin Version 1 sehen. |
| 6 | „Cache-Testwert speichern“, Protokoll herunterladen und alle Fenster des Browsers schließen. Dieselbe Datei am selben Ort und im selben Profil wieder öffnen und „Cache-Testwert lesen“. Test-ID vergleichen, Cache-Testwert löschen, Lesen erneut versuchen. | Gleiche Test-ID nach Neustart. Nach dem Löschen meldet die Oberfläche, dass der Testwert fehlt. |
| 7 | Pro Größe „Im Arbeitsspeicher messen“ und „Im geöffneten Testlauf messen“. Für den Ordnerbenchmark einen eigenen neu erstellten Schreib-Lauf verwenden, wenn der ursprüngliche Tab geschlossen wurde. Rohprotokoll nach jedem Batch sichern. | Beide Kandidaten stimmen in jeder Messung mit der Referenz überein. Protokoll enthält Medium, Rohzeiten und Dateigrößen; Tabelle zeigt Median und p95. |
| 8 | „Synthetisches Paket herunterladen“ und den Download über „Paket lokal prüfen“ importieren. An einer Kopie die Nutzlast mit einem Texteditor verändern und erneut importieren. | Original ergibt Pass, veränderte Kopie Fail. Der Test funktioniert auch bei gesperrtem Ordnerdialog. |
| 9 | Im Schreiber „Dateien dieses Laufs löschen“. Den Ordner danach im Explorer und im Lesertab prüfen. | Eigene unveränderte Dateien verschwinden. Fremde oder geänderte Dateien bleiben stehen. |
| 10 | Optional mit IT-Freigabe eine getrennte Schreib-/Leseberechtigung und einen realen Unterbruch auf einem isolierten synthetischen Testshare prüfen. | Effektive Berechtigungen verhindern unzulässiges Schreiben. Nach Wiederverbindung muss die letzte intakte Version auffindbar sein. |

Vor dem Browserneustart den Schreib-/Löschtest in einem eigenen Lauf abschließen oder den Löschtest nach dem Neustart mit einem frischen Laufeintrag ausführen. Wenn der ursprüngliche Schreiber geschlossen wurde, den Testlauf lesend wieder öffnen. Zur Entfernung im Explorer ausschließlich den nach Lauf-ID eindeutig eigenen Unterordner inspizieren. Unbekannte oder veränderte Dateien stehen lassen. Manuelle Bereinigung und ihren Umfang protokollieren. Kein produktives Original löschen.

## Abnahmeprotokoll

Für jede Kombination Edge lokal, Edge Netzlaufwerk, Chrome lokal, Chrome Netzlaufwerk je Zeile **Pass**, **Fail** oder **Nicht ausgeführt** und den beobachteten Befund eintragen. Das heruntergeladene JSON-Protokoll enthält ausschließlich Lab-Aktionen und Browserinformationen. Vor einer Weitergabe gemäß Unternehmensvorgaben prüfen. Fehlgeschlagene oder gesperrte Prüfungen gehören in das Architektur-Gate. Eine funktionierende manuelle Paketprüfung ist ein eigener Befund.
