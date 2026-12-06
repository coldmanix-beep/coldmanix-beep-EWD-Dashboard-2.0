'use strict';

const { createHash } = require('node:crypto');
const { open } = require('node:fs/promises');
const { basename } = require('node:path');
const assert = require('node:assert/strict');

const columns = [
  'TAG', 'GPKUWECHSELID', 'NAKATEGORIE', 'NATRANSAKTIONSGRUND', 'NAANTWORTSTATUS',
  'PRUEFIDENT', 'KURZBEZEICHNUNG', 'PROZESSSCHRITT', 'KOMMUNIKATION', 'SENDER',
  'SENDER_ROLLE', 'EMPFAENGER', 'EMPFAENGER_ROLLE', 'FXPROZESSSTATUSID',
  'PROZESS_STATUS', 'FXPROZESSID', 'PROZESS', 'FXPROZESSGRUPPENID', 'PROZESSGRUPPE', 'SPARTE',
];
const sectors = ['Strom', 'Gas', 'Wärme'];
const workflows = ['Wechsel', 'Einzug', 'Auszug', 'Rücknahme', 'Korrektur', 'Abgleich'];
const phases = ['Eingang geprüft', 'Fristüberwachung aktiv', 'Antwort eingegangen', 'Fachprüfung erforderlich', 'Vorgang abgeschlossen'];
const roles = ['Lieferant', 'Netzbetreiber', 'Messstellenbetreiber'];
const reason = ['Reguläre Anfrage', 'Änderung des Termins', 'Korrektur eines Bezugs', 'Prüfung der Zuordnung'];
const label = i => String.fromCharCode(65 + (i >> 5) % 26) + String.fromCharCode(65 + (i >> 1) % 26) + (i % 2 ? ' Ost' : ' West');
const statusId = (workflow, status, matched) => 'SYN-STATUS-' + (matched ? workflow + '-' : '') + status;
const csv = value => /[";\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;

async function generate(fileName, rows, seed, { matchedReference = false } = {}) {
  assert.match(basename(fileName), /^LW_003_VERSORGERWECHSEL_BASE_2026-12-07\.csv$/);
  assert.ok(Number.isInteger(rows) && rows >= 1 && rows <= 3_000_000);
  assert.ok(Number.isInteger(seed) && seed > 0 && seed <= 0xffffffff);
  let state = seed;
  const draw = limit => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % limit;
  };
  const days = Array.from({ length: 366 }, (_, i) =>
    new Date(Date.UTC(2025, 11, 6 + i)).toISOString().slice(0, 10));
  const population = { Strom: 0, Gas: 0, Wärme: 0 };
  const nulls = { answerStatus: 0, communication: 0 };
  const selectedConditions = { gasIdEven: 0 };
  const cohortBitmap = new Uint8Array(days.length * 128 * 32 * sectors.length);
  const digest = createHash('sha256');
  const fd = await open(fileName, 'wx');
  let bytes = 0, distinctDaySenderStatusSector = 0;
  let section = columns.join(';') + '\r\n';
  async function flush() {
    const buffer = Buffer.from(section);
    await fd.writeFile(buffer);
    digest.update(buffer);
    bytes += buffer.length;
    section = '';
  }
  try {
    for (let i = 0; i < rows; i++) {
      const day = draw(days.length), sector = draw(sectors.length);
      const workflow = draw(workflows.length), phase = draw(phases.length);
      const sender = draw(128), recipient = (sender + 1 + draw(127)) % 128;
      const status = draw(32), channel = draw(20), noAnswer = draw(8) === 0;
      const communication = channel ? channel % 2 ? 'EDIFACT; Eingangskanal Nord' : 'EDIFACT; Ausgangskanal Süd' : '';
      const answerStatus = noAnswer ? '' : ['in Prüfung', 'Antwort registriert', 'Referenz offen'][status % 3];
      population[sectors[sector]]++;
      if (sector === 1 && i % 2 === 0) selectedConditions.gasIdEven++;
      if (!answerStatus) nulls.answerStatus++;
      if (!communication) nulls.communication++;
      const bucket = ((day * 128 + sender) * 32 + status) * sectors.length + sector;
      if (!cohortBitmap[bucket]) {
        cohortBitmap[bucket] = 1;
        distinctDaySenderStatusSector++;
      }
      const department = phases[phase];
      const process = workflows[workflow] + ' im Lieferantenwechsel';
      const fields = [
        days[day], 'SYN-WECHSEL-' + String(i).padStart(12, '0'),
        matchedReference ? 'E' + String(workflow + 1).padStart(2, '0') : 'Nachrichtengruppe ' + workflows[workflow],
        matchedReference ? 'Z' + String(draw(reason.length) + 1).padStart(2, '0') : reason[draw(reason.length)], answerStatus,
        String(55000 + draw(90)), process + ' ' + department, department, communication,
        'Synthetische Energiegesellschaft ' + label(sender), roles[sender % roles.length],
        'Synthetischer Marktpartner ' + label(recipient), roles[recipient % roles.length],
        statusId(workflow, status, matchedReference), phases[status % phases.length] + ' im Bearbeitungsschritt ' + (status + 1),
        'SYN-PROZESS-' + workflow, process, 'SYN-GRUPPE-' + workflow, 'Prozessfamilie ' + process, sectors[sector],
      ];
      section += fields.map(csv).join(';') + '\r\n';
      if (section.length >= 1024 * 1024) await flush();
    }
    if (section) await flush();
  } finally {
    await fd.close();
  }
  if (rows === 3_000_000) assert.ok(bytes >= 1024 ** 3, 'Fixture unterschreitet 1 GiB');
  return { seed, rows, bytes, sha256: digest.digest('hex'), expectedUniqueIds: rows,
    population, selectedConditions, nulls, distinctDaySenderStatusSector };
}

function companionSources() {
  const { finalHeaders } = require('../dist/ka/test/lw-structures.cjs');
  const { fixtures } = require('./fixtures-lw051.cjs');
  const { files: ka } = require('./fixtures-profile.cjs');
  const header = finalHeaders.REF_001;
  const rows = [];
  for (const [workflow, name] of workflows.entries()) {
    const process = name + ' im Lieferantenwechsel';
    for (let status = 0; status < 32; status++) {
      const row = {
        ProzessStatus_ID: statusId(workflow, status, true), 'Prozess-Status_FS': phases[status % phases.length],
        Prozess_ID: 'SYN-PROZESS-' + workflow, Prozess: process,
        ProzessGruppen_ID: 'SYN-GRUPPE-' + workflow, 'Prozess-Gruppe': 'Prozessfamilie ' + process,
        'FX_ProzessDef:FXProzessID': 'SYN-PROZESS-' + workflow, 'FX_ProzessDef:FXProzessGruppenID': 'SYN-GRUPPE-' + workflow,
        'Tabellen-ID': 'SYN-TABELLE', 'FX_ProzessDef:TabellenID': 'SYN-TABELLE',
        freigegeben: '1', wartet_auf_extern: status % 3 === 0 ? '1' : '0',
        beendet: status % 3 === 0 ? '0' : '1',
      };
      rows.push(header.map(column => csv(row[column] ?? '')).join(';'));
    }
  }
  return [...ka, ...Object.entries(fixtures()).filter(([name]) => !name.startsWith('LW_003') && !name.startsWith('Prozess-Status')),
    ['Prozess-Status_20261207_120000.csv', header.join(';') + '\r\n' + rows.join('\r\n') + '\r\n']];
}

if (require.main === module) {
  generate(process.argv[2] ?? '', Number(process.argv[3] ?? 3_000_000), Number(process.argv[4] ?? 385052),
    { matchedReference: process.env.EWD_LW052_MATCH_REFERENCE === '1' })
    .then(value => console.log(JSON.stringify(value)))
    .catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
}
module.exports = { generate, companionSources };
