# Arbeitsstand zu Issue #23

Basis ist der geprüfte Kopf von PR #22 bei 014c0dd1a119e493b293b810b434edff9bf56f26.

Die erste Änderung ergänzt die Finanzberechnung v2 im vorhandenen Rechnungsregister. Gesamtbeträge einschließlich Nullbeträgen und unklassifizierten Rechnungen werden unabhängig vom Restbetrag erfasst. Forderungen verwenden den negierten signierten Restbetrag, Guthaben den signierten Restbetrag. Unerwartete Vorzeichen und fehlende Restbeträge erhalten eigene Qualitätszähler. Die bisherige explizite Finanzregel v1 bleibt auswertbar.

Der neue synthetische Sollwerttest und 14 bestehende fachliche Tests sind bestanden. TypeScript-Prüfung und Build sind erfolgreich. Die Berechnung v2 ist noch nicht mit dem normalen Admin- und Veröffentlichungsablauf verbunden.

Offen bleiben die automatische Profilübernahme, dynamische genehmigte Kategorien, kombinierte Filter, exakte beliebige Zeitpopulationen, zweifache Gruppierungen, Fachboard-Optimierung, vollständige Regression sowie das Lieferpaket 0.4.7. Dieser Arbeitsstand ist ein Entwicklungsentwurf. Die vollständige 0.4.7-Lieferung steht aus. P5 bleibt gesperrt.
