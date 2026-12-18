/** P5 Revision 8: stable reservations, not executable formulas. Source-specific LW definitions are separate from the existing KA registry. */
export type LwMetricId = `LW-M${string}`;
export type LwWidgetId = `LW-W${string}`;
export type LwMetricDefinition={id:LwMetricId;title:string;rule:string;implementation:'observed'|'scenario'|'reserved'|'unavailable'|'disabled';version:1;sources:readonly string[];grain:string;timeBasis:string};
export const lwMetricDefinitions:readonly LwMetricDefinition[] = [
  {
    "id": "LW-M001",
    "title": "Klärfallbestand gesamt",
    "rule": "distinct GPKUWECHSELID im letzten vollständigen freigegebenen Snapshot",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_002"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "letzter beobachteter Snapshot"
  },
  {
    "id": "LW-M002",
    "title": "Technischer Massenklärfallbestand",
    "rule": "distinct GPKUWECHSELID mit FXPROZESSSTATUSID=11002361 bzw. freigegebener technischer Massenklasse",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_002"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "letzter beobachteter Snapshot"
  },
  {
    "id": "LW-M003",
    "title": "Übriger Bestand",
    "rule": "M001 minus M002; nicht gleich operativ",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_002"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "letzter beobachteter Snapshot"
  },
  {
    "id": "LW-M004",
    "title": "Operativer Arbeitsbestand",
    "rule": "Freigegebene operative Klasse, einschließlich aktivem Datenclearing, ohne technischen Massenbestand; Rest unklassifiziert.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_002"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "letzter beobachteter Snapshot"
  },
  {
    "id": "LW-M005",
    "title": "Fristkritische Aufgaben",
    "rule": "Nur bei vorhandenem aktiven Fristfeld und freigegebener Regel. Keine pauschale Fristkennzahl aus Anlagealter.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M006",
    "title": "Vorgangsalter",
    "rule": "Snapshotdatum minus TAG in Kalendertagen; 0-7/8-30/31-90/91-365/>365",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_002"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Snapshotdatum minus TAG"
  },
  {
    "id": "LW-M007",
    "title": "Statusverweildauer",
    "rule": "Nicht verfügbar ohne Status-seit-Zeitpunkt; TAG nicht ersatzweise verwenden.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M008",
    "title": "Hinzugekommene IDs",
    "rule": "Menge B ohne A bei vergleichbaren vollständigen Scopes",
    "implementation": "observed",
    "version": 1,
    "sources": ["LW_002"],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Snapshotvergleich"
  },
  {
    "id": "LW-M009",
    "title": "Entfallene IDs",
    "rule": "Menge A ohne B; nicht als erledigt bezeichnen",
    "implementation": "observed",
    "version": 1,
    "sources": ["LW_002"],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Snapshotvergleich"
  },
  {
    "id": "LW-M010",
    "title": "Weiterhin enthaltene IDs",
    "rule": "Schnittmenge A und B bei gleichem Scope",
    "implementation": "observed",
    "version": 1,
    "sources": ["LW_002"],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Snapshotvergleich"
  },
  {
    "id": "LW-M011",
    "title": "Neue Prozessvorgänge",
    "rule": "distinct GPKUWECHSELID nach TAG, nicht Bearbeitungsleistung",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_003"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Anlagemonat zum Wissensstichtag"
  },
  {
    "id": "LW-M012",
    "title": "Beobachtete Prozessstatus",
    "rule": "M011 gruppiert nach letztem freigegebenen beobachteten Status zum gewählten as-of",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_003"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Anlageperiode / letzter beobachteter Stand bis Wissensstichtag"
  },
  {
    "id": "LW-M013",
    "title": "Fehler/technische Klärfälle nach Status",
    "rule": "Nur freigegebene Statusfehlerklassen; keine EBD-Zuordnung und kein addierter Gesamtwert aus überlappenden Quellen.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_003"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Anlageperiode / letzter beobachteter Stand bis Wissensstichtag"
  },
  {
    "id": "LW-M014",
    "title": "Marktpartner Prozessvolumen",
    "rule": "distinct ID je Rolle/Richtung/Partner; rollenspezifische Summen nicht addieren",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_003"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Anlageperiode / letzter beobachteter Stand bis Wissensstichtag"
  },
  {
    "id": "LW-M015",
    "title": "CRM-Neukundenaufträge",
    "rule": "Eindeutige beobachtete CRMAUFTRAGSID nach CRM-Anlagedatum; bestehende Auswahl nicht stornierter Aufträge, keine Stornofiktion.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "beobachteter Registerstand / Anlagekohorte"
  },
  {
    "id": "LW-M016",
    "title": "Aufträge mit Anmeldevorgang",
    "rule": "distinct CRMAUFTRAGSID mit mindestens einer ANMELDUNG_ID zum as-of",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "Anlagekohorte / Wissensstichtag"
  },
  {
    "id": "LW-M017",
    "title": "Anmeldeversuche",
    "rule": "Eindeutige beobachtete ANMELDUNG_ID, Versuchshistorie nur soweit geliefert/beobachtet.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "ANMELDUNG_ID",
    "timeBasis": "Anlagekohorte des Auftrags / Wissensstichtag"
  },
  {
    "id": "LW-M018",
    "title": "Aufträge mit positiver Anmeldung",
    "rule": "Distinct CRMAUFTRAGSID mit AA_STATUS_ID 11003237 oder 11000480 zum Wissensstichtag.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "Anlagekohorte / Wissensstichtag"
  },
  {
    "id": "LW-M019",
    "title": "Anmeldequote",
    "rule": "M018 / M015 in gleicher Auftragskohorte, Scope und Wissensstand; Reife/Abdeckung anzeigen.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "M018 / M015",
    "timeBasis": "gleiche Anlagekohorte / Wissensstichtag"
  },
  {
    "id": "LW-M020",
    "title": "Aufträge ohne Anmeldevorgang",
    "rule": "M015 minus M016 bei identischer Kohorte",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "Anlagekohorte / Wissensstichtag"
  },
  {
    "id": "LW-M021",
    "title": "Altlieferantenkündigung",
    "rule": "Flag ALTLIEFKUENDIGUNG, Geschäftsvorfall und vorhandene KUENDIGUNG_ID; fehlend nur bei bestätigter Erforderlichkeit.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "Anlagekohorte / Wissensstichtag"
  },
  {
    "id": "LW-M022",
    "title": "CRM-Kündigungsvorgänge",
    "rule": "Distinct CRMAUFTRAGSID mit CRM_KATEGORIE=E02; kein tatsächlicher Kundenverlust.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_006"
    ],
    "grain": "CRMAUFTRAGSID E02",
    "timeBasis": "beobachteter Registerstand"
  },
  {
    "id": "LW-M023",
    "title": "CRM-Kündigung nach Grund",
    "rule": "M022 nach normalisiertem CRM_GRUND (Rohcode); keine EBD-Auswertung.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_006"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "Anlageperiode / letzter beobachteter Stand bis Wissensstichtag"
  },
  {
    "id": "LW-M024",
    "title": "Eingehende Kündigungs-/sonstige Vorgänge",
    "rule": "Distinct GPKUWECHSELID; IST_KUENDIGUNG=1 separat von anderen Eingangsvorgängen; Geo-Zeilen nicht zählen.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_007"
    ],
    "grain": "GPKUWECHSELID",
    "timeBasis": "beobachteter Registerstand"
  },
  {
    "id": "LW-M025",
    "title": "Eingehende Informationsmeldungen",
    "rule": "Distinct GPKUWECHSELID mit freigegebener Informationsmeldungsregel nach PI/Transaktionsgrund.",
    "implementation": "observed",
    "version": 1,
    "sources": ["LW_007"],
    "grain": "GPKUWECHSELID",
    "timeBasis": "Anlageperiode und Wissensstand"
  },
  {
    "id": "LW-M026",
    "title": "Antwort erforderlich und überfällig",
    "rule": "Antwortpflicht, aktive Frist und Antwort fachlich belegt; leere Referenz-ID allein reicht nicht.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M027",
    "title": "Lieferbeginne nach bestätigtem Termin",
    "rule": "Maßgeblicher Lieferbeginn gemäß bestätigtem Termin: M018 plus gültiges AA_GEMELDETER_BEGINN bis Stichtag, distinct Aufträge nach Lieferterminperiode. Kein unabhängiger Ist-Nachweis.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "bestätigter Liefertermin bis Wissensstichtag"
  },
  {
    "id": "LW-M028",
    "title": "Tatsächliche Lieferenden",
    "rule": "Maßgebliches Lieferende nur bei fachlich bestätigtem Enddatum der eigenen Versorgung. LW_006 ohne Enddatum; LW_007 ANTWORT_ENDE Kandidat.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M029",
    "title": "Netto-Versorgungszugang",
    "rule": "Als vollständiger Versorgungssaldo nicht verfügbar. Nur vergleichbare bestätigte Beginne/Enden ggf. Teilbilanz. Auftragssaldo erhält neue ID.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M030",
    "title": "Aktiver Versorgungsbestand",
    "rule": "Nicht verfügbar; kein zusätzlicher Export gefordert.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M031",
    "title": "Jahresverbrauch Portfolio",
    "rule": "Nicht verfügbar; kein zusätzlicher Export gefordert.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M032",
    "title": "Jahresverbrauch netto zu/ab",
    "rule": "Nicht verfügbar; kein zusätzlicher Export gefordert.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M033",
    "title": "Ist-Prozessabschlüsse",
    "rule": "Nicht verfügbar ohne echte Abschlussereignisse. Beobachteter Status ist kein Abschlussereignis.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M034",
    "title": "Ist-Zufluss operative Aufgaben",
    "rule": "Nur bei geeigneter tatsächlicher Eintrittshistorie; sonst Szenariozufluss.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M035",
    "title": "Plan-Kapazität Stück",
    "rule": "VZÄ × Arbeitstage × produktiver Anteil × Fälle je produktivem VZÄ-Tag",
    "implementation": "scenario",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M036",
    "title": "Plan-Arbeitsstunden",
    "rule": "Summe(Bestand/Zufluss je Gruppe × Minuten pro Fall)/60",
    "implementation": "scenario",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M037",
    "title": "Plan-Personalbedarf",
    "rule": "benötigte Stunden / verfügbare produktive Stunden je VZÄ; Zielabbau je Monat",
    "implementation": "scenario",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M038",
    "title": "Plan-Bestandsverlauf",
    "rule": "max(0, Bestand+Zufluss-min(Bestand+Zufluss,Kapazität)); nur klassifizierter Bestand oder Szenariowert",
    "implementation": "scenario",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M039",
    "title": "Geo-Zuordnungsquote",
    "rule": "Eindeutige geografische Zuordnung / distinct fachliche Einheiten; formale PLZ-Gültigkeit, PLZ-Referenztreffer, exakter Orts-/Gemeindetreffer und Konflikt unterscheiden.",
    "implementation": "reserved",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M040",
    "title": "Import- und Zeitraumabdeckung",
    "rule": "vollständig/teilweise/fehlend/echte Null aus freigegebenem Manifest; keine Inferenz aus min/max",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_002",
      "LW_003",
      "LW_005",
      "LW_006",
      "LW_007"
    ],
    "grain": "Liefermanifest",
    "timeBasis": "Quellstichtag"
  },
  {
    "id": "LW-M041",
    "title": "Bestätigte Lieferbeginne aus Auftragskohorte",
    "rule": "Bestätigte Lieferbeginne bis Stichtag nach ursprünglicher Auftragskohorte; kein tatsächlicher Kundenbestand.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "ursprüngliche Anlagekohorte / bestätigter Termin"
  },
  {
    "id": "LW-M042",
    "title": "Geplante bestätigte Lieferbeginne",
    "rule": "AA_STATUS_ID in freigegebenen IDs, AA_GEMELDETER_BEGINN nach Stichtag; distinct CRMAUFTRAGSID.",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRMAUFTRAGSID",
    "timeBasis": "bestätigter Termin nach Wissensstichtag"
  },
  {
    "id": "LW-M043",
    "title": "Aktive Kunden",
    "rule": "Nicht verfügbar; keine zusätzliche Quelle als Pflicht.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M044",
    "title": "Abwanderungsrate",
    "rule": "Nicht verfügbar ohne vergleichbaren tatsächlichen Anfangsbestand und Abgänge.",
    "implementation": "unavailable",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M045",
    "title": "Plan-Produktivstunden",
    "rule": "VZÄ × Arbeitstage × Sollstunden je VZÄ-Tag × produktiver Anteil; Abwesenheiten nur einmal",
    "implementation": "scenario",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M046",
    "title": "EBD-Auswertung (reserviert)",
    "rule": "Gesperrt; keine Anwenderberechnung, Darstellung, Filter, Tooltip oder Export.",
    "implementation": "disabled",
    "version": 1,
    "sources": [],
    "grain": "noch nicht freigegebene Formel",
    "timeBasis": "noch nicht freigegebene Zeitbasis"
  },
  {
    "id": "LW-M047",
    "title": "Abgelehnte Anmeldeversuche",
    "rule": "Nur beobachtete ANMELDUNG_ID mit fachlich freigegebenem negativem Rohstatus; keine EBD-Regel, keine vollständige Versuchshistorie.",
    "implementation": "observed",
    "version": 1,
    "sources": ["LW_005"],
    "grain": "ANMELDUNG_ID",
    "timeBasis": "Anlageperiode und Wissensstand"
  },

  {
    "id": "LW-M048",
    "title": "Auftragssaldo",
    "rule": "LW005 minus E02-LW006 bei gleichem Zeitraum und Quelltag",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005",
      "LW_006"
    ],
    "grain": "CRM-Aufträge",
    "timeBasis": "Anlageperiode / Wissensstichtag"
  },
  {
    "id": "LW-M049",
    "title": "Regionale Abmeldeaufträge",
    "rule": "E02 nach geprüfter Ortszuordnung",
    "implementation": "reserved",
    "version": 1,
    "sources": [
      "LW_006"
    ],
    "grain": "CRM-Aufträge",
    "timeBasis": "Anlageperiode / Wissensstichtag"
  },
  {
    "id": "LW-M050",
    "title": "Wettbewerbsaktivität",
    "rule": "E03-Altlieferanten und LW007-Kündigungseingänge getrennt nach Rohbezeichnungen, ohne Verknüpfung oder addierten Gesamtwert",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005",
      "LW_007"
    ],
    "grain": "getrennte Quell-IDs",
    "timeBasis": "Anlageperiode / Wissensstichtag"
  },
  {
    "id": "LW-M051",
    "title": "Kohortenalter",
    "rule": "Kalendertage seit Auftragsanlage zum Wissensstand",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRM-Aufträge",
    "timeBasis": "Anlageperiode / Wissensstichtag"
  },
  {
    "id": "LW-M052",
    "title": "Laufzeitverteilung",
    "rule": "Nur explizit belegte Zeitpaare, keine Versand-SLA",
    "implementation": "observed",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRM-Aufträge",
    "timeBasis": "Anlageperiode / Wissensstichtag"
  },
  {
    "id": "LW-M053",
    "title": "Lieferbeginnrisiko",
    "rule": "Nur mit bestätigter Risikoregel",
    "implementation": "reserved",
    "version": 1,
    "sources": [
      "LW_005"
    ],
    "grain": "CRM-Aufträge",
    "timeBasis": "Anlageperiode / Wissensstichtag"
  }

];
export const lwWidgetReservations:readonly {id:LwWidgetId;title:string;metrics:readonly LwMetricId[];disabled:boolean}[] = [
  {
    "id": "LW-W001",
    "title": "Klärfallbestand",
    "metrics": [
      "LW-M001"
    ],
    "disabled": false
  },
  {
    "id": "LW-W002",
    "title": "Bestandsentwicklung",
    "metrics": [
      "LW-M001",
      "LW-M002",
      "LW-M004"
    ],
    "disabled": false
  },
  {
    "id": "LW-W003",
    "title": "Bestandsüberleitung",
    "metrics": [
      "LW-M001",
      "LW-M008",
      "LW-M009",
      "LW-M010"
    ],
    "disabled": false
  },
  {
    "id": "LW-W004",
    "title": "Vorgangsalter",
    "metrics": [
      "LW-M006"
    ],
    "disabled": false
  },
  {
    "id": "LW-W005",
    "title": "Klärfälle nach Prozessstatus",
    "metrics": [
      "LW-M001"
    ],
    "disabled": false
  },
  {
    "id": "LW-W006",
    "title": "Fristkritische Fälle",
    "metrics": [
      "LW-M005"
    ],
    "disabled": false
  },
  {
    "id": "LW-W007",
    "title": "Operativer Arbeitsbestand",
    "metrics": [
      "LW-M004"
    ],
    "disabled": false
  },
  {
    "id": "LW-W008",
    "title": "Technischer Massenbestand und übriger Bestand",
    "metrics": [
      "LW-M002",
      "LW-M003"
    ],
    "disabled": false
  },
  {
    "id": "LW-W009",
    "title": "Neu angelegte Prozessvorgänge",
    "metrics": [
      "LW-M011"
    ],
    "disabled": false
  },
  {
    "id": "LW-W010",
    "title": "Prozessaufkommen nach Wochentag",
    "metrics": [
      "LW-M011"
    ],
    "disabled": false
  },
  {
    "id": "LW-W011",
    "title": "Beobachtete Prozessstatus",
    "metrics": [
      "LW-M012"
    ],
    "disabled": false
  },
  {
    "id": "LW-W012",
    "title": "Fehler nach Prüfidentifikator",
    "metrics": [
      "LW-M013"
    ],
    "disabled": false
  },
  {
    "id": "LW-W013",
    "title": "Fehler nach Netzbetreiber",
    "metrics": [
      "LW-M013"
    ],
    "disabled": false
  },
  {
    "id": "LW-W014",
    "title": "Fehler nach Lieferant",
    "metrics": [
      "LW-M013"
    ],
    "disabled": false
  },
  {
    "id": "LW-W015",
    "title": "Neukundenaufträge",
    "metrics": [
      "LW-M015"
    ],
    "disabled": false
  },
  {
    "id": "LW-W016",
    "title": "Neukundenstufen (gleiche Auftragskohorte)",
    "metrics": [
      "LW-M015",
      "LW-M018",
      "LW-M041"
    ],
    "disabled": false
  },
  {
    "id": "LW-W017",
    "title": "Bestätigte Anmeldung und Quote",
    "metrics": [
      "LW-M018",
      "LW-M019"
    ],
    "disabled": false
  },
  {
    "id": "LW-W018",
    "title": "Altlieferanten nach Aufträgen",
    "metrics": [
      "LW-M015"
    ],
    "disabled": false
  },
  {
    "id": "LW-W019",
    "title": "Tarifentwicklung",
    "metrics": [
      "LW-M015"
    ],
    "disabled": false
  },
  {
    "id": "LW-W020",
    "title": "Anmeldeablehnungen (freigegebene Rohstatusregeln)",
    "metrics": [
      "LW-M047"
    ],
    "disabled": false
  },
  {
    "id": "LW-W021",
    "title": "CRM-Kündigungsvorgänge",
    "metrics": [
      "LW-M022"
    ],
    "disabled": false
  },
  {
    "id": "LW-W022",
    "title": "CRM-Kündigungs- und Abmeldegründe",
    "metrics": [
      "LW-M023"
    ],
    "disabled": false
  },
  {
    "id": "LW-W023",
    "title": "Eingänge und Informationsmeldungen",
    "metrics": [
      "LW-M024",
      "LW-M025"
    ],
    "disabled": false
  },
  {
    "id": "LW-W024",
    "title": "Eingänge nach Transaktionsgrund (roh)",
    "metrics": [
      "LW-M024"
    ],
    "disabled": false
  },
  {
    "id": "LW-W025",
    "title": "Abwanderungsziele nur bei belastbarer Relation",
    "metrics": [
      "LW-M028"
    ],
    "disabled": false
  },
  {
    "id": "LW-W026",
    "title": "Netto-Versorgungszugang",
    "metrics": [
      "LW-M029"
    ],
    "disabled": false
  },
  {
    "id": "LW-W027",
    "title": "Wochen-/Monats-/Jahresvergleich (getrennte Skalen)",
    "metrics": [
      "LW-M011",
      "LW-M015",
      "LW-M022",
      "LW-M024"
    ],
    "disabled": false
  },
  {
    "id": "LW-W028",
    "title": "Arbeitslast / Bestandsprognose",
    "metrics": [
      "LW-M034",
      "LW-M038"
    ],
    "disabled": false
  },
  {
    "id": "LW-W029",
    "title": "Personalbedarf VZÄ",
    "metrics": [
      "LW-M037"
    ],
    "disabled": false
  },
  {
    "id": "LW-W030",
    "title": "Rückstandsabbau-Simulator",
    "metrics": [
      "LW-M035",
      "LW-M036",
      "LW-M037",
      "LW-M038",
      "LW-M045"
    ],
    "disabled": false
  },
  {
    "id": "LW-W031",
    "title": "EBD-Klassifizierungsqualität (reserviert, deaktiviert)",
    "metrics": [
      "LW-M046"
    ],
    "disabled": true
  },
  {
    "id": "LW-W032",
    "title": "Importabdeckung und Datenqualität",
    "metrics": [
      "LW-M040"
    ],
    "disabled": false
  },
  {
    "id": "LW-W033",
    "title": "Tatsächliche Zu- und Abgänge",
    "metrics": [
      "LW-M027",
      "LW-M028",
      "LW-M029"
    ],
    "disabled": false
  },
  {
    "id": "LW-W034",
    "title": "Regionale Neukundenaufträge",
    "metrics": [
      "LW-M015",
      "LW-M039"
    ],
    "disabled": false
  },
  {
    "id": "LW-W035",
    "title": "Aktiver Versorgungsbestand und Jahresverbrauch (Layerwechsel)",
    "metrics": [
      "LW-M030",
      "LW-M031"
    ],
    "disabled": false
  },
  {
    "id": "LW-W036",
    "title": "Regionale Zu-/Abgänge (Layerwechsel)",
    "metrics": [
      "LW-M027",
      "LW-M028",
      "LW-M029"
    ],
    "disabled": false
  },
  {
    "id": "LW-W037",
    "title": "Geo-Zuordnungsqualität",
    "metrics": [
      "LW-M039"
    ],
    "disabled": false
  },
  {
    "id": "LW-W038",
    "title": "Aktive Versorgungseinheiten und Kunden (getrennt)",
    "metrics": [
      "LW-M030",
      "LW-M043"
    ],
    "disabled": false
  },
  {
    "id": "LW-W039",
    "title": "Jahresverbrauch Bestand und Bewegung getrennt",
    "metrics": [
      "LW-M031",
      "LW-M032"
    ],
    "disabled": false
  },
  {
    "id": "LW-W040",
    "title": "Tatsächliche Prozessabschlüsse",
    "metrics": [
      "LW-M033"
    ],
    "disabled": false
  },
  {
    "id": "LW-W041",
    "title": "Verweildauer im Status",
    "metrics": [
      "LW-M007"
    ],
    "disabled": false
  },
  {
    "id": "LW-W042",
    "title": "Anmeldeversuche und Aufträge mit/ohne Anmeldung",
    "metrics": [
      "LW-M016",
      "LW-M017",
      "LW-M020"
    ],
    "disabled": false
  },
  {
    "id": "LW-W043",
    "title": "Altlieferantenkündigung – erforderlich / vorhanden",
    "metrics": [
      "LW-M021"
    ],
    "disabled": false
  },
  {
    "id": "LW-W044",
    "title": "Prozessvolumen nach Marktpartnerrolle",
    "metrics": [
      "LW-M014"
    ],
    "disabled": false
  },
  {
    "id": "LW-W045",
    "title": "Überfällige erforderliche Antworten",
    "metrics": [
      "LW-M026"
    ],
    "disabled": false
  },
  {
    "id": "LW-W046",
    "title": "Geplante Lieferbeginne",
    "metrics": [
      "LW-M042"
    ],
    "disabled": false
  },
  {
    "id": "LW-W047",
    "title": "Abwanderungsrate",
    "metrics": [
      "LW-M044"
    ],
    "disabled": false
  },
  {
    "id": "LW-W048",
    "title": "Regionale Top-Orte (freigegebenes Geo-Matching)",
    "metrics": [
      "LW-M015"
    ],
    "disabled": false
  },
  {
    "id": "LW-W049",
    "title": "Kapazität Stück und Stunden (getrennt)",
    "metrics": [
      "LW-M035",
      "LW-M045"
    ],
    "disabled": false
  }
];
export function checkLwCatalog(existing:readonly string[]=[]){const ids=new Set(existing);for(const d of [...lwMetricDefinitions,...lwWidgetReservations]){if(ids.has(d.id))throw Error('Doppelte Registry-ID '+d.id);ids.add(d.id);}const m=new Set(lwMetricDefinitions.map(d=>d.id));if(lwWidgetReservations.some(w=>w.metrics.some(id=>!m.has(id))))throw Error('Unbekannte Kennzahlreferenz.');return {metrics:lwMetricDefinitions.length,widgets:lwWidgetReservations.length};}

