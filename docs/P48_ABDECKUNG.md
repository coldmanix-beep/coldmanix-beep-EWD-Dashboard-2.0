# Nachweismatrix 0.4.8

Die bisherige 65-Widget-Matrix in P47_ABDECKUNG.md bleibt maßgeblich; keine zusätzliche fachliche Kennzahl als fertig erklärt. Die sechs bestehenden KA-Bereiche, Profilregeln, Finanzdefinition, Filter und Gruppierungen bleiben erhalten.

| Anforderung Issue #25 | Umsetzung / Nachweis |
|---|---|
| Vier lange Namen BASE/regulär, Datum, Case, Kopiensuffixe | Zentraler identifyExport; export-contract.test.cjs |
| Datumslose BASE, Typwiderspruch, Mischtyp, leere BASE | Verständliche Zurückweisung bzw. echte leere Beobachtung; Unit- und Browsertest |
| Mehrjähriges Rechnungsregister, Überschneidungen, alte Nachlieferung | output/ledger unverändert chronologisch; unabhängige Sollwerte in Vertrags- und Browsertest |
| Snapshots / Planstände, keine Doppelzählung | Identische Bytes an verschiedenen Tagen sind eigene Beobachtungen; keine künstlichen Wochen; Tests |
| Zeitrollen und beobachtete Abdeckung | Private Delivery v1, öffentlicher Cube 3, Anzeige im Admin/Viewer; Min/Max ist kein Vollständigkeitsbeweis |
| Laufend ohne BASE, späte BASE, Wiederholung, Konflikt | Echter Ein-Ordner-Ablauf mit synthetischen Quellen und erhaltener letzter Freigabe |
| Archiv und Quellunabhängigkeit | Verifizierte Archivkopie/Beleg/Partition; Entfernung nur bei bestätigter Exklusivität; neue Berechnung ohne Original-CSV |
| Bestandsschutz 0.4.7 | Echtes altes ZIP lädt synthetische Daten/Freeze; Update prüft alte Daten-/Releasebytes unverändert, alle sechs Bereiche und alte Version |
| Große BASE, mehrjährige Historie | P48_BASE_PERFORMANCE.json, P48_PERFORMANCE.json und großer Browserbericht; feste Schutzgrenzen |
| Kachelschriften | Shared metric-fit/CSS; sechs Bereiche mit 100/125 %, schmale 140-px-Kacheln bis 200 % und vollständige lange Zahlen |
| Zukünftige Fachboards | Verbindlicher gemeinsamer Exportvertrag/AGENTS/Auftragsrahmen; keine fachliche Umsetzung LW/MAKO/SDK/FM/NA/DA |
| Voll-/Updatepaket | Acht Betriebsordner, START_HIER, acht Offline-Prüfschritte, synthetische BASE-Dateien, Quellcode, SHA-256 |
| Native Firmenprüfung | Extern offen: Windows-Dateistart, native Ordnerrechte, SMB, ACL, Mehrleser, realer Import und lokale fachliche Abnahme |

P5 und Produktivfreigabe bleiben gesperrt. Kein offener externer Prüfschritt wird als bestanden dargestellt.
