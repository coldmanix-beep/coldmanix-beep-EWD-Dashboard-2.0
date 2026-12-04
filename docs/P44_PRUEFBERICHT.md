# 0.4.4 · Überfällige Aufträge und Buchungsdaten

Die Bestandsansichten verwenden den letzten erfassten Snapshot im gewählten Kalenderzeitraum und behalten das bisherige Verhalten beim freien Datumsbereich. Unter „Vergleichsstand“ sind erfasste frühere Stichtage auswählbar. Eine Bestandsdifferenz sagt allein nichts über die zu- und abgegangenen Einzelaufträge oder erfolgreiche Buchung. Die identitäts- und zeitgeprüften Beziehungen zu KA_001 und KA_006 bleiben separat sichtbar.

Für KA_003 zählt die Engine eindeutige Aufträge und Verträge. Die mittlere Fristüberschreitung stammt aus dem Feld „Überfällig Am“ und dem Snapshot-Stichtag. Negative Werte, fehlende Termine und gelieferte Fristabweichungen stehen daneben. „Gesperrte Aufträge“ bleibt Teil des Gesamtbestands. „Planmonate und Planvergleich“ zeigt Monats- und Jahressummen aus geliefertem `Abrechnungsmonat` in der Form JJJJ-MM. Ungültige oder anderweitige Formate sind als fehlende Zuordnung sichtbar. Die Summe der erkannten und unbekannten Monate muss dem erfassten Bestand entsprechen.

In der Planübersicht steht das Gewicht aus KA_005 neben der Zahl der überfälligen Aufträge, falls die hinterlegte Planversion am gewählten Bestandsstichtag bereits vorlag. Die Auswertung weist ungeeignete Pläne aus. Ein individueller Soll-Ist-Abgleich ist aus diesen Quellen fachlich offen.

KA_006 verfolgt Statuswechsel an der Rechnungs-ID. Dieselbe Rechnung kann zwischen Statusgruppen wechseln und bleibt Teil des Bestands. Für jeden Status muss Anfang plus Zugang und Wechsel hinein abzüglich Abgang und Wechsel hinaus den Endbestand ergeben. Fehlerklassen je Export verwenden lokal bestätigte Zuordnungen. Die Klassen zeigen Bestand, Bewegungen, bekannte Verträge, Anteil und durchschnittliche Liegetage. Originaltexte und Identifikatoren bleiben im privaten Datenordner. Gesellschaften, Vertragsversionen und Rechnungsarten sind zusätzlich als getrennte Gruppenauswertungen sichtbar. Unbestätigte Zuordnungen bleiben erkennbar.

## REDTEAM und offene Punkte

Fachlich offene Kreuzanalysen mehrerer Gruppenmerkmale sind als solche zu behandeln. Fehlerklasse nach mehreren Merkmalen, gruppenübergreifend ermittelte Vertragszahlen sowie exportierbare Detaildiagramme für alle Planzeilen bleiben offen. Die Bilanz und die Ableitungen enthalten keine Annahme über erfolgreiche Erledigung nach einem Bestandsabgang. Die Cloud-Prüfung verwendet ausschließlich synthetische Testdateien. Ein betrieblich bestätigter Netzlaufwerks- oder Rechte-Test steht aus.
