# Projektstatus
Erneute Vorkonfiguration 03.12.2026. Dieses Repository ist eine neue Projektgrundlage; vorheriges Repository nicht erreichbar. KA-Pilot mit KA_001/003/005/006. Projektvorgaben aus dem Chat übernommen, Forecast-Fachentscheidung dokumentiert. Zum Zeitpunkt der Vorkonfiguration lagen kein Quellcode und keine betrieblichen Tests vor. P0 zur Prüfung; P1 Technical Lab als nächster Auftrag. Speichertechnologie nach Firmenrechner-Test entscheiden. Keine produktiven Quelldaten in GitHub.

P1 wird auf dem geprüften Kopf von PR #1 entwickelt. Der REDTEAM-Review und das Lab ergänzen die technische Abnahme. Cloud-Ergebnisse und betriebliche Prüfschritte sind im P1-Testbericht dokumentiert. Das Architektur-Gate bleibt offen bis zur dokumentierten Prüfung auf den Firmenrechnern. P2–P5 sind ausstehend.

## P1.1 · Anwenderprüfung

Paket 1.1.0 liefert eine geführte Offline-Prüfung mit neun Schritten, START_HIER.html und getrennten Anwender- und Technikberichten. Änderungen liegen in PR #8.

**Anwender-Rückmeldung vom 03.12.2026 zum bisherigen P1-Paket:** Microsoft Edge lokal 9/9 vereinfachte Schritte bestanden. Edge Netzlaufwerk, Chrome lokal und Chrome Netzlaufwerk jeweils 0/9 geprüft. Zusammen 9/36 gemeldet. Die Ergebnisse stammen vom Produktverantwortlichen. Rohprotokolle, konkrete Laufzeiten und eine unabhängige Reproduktion stehen aus. [Rückmeldung in Issue #2](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/issues/2#issuecomment-7377821494)

Als Nächstes Edge mit HTML und Testordner auf dem freigegebenen Netzlaufwerk ausführen. Danach Chrome lokal und auf dem Netzlaufwerk. Das Architektur-Gate und die Speicherwahl bleiben offen. P2 ist ausstehend.
