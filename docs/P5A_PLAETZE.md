# Sieben Ansichten · Browserprüfung je Standardplatz

Test „publish approved aggregates“ in application-core/test/lw-alpha2-browser.test.cjs. Der Test vergleicht pro Platz den genannten Textausschnitt nach Entfernung von Infozeichen und Vereinheitlichung der Leerzeichen. Gleiche Widgets in mehreren Ansichten werden einzeln kontrolliert. W031 ist deaktiviert und ohne Platz. Die gesonderte Rasterprüfung steht in der [Matrix](P5A_LW_ABNAHME.md).

Quelle und Schlüssel laut [Kennzahlprüfung](P5A_KPI_PRUEFUNG.md). Die Ausschnitte sind Regressionswerte aus dem synthetischen Erstlauf. Die unabhängigen Mengenkontrollen stehen in der Kennzahlprüfung. Hier gilt die separate Browserkohorte mit zwei Klärfällen, drei Prozessen, sechs Aufträgen, fünf E02 und sechs LW007-Eingängen. REF 101 für LW002 operativ, kein freigegebener LW003-Fehler, Regelstand 2, alle Sparten und Gesellschaften, Anlagejahr 2026 gegen Februar bis Dezember, Wissen bis 31.12.2026. GEO-Testregel TEST-2, erste Referenz. Weitere Prüfungen zu M013 und Rollen separat in der Matrix. Eine belegte Sperre ist kein fachlicher Positivwert.

| Ansicht | Widget | Soll | Sichtbarer Ausschnitt |
|---|---|---|---|
| management | LW-W001 | gesamt · 2 | gesamt · 2 |
| management | LW-W007 | Arbeitsbestand · 1 | Arbeitsbestand · 1 |
| management | LW-W008 | Massenklärfallbestand 1 | Massenklärfallbestand 1 |
| management | LW-W009 | 01.2026 1 02.2026 2 | 01.2026 1 02.2026 2 |
| management | LW-W015 | Neukundenaufträge · 6 | Neukundenaufträge · 6 |
| management | LW-W021 | 01.2026 5 | 01.2026 5 |
| management | LW-W026 | Als vollständiger Versorgungssaldo nicht | Als vollständiger Versorgungssaldo nicht |
| management | LW-W027 | 01.2026 · 1 02.2026 · 2 | 01.2026 · 1 02.2026 · 2 |
| management | LW-W032 | LW_002 1 LW_003 1 LW_005 1 LW_006 1 LW_007 1 | LW_002 1 LW_003 1 LW_005 1 LW_006 1 LW_007 1 |
| management | LW-W033 | bestätigtem Termin 6 | bestätigtem Termin 6 |
| management | LW-W038 | Nicht verfügbar | Nicht verfügbar |
| management | LW-W039 | Nicht verfügbar | Nicht verfügbar |
| clarification | LW-W001 | gesamt · 2 | gesamt · 2 |
| clarification | LW-W002 | gesamt · 2 | gesamt · 2 |
| clarification | LW-W003 | Hinzugekommene IDs · Nicht verfügbar | Hinzugekommene IDs · Nicht verfügbar |
| clarification | LW-W004 | 91–365 2 | 91–365 2 |
| clarification | LW-W005 | 101 1 11002361 1 | 101 1 11002361 1 |
| clarification | LW-W006 | Nur bei vorhandenem aktiven Fristfeld | Nur bei vorhandenem aktiven Fristfeld |
| clarification | LW-W007 | Arbeitsbestand · 1 | Arbeitsbestand · 1 |
| clarification | LW-W008 | Massenklärfallbestand 1 | Massenklärfallbestand 1 |
| clarification | LW-W041 | Nicht verfügbar ohne Status-seit-Zeitpunkt | Nicht verfügbar ohne Status-seit-Zeitpunkt |
| process | LW-W009 | 01.2026 1 02.2026 2 | 01.2026 1 02.2026 2 |
| process | LW-W010 | Mo 1 Di 1 Sa 1 | Mo 1 Di 1 Sa 1 |
| process | LW-W011 | 101 2 102 1 | 101 2 102 1 |
| process | LW-W012 | Nicht verfügbar | Nicht verfügbar |
| process | LW-W013 | Nicht verfügbar | Nicht verfügbar |
| process | LW-W014 | Nicht verfügbar | Nicht verfügbar |
| process | LW-W040 | Nicht verfügbar ohne echte Abschlussereignisse | Nicht verfügbar ohne echte Abschlussereignisse |
| process | LW-W044 | SENDER · Unbekannt 3 | SENDER · Unbekannt 3 |
| process | LW-W045 | Antwortpflicht, aktive Frist | Antwortpflicht, aktive Frist |
| acquisition | LW-W015 | Neukundenaufträge · 6 | Neukundenaufträge · 6 |
| acquisition | LW-W016 | CRM-Neukundenaufträge 6 | CRM-Neukundenaufträge 6 |
| acquisition | LW-W017 | Anmeldequote · 100 % | Anmeldequote · 100 % |
| acquisition | LW-W018 | Nicht zugeordnet 6 | Nicht zugeordnet 6 |
| acquisition | LW-W019 | 01.2026 · Nicht zugeordnet 6 | 01.2026 · Nicht zugeordnet 6 |
| acquisition | LW-W020 | Abgelehnte Anmeldeversuche · Keine Daten | Abgelehnte Anmeldeversuche · Keine Daten |
| acquisition | LW-W042 | Anmeldeversuche 6 | Anmeldeversuche 6 |
| acquisition | LW-W043 | E03 / Flag unbekannt / keine ID beobachtet 6 | E03 / Flag unbekannt / keine ID beobachtet 6 |
| cancellation | LW-W021 | 01.2026 5 | 01.2026 5 |
| cancellation | LW-W022 | Z01 5 | Z01 5 |
| cancellation | LW-W023 | Informationsmeldungen · Nicht verfügbar | Informationsmeldungen · Nicht verfügbar |
| cancellation | LW-W024 | Z01 6 | Z01 6 |
| cancellation | LW-W025 | LW_006 ohne Enddatum | LW_006 ohne Enddatum |
| cancellation | LW-W026 | Als vollständiger Versorgungssaldo nicht | Als vollständiger Versorgungssaldo nicht |
| cancellation | LW-W033 | bestätigtem Termin 6 | bestätigtem Termin 6 |
| cancellation | LW-W047 | Nicht verfügbar ohne vergleichbaren tatsächlichen Anfangsbestand | Nicht verfügbar ohne vergleichbaren tatsächlichen Anfangsbestand |
| geo | LW-W034 | 2 sichtbare Positionen | 2 sichtbare Positionen |
| geo | LW-W035 | Nicht verfügbar | Nicht verfügbar |
| geo | LW-W036 | Testort · 1 | Testort · 1 |
| geo | LW-W037 | M039 100 % von 6 | M039 100 % von 6 |
| geo | LW-W048 | Testort · 4 | Testort · 4 |
| staffing | LW-W028 | Monat 1 0 | Monat 1 0 |
| staffing | LW-W029 | 0 VZÄ | 0 VZÄ |
| staffing | LW-W030 | Operative Fälle: 1 | Operative Fälle: 1 |
| staffing | LW-W040 | Nicht verfügbar ohne echte Abschlussereignisse | Nicht verfügbar ohne echte Abschlussereignisse |
| staffing | LW-W046 | Keine belegte Verteilung | Keine belegte Verteilung |
| staffing | LW-W049 | 240 Stück 120 produktive Stunden | 240 Stück 120 produktive Stunden |
