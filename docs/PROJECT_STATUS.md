## Aktuell · 0.5.2 · Issue #38 / PR #39

## 0.5.3 · Stabilisierung in PR #41

Version 0.5.3 bleibt in Entwicklung. Der reguläre Wochenlauf verarbeitet die vier KA-Quellen segmentiert. KA003, KA005 und KA006 veröffentlichen im synthetischen Browserfall auch ohne KA001. Historische Buchungsnachweise für KA006, Auftragsbeziehungen zwischen KA003 und KA006 und der gemeinsame KA/LW/REF-Kleinlauf wurden im Browser geprüft. Für die neueren KA003-Buchungsindizien und Bestandsbilanzen sind die Ledger-Tests bestanden. Der vollständige Großlast- und Abnahmenachweis T01–T12 bleibt offen. [Aktuelle Nachweise](P5A_053_KONSOLIDIERUNG.md) · [Technischer Prüfstand](P5A_053_PRUEFSTAND.md).

Technisch geprüfter **lokaler Abnahmekandidat** auf dem bestehenden Branch `p5a/lieferantenwechsel-052`. Datenschutzgrenze neuer LW-Dateien, kontrollierte BASE-Zuordnung und große KA-Transportpfade sind abgeschlossen. Der neue kombinierte Paketlauf mit drei Millionen Vorgängen bestätigt die exakten Mengen, keine öffentlichen Feinkohorten sowie vollständige Sicherung und Wiederherstellung. Alle 78 LW-Widgetbindungen und zwölf KA-/LW-Ansichten sind geprüft. [Abschlussbericht](P5A_052_ABSCHLUSS.md) · [Gate-Matrix](P5A_052_ANFORDERUNGSMATRIX.md). Lieferungen und externe Verification liegen unter `application-core/delivery/`.

**G11 BLOCKED:** Der Cloud-Dateistart endet vor dem Programmladen mit `ERR_BLOCKED_BY_ADMINISTRATOR`. Firmen-Edge/Chrome, SMB, ACL und geschützte Echtdatenabnahme bleiben offen. Frühere feingranulare LW-Ergebnisse geschützt archivieren; neue Ergebnisse in einem getrennten sicheren Ziel bereitstellen. Keine pauschale Datenschutz- oder Produktivfreigabe. Kein Merge. P6/P5B/Designer und Geo-/Tarifmapping-Ausbau bleiben STOP. Die folgenden Versionstexte sind historisch.


## 0.5.1 – Issue #35 / PR #37, 06.12.2026

Endgültige LW-/REF-Exporte in gemeinsamer Engine, segmentierter Großimport, kenntniszeitgerechte Historie, versionierte Systemstatusbibliothek und78 bestehende KPI-/Widget-IDs. Geo-/Tarifmapping ausdrücklich zurückgestellt. Keine weiteren Exporte/SQLs vorausgesetzt. Neue CSVs nur synthetische Testdateien. Lieferung und aktuelle technische Nachweise: P5A_051_PRUEFBERICHT.md, P5A_051_ANFORDERUNGSMATRIX.md, P5A_051_KPI_ABDECKUNG.md und application-core/delivery/EWD-Dashboard-0.5.1-Verification.json. Voll-/Updatepaket0.5.1 werden zur geschützten lokalen Echtdatenabnahme bereitgestellt. Referenz0.5.0 und alle früheren Pakete bleiben erhalten. Keine Produktivfreigabe, kein Merge. P6/P5B/Designer STOP. Frühere offene Exportanforderungen in historischen0.5.0-Berichten sind durch Issue35 ersetzt; lokale Firmen-/SMB-Abnahme bleibt offen.

# Projektstatus
Erneute Vorkonfiguration 03.12.2026. Dieses Repository ist eine neue Projektgrundlage; vorheriges Repository nicht erreichbar. KA-Pilot mit KA_001/003/005/006. Projektvorgaben aus dem Chat übernommen, Forecast-Fachentscheidung dokumentiert. Zum Zeitpunkt der Vorkonfiguration lagen kein Quellcode und keine betrieblichen Tests vor. P0 zur Prüfung; P1 Technical Lab als nächster Auftrag. Speichertechnologie nach Firmenrechner-Test entscheiden. Keine produktiven Quelldaten in GitHub.

P1 wird auf dem geprüften Kopf von PR #1 entwickelt. Der REDTEAM-Review und das Lab ergänzen die technische Abnahme. Cloud-Ergebnisse und betriebliche Prüfschritte sind im P1-Testbericht dokumentiert. Das Architektur-Gate bleibt offen bis zur dokumentierten Prüfung auf den Firmenrechnern. P2–P5 sind ausstehend.

## P1.1 · Anwenderprüfung

Paket 1.1.0 liefert eine geführte Offline-Prüfung mit neun Schritten, START_HIER.html und getrennten Anwender- und Technikberichten. Änderungen liegen in PR #8.

**Anwender-Rückmeldung vom 03.12.2026 zum bisherigen P1-Paket:** Microsoft Edge lokal 9/9 vereinfachte Schritte bestanden. Edge Netzlaufwerk, Chrome lokal und Chrome Netzlaufwerk jeweils 0/9 geprüft. Zusammen 9/36 gemeldet. Die Ergebnisse stammen vom Produktverantwortlichen. Rohprotokolle, konkrete Laufzeiten und eine unabhängige Reproduktion stehen aus. [Rückmeldung in Issue #2](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/issues/2#issuecomment-7377821494)

Als Nächstes Edge mit HTML und Testordner auf dem freigegebenen Netzlaufwerk ausführen. Danach Chrome lokal und auf dem Netzlaufwerk. Das Architektur-Gate und die Speicherwahl bleiben offen. P2 ist ausstehend.

## P2 · Application Core 0.2.0

Die zusammenfassende Anwenderabnahme des Technical Lab 1.1.0 und die begrenzte Entwicklungsfreigabe für P2 wurden nach den oben genannten Einzelmeldungen erteilt. Einzelprotokolle und eine unabhängig reproduzierte Windows-Matrix fehlen. [Freigabe in Issue #2](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/issues/2#issuecomment-7378360396)

P2 basiert auf `92b904ba5f9feb4e606da93d73cd6317883dcf8b` aus PR #8. P0/P1 bleiben gestapelte Entwürfe. Der eigene Branch `p2/application-core` liefert die fünf Arbeitspakete von Issue #3 in einem ausführbaren ZIP. Das Paket deckt ausschließlich den synthetischen Integrationsnachweis ab. P1-Lab und dessen Artefakte wurden übernommen und regressionsgeprüft.

[ADR-001](ADR-001.md) hält den vorläufigen Ordner- und Releasepfad und die offene Admin-Speicherarchitektur fest. [P2-Testbericht](P2_TESTBERICHT.md) trennt Cloud-Nachweise und Firmenabnahme. Auf dem Firmenrechner sind direkter `file://`-Start in Edge und Chrome, nativer Ordnerzugriff, SMB-Unterbrechung und Wiederanlauf, zehn unabhängige Leser und ACLs noch zu bestätigen. Produktivfreigabe, vollständige Adapter und fachliche Kennzahlen bleiben ausstehend.

## P3 · KA Data Engine 0.3.0

Für P2 wurde Edge lokal mit 12/12 Anwenderprüfungen gemeldet. Die drei übrigen Windows-Matrixzellen blieben offen. Die Freigabe betrifft die P3-Entwicklung ausschließlich mit synthetischen Daten. [Issue #3](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/issues/3#issuecomment-7383268491)

P3.1–P3.5 liegen auf `p3/ka-data-engine`, ausgehend von PR #9 bei `55b8b73e3e07236275db77346fac3a833799e03a`. Das ZIP enthält die Betriebsordner, vier CSV-Verträge, versionierte Historie, die erste technische KA-Validierung und einen manuellen Updateweg. Der P2-Arbeitsbereich bleibt separat nutzbar. Die Entscheidung für komprimierte Partitionen ist vorläufig und stützt sich auf den synthetischen Vergleich in [ADR-002](ADR-002.md).

[P3-Testbericht](P3_TESTBERICHT.md) trennt die automatisierten Nachweise von der offenen Firmenprüfung. Windows-Dateistart, Netzlaufwerk, ACLs, reale Unterbrechung sowie produktive und fachliche Abnahmen bleiben offen. P4 folgt nach dokumentiertem Gate. Main und die vorherigen Draft-PRs bleiben als bestehende Projektstände erhalten.

## P3.1 · Bedienung und Sammelimport 0.3.1

Für P3 0.3.0 meldete der Produktverantwortliche Chrome lokal mit **10/10** Anwenderprüfungen. Rohprotokolle, Edge lokal, beide Netzlaufwerkszellen und das betriebliche Update blieben offen. [Rückmeldung in PR #10](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/pull/10)

0.3.1 basiert auf dem geprüften Kopf `e5cbd6367513af2f289d3f7a8e01bc6a419f92e7`. Das Paket bietet Sammelimport mit persistenter Messhistorie, deutsches Anzeigeformat und ein neues BI-Design. Historie, Releases und Betriebsordner bleiben kompatibel. Neue Messbelege liegen getrennt im privaten Bereich. Build, Tests und offene Firmenprüfungen stehen im [P3.1-Testbericht](P31_TESTBERICHT.md). P4 ist in Issue #5 vorbereitet und bleibt bis zur dokumentierten Zwischenabnahme ausstehend.


## P4 · Fachkonzept KA 1.0 (Spezifikation)

Fachabstimmung am 03.12.2026 übernommen: [Fachkonzept](fachboards/kundenabrechnung/FACHKONZEPT_KA.md), [Umsetzungsauftrag](fachboards/kundenabrechnung/GITHUB_UMSETZUNGSAUFTRAG.md), [Widget-Katalog](fachboards/kundenabrechnung/widget_registry_KA.json). Grundlage ist P3.1/PR #12 bei 35794fa5b3863d5506e1db4a456d0bf94b25f2c9. Die begrenzte P4A-Freigabe in Issue #5 bleibt maßgeblich; P4B nach fachlichem Feedback. Admin-Layoutausbau als neue Zielanforderung, für P4A weiterhin codebasiert. 65 konzeptionelle Widgets; keine produktive Implementierung, keine Laufzeitabnahme in diesem Spezifikations-PR. Produktive Kontrollwerte bleiben lokal. Keine bestehenden Programmdateien geändert.

## P3.1 Abschlussprüfung und Wartung

Die Ausgangspakete bis 0.3.1 wurden anhand ihrer Prüfsummen verifiziert. 0.3.2 sichert den Umgang mit beschädigter Historie und übernimmt das vorhandene Speicherformat. Die Chrome-Anwenderprüfung am lokalen Firmenrechner (8 von 8, zusätzlich erfolgreicher Abbruch und Programmupdate) ist Produktverantwortlichen-Rückmeldung. 24 Matrixzellen und drei Abbruchprüfungen bleiben offen. Der technische Prüfbericht steht in [P31_ABSCHLUSS.md](P31_ABSCHLUSS.md).

## P4A · KA_003-Referenzboard und Quellenunabhängigkeit

Issue #14 gibt beide P4-Stufen mit internem P4A-Qualitätsgate frei. Der Referenzstand 0.4.0-alpha.1 übernimmt den P3.1-Abschluss und die Fachspezifikation aus PR #13. [P4A-Nachweis](P4_ALPHA.md)

P5 bleibt gesperrt. Betriebliche und fachliche Abnahmen kommen gesondert hinzu.

## P4B · KA-Fachboard 0.4.0

Der Entwicklungsbranch enthält Rechnungsoutput, Rückstandsmanagement, Buchungsmonitor, gewichtete Terminmodelle, Plan-Ist, Latenz- und Kapazitätsszenarien sowie den kontrollierten Layoutdesigner. Berechnete Kennzahlen, Teilfunktionen und offene Quellen oder Mappings sind je Widget einzeln ausgewiesen. [Widget-Abdeckung](P4_WIDGET_ABDECKUNG.md) · [Prüfbericht](P4_PRUEFBERICHT.md)

Firmenrechner, ACL/Netzlaufwerk und fachliche Abnahmen bleiben offen. Es gibt keine Produktivfreigabe. P5 bleibt gesperrt.

## 0.4.1 · Wochenlauf und lokaler Echtdatenpilot

Issue #17 folgt auf PR #16 bei `b2530e12ad5af353bbee9a35445e5644bd4200ec`. Die neue Lieferung umfasst den automatisierten Wochenlauf mit Pflichtprüfungen und vier Sideboards unter Kundenabrechnung. Das Paket bereitet den geschützten lokalen Pilot und den lokalen Referenzabgleich vor. Die automatisierten Nachweise nutzen synthetische Daten. [Entwicklung](P41_ENTWICKLUNG.md) · [Prüfbericht](P41_PRUEFBERICHT.md) · [Widget-Abdeckung](P41_WIDGET_ABDECKUNG.md)

Betriebliche und fachliche Abnahmen bleiben offen. P5 bleibt gesperrt.

## P3.3 · Ein-Ordner-Import 0.4.2

Issue #19 startet auf dem Stand von PR #18. Der Entwicklungsbranch `p4/ka-refinement` ergänzt den Stammordnerzugriff, verifizierte Rohdateiarchivierung und einen Lauf ohne ursprüngliche CSVs zur Überprüfung der Quellenunabhängigkeit. Automatisierte Nachweise und offene betriebliche Prüfungen stehen im [Prüfbericht](P42_PRUEFBERICHT.md). Weitere Lieferstufen von Issue #19 werden separat geprüft. P5 bleibt gesperrt.

## P4.2 · Rechnungsoutput 0.4.3

Der Entwicklungsstand zeigt Vertrags-Distinct-Zahlen, Latenzen, die wöchentliche Auswertung und lokal bestätigte Betragskennzahlen. Die ursprünglichen 65 Widget-IDs bleiben registriert. Die Betragsfreigabe wird aus der privaten, versionierten Konfiguration gelesen. Offene Kreuz- und Zeitvergleiche sowie betriebliche Prüfungen stehen im [Prüfbericht](P43_PRUEFBERICHT.md). [Widget-Abdeckung](P43_WIDGET_ABDECKUNG.md)

## P4.3 · Bestandsansichten 0.4.4

KA_003 und KA_006 zeigen beobachtete Stichtage, Bestandsdifferenzen, bestätigte Fehlerklassen, Statusbilanzen und unterschiedliche betriebliche Gruppierungen. KA_003 ergänzt die Planmonatstabelle aus gelieferten Planmonaten. Fachlich und technisch offene Punkte stehen im [Prüfbericht](P44_PRUEFBERICHT.md) und in der [Widget-Abdeckung](P44_WIDGET_ABDECKUNG.md).

## P4.4 · Forecast und eingefrorene Prognose 0.4.5

Die Lieferung ergänzt Termin- und Vertragsgewicht, Spitzenperioden, Auswertung der gelieferten Fristlogik, genehmigungsabhängige Gruppierungen und eingefrorene Prognosebelege. Der Bestandsvergleich nutzt später gespeicherte Ist-Beobachtungen derselben ISO-Woche. Der [Prüfbericht](P45_PRUEFBERICHT.md) hält fachlich, technisch und betrieblich offene Arbeiten getrennt. P5 und die Produktivfreigabe bleiben gesperrt.

## 0.4.6 · Quellenunabhängiger KA-Import

Hotfix zu Issue #21 auf PR #20 bei `eadc5044c400afb47eec562ec4fa46cf0cfcbabe`. Der Produktverantwortliche meldete den bisherigen Pflichtwochen-Block im lokalen Pilot. Der neue Ordnerimport verarbeitet beliebige gültige KA-Lieferungen und wahrt ihre tatsächlichen Stichtage. Die Prüfanleitung und die Trennung von Cloud-Nachweis und Firmenprüfung stehen im [Prüfbericht](P46_PRUEFBERICHT.md). P5 bleibt gesperrt.

## 0.4.7 · gemeinsame Lieferung aller KA-Bereiche

Issue #23 und PR #24 wurden auf dem bestehenden Branch fortgeführt. Geliefert werden wirksames Fachprofil/Finanzdefinition 2, dynamische genehmigte Kategorien, gemeinsamer exakter Filtervertrag mit zwei Gruppierungen, die KA-Übersicht, Rechnungsoutput, überfällige Aufträge, Buchungsmonitor, Abrechnungsforecast und eigener Prognosebereich. Alte Regeldateien, historische Releases, normalisierte Partitionen, Archive und eingefrorene Prognosen bleiben erhalten.

Technische Nachweise: TypeScript/Build, 62 Anwendungstests, 6 Lab-Kerntests, 14 bisherige KA-Browserabläufe, die getrennten P1/P2/P3-Browserprüfungen und 2 neue Paket-Browsertests. Die gemeinsame neue Prüfung enthält reale Interaktionen und Sollwerte aller sechs Bereiche sowie Update von 0.4.6 ohne Original-CSV und Freeze-Provenienz. Der Drei-Jahres-Fall wird tatsächlich im Browser gemessen. 24 gerenderte Aufnahmen zeigen zwei Desktopgrößen bei 100 % / dokumentierter CSS-Layoutskalierung 125 %.

[Vollpaket](../application-core/delivery/EWD-Dashboard-0.4.7.zip) · [Sicheres Update](../application-core/delivery/EWD-Dashboard-0.4.7-Update.zip) · [Prüfbericht](P47_PRUEFBERICHT.md) · [Abdeckungsmatrix](P47_ABDECKUNG.md) · [Fachkonzept](FACHKONZEPT_KA_0.4.7.md).

Gemeinsame lokale Echtdatenabnahme ist ausstehend. Windows file://, native Dialoge/Zoom, SMB/ACL, zehn Leser und betriebliche Schutzbedarfsprüfung bleiben externe Abnahmen. Zuständigkeit, eine gesonderte Gelddefinition ungebuchter KA_006-Rechnungen und das zusätzliche mehrmonatige Restlaufzeitmodell werden nicht erfunden. Keine Produktivfreigabe. P5 bleibt gesperrt. Kein Merge durchgeführt.


## 0.4.8 · BASE und gemeinsamer Exportvertrag · 04.12.2026

Issue #25 wird auf `p4/base-import-contract` bearbeitet. Ausgangspunkt ist unverändert PR #24 / `p4/ka-board-optimization` bei `050e48bdc7e198c5c3c146ea9de386c2cfcd5f0d`. Main und sämtliche bisherigen Pakete bleiben erhalten. Die lokale fachliche Abnahme von 0.4.7 ist weiterhin offen; keine pauschale Abnahme behauptet.

Alle vier KA-Langnamen unterstützen jetzt datierte BASE- und reguläre Lieferungen. Versionierte Herkunft, echte beobachtete Datumsspannen, nachgelieferter BASE, Bestands-/Planstände sowie sichere Archivierung laufen durch die bestehende Engine. Der [Exportvertrag](EXPORTVERTRAG.md) gilt für sämtliche künftigen Fachboards; nur KA ist implementiert. Die zusätzlichen Schriftanforderungen werden gemeinsam für KA-Kacheln und registrierte Widgets abgesichert. Kein neues UI-Konzept.

[Technischer Prüfbericht](P48_PRUEFBERICHT.md), [Abdeckungsmatrix](P48_ABDECKUNG.md) und [Entwicklungsdokumentation](P48_ENTWICKLUNG.md) trennen tatsächliche synthetische Messungen von extern offenen Prüfungen. Lieferung als Voll- und Updatepaket 0.4.8, acht einfache Offline-Prüfschritte, Quellcode, Screenshots und SHA-256. Die Cloud-Prüfung ersetzt keinen nativen Windows-Dateistart, SMB/ACL, Mehrleser- oder lokalen Echtdatenversuch. Keine Produktivfreigabe. Nach Lieferung STOP zur lokalen Abnahme; P5 bleibt gesperrt.


## 0.4.9 · Gemeinsame KA-Bedienung und Analyse · 05.12.2026

Issue #27 einschließlich bestätigter Fachentscheidung ist Entwicklungsauftrag auf `p4/ka-usability-and-analysis`, Basis PR #26 / `57ae4df77a3fca2ab81f9bd4115395cb79ecd2e0`. Keine Main-Änderung und kein Merge. Alte Programme/Pakete/Berichte bleiben erhalten. Die Anwenderbefunde vom 05.12.2026 sind keine pauschale Abnahme 0.4.7/0.4.8.

Gemeinsame Lieferung aller sechs KA-Ansichten: ein führendes Import Center mit derselben Engine auch für gezielte Korrekturen und synthetischen Dateifallback, automatische Neuberechnung/Veröffentlichung, geschützter Rückfall mit Auflösungssperre, Admin→Viewer und sichere Reader-Stammordnerwahl. Neue operative Vergleiche, exakte Mehrfachfehler-Union, versionierter Katalog, historische Registerkenntnis, separate endliche Vertragsenden, aktive 4999-Gewichte, verständliche Diagramme/Checkboxfilter/Hilfen und erhaltene Kachelschriften. CSV-Strukturen und JVA/SR-Zuordnung bleiben unverändert.

Neue Turnusklassifikation, integrierte Schlussrechnungs-/Ersetzungslogik und neuer Designer #28 sind ausdrücklich Folgeanforderungen, keine Lieferblocker und nicht implementiert. [Anforderungsmatrix](P49_ANFORDERUNGSMATRIX.md) kennzeichnet alle 20 Punkte; [Prüfbericht](P49_PRUEFBERICHT.md) und Testprotokoll trennen tatsächliche synthetische Cloudnachweise von extern offenen Prüfungen. Voll-/Updatepaket 0.4.9, zehn Offline-Prüfschritte, Kataloge, Quellcode, Screenshots und SHA-256 werden gemeinsam zur lokalen Abnahme bereitgestellt.

Windows file://, native Dialog-/Rechte-/Zoom-Prüfung, SMB, ACL, Mehrleser und kontrollierter Echtdatenabgleich bleiben offen, sofern nicht vom Produktverantwortlichen gesondert nachgewiesen. Keine produktiven Daten in Cloud/GitHub, keine Produktivfreigabe. Nach Lieferung STOP. P5 bleibt ausdrücklich gesperrt.

## 0.4.10 · Stabilisierung und operative KA-Steuerung · 05.12.2026

Issue #30, eigener Branch `p4/ka-stabilization-0410`, Basis unverändert PR #29 / `34f48cb067788071396fc0368c65179fa6b65dd7`. Keine Main-Änderung, kein Merge. Die Anwender-Rückmeldung 0.4.9 bestätigt einen lokalen Echtdatenimport mit Hinweisen/Veröffentlichung, keine vollständige Fachabnahme und keinen bestandenen SMB-Test. Erster Netzlaufwerkversuch wegen Laufzeit/Reaktionsfähigkeit abgebrochen, genaue Firmenursache ohne lokale Messungen nicht belegt.

Gemeinsame technische Lieferung aller sechs KA-Ansichten: dauerhaftes Performance Center mit zwei Laufwahlen, tatsächliche Datei-/Phasenmessungen und globale bedienbare Fortschrittsanzeige, sichere Endzustände/Wiederanlauf, Partitionvalidierung im vorhandenen Worker. Kalenderleistung aus aktuellem Register, disjunkte Latenzklassen, durchgängige Bestandsvergleiche, kompakte Fehlerdetails/Salden, zwei unterschiedliche Altersgrundlagen, integrierte überlappende Abrechnungsnachweise, schwebende Hilfen und fluide Achsen/Raster. Bestands-, Finanz-, Forecast-/Freeze-/Update-/Archiv-/Sicherungsverträge bleiben erhalten.

[Anforderungsmatrix](P410_ANFORDERUNGSMATRIX.md), [Prüfbericht](P410_PRUEFBERICHT.md), [Entwicklungsentscheidungen](P410_ENTWICKLUNG.md), [Diagnoseanleitung](P410_PERFORMANCE_DIAGNOSE.html) und [Wiederanlauf](P410_WIEDERANLAUF.html) trennen Entwicklernachweise von externen Gates. Voll-/Updatepaket 0.4.10, Prüfsummen, Quellcode, versionierte Kataloge/Definitionen und echte synthetische Bildschirmaufnahmen zur geschützten lokalen Echtdatenabnahme.

**Offene externe Gates:** RC3.6.2-Regelartefakt nicht im verfügbaren Bestand; keine vollständige historische Fehlerwiederherstellung oder Echtdatenabdeckung behauptet. Lokaler Referenzabgleich über neue Abdeckungsprüfung. Windows file://, native Dialog-/Zoom-/Richtlinienprüfung, SMB/ACL/mehrere Leser und kontrollierte fachliche Echtdatenprüfung bleiben vor Ort nachzuweisen. Synthetische Verzögerungen sind kein SMB-Nachweis. Neue Turnusklassifikation, integrierte Ersetzungsregel, neues Mehrmonatsmodell und Designer #28 zurückgestellt. Keine weiteren Fachboards. Nach Lieferung STOP zur gemeinsamen lokalen Abnahme, keine Produktivfreigabe. P4 bleibt bis Fach-/Betriebsabnahme offen, P5 ausdrücklich gesperrt.

## P5A 0.5.0 · ausdrückliches GO und technischer Prüfstand · 05.12.2026

Der Produktverantwortliche hat P4 / 0.4.10 / PR #32 / 6d2712c0c372faf5bf72bbf513017e466af7de38 fachlich abgenommen und P5A.01–17 ausdrücklich freigegeben. Ältere P5A-Startsperren sind insoweit ersetzt. Die P4-Fachentscheidung ersetzt keine fehlenden Betriebsnachweise.

Eigener Folgebranch p5a/lieferantenwechsel-050, PR #34, keine Main-Änderung und kein Merge. Gemeinsame KA/LW-Anwendung mit fünf exakt bestätigten Legacy-Adaptern, sechs erhaltenen KA-Ansichten und LW-Übersicht plus fünf Sideboards. Dieselbe Engine, Historisierung/Mehrfachantworten ohne Auftragsfanout, echte Quellenunabhängigkeit, private Mappings/Produktkandidaten, sichere Zustandsinternierung, gemeinsame Filter/Perioden/Bewegungen, Offline-Geogrundlage, acht versionierte Themenverträge und REPORT-001. Kein weiterer Fachbereich oder neuer Designer implementiert.

[Prüfbericht](P5A_PRUEFBERICHT.md), [Anforderungsmatrix](P5A_ANFORDERUNGSMATRIX.md), [Datenanforderungen](P5A_DATENANFORDERUNGEN.md) und Performance-/Einzelprotokolle trennen tatsächliche synthetische Entwicklernachweise von lokaler Fach-/Betriebsabnahme. Lieferung als gemeinsames 0.5.0-Voll-/Updatepaket mit Quellcode, SHA-256 und Offline-Anleitung. Vorgängerpakete und Berichte bleiben erhalten.

30 von 78 LW-KPI-Definitionen enthalten Daten-/Regelabhängigkeiten; nicht als abgenommen gemeldet. Insbesondere neue Beginne/Enden, echte Eingangsarten, Status-/Partnerregeln und Fachkarten benötigen bestätigte Verträge und lokale Nachweise. Pflichtaktivierungen bleiben offen, keine eigenmächtige Streichung. Windows file://, native Dialoge/Zoom, SMB/ACL/Mehrleser, Schutzbedarf und Echtdatenabgleich extern. Anwender prüfen ausschließlich genehmigte Echtdaten im geschützten Firmenbereich. Nach konsistenter technischer Lieferung STOP zur gemeinsamen Abnahme; P6/P5B/Designer #28 bleiben gesperrt. Keine Produktivfreigabe und kein eigenständiger Merge.

Abschließender synthetischer Prüfstand 0.5.0: Typprüfung und Build erfolgreich; 142 unterschiedliche automatisierte Testfälle bestanden (114 Anwendungskern, 6 Lab-Kern, 22 Browser-/Vergleichsfälle). Zwölf Ansichten mit 96 aktuellen Aufnahmen und Prüfung auf überstehende Kachelwerte; exaktes 0.4.10-Update mit erhaltenen Altbytes/Freigaben/Freeze geprüft. Drei Jahre LW-Historie: 156 Wochen / 156.000 Zeilen, 1.606.321 Byte Zustandsdaten; separater Browserlauf kalt rund 314 ms, Filter p95 rund 89 ms. Voll-/Update-ZIP mit sämtlichen Prüfsummen, Quellen und bytegleich geprüften Programmen; externe Verification.json dokumentiert den endgültigen Liefersatz. DATA-01–08 und lokale Fach-/Betriebsabnahme bleiben wie oben offen; #33 wird dadurch nicht geschlossen.

## 0.5.2 · Entwicklungszwischenstand zu Issue #38

Basis ist PR #37 bei `370fc33`. Die erste Diagnose- und Wiederanlaufänderung sowie die gezielten 0.5.1-Reproduktionen stehen im [Prüfstand](P5A_052_PRUEFSTAND.md). Technische Auslieferung und lokale Echtdatenabnahme sind offen.

Der Folgebranch enthält zusätzlich die isolierte REF-Übernahme, eine getrennte Tarifoberfläche und einen Metadaten-Scan alter Freigaben. Der native Versuch mit drei Millionen synthetischen LW_003-Vorgängen endet weiterhin an der Zeilengrenze. Die neue Persistenz-, Berechnungs- und Freigabearchitektur und der Browser-Großnachweis bleiben offen.

Die Fortsetzung auf PR #39 ersetzt im dateibasierten LW-/REF-Ordnerimport den globalen Zeilenindex durch einen privaten temporären Präfixabgleich mit überprüften Abschnittsdateien. Der Importpfad und die unveränderten kleinen Browserregressionen werden getrennt von der nachfolgenden historischen Berechnung geprüft.

Die ungeteilte synthetische 1,45-GB-LW_003-Datei wurde im nativen Pfad mit 3.000.000 Vorgängen persistiert und rückgelesen. Drei historisierte BASE-Teile wurden nach Neustart im Chromium-Kleinfall als Gruppe mit fünf Hauptobjekten sichtbar. Der neue blockbasierte LW_003-Viewer wird separat im Browser geprüft. Auslieferungs- und Gate-Status bleiben bis zum Abschluss der Pflichtfälle offen.

Der blockbasierte Routinepfad umfasst inzwischen alle fünf großen modernen LW-Quellen. Vier Quellen mit je 66.000 Hauptobjekten wurden auch bei fehlerhaftem LW_003 veröffentlicht, im Browser gefiltert und aus einer Sicherung gelesen. Im entpackten Testpaket wurden 78 Widget-IDs mit unabhängigen Sollwerten geprüft. Revisionsprüfung der FirstSale-Referenz und zehn parallele Leser wurden getrennt nachgewiesen. Die verwaltete Cloud-Richtlinie blockiert den direkten `file://`-Start. [Prüfstand](P5A_052_PRUEFSTAND.md) · [Lokale Wiederholung](P5A_052_ABNAHME_LOKAL.md).

Die Paketbrowserläufe bestätigten den Grenzfall mit 1.000.001, den ungeteilten Import mit 3.000.000 und die Dreiteilgruppe mit 3.000.000 LW_003-Hauptobjekten jeweils bis zur sichtbaren Zahl und zum geprüften Gasfilter. Für die Dreiteilgruppe schloss der Browser die Neuberechnung nach dem Prozessabbruch aus dem bereits gespeicherten Bestand ab. Das Update aus dem entpackten 0.5.1-Paket erhielt die geprüften Altbytes und veröffentlichte einmal aus bereits archiviertem Bestand. [Messprotokoll](P5A_052_PERFORMANCE.md) · [Prüfstand](P5A_052_PRUEFSTAND.md)

Der kombinierte synthetische Großbestand wurde im Browser bis zur sichtbaren Wiederherstellung und in zwei geprüften Freigabegenerationen nachvollzogen. Der Datenschutztest bestätigte die verbleibende Einzelkardinalität in veröffentlichten Kohorten. Der direkte `file://`-Start blieb unter der verwalteten Chromium-URL-Richtlinie blockiert. Der bisherige KA-Pfad bleibt bei sehr großen KA-Einzelbeständen durch seine vorhandenen Dateigrenzen begrenzt. Die technische Gesamtabnahme ist offen. [Prüfstand](P5A_052_PRUEFSTAND.md) · [Datenschutz](P5A_052_DATENSCHUTZ_INTEGRITAET.md)
# Aktuelle Fortsetzung 0.5.3 · PR #41 · 12.12.2026

Führend bleibt `p5a/lieferantenwechsel-053`. Die selektive Konsolidierung erhält den Remote-Berechnungspfad und den unveränderten lokalen Commit 2870345. Exakte sichtbare Rechnungs-, Vertrags-, Volumen- und Medianwerte werden über unterschiedliche Wochen, Monate und einen Jahreswechsel geprüft. Die ursprünglichen Filter-, Historien-, Segment- und Sicherungstests bleiben erhalten.

Der isolierte Großlauf des entpackten Entwicklungspakets aus 8f5f0c6 bestand für 150.036.112 Byte / 456.704 synthetische Rechnungen einschließlich tatsächlichem Viewer, 376.245 Verträgen, 267.173.774,67 Euro und Gasfilter. Ein weiterer isolierter Browserfall bestand BASE, DELTA und den sichtbaren historischen Vergleich: korrigiert 267.173.898,12 Euro, historisch unverändert 267.173.774,67 Euro. [Messwerte und Einschränkungen](P5A_053_KA001_GROSSLAUF.md). Dies ist kein abgeschlossener T02-Nachweis.

Die Erweiterung der blockweisen Detailansichten besteht Typprüfung, Build, 250 Kerntests und beide Browserregressionen mit drei Fällen. Die Prüfung umfasst Latenzverteilungen, Finanz-/Qualitätswerte, gefilterte historische Zeitverläufe sowie Kachel-/Seitenbreiten bei 390, 768 und 1.366 Pixeln. [Übernommene Änderungen](P5A_053_KONSOLIDIERUNG.md). Der reguläre Mehrquellenpfad sowie weitere T01–T12-/LP1–LP4-Nachweise sind nicht abgeschlossen. Kein auslieferbarer 0.5.3-Abnahmekandidat, kein Merge und keine Produktivfreigabe. Frühere Abschnitte dokumentieren historische Stände, keine aktuelle Gesamtfreigabe.

## 0.5.3 · Stabilisierung zu PR #41

Die Fortsetzung auf dem 0.5.3-Lieferbranch verbessert exakte Vertragsmuster, instrumentiert Importphasen und sichert begrenzte Diagnose-Zwischenbelege. Der Admin erhält typisierte Spaltenfilter und leere, registrybasierte CSV-Vorlagen. [Fachliche Zuordnung, Messmethode und Wiederanlauf](P5A_053_STABILISIERUNG.md). Die neue Lieferung ist für synthetische Tests vorgesehen. Ihr Stand und die offenen Nachweise werden in der zugehörigen Verification-Datei festgehalten.
