# P5A 0.6.0-alpha.1 – technischer Prüfbuild / lokale Abnahme

Basis: 0.4.12, Git-Commit 3c0f211fc4f5ed886fa3ee0552decefbc8b38fe8. Issue #43. Freigabe ausschließlich für Alpha.1. Alter 0.5-Strang und P6 verworfen; Alpha.2, spätere Stufen und Produktion gesperrt.

## Umfang

- Arbeitsstände 01–03: gemeinsame CSV-Engine, fünf LW-Profile und die expliziten LW_007-Altversionen, inkrementelle SHA-256-Prüfung, private Worker-Vorschau, native REF_001-Auflösung, Beziehungen, Datums-/GEO-Kontrollwerte und fachliche Geltungsbereiche. Die ursprüngliche KA-Fachlogik bleibt unverändert.
- Arbeitsstand 04: optionale private Originalbyte-Bereitstellung im vorhandenen Datenordner. 1-MiB-Teilobjekte mit Integritätsschutz, bestätigter Abschlussbeleg, idempotenter erneuter Import desselben Quelltags/Hashes; Konflikte bleiben zurückgestellt. Keine Rohdatenlöschung, kein LW-Aktivregister, keine LW-Kennzahlen und keine Veröffentlichung. Abgebrochene Teilobjekte zählen nicht als abgeschlossen. Vollständige Sicherung und Wiederherstellung verifizierter Belege; nicht bestätigte Teile sind kein Sicherungsbestand. Originaldateien behalten. Exklusiver Admin-Schreibzugriff bleibt Voraussetzung.
- Alpha.1-Prüfversion, ZIP-Gesamtpaket und Programmupdate ohne Test-CSV, Testdatenbank oder alte ZIP-Dateien. Die enthaltene UPDATE.html ist maßgeblich; kein manuelles Patchen durch Anwender.

## Prüfungen und Grenzen

Die bisherige 0.4.12-Basis und Arbeitsstand 03 wurden nativ auf GitHub Actions (Ubuntu 22.04, gesperrte Toolchain, Chromium-Sandbox aktiv) erfolgreich gebaut und typgeprüft. Jeweils 91 bestehende Kern-/Fachtests und der REF_001-Browsertest erfolgreich; Arbeitsstand 03 zusätzlich 31 Alpha.1-Tests und synthetischer 195,83-MiB-Vorschau-Lasttest. Arbeitsstand 04: lokal 39 Alpha.1-Tests einschließlich privater Bereitstellung sowie 91 vorhandene Tests mit alternativer TypeScript-Transpilation. Native Endprüfung der 04-Änderungen und Paketprüfung erfolgen im technischen CI-Zweig; maßgeblich sind die tatsächlichen Ergebnisse des zugehörigen GitHub-Laufs, nicht diese Vorab-Aufstellung.

Die lokal genehmigte Echtdaten-Abnahme ist offen. Der synthetische Test ersetzt weder Windows/Edge/Chrome mit echtem Datei-/Ordnerdialog, noch SMB, NTFS-ACL, tatsächliche zehn Leser oder den großen LW_003-Jahres-BASE. Keine Netzlaufwerk-Garantie. Staging ist Originalbereitstellung, keine fertige fachliche Datenintegration oder rollierender Import. Konfliktbereinigung und fachliche Normalpartitionen werden erst in der nächsten freigegebenen Stufe umgesetzt.
