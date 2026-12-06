var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// ../../../tmp/ewd-050-parser-8HRuSc/QUELLCODE/application-core/src/ka/schema.ts
var schema_exports = {};
__export(schema_exports, {
  adapters: () => adapters,
  addAmounts: () => addAmounts,
  cell: () => cell2,
  csvLimit: () => csvLimit,
  identity: () => identity,
  isoDate: () => isoDate,
  kaTypes: () => kaTypes,
  localDate: () => localDate,
  parseCSV: () => parseCSV,
  planMonth: () => planMonth,
  rowKey: () => rowKey,
  sourceTypes: () => sourceTypes,
  types: () => types
});
module.exports = __toCommonJS(schema_exports);

// ../../../tmp/ewd-050-parser-8HRuSc/QUELLCODE/application-core/src/lw/headers.ts
var legacyHeaders = {
  "LW_002": [
    "TAG",
    "GPKUWECHSELID",
    "NAKATEGORIE",
    "NATRANSAKTIONSGRUND",
    "NAANTWORTSTATUS",
    "PRUEFIDENT",
    "PID_VERSION",
    "UTILMD_TYP",
    "SENDER",
    "SENDER_ROLLE",
    "EMPFAENGER",
    "EMPFAENGER_ROLLE",
    "FXPROZESSSTATUSID",
    "PROZESS_STATUS",
    "FXPROZESSID",
    "PROZESS",
    "FXPROZESSGRUPPENID",
    "PROZESSGRUPPE",
    "SPARTE"
  ],
  "LW_003": [
    "TAG",
    "GPKUWECHSELID",
    "NAKATEGORIE",
    "NATRANSAKTIONSGRUND",
    "NAANTWORTSTATUS",
    "PRUEFIDENT",
    "PID_VERSION",
    "UTILMD_TYP",
    "SENDER",
    "SENDER_ROLLE",
    "EMPFAENGER",
    "EMPFAENGER_ROLLE",
    "FXPROZESSSTATUSID",
    "PROZESS_STATUS",
    "FXPROZESSID",
    "PROZESS",
    "FXPROZESSGRUPPENID",
    "PROZESSGRUPPE",
    "SPARTE"
  ],
  "LW_005": [
    "CRMAUFTRAGSID",
    "TAG",
    "MONAT",
    "JAHR",
    "LIEFERANTCODENR",
    "ANZAHL",
    "DATUM",
    "SPARTE",
    "LIEFERANT",
    "NETZBETREIBER",
    "TARIF",
    "VERTRAGSVERSION",
    "Tarif lt. Auftrag",
    "ALTLIEFCODE",
    "ALTLIEFKUENDIGUNG",
    "ALTLIEFERANT",
    "KATEGORIE",
    "TRANSAKTIONSGRUND",
    "UMZUGSART",
    "KUNDENNRANDERESABRSYS",
    "KUENDIGUNG_ID",
    "KUENDIGUNG_KATEGORIE",
    "KUENDIGUNG_GRUND",
    "KUENDIGUNG_PRUEFIDENT",
    "KUENDIGUNG_PRUEFIDENT_TEXT",
    "Status Kuendigung Ausgang",
    "Prozess Kuendigung Ausgang",
    "KUENDIGUNG_ANTWORT_ID",
    "KUENDIGUNG_ANTWORT_KATEGORIE",
    "KUENDIGUNG_ANTWORT_GRUND",
    "KUENDIGUNG_ANTWORT_STATUS",
    "KUENDIGUNG_ANTWORT_PRUEFIDENT",
    "KUENDIGUNG_ANTWORT_PRUEFIDENT_TEXT",
    "KUENDIGUNG_ANTWORT_PRUEFFS",
    "Status Kuendigung Antwort",
    "Prozess Kuendigung Antwort",
    "ANMELDUNG_ID",
    "ANMELDUNG_KATEGORIE",
    "ANMELDUNG_GRUND",
    "ANMELDUNG_PRUEFIDENT",
    "ANMELDUNG_PRUEFIDENT_TEXT",
    "Status Anmeldung Ausgang",
    "Prozess Anmeldung Ausgang",
    "ANMELDUNG_ANTWORT_ID",
    "ANMELDUNG_ANTWORT_KATEGORIE",
    "ANMELDUNG_ANTWORT_GRUND",
    "ANMELDUNG_ANTWORT_STATUS",
    "ANMELDUNG_ANTWORT_PRUEFIDENT",
    "ANMELDUNG_ANTWORT_PRUEFIDENT_TEXT",
    "ANMELDUNG_ANTWORT_PRUEFFS",
    "Status Anmeldung Antwort",
    "Prozess Anmeldung Antwort",
    "UTILMD_RICHTUNG_KUENDIGUNG",
    "UTILMD_RICHTUNG_KUENDIGUNG_ANTWORT",
    "UTILMD_RICHTUNG_ANMELDUNG",
    "UTILMD_RICHTUNG_ANMELDUNG_ANTWORT",
    "EBD_ANMELDUNG_ERWARTET",
    "EBD_ANMELDUNG_ANTWORTGRUND",
    "EBD_ANMELDUNG_GRUNDGRUPPE",
    "EBD_ANMELDUNG_FACHLICHES_ERGEBNIS",
    "EBD_ANMELDUNG_CODE_PRUEFUNG",
    "EBD_KUENDIGUNG_ERWARTET",
    "EBD_KUENDIGUNG_ANTWORTGRUND",
    "EBD_KUENDIGUNG_GRUNDGRUPPE",
    "EBD_KUENDIGUNG_FACHLICHES_ERGEBNIS",
    "EBD_KUENDIGUNG_CODE_PRUEFUNG"
  ],
  "LW_006": [
    "TAG",
    "MONAT",
    "JAHR",
    "DATUM",
    "ANGELEGTAM",
    "CRMAUFTRAGSID",
    "ABSENDER",
    "EMPFAENGER",
    "SPARTE",
    "KUENDIGUNG_ID",
    "KUENDIGUNG_KATEGORIE",
    "KUENDIGUNG_TRANSAKTIONSGRUND",
    "KUENDIGUNG_PRUEFIDENT",
    "PRUEFIDENTID_AUSGEHEND",
    "KUENDIGUNG_PRUEFIDENT_TEXT",
    "RICHTUNG_AUSGEHEND",
    "STATUSID_AUSGEHEND",
    "PROZESSSTATUS_AUSGEHEND",
    "PROZESSID_AUSGEHEND",
    "PROZESS_AUSGEHEND",
    "ANTWORT_ID",
    "ANTWORT_KATEGORIE",
    "ANTWORT_TRANSAKTIONSGRUND",
    "ANTWORT_TRANSAKTIONSGRUND_TEXT",
    "EBD_TRANSAKTIONSGRUND_PRUEFUNG",
    "NAANTWORTSTATUS",
    "ANTWORT_PRUEFIDENT",
    "PRUEFIDENTID_EINGEHEND",
    "ANTWORT_PRUEFIDENT_TEXT",
    "RICHTUNG_EINGEHEND",
    "STATUSID_EINGEHEND",
    "PROZESSSTATUS_EINGEHEND",
    "EBD_PRUEFFS",
    "EBD_BESCHREIBUNG",
    "EBD_ROHFELD_NAPRUEFFS",
    "UTILMD_RICHTUNG_AUSGEHEND",
    "UTILMD_RICHTUNG_EINGEHEND",
    "EBD_ANTWORTGRUND",
    "EBD_GRUNDGRUPPE",
    "EBD_FACHLICHES_ERGEBNIS",
    "EBD_CODE_PRUEFUNG",
    "EBD_QUELLENPRUEFUNG"
  ],
  "LW_007": [
    "TAG",
    "MONAT",
    "JAHR",
    "DATUM",
    "ANGELEGTAM",
    "GPKUWECHSELID",
    "NAKATEGORIE",
    "NATRANSAKTIONSGRUND",
    "STATUS_EINGANG",
    "PROZESS",
    "PRUEFIDENT_EINGANG",
    "PRUEFIDENTIFIKATOR_EINGANG",
    "PRUEFIDENTID_EINGANG",
    "NAPRUEFIDENT_EINGANG",
    "RICHTUNG_EINGANG",
    "SPARTENID",
    "SPARTE",
    "ABSENDER",
    "LIEFERANT",
    "CRMAUFTRAGSID",
    "ANTWORT_ID",
    "ANTWORT_KATEGORIE",
    "ANTWORT_GRUND",
    "ANTWORT_TRANSAKTIONSGRUND_TEXT",
    "ANTWORT_STATUS",
    "ANTWORT_PRUEFFS",
    "PRUEFIDENTID_ANTWORT",
    "NAPRUEFIDENT_ANTWORT",
    "ANTWORT_PROZESSSTATUSID",
    "STATUS_ANTWORT",
    "EBD_PRUEFPROZESS",
    "EBD_BESCHREIBUNG",
    "PRUEFIDENT_ANTWORT",
    "PRUEFIDENTIFIKATOR_ANTWORT",
    "RICHTUNG_ANTWORT",
    "PRUEFIDENT_STAMMDATENPRUEFUNG",
    "EBD_STAMMDATENPRUEFUNG",
    "EBD_TRANSAKTIONSGRUND_PRUEFUNG",
    "UTILMD_RICHTUNG_AUSGEHEND",
    "UTILMD_RICHTUNG_EINGEHEND",
    "EBD_ANTWORTGRUND",
    "EBD_GRUNDGRUPPE",
    "EBD_FACHLICHES_ERGEBNIS",
    "EBD_CODE_PRUEFUNG",
    "EBD_QUELLENPRUEFUNG"
  ]
};

// ../../../tmp/ewd-050-parser-8HRuSc/QUELLCODE/application-core/src/contracts.ts
function fail(message) {
  throw new Error(message);
}
async function digest(data) {
  const input = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", input)),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");
}

// ../../../tmp/ewd-050-parser-8HRuSc/QUELLCODE/application-core/src/export-contract.ts
var invoiceTail = "GESAMTSUMME;GESAMTSTEUERN;GESAMTRECHNUNG;RESTBETRAG;VERTRAGSID;VERTRAG;VERTRAGSVERSION;VERTRAGSART;VERTRAGSBEGINN;VERTRAGSENDE;LIEFERANT;Gutschrift/Forderung;RECHNUNGSART;EXPORT_GRUND;LATENZ_RECHNUNG_TAGE;LATENZ_NACH_ANLAGE_TAGE;EXPORT_TYP";
var invoice = "RECHNUNGSID;ABRAUFTRAGID;RECHNUNG;RECHNUNGSDATUM;RECHNUNGSSTATUS;VON;BIS";
var definitions = {
  KA_001: {
    prefix: "RECHNUNGSOUTPUT",
    mode: "DELTA_UPSERT",
    key: "RECHNUNGSID",
    columns: ("ANGELEGTAM;JAHR;KALENDERWOCHE;" + invoice + ";" + invoiceTail).split(";")
  },
  KA_003: {
    prefix: "UEBERFAELLIGE_ABRECHNUNGSAUFTRAEGE",
    mode: "SNAPSHOT",
    key: "AbrechnungID",
    columns: "VertragFS;VertragID;VertragBeginn;VertragEnde;VertragVersion;Gesellschaft;Sparte;AbrechnungID;Rechnungsart;Abrechnungsmonat;Abrechnungsdatum;\xDCberf\xE4llig Am;\xDCberf\xE4llig IN Wochen;Abrechnungssperre;Fehlergrund;\xDCberf\xE4lligkeit IN Tagen;\xDCberf\xE4llig in Monaten".split(";")
  },
  KA_005: {
    prefix: "ABRECHNUNGSFORECAST",
    mode: "WEIGHTED_SNAPSHOT",
    key: null,
    columns: "ANZAHL_VERTRAEGE;VERTRAGSBEGINN;VERTRAGSENDE;VERTRAGSART;VERTRAGSVERSION;FRIST;ABLESEART".split(";")
  },
  KA_006: {
    prefix: "RECHNUNGSOUTPUT_NICHT_GEBUCHT",
    mode: "SNAPSHOT",
    key: "RECHNUNGSID",
    columns: ("ANGELEGTAM;ANGELEGT_JAHR;ANGELEGT_KW;" + invoice + ";FEHLERGRUND;" + invoiceTail).split(";")
  },
  LW_002: { prefix: "VERSORGERWECHSEL_KLAERFAELLE", mode: "SNAPSHOT", key: "GPKUWECHSELID", columns: legacyHeaders.LW_002 },
  LW_003: { prefix: "VERSORGERWECHSEL", mode: "DELTA_UPSERT", key: "GPKUWECHSELID", columns: legacyHeaders.LW_003 },
  LW_005: { prefix: "NEUKUNDENGEWINNUNG", mode: "DELTA_UPSERT", key: "CRMAUFTRAGSID", columns: legacyHeaders.LW_005 },
  LW_006: { prefix: "KUENDIGUNGEN_CRM", mode: "DELTA_UPSERT", key: "CRMAUFTRAGSID", columns: legacyHeaders.LW_006 },
  LW_007: { prefix: "EINGEHENDE_KUENDIGUNGEN", mode: "DELTA_UPSERT", key: "GPKUWECHSELID", columns: legacyHeaders.LW_007 }
};
var exportContractVersion = "ewd-export-1";
var boardFamilies = ["KA", "LW", "MAKO", "SDK", "FM", "NA", "DA"];
var roles = {
  KA_001: { invoice: "RECHNUNGSDATUM", created: "ANGELEGTAM", serviceStart: "VON", serviceEnd: "BIS" },
  KA_003: { order: "Abrechnungsdatum", due: "\xDCberf\xE4llig Am", planMonth: "Abrechnungsmonat" },
  KA_005: { contractStart: "VERTRAGSBEGINN", contractEnd: "VERTRAGSENDE" },
  KA_006: { invoice: "RECHNUNGSDATUM", created: "ANGELEGTAM", serviceStart: "VON", serviceEnd: "BIS" },
  LW_002: { caseCreated: "TAG" },
  LW_003: { event: "TAG" },
  LW_005: { order: "DATUM" },
  LW_006: { order: "DATUM", created: "ANGELEGTAM" },
  LW_007: { received: "DATUM", created: "ANGELEGTAM" }
};
var exportContracts = Object.fromEntries(Object.entries(definitions).map(([id, definition]) => [id, {
  ...definition,
  id,
  board: id.startsWith("LW_") ? "LW" : "KA",
  revision: 1,
  exportName: id + "_" + definition.prefix,
  keyColumns: definition.key ? [definition.key] : definition.columns.slice(1),
  dateRoles: roles[id],
  exportTypeColumn: definition.columns.includes("EXPORT_TYP") ? "EXPORT_TYP" : null,
  exportTypes: id === "KA_001" ? ["BASE", "DELTA"] : id === "KA_006" ? ["SNAPSHOT"] : [],
  maxBytes: (id === "KA_001" ? 96 : 64) * 1024 * 1024,
  maxRows: 1e6,
  observationField: null,
  eventTimeField: null,
  base: definition.mode === "DELTA_UPSERT" ? "REGISTER_NO_DELETE" : "ONE_OBSERVATION"
}]));
function validateExportContract(contract) {
  if (!boardFamilies.includes(contract.board) || !/^[A-Z][A-Z0-9_]+$/.test(contract.id) || !contract.exportName.startsWith(contract.id + "_") || !/^[A-Z0-9_]+$/.test(contract.exportName) || !Number.isSafeInteger(contract.revision) || contract.revision < 1 || !["DELTA_UPSERT", "SNAPSHOT", "WEIGHTED_SNAPSHOT", "EVENT_HISTORY", "MULTI_SNAPSHOT"].includes(contract.mode) || !contract.columns.length || new Set(contract.columns).size !== contract.columns.length || !contract.keyColumns.length || contract.keyColumns.some((key) => !contract.columns.includes(key)) || !Number.isSafeInteger(contract.maxBytes) || contract.maxBytes < 1 || !Number.isSafeInteger(contract.maxRows) || contract.maxRows < 1 || Object.values(contract.dateRoles).some((field) => !contract.columns.includes(field)) || contract.mode === "MULTI_SNAPSHOT" && (!contract.observationField || !contract.columns.includes(contract.observationField) || !contract.keyColumns.includes(contract.observationField) || contract.base !== "EXPLICIT_OBSERVATIONS") || contract.mode === "EVENT_HISTORY" && (!contract.eventTimeField || !contract.columns.includes(contract.eventTimeField) || contract.base !== "EXPLICIT_EVENTS")) {
    fail("Der Exportvertrag ben\xF6tigt best\xE4tigte Schl\xFCssel, Zeitfelder, Strategie und Schutzgrenzen.");
  }
  return contract;
}
function calendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
function identifyExport(name, catalog = exportContracts) {
  for (const contract of Object.values(catalog)) {
    validateExportContract(contract);
    const match = new RegExp("^" + contract.exportName + "_(BASE_)?(\\d{4}-\\d{2}-\\d{2})(?: ?\\(\\d+\\))?\\.csv$", "i").exec(name);
    if (match && calendarDate(match[2])) return { id: contract.id, asOf: match[2], filenameRole: match[1] ? "BASE" : "REGULAR", contract };
  }
  return null;
}
function describeDelivery(contract, sourceAsOf, rows, originalName = null) {
  const identity2 = originalName ? identifyExport(originalName, { [contract.id]: contract }) : null;
  if (!calendarDate(sourceAsOf) || originalName && (!identity2 || identity2.asOf !== sourceAsOf)) fail("Der Quellstichtag passt nicht zum Exportvertrag.");
  const at = (row, field) => row[contract.columns.indexOf(field)]?.trim() ?? "";
  const values = contract.exportTypeColumn ? new Set(rows.map((row) => at(row, contract.exportTypeColumn).toUpperCase())) : /* @__PURE__ */ new Set();
  if (contract.mode === "DELTA_UPSERT" && values.has("BASE") && values.has("DELTA")) fail("BASE und DELTA sind in derselben Datei gemischt. Lassen Sie den Export getrennt erstellen.");
  if (identity2?.filenameRole === "BASE" && contract.exportTypeColumn && [...values].some((value) => !contract.exportTypes.includes(value) || contract.mode === "DELTA_UPSERT" && value !== "BASE")) fail("BASE-Dateiname und EXPORT_TYP widersprechen sich. Pr\xFCfen Sie die Anlieferung; Originaldatei nicht umbenennen.");
  const content = !rows.length ? "EMPTY" : !contract.exportTypeColumn && contract.mode === "DELTA_UPSERT" ? identity2?.filenameRole === "BASE" ? "BASE" : "DELTA" : !contract.exportTypeColumn && ["SNAPSHOT", "WEIGHTED_SNAPSHOT"].includes(contract.mode) ? "SNAPSHOT" : values.size === 1 && values.has("BASE") ? "BASE" : values.size === 1 && values.has("DELTA") ? "DELTA" : values.size === 1 && values.has("SNAPSHOT") ? "SNAPSHOT" : "LEGACY_UNKNOWN";
  const role = identity2?.filenameRole === "BASE" ? "BASE" : contract.mode === "DELTA_UPSERT" && content === "BASE" ? "LEGACY_BASE" : contract.exportTypeColumn && content === "LEGACY_UNKNOWN" ? "LEGACY_UNCLASSIFIED" : "REGULAR";
  const dates = {};
  for (const [role2, field] of Object.entries(contract.dateRoles)) {
    const unit = role2 === "planMonth" ? "month" : "day";
    const range = { first: null, last: null, values: 0, missing: 0, invalid: 0, future: 0, unit };
    for (const row of rows) {
      const raw = at(row, field), value = unit === "month" ? raw.replace(".", "-") : raw.slice(0, 10);
      if (!raw) {
        range.missing++;
        continue;
      }
      if (!(unit === "month" ? /^\d{4}-\d{2}$/.test(value) && calendarDate(value + "-01") : calendarDate(value))) {
        range.invalid++;
        continue;
      }
      range.values++;
      if (value > sourceAsOf.slice(0, unit === "month" ? 7 : 10)) range.future++;
      if (!range.first || value < range.first) range.first = value;
      if (!range.last || value > range.last) range.last = value;
    }
    dates[role2] = range;
  }
  return {
    version: 1,
    contract: exportContractVersion,
    adapter: contract.id,
    revision: contract.revision,
    originalName,
    filenameRole: identity2?.filenameRole ?? null,
    role,
    sourceAsOf,
    baseAsOf: role === "BASE" || role === "LEGACY_BASE" ? sourceAsOf : null,
    technicalExecutedAt: null,
    content,
    dates,
    completeness: "NOT_PROVEN"
  };
}

// ../../../tmp/ewd-050-parser-8HRuSc/QUELLCODE/application-core/src/lw/relations.ts
var cell = (kind, row, field) => row[exportContracts[kind].columns.indexOf(field)] ?? null;
var relationships = {
  LW_002: { parent: "GPKUWECHSELID", children: [] },
  LW_003: { parent: "GPKUWECHSELID", children: [] },
  LW_005: { parent: "CRMAUFTRAGSID", children: [{ role: "K\xFCndigungsprozess", key: "KUENDIGUNG_ID", process: null }, { role: "K\xFCndigungsantwort", key: "KUENDIGUNG_ANTWORT_ID", process: "KUENDIGUNG_ID" }, { role: "Anmeldeprozess", key: "ANMELDUNG_ID", process: null }, { role: "Anmeldeantwort", key: "ANMELDUNG_ANTWORT_ID", process: "ANMELDUNG_ID" }] },
  LW_006: { parent: "CRMAUFTRAGSID", children: [{ role: "K\xFCndigungsprozess", key: "KUENDIGUNG_ID", process: null }, { role: "K\xFCndigungsantwort", key: "ANTWORT_ID", process: "KUENDIGUNG_ID" }] },
  LW_007: { parent: "GPKUWECHSELID", children: [{ role: "Eingangsantwort", key: "ANTWORT_ID", process: null }] }
};
function fieldRole(kind, field) {
  if (kind === "LW_005") {
    if (field.startsWith("KUENDIGUNG_ANTWORT_") || ["Status Kuendigung Antwort", "Prozess Kuendigung Antwort", "UTILMD_RICHTUNG_KUENDIGUNG_ANTWORT"].includes(field)) return "K\xFCndigungsantwort";
    if (field.startsWith("KUENDIGUNG_") || ["Status Kuendigung Ausgang", "Prozess Kuendigung Ausgang", "UTILMD_RICHTUNG_KUENDIGUNG"].includes(field)) return "K\xFCndigungsprozess";
    if (field.startsWith("ANMELDUNG_ANTWORT_") || ["Status Anmeldung Antwort", "Prozess Anmeldung Antwort", "UTILMD_RICHTUNG_ANMELDUNG_ANTWORT"].includes(field)) return "Anmeldeantwort";
    if (field.startsWith("ANMELDUNG_") || ["Status Anmeldung Ausgang", "Prozess Anmeldung Ausgang", "UTILMD_RICHTUNG_ANMELDUNG"].includes(field)) return "Anmeldeprozess";
  }
  if (kind === "LW_006") {
    if (field.startsWith("KUENDIGUNG_") || field.endsWith("_AUSGEHEND")) return "K\xFCndigungsprozess";
    if (field.startsWith("ANTWORT_") || field.endsWith("_EINGEHEND") || field === "NAANTWORTSTATUS") return "K\xFCndigungsantwort";
  }
  if (kind === "LW_007" && (field.startsWith("ANTWORT_") || field === "STATUS_ANTWORT" || field.endsWith("_ANTWORT"))) return "Eingangsantwort";
  return null;
}
function normalizeRelations(partition, progress) {
  const kind = partition.kind, spec = relationships[kind], parents = /* @__PURE__ */ new Map(), children = /* @__PURE__ */ new Map(), childrenByParent = /* @__PURE__ */ new Map();
  let missingProcess = 0, index = 0;
  const ownFields = new Map(spec.children.map((c) => [c.role, exportContracts[kind].columns.map((field, index2) => ({ field, index: index2 })).filter((f) => !f.field.startsWith("EBD_") && fieldRole(kind, f.field) === c.role).map((f) => f.index)]));
  for (const row of partition.rows) {
    const parent = cell(kind, row, spec.parent);
    if (!parent?.trim()) fail("Der Hauptschl\xFCssel einer normalisierten Beziehung fehlt.");
    const old = parents.get(parent) ?? [];
    old.push(row);
    parents.set(parent, old);
    for (const c of spec.children) {
      const id = cell(kind, row, c.key);
      if (!id) continue;
      const process = c.process ? cell(kind, row, c.process) : null;
      if (c.process && !process) missingProcess++;
      const key = JSON.stringify([kind, c.role, parent, id]), signature = JSON.stringify([process, ownFields.get(c.role).map((index2) => row[index2])]), previous = children.get(key);
      if (previous && previous.signature !== signature) fail("Widerspr\xFCchliche Attribute derselben " + c.role + " innerhalb der Datei. Bitte den Export fachlich pr\xFCfen; keine Zeile wird willk\xFCrlich ausgew\xE4hlt.");
      if (!previous) children.set(key, { source: kind, role: c.role, id, parent, process, observed: partition.execution, row, signature });
    }
    if (++index % 2048 === 0) progress?.(index, partition.rows.length);
  }
  for (const child of children.values()) {
    const group = childrenByParent.get(child.parent) ?? [];
    group.push(child);
    childrenByParent.set(child.parent, group);
  }
  progress?.(index, partition.rows.length);
  return { parents, children, childrenByParent, missingProcess };
}

// ../../../tmp/ewd-050-parser-8HRuSc/QUELLCODE/application-core/src/ka/schema.ts
var kaTypes = ["KA_001", "KA_003", "KA_005", "KA_006"];
var types = kaTypes;
var sourceTypes = [...kaTypes, "LW_002", "LW_003", "LW_005", "LW_006", "LW_007"];
var mib = 1024 * 1024;
var csvLimit = (kind) => kind ? exportContracts[kind].maxBytes : 64 * mib;
var adapters = exportContracts;
var dateColumns = /* @__PURE__ */ new Set([
  "RECHNUNGSDATUM",
  "VON",
  "BIS",
  "VERTRAGSBEGINN",
  "VERTRAGSENDE",
  "VertragBeginn",
  "VertragEnde",
  "Abrechnungsdatum",
  "\xDCberf\xE4llig Am",
  "ANGELEGTAM"
]);
var integers = /* @__PURE__ */ new Set([
  "JAHR",
  "KALENDERWOCHE",
  "ANGELEGT_JAHR",
  "ANGELEGT_KW",
  "LATENZ_RECHNUNG_TAGE",
  "LATENZ_NACH_ANLAGE_TAGE",
  "ANZAHL_VERTRAEGE"
]);
var decimalColumns = /* @__PURE__ */ new Set([
  "GESAMTSUMME",
  "GESAMTSTEUERN",
  "GESAMTRECHNUNG",
  "RESTBETRAG",
  "\xDCberf\xE4llig IN Wochen",
  "\xDCberf\xE4lligkeit IN Tagen"
]);
var isoDate = calendarDate;
function localDate(value) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})(?: ([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?)?$/.exec(value);
  if (!match) return null;
  const date = match[3] + "-" + match[2] + "-" + match[1];
  const clock = match[4] ? "T" + match.slice(4).filter((part) => part !== void 0).join(":") : "";
  return isoDate(date) ? date + clock : null;
}
function identity(name) {
  const found = identifyExport(name);
  return found ? { kind: found.id, execution: found.asOf, ...found.filenameRole === "BASE" ? { base: true } : {} } : null;
}
var cell2 = (kind, row, name) => row[adapters[kind].columns.indexOf(name)] ?? null;
function rowKey(kind, row) {
  const key = adapters[kind].key;
  return key ? kind.startsWith("LW_") ? JSON.stringify([cell2(kind, row, key), ...adapters[kind].columns.filter((c) => c.endsWith("_ID") && /^(KUENDIGUNG|ANMELDUNG|ANTWORT)/.test(c)).map((c) => cell2(kind, row, c))]) : cell2(kind, row, key) : JSON.stringify(row.slice(1));
}
function decimal(text) {
  if (!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,12})?$/.test(text)) return null;
  return text.replaceAll(".", "").replace(",", ".").replace(/^\+/, "");
}
function addAmounts(values) {
  const amounts = values.filter((value) => value !== null);
  if (!amounts.length) return null;
  const scale = amounts.reduce((max, value) => Math.max(max, value.split(".")[1]?.length ?? 0), 0);
  let sum = 0n;
  for (const amount of amounts) {
    const [whole, fraction = ""] = amount.replace(/^-/, "").split(".");
    sum += (amount.startsWith("-") ? -1n : 1n) * BigInt(whole + fraction.padEnd(scale, "0"));
  }
  if (!scale) return String(sum);
  const number = (sum < 0n ? -sum : sum).toString().padStart(scale + 1, "0");
  return (sum < 0n ? "-" : "") + number.slice(0, -scale) + "," + number.slice(-scale);
}
function* records(text, columns) {
  let fields = [], parts = [], segment = 0, length = 0;
  let mode = "plain";
  let physicalLine = 1, rowLine = 1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (mode === "quoted") {
      if (char === '"' && text[i + 1] === '"') {
        parts.push(text.slice(segment, i), '"');
        segment = i + 2;
        i++;
        length++;
      } else if (char === '"') {
        parts.push(text.slice(segment, i));
        segment = i + 1;
        mode = "closed";
      } else {
        length++;
        if (char === "\n" || char === "\r" && text[i + 1] !== "\n") physicalLine++;
      }
    } else if (char === ";" || char === "\r" || char === "\n") {
      fields.push(mode === "closed" ? parts.join("") : text.slice(segment, i));
      parts = [];
      length = 0;
      mode = "plain";
      if (char !== ";") {
        if (char === "\r" && text[i + 1] === "\n") i++;
        yield { fields, line: rowLine, offset: i + 1 };
        fields = [];
        rowLine = ++physicalLine;
      }
      segment = i + 1;
    } else if (char === '"' && length === 0 && mode === "plain") {
      mode = "quoted";
      segment = i + 1;
    } else if (char === '"' || mode === "closed") {
      fail("Zeile " + rowLine + ": Pr\xFCfen Sie die Anf\xFChrungszeichen in Spalte " + (fields.length + 1) + ".");
    } else length++;
    if (length > 65536 || fields.length >= columns) fail("Zeile " + rowLine + ": Ein Feld ist zu lang oder die Spaltenanzahl stimmt nicht.");
  }
  if (mode === "quoted") fail("Zeile " + rowLine + ": Schlie\xDFen Sie die Anf\xFChrungszeichen in Spalte " + (fields.length + 1) + ".");
  if (fields.length || length || mode === "closed") yield { fields: [...fields, mode === "closed" ? parts.join("") : text.slice(segment)], line: rowLine, offset: text.length };
}
function normalize(name, text, line) {
  if (!text.length) return null;
  let normalized = text;
  if (dateColumns.has(name)) normalized = localDate(text);
  else if (decimalColumns.has(name)) normalized = decimal(text);
  else if (integers.has(name)) normalized = /^[+-]?\d{1,32}$/.test(text) ? BigInt(text).toString() : null;
  if (normalized !== null) return normalized;
  const format = dateColumns.has(name) ? "ein Datum wie 03.12.2026 oder einen Zeitstempel im deutschen Format" : decimalColumns.has(name) ? "eine Zahl mit Dezimalkomma" : "eine ganze Zahl";
  return fail("Zeile " + line + ", Spalte " + name + ": Verwenden Sie " + format + ".");
}
function planMonth(value) {
  const match = /^(20\d{2})[.-](0[1-9]|1[0-2])$/.exec(value?.trim() ?? "");
  return match ? match[1] + "-" + match[2] : null;
}
function resemblesUtf8(bytes) {
  const continuation = (value) => value >= 128 && value <= 191;
  for (let i = 0; i + 1 < bytes.length; i++) {
    const a = bytes[i], b = bytes[i + 1];
    if (!continuation(b)) continue;
    if (a >= 194 && a <= 223) return true;
    if (!continuation(bytes[i + 2])) continue;
    if (a >= 224 && a <= 239 && (a !== 224 || b >= 160) && (a !== 237 || b <= 159)) return true;
    if (a >= 240 && a <= 244 && (a !== 240 || b >= 144) && (a !== 244 || b <= 143) && continuation(bytes[i + 3])) return true;
  }
  return false;
}
function decodeCsv(input) {
  const bytes = new Uint8Array(input);
  const bom = bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191;
  let encoding = bom ? "UTF-8 mit BOM" : "UTF-8";
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(input);
  } catch {
    if (bom || resemblesUtf8(bytes)) fail("Die Zeichencodierung ist besch\xE4digt oder gemischt. Lassen Sie den Export erneut erstellen.");
    encoding = "Windows-1252";
    text = new TextDecoder("windows-1252", { fatal: true }).decode(input);
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\uFEFF\uFFFD]/.test(text)) {
    fail("Die Datei enth\xE4lt unzul\xE4ssige Steuer- oder Ersatzzeichen. Lassen Sie den Export erneut erstellen.");
  }
  return { text, encoding };
}
async function parseCSV(name, input, progress = () => {
}) {
  const id = identity(name);
  if (!id) return fail("Dateiname nicht erkannt. Verwenden Sie den Exportnamen mit KA-Typ und Ausf\xFChrungsdatum.");
  if (!input.byteLength || input.byteLength > csvLimit(id.kind)) return fail("Die CSV muss gef\xFCllt und h\xF6chstens " + csvLimit(id.kind) / mib + " MiB gro\xDF sein.");
  progress("Original pr\xFCfen", 0, input.byteLength);
  const hash = await digest(input);
  const { text, encoding } = decodeCsv(input);
  progress("Kodierung \xB7 " + encoding, 0, input.byteLength);
  const definition = adapters[id.kind];
  if (!["DELTA_UPSERT", "SNAPSHOT", "WEIGHTED_SNAPSHOT"].includes(definition.mode)) fail("Dieser Exportvertrag ben\xF6tigt eine ausdr\xFCcklich gepr\xFCfte Ereignis- oder Mehrstichtags-Erweiterung der bestehenden Engine.");
  const csv = records(text, definition.columns.length);
  const header = csv.next().value?.fields;
  if (!header || header.length !== definition.columns.length || definition.columns.some((column, i) => column !== header[i])) {
    const index = definition.columns.findIndex((column, i) => column !== header?.[i]);
    return fail("Zeile 1: Pr\xFCfen Sie die Kopfzeile und Semikolons" + (index >= 0 ? ". Erwartete Spalte " + (index + 1) + ": " + definition.columns[index] : "") + ".");
  }
  const rows = [];
  const seen = /* @__PURE__ */ new Map();
  let duplicates = 0, readRows = 0;
  progress("CSV-Zeilen pr\xFCfen", 0, text.length);
  try {
    for (const { fields, line, offset } of csv) {
      if (fields.length === 1 && fields[0] === "") continue;
      if (++readRows > definition.maxRows) fail("H\xF6chstens eine Million CSV-Zeilen pro Import.");
      if (fields.length !== definition.columns.length) fail("Zeile " + line + ": Pr\xFCfen Sie die Zahl der Felder.");
      const row = fields.map((value, i) => id.kind.startsWith("LW_") ? normalizeLw(definition.columns[i], value, line) : normalize(definition.columns[i], value, line));
      if (id.kind === "KA_001" && input.byteLength > 64 * mib && cell2(id.kind, row, "EXPORT_TYP")?.trim() !== "BASE") {
        fail("Dateien \xFCber 64 MiB sind ausschlie\xDFlich als KA_001 BASE zul\xE4ssig. Pr\xFCfen Sie EXPORT_TYP.");
      }
      const key = rowKey(id.kind, row);
      if (definition.key && !cell2(id.kind, row, definition.key)?.trim()) fail("Zeile " + line + ", Spalte " + definition.key + ": Der Schl\xFCssel fehlt.");
      if (id.kind === "KA_005" && (row[0] === null || BigInt(row[0]) < 0n || BigInt(row[0]) > BigInt(Number.MAX_SAFE_INTEGER))) {
        fail("Zeile " + line + ", Spalte ANZAHL_VERTRAEGE: Verwenden Sie eine nichtnegative ganze Anzahl im unterst\xFCtzten Bereich.");
      }
      const previous = seen.get(key);
      if (previous !== void 0) {
        if (JSON.stringify(rows[previous]) !== JSON.stringify(row)) fail("Zeile " + line + ": Widerspr\xFCchliche Zeilen f\xFCr denselben " + (definition.key ?? "Forecast-Gruppenschl\xFCssel") + ".");
        duplicates++;
      } else {
        seen.set(key, rows.length);
        rows.push(row);
      }
      if (readRows % 2048 === 0) progress("CSV-Zeilen pr\xFCfen", offset, text.length);
    }
  } catch (error) {
    progress("CSV-Zeilen gez\xE4hlt", readRows, 0);
    throw error;
  }
  if (id.kind === "KA_001" && input.byteLength > 64 * mib && !rows.length) fail("Ein gro\xDFer KA_001 BASE ben\xF6tigt g\xFCltige Datenzeilen.");
  progress("CSV-Zeilen pr\xFCfen", text.length, text.length);
  if (id.kind.startsWith("LW_")) {
    progress("CSV-Zeilen gez\xE4hlt", readRows, 0);
    progress("Typisierte Beziehungen pr\xFCfen", 0, rows.length);
    normalizeRelations({ kind: id.kind, execution: id.execution, rows }, (done, total) => progress("Typisierte Beziehungen pr\xFCfen", done, total));
  }
  const source = describeDelivery(definition, id.execution, rows, name);
  return { encoding, partition: { kind: id.kind, execution: id.execution, rows, source }, hash, bytes: input.byteLength, readRows, duplicates };
}
function normalizeLw(name, value, line) {
  const text = value.trim();
  if (!text) return null;
  if (["DATUM", "ANGELEGTAM"].includes(name) || name === "TAG" && !/^\d{1,2}$/.test(text)) {
    const date = localDate(text);
    if (!date) fail("Zeile " + line + ", Spalte " + name + ": Ung\xFCltiges deutsches Datum.");
    return date;
  }
  return text;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  adapters,
  addAmounts,
  cell,
  csvLimit,
  identity,
  isoDate,
  kaTypes,
  localDate,
  parseCSV,
  planMonth,
  rowKey,
  sourceTypes,
  types
});
