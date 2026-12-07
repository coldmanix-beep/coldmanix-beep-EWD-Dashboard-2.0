'use strict';

const assert = require('node:assert/strict');
const { open } = require('node:fs/promises');
const { join } = require('node:path');
const { headers, name, sourceRows } = require('./fixtures-lw051.cjs');
const { headers007Base } = require('../dist/ka/test/lw-structures.cjs');
const quote = value => /[";\r\n]/.test(String(value ?? '')) ? '"' + String(value).replaceAll('"','""') + '"' : String(value ?? '');

const workflows = {
  LW_002: [['Klärfall', 'FXPROZESSSTATUSID', 'PROZESS_STATUS', 'PROZESS', 'FXPROZESSID', '11000473']],
  LW_005: [
    ['CRM-Auftrag', 'CRM_STATUS_ID', 'CRM_STATUS', 'CRM_PROZESS'],
    ['Kündigung Ausgang', 'K_STATUS_ID', 'STATUS_KUENDIGUNG_AUSGANG', 'PROZESS_KUENDIGUNG_AUSGANG'],
    ['Kündigung Antwort', 'KA_STATUS_ID', 'STATUS_KUENDIGUNG_ANTWORT', 'PROZESS_KUENDIGUNG_ANTWORT'],
    ['Anmeldung Ausgang', 'A_STATUS_ID', 'STATUS_ANMELDUNG_AUSGANG', 'PROZESS_ANMELDUNG_AUSGANG'],
    ['Anmeldung Antwort', 'AA_STATUS_ID', 'STATUS_ANMELDUNG_ANTWORT', 'PROZESS_ANMELDUNG_ANTWORT'],
  ],
  LW_006: [
    ['CRM-Auftrag', 'CRM_STATUSID', 'CRM_STATUS'],
    ['Kündigung Ausgang', 'STATUSID_AUSGEHEND', 'PROZESSSTATUS_AUSGEHEND', 'PROZESS_AUSGEHEND', 'PROZESSID_AUSGEHEND'],
    ['Kündigung Antwort', 'STATUSID_EINGEHEND', 'PROZESSSTATUS_EINGEHEND', 'PROZESS_EINGEHEND'],
  ],
  LW_007: [
    ['Kündigung Eingang', 'EINGANG_PROZESSSTATUSID', 'STATUS_EINGANG', 'PROZESS'],
    ['Kündigung Antwort', 'ANTWORT_PROZESSSTATUSID', 'STATUS_ANTWORT'],
  ],
};

function referenceFor(kind, index, state) {
  const [workflow, statusField] = workflows[kind][index];
  const status = kind === 'LW_005' && statusField === 'AA_STATUS_ID' && state === 1 ? '11003237' :
    `SYN-${kind}-STATUS-${index}-${state}`;
  const process = workflows[kind][index][5] ?? `SYN-${kind}-PROZESS-${index}`;
  const label = state === 0 ? 'In technischer Bearbeitung' : 'Technisch bearbeitet';
  const group = 'SYN-GRUPPE-' + kind;
  return { ProzessStatus_ID:status, 'Prozess-Status_FS':label, Prozess_ID:process, Prozess:'Synthetisch ' + workflow,
    ProzessGruppen_ID:group, 'Prozess-Gruppe':'Synthetische Fachgruppe ' + kind, 'Tabellen-ID':'SYN-TABELLE',
    'FX_ProzessDef:FXProzessID':process, 'FX_ProzessDef:FXProzessGruppenID':group, 'FX_ProzessDef:TabellenID':'SYN-TABELLE',
    freigegeben:'1', wartet_auf_extern:state ? '0' : '1', beendet:state ? '1' : '0' };
}

function mixedReference() {
  return Object.entries(workflows).flatMap(([kind, steps])=>steps.flatMap((_,index)=>[0,1].map(state=>referenceFor(kind,index,state))));
}

function variedLabels(item) {
  const bits = Math.imul(item + 1, 0x9e3779b1) >>> 0;
  const name = (prefix,number) => `Synthetischer ${prefix} ${String.fromCharCode(65 + Math.floor(number / 26),65 + number % 26)}`;
  const supplier = name('Lieferant',bits % 149), operator = name('Netzbetreiber',(bits >>> 16) % 151);
  return { SENDER:supplier, EMPFAENGER:operator, ABSENDER:supplier, LIEFERANT:operator, NETZBETREIBER:operator,
    ALTLIEFERANT:supplier };
}

async function writeRows(directory, filename, columns, count, make) {
  const file = await open(join(directory, filename), 'wx');
  try {
    let buffer = columns.join(';') + '\r\n';
    for (let i = 0; i < count; i++) {
      const row = make(i);
      buffer += columns.map(field => quote(row[field])).join(';') + '\r\n';
      if (buffer.length >= 1024 * 1024) { await file.writeFile(buffer); buffer = ''; }
    }
    if (buffer) await file.writeFile(buffer);
  } finally { await file.close(); }
  return filename;
}

async function generateMixed(directory, count = 66_000, { matchedReference = false, heterogeneousLabels = false } = {}) {
  assert.ok(Number.isInteger(count) && count >= 1 && count <= 3_000_000);
  const rows = {};
  const files = [];
  for (const kind of ['LW_002','LW_005','LW_006','LW_007']) {
    const bases = sourceRows(kind);
    const parent = i => 'SYN-' + kind + '-' + String(i).padStart(10,'0');
    function record(i, next) {
      const example = bases[i % bases.length], sector = i % 2 ? 'Gas' : 'Strom';
      const day = new Date(Date.UTC(2026, 10, 4 + i % 14)).toISOString().slice(0, 10);
      const local = day.slice(8) + '.' + day.slice(5,7) + '.' + day.slice(0,4);
      const id = parent(i), dated = { DATUM: local, ANGELEGTAM: local + ' 10:30:00', JAHR: '2026', MONAT: '11', TAG: day.slice(8) };
      const common = { ...example, ...dated, SPARTE: sector, GPKUWECHSELID: id, CRMAUFTRAGSID: id };
      if (heterogeneousLabels) Object.assign(common,variedLabels(i));
      if (matchedReference) {
        for (const [index, [,status,display,process,processID]] of workflows[kind].entries()) {
          const definition = referenceFor(kind,index,next ? 1 : i % 2);
          common[status] = definition.ProzessStatus_ID;
          common[display] = definition['Prozess-Status_FS'];
          if (process) common[process] = definition.Prozess;
          if (processID) common[processID] = definition.Prozess_ID;
        }
        if (kind === 'LW_002') Object.assign(common,{FXPROZESSGRUPPENID:'SYN-GRUPPE-LW_002',PROZESSGRUPPE:'Synthetische Fachgruppe LW_002'});
        if (kind === 'LW_006' || kind === 'LW_007') {
          Object.assign(common,{EBD_QUELLE:'Synthetische Prüfquelle',EBD_TEXTQUELLE:'Synthetische Prüfquelle',
            EBD_FACHLICHES_ERGEBNIS:i % 3 === 0 ? 'ZUSTIMMUNG' : 'ABLEHNUNG',
            EBD_QUELLENPRUEFUNG:'BESTÄTIGT',EBD_CODE_PRUEFUNG:i % 3 === 2 ? 'Offen' : 'BESTÄTIGT'});
        }
      }
      if (kind === 'LW_002') return { ...common, TAG: local, KOMMUNIKATION: i % 3 ? 'EDIFACT Eingang' : 'EDIFACT Ausgang' };
      if (kind === 'LW_005') {
        return { ...common, TARIF: 'Synthetischer Tarif ' + String.fromCharCode(65 + i % 26),
          ANMELDUNG_ID: id + '-A', ANMELDUNG_ANTWORT_ID: id + (next ? '-A2' : '-A1'),
          KUENDIGUNG_ID: id + '-K', KUENDIGUNG_ANTWORT_ID: id + (next ? '-K2' : '-K1'),
          AA_ANGELEGTAM: next ? '24.11.2026 10:00:00' : '17.11.2026 10:00:00' };
      }
      const answer = id + (next ? '-NEU' : '-ALT');
      if (kind === 'LW_006') return { ...common, KUENDIGUNG_ID: id + '-K', KUENDIGUNG_KATEGORIE: 'E02', ANTWORT_ID: answer };
      return { ...common, ANTWORT_ID: answer, ANTWORT_ANGELEGTAM: next ? '24.11.2026 10:00:00' : '17.11.2026 10:00:00' };
    }
    const baseName = name(kind, '2026-11-16', true);
    files.push(await writeRows(directory, baseName, kind === 'LW_007' ? headers007Base : headers(kind), count, i => record(i, false)));
    const follow = Math.floor(count / 8);
    if (kind !== 'LW_002') files.push(await writeRows(directory, name(kind,'2026-11-23'), headers(kind), follow, i => record(i, true)));
    rows[kind] = { population: count, gas: Math.floor(count / 2), additionalObservations: kind === 'LW_002' ? 0 : follow };
  }
  return { files, rows };
}

if (require.main === module) generateMixed(process.argv[2], Number(process.argv[3] ?? 66_000),
  { matchedReference:process.env.EWD_LW052_MATCH_REFERENCE === '1', heterogeneousLabels:process.env.EWD_LW052_HETEROGENEOUS_LABELS === '1' })
  .then(result => console.log(JSON.stringify(result)))
  .catch(error => { console.error(error); process.exitCode = 1; });

module.exports = { generateMixed, mixedReference };
