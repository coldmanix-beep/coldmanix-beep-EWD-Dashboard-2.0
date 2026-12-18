## 0.6.0-alpha.1 · P5A Neustart, lokaler Integrationskandidat (15.12.2026)

Issue #43: GO nur Alpha.1. Exakter 0.4.12-Quellbaum aus PR #42 geprueft; Arbeitsstaende 01/02 lokal integriert, private LW-Strukturpruefung im gemeinsamen Worker/Import Center vorbereitet. 91 unveraenderte Core-/Fachtests plus 31 Alpha.1-Tests mit alternativer TS-Toolchain bestanden. Native npm-Toolchain und Browserpruefung blockiert. **Keine Versionslieferung, kein Remote-Commit, keine Produktivfreigabe.** P6/#31 verworfen; weitere Stufen und P5B gesperrt. [Arbeitsstand 03](P5A_ALPHA1_ARBEITSSTAND03.md).

## 0.4.12 · Prozessstammdaten

Fortschreibung der fachlich freigegebenen 0.4.11 im KA-Zweig. Der Import REF_001 ist im Admin Center verfügbar. Unter Prozessstammdaten → Prozessstatus die Datei wählen, Vorschau prüfen und Referenz übernehmen. Status und Kennzeichen werden lokal versioniert. Die Referenz bleibt privat. [Exportvertrag](EXPORTVERTRAG.md) und [Übergabe](P412.md). Das separate LW-Board im Zweig p5a/lieferantenwechsel-053 bleibt unverändert. Kein Merge oder Produktivfreigabe.

## Historischer Stand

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


## P5A Alpha.1 – Korrektur 1

Gemeinsames Import Center gemäß Anwenderbefund #43. Private Bereitstellung der vier BASE-Dateien lokal bestätigt; Wiederholungs-/Wiederöffnungsnachweis offen. Siehe [Korrektur 1](P5A_ALPHA1_KORREKTUR1.md). Keine fachliche Endabnahme und keine Freigabe Alpha.2.

## P5A Alpha.2 – Entwicklungsfreigabe / lokaler Kandidat

15.12.2026: Matthias hat Alpha.1 Korrektur 1 abgenommen und Alpha.2 gemaess #45 ausdruecklich freigegeben. Basis `70417db6b64912fa8ce8e7af1bb4af97dd6c7c58`, lokaler Tree `cc14e59cf47a45e75ef96a6661fe03d1e7dc363f`. Gemeinsamer KA/LW-Echtdatenimport, KA-Darstellung und LW-Wiederöffnung vom Anwender bestaetigt. Lokaler Alpha.2-Kandidat siehe [Entwicklungs- und Pruefstand](P5A_ALPHA2.md). Native CI/Build/Paketpruefung noch offen; kein testbereites Update. Keine Remote-Aenderung wegen Schnittstellen-Timeouts. Alpha.3+ und P5B gesperrt; P6 verworfen; kein Merge.

## P5A · Alpha.3 · GO 15.12.2026
Alpha.2 fachlich abgenommen (Wiederöffnung, Data Manager, KA-Board), Basis 4380a09ac153e03a4838741cbcb047cfd8b0ba1d. Issue #47: LW003-Jahresdatei, bounded Schlüsselprüfung, historische Lieferbeobachtungen aller fünf Quellen, sichere Archivierung und Wiederöffnung. Arbeitsstand und Grenzen siehe P5A_ALPHA3.md. Native Vollprüfung und Paketierung erforderlich; erst danach Anwenderabnahme. Beta.1+ und P5B bleiben gesperrt.

### P5A: zusammenhängender Entwicklungsauftrag bis 0.6.0-beta.3 (15.12.2026)
Alpha.3 hat CI 49605477149 vollständig bestanden, einschließlich 2,2 Mio. synthetischer LW003-Zeilen. Technischer Zwischenstand, keine Anwenderabnahme. Matthias autorisiert Beta.1 bis Beta.3 sequenziell nach technischen Gates; keine Zwischenlieferungen an ihn, kein Merge, RC.1 / finale Version / P5B gesperrt. Beta.1-Arbeitsstand 01 siehe P5A_BETA1.md: Katalog, beobachtete erste Kennzahlen, Regelversionierung und Layoutgrundlage implementiert; noch kein vollständiges Beta.1-Gate.

- P5A Beta.1 Arbeitsstand 02: private LW005-Kohorten-/Anmeldekennzahlen erweitert, drei neue Tests vorbereitet; native CI ausstehend. Keine Zwischenlieferung. #49, #51, #52, GO bis Beta.3.

- P5A Beta.1 Arbeitsstand 03: grafische Regel-/Aliasentwürfe und LW-Rasterdesigner, Browserprüfung vorbereitet; keine Anwenderfreigabe, keine Beta.2-Fertigstellung. #49.


- #49 · Arbeitsstand 04. Verbindlicher Umfang in P5A_LW_ABNAHME.md. Vorgezogene private Admin-Prüfung, keine Beta.1-Gesamtabnahme. Anlagezeit, Sparte und Wissensstand für fünf LW-Quellen. M012–014 und M023 ergänzt. Offene Punkte siehe Prüfumfang.

- #49 · Schritte 1–2. Jahreslast mit EWD_LW_YEAR=1 EWD_LW3_SMOKE_ROWS=1060000 node scripts/benchmark-lw-integrated.cjs nach Build. Test auf Stand 04 gestartet. M008–010 nur mit bestätigtem Paar, M025 mit PI/Grund, M047 mit freigegebener Fehlerklasse, M048 und M051 ergänzt. M049/050/052/053 als zusätzliche Themen registriert. 53 gezielte lokale Kernprüfungen erfolgreich. Keine Gesamtfreigabe.

## 16.12.2026 · P5A #49 · Erweiterung des Kennzahlenstudios
Auf Basis von c54588b im bestehenden PR #50. Fehler in M025 behoben, Gesellschaft über aktivierte exakte Zielcodes, Tarif und bestätigte Snapshotpaare im Admin, getrennte M050-Mengen. Fortschritt und Abbruch der privaten Berechnung ergänzt. Import- und Speicherformate, KA und Viewer unverändert. Siehe P5A_LW_ABNAHME.md.

Lokale synthetische Wiederholungsprüfung nach Ergänzung fehlender Repository-Testfixtures und Korrektur des leeren Regelfelds erfolgreich. TypeScript 5.9.3, Build mit esbuild 0.28.2, 175/175 Kernprüfungen (alle *.test.cjs außer Browser), 8/8 Browserprüfungen (lw-alpha2-browser und ref412-browser, Chromium im Loopback-Testmodus mit Playwright Core 1.66.0). Die Werkzeugversionen weichen teilweise vom Lockfile ab. Zielsystem, native CI, Jahreslast und vollständige Abnahmematrix offen. Kein Abschluss von Gate 1, keine Zwischenlieferung, kein Merge.

## 16.12.2026 · #49 · Jahresregister und Nachprüfung
Lokale Typprüfung und Build erfolgreich. Mit den zwei zusätzlichen Tests zu M013 und M040 nun 177/177 Kernprüfungen, 8/8 Browserprüfungen in der oben genannten Umgebung. M040 ergänzt die tatsächlichen Liefermengen. Der Belegstatus bleibt NOT_PROVEN.

Jahreslauf unter Linux mit Node 24.24.0, EWD_LW_YEAR=1 EWD_LW3_SMOKE_ROWS=1060000 node scripts/benchmark-lw-integrated.cjs. Eine synthetische Datei mit 632.820.264 Byte. Soll und Ist 1.060.000 Zeilen und 1.011.819 eindeutige Schlüssel (Zeilen minus jede 22. Wiederholung). Vorschau 43.975 ms, Staging 67.805 ms, Aktivierung 74.271 ms mit 2.071 Teilen, Historie 15.260 ms, verifiziertes Archiv 126.967 ms, Wiederöffnung 36.104 ms, Folgeimport 13.923 ms. Eine Überschneidung und ein neuer Schlüssel. M011, M012 und M014 nach Stromfilter im Anlagejahr 2026 jeweils Soll und Ist 1.011.820 in zusammen 22.387 ms. Private Ablage 1.918.327.712 Byte, beobachtetes RSS-Maximum 368 MiB. Der Test begann mit 5da17f3 und lud das neu gebaute KPI-Modul nach der M040-Erweiterung. Kein isolierter Liefercommit-Test. Die Importmodule blieben unverändert.

Offen bleiben insbesondere die integrierte Browser-Jahreslast, Filterwiederholungen, Messwerte für temporären Plattenbedarf und Speicher je Phase, M013 unter Jahreslast, Wiederanlauf unter Last und vollständige native CI. Gate 1 bleibt offen.

## 18.12.2026 · #49 · M052 und LW003-Filterwechsel

PR #50, Basis e32f008. M052 und die erweiterten M011–014-Prüfungen sind in [der Abnahmematrix](P5A_LW_ABNAHME.md) beschrieben. Linux, Node 24.22.3, npm ci, typecheck, build:ka und 178/178 Kerntests einschließlich REF und KA erfolgreich im separaten Testverzeichnis mit dem geänderten Quellstand. Integrierter Node-Test mit 2200 synthetischen Zeilen einschließlich Archiv, Wiederöffnung und Folgeimport bestanden. Auf der unveränderten Basis blockierte die verwaltete Chromium-Richtlinie file:// mit ERR_BLOCKED_BY_ADMINISTRATOR. Loopback getrennt bewerten. Vollständiges Gate einschließlich Browser-Jahreslauf, nativer CI und fachlicher Detailmatrix offen. Keine Anwenderlieferung.

### #49 · Admin-Probe mit gemeinsamer LW003-Fixture

Synthetische Browserprobe mit 2.200 Zeilen und überlappendem Folgeimport bestanden, siehe [Matrix](P5A_LW_ABNAHME.md). Der [native Lauf für 28e8e3a](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50222584850) hat REF- und LW-Browserregression bestanden. Der neue Admin-Lasttest ist separat zu bewerten. Kein Abschluss des Beta.1-Gates.

### #49 · REF und Wiederanlauf auf Basis 5d05a31

[Früherer Jahreslauf](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50223005756) getrennt von der erweiterten [Admin-Probe](P5A_LW_ABNAHME.md) bewerten. Kleine Probe mit 22 Zeilen bestanden, Typprüfung, KA-Build und 178 Kerntests bestanden. Direkter file://-Start in dieser Cloud per Chromium-Richtlinie gesperrt. Jahresprüfung der Erweiterung und Beta.1-Gate offen.

### #49 · Designer und Offline-Testpfad

W009-Browserprobe mit echten synthetischen Zählwerten und grafischer Bedienung bestanden, siehe [Matrix](P5A_LW_ABNAHME.md). Reservierte EBD-Einträge aus den sichtbaren Katalogen entfernt. EWD_TEST_PICKER=opfs simuliert für die Offline-Regression nur die Ordnerwahl. Ein erfolgreicher Loopback-Test belegt keinen file://-Start.

### #49 · Private Bestätigungen und KA-Regression

Typprüfung, Build und 179/179 Kerntests bestanden. M008–010 und M025 erhalten einen in der Vollsicherung enthaltenen Beleg, siehe [Matrix](P5A_LW_ABNAHME.md). Der erste [Offline-CI-Lauf](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50313879199) scheiterte im Browserabschnitt. Lokale KA-Regression fand fehlenden Link zur historischen Anleitung und überholte Statusabfrage. Link ergänzt und Test an „KA-Freigabe“ angepasst. Im Wiederholungslauf bestanden Admin→Viewer, Korrektur/Rückfall und Update der per SHA-256 geprüften 0.4.9 mit Freeze und Erhalt der Altfreigaben. Kein Beta.3-Update-Nachweis.

### #49 · Standardraster

[Matrix](P5A_LW_ABNAHME.md) und Browserprobe für 57 Platzierungen bestanden. Zehn KA-Browserprüfungen einschließlich der geprüften Altversion 0.4.9 lokal im Loopback-Modus erfolgreich. Im [zusätzlichen file://-Versuch](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50314673815) schlugen die direkten Ordnersimulationen fehl. Offline-Dateistart und OPFS-Import über den lokalen Testserver separat verifizieren.

### #49 · Folgeimport unter bestehender Historie

Node-Jahresregister und erweiterte Browserprobe (2.200 Zeilen) bestanden. [Messwerte und Abgrenzung der Fixtures](P5A_LW_ABNAHME.md). Der Browser prüft zusätzlich Dublette und Konflikt der Folgequelle nach der Aktivierung sowie die sichtbaren Statuszahlen und beide Partnerrollen.

### #49 · Quellübergreifende Prüfung und Sicherungsformat

[Einzelstatus M001–053](P5A_KPI_PRUEFUNG.md). Typprüfung, Build und 182/182 Kerntests bestanden. Die Versionsprüfungen für KA-Freigaben und Vollsicherungen ließen bisher nur Alpha- und stabile Versionsnummern zu. Beta-Metadaten zugelassen und vor dem ersten Schreiben geprüft. Vollsicherung und Wiederherstellung mit 0.4.12, Alpha.3 und Beta.3 als Versionsangaben getestet. Das Programm selbst ist noch kein Beta.3-Paket. [CI 28dfdeb](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50315159762) bestätigt den direkten Offline-Dateistart und getrennt die Importe im Testserver. Die Browser-Speicher-API hat unter file:// einen SecurityError gemeldet. Keine Aussage über native Windows-Ordnerdialoge.

### #49 · M047 und Browserprüfung

Zusätzlicher M047-Test zu gemischten Antworten und REF-Wechsel bestanden. [Offline- und KA-Regression ec91e4d](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50315507933) erfolgreich. Sie enthält einen direkten Dateistart und OPFS-Import über Loopback mit getrenntem Zugriffstest.

### #49 · Rollen und Tarifzuordnung

Typprüfung, Build, 184 Kerntests und 22-Zeilen-Adminprobe mit Dublette und Konflikt bestanden. M013 führt W013 und W014 nach expliziter Rollenzuordnung. Kein Rückschluss aus Firmennamen. [Jahresprüfung ae0145e](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50313225284) in verify und admin bestanden, getrennt von den späteren Änderungen.

### #51 · Aggregate und Fachansichten

[Prüfstand #49](P5A_LW003_JAHRESLAUF.md) und [Fachansichten](P5A_LW_ABNAHME.md). Freigabe mit expliziter Bestätigung, eigener Abschlussdatei und kontrollierten Aggregaten im vorhandenen 04_RELEASE. KA-Marker bleiben unverändert. 185 lokale Kerntests bestanden, darunter abgewiesene private Felder, unvollständiger Schreibvorgang, unveränderte Wiederholung, beschädigte Freigabe und vollständige Wiederherstellung. Sechs Ansichten und 52 Standardplätze mit synthetischen Daten im Browser geprüft. Kein Zwischenpaket.

### #52 · Gemeinsamer Beta.3-Prüfstand

[Native Regression #51](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50321795106) bestanden. [Prüfbereiche und Grenzen](P5A_BETA3.md), [Einzelbelege](P5A_PLAETZE.md). Lokal 188 Kernprüfungen, Typprüfung, Build und Browserfall über alle sieben Ansichten bestanden. Korrekturen an Sicherung, Kartenbeschriftung und Zeitvergleich. Die externe Quellenbelegung, Schutzregel und realer Firmenbetrieb sind nicht abgenommen. Abschließende CI und Paketprüfung separat nachweisen.

### #52 · Navigations- und Updateprüfung

[49647af](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50324832388) bestand die native Offline- und KA-Regression. Der frühere Hinweis unter Geodaten wurde durch den Referenzimport ersetzt. Die Auswahl bleibt im Kennzahlen-Studio. Technischer Zellschutz um kleine Differenzen zwischen bestätigten Lieferbeginnen und Aufträgen ergänzt. 189 lokale Kernprüfungen erfolgreich. [Wiederholbarer Updateversuch](P5A_BETA3.md) mit 0.4.12 und Alpha.3. Abschlussprüfungen auf geändertem Stand erneut erforderlich.

### 18.12.2026 · #49 / #51 / #52 · 0.6.0-beta.3 zur Anwenderabnahme

Geprüfter Programmstand [bb83377](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/commit/bb833773e89c65eddb728cf2b910b38ae6a68717). [Native Jahresprüfung](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50326318646) und [Offline-, REF-, KA- und Updateprüfung](https://github.com/coldmanix-beep/coldmanix-beep-EWD-Dashboard-2.0/actions/runs/50326321946) erfolgreich. 189 Kerntests, sieben Ansichten, beide ZIPs geprüft. [Prüfbericht](P5A_BETA3_PRUEFBERICHT.txt), [Paketprüfung und Prüfsummen](P5A_BETA3_PAKETPRUEFUNG.md) und [Matrix](P5A_LW_ABNAHME.md). Vollpaket und Update liegen in application-core/delivery. Lokale GEO-Quellen, Lizenz- und Schutzregeln, Windows und S: sind extern zu prüfen. Stopp bei Beta.3 zur Anwenderabnahme. Kein Merge oder Produktiv-Go.
