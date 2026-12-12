'use strict';

const { createHash } = require('node:crypto');
const { open } = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { basename, join } = require('node:path');
const { createInterface } = require('node:readline');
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

async function generate(fileName, rows, seed, { matchedReference = false, largeRows = false } = {}) {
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
      if (largeRows) {
        // Distinct business-like descriptions; reference keys remain unchanged.
        const caseDetails = [
          'Anmeldung eines neuen Energielieferanten mit Prüfung von Marktlokation und geplantem Lieferbeginn',
          'Einzug in eine bestehende Verbrauchsstelle mit Prüfung der Zuordnung und des vereinbarten Beginns',
          'Auszug aus einer Verbrauchsstelle mit Prüfung des bestätigten Lieferendes und offener Nachrichten',
          'Rücknahme einer zuvor gesendeten Wechselmeldung nach Prüfung von Terminen und Antwortstatus',
          'Korrektur einer fehlerhaften Wechselmeldung mit erneuter Prüfung der betroffenen Prozessschritte',
          'Abgleich unterschiedlicher Informationen zwischen den beteiligten Marktpartnern zum Wechselvorgang',
        ];
        const phaseDetails = [
          'Eingehende Nachricht und zugehörige Referenzen wurden zur fachlichen Bearbeitung vorgemerkt',
          'Der laufende Vorgang wartet auf eine fristgerechte Rückmeldung des zuständigen Marktpartners',
          'Eine Antwort liegt vor und wird anhand der zugehörigen Nachricht und des Status geprüft',
          'Eine fachliche Klärung zu Terminen und beteiligten Marktpartnern ist noch erforderlich',
          'Der Vorgang ist abgeschlossen und die bestätigten Informationen stehen für Vergleiche bereit',
        ];
        const partnerDetails = [
          'Abteilung Marktkommunikation für Lieferbeginn und Abrechnung an registrierten Verbrauchsstellen',
          'Team Wechselprozesse für eingehende Meldungen, Statusänderungen und Terminabstimmungen',
          'Koordination für Netzbetreiberanfragen und Antworten zu bestehenden Lieferverhältnissen',
        ];
        fields[6] = (caseDetails[workflow] + ' – Abstimmung mit Netzbetreiber und Lieferant').slice(0,120);
        fields[7] = (phaseDetails[phase] + ' – dokumentierte Bearbeitung').slice(0,120);
        if (fields[8]) fields[8] = fields[8] + ' – ' + phaseDetails[(phase + 2) % phaseDetails.length];
        fields[9] = (fields[9] + ' – ' + partnerDetails[sender % partnerDetails.length]).slice(0,120);
        fields[11] = (fields[11] + ' – ' + partnerDetails[recipient % partnerDetails.length]).slice(0,120);
      }
      section += fields.map(csv).join(';') + '\r\n';
      if (section.length >= 1024 * 1024) await flush();
    }
    if (section) await flush();
  } finally {
    await fd.close();
  }
  if (rows === 3_000_000) assert.ok(bytes >= 1024 ** 3, 'Fixture unterschreitet 1 GiB');
  if (largeRows && rows === 3_000_000) assert.ok(bytes >= 2_500_000_000, 'T05-Fixture unterschreitet 2,5 GB');
  return { seed, rows, bytes, sha256: digest.digest('hex'), expectedUniqueIds: rows,
    population, selectedConditions, nulls, distinctDaySenderStatusSector };
}

function companionSources() {
  const { finalHeaders } = require('../dist/ka/test/lw-structures.cjs');
  const { fixtures } = require('./fixtures-lw051.cjs');
  const { files: ka } = require('./fixtures-profile.cjs');
  const { mixedReference } = require('./fixtures-lw052-mixed.cjs');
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
  for (const row of mixedReference()) rows.push(header.map(column => csv(row[column] ?? '')).join(';'));
  return [...ka, ...Object.entries(fixtures()).filter(([name]) => !name.startsWith('LW_003') && !name.startsWith('Prozess-Status')),
    ['Prozess-Status_20261207_120000.csv', header.join(';') + '\r\n' + rows.join('\r\n') + '\r\n']];
}

// Only this generator's synthetic, single-physical-line records are supported.
async function multipartFixture(file, output) {
  assert.match(basename(file), /^LW_003_VERSORGERWECHSEL_BASE_2026-12-07\.csv$/);
  const paths = Array.from({length:3}, (_,i)=>join(output,basename(file,'.csv') + '_PART0' + (i + 1) + '_OF03.csv'));
  const files = [];
  const buffers = ['','',''];
  let count = 0;
  const copy = async (part, line) => {
    buffers[part] += line + '\r\n';
    if (buffers[part].length < 1024 * 1024) return;
    await files[part].writeFile(buffers[part]);
    buffers[part] = '';
  };
  try {
    for (const path of paths) files.push(await open(path, 'wx'));
    for await (const line of createInterface({input:createReadStream(file),crlfDelay:Infinity})) {
      if (!count++) {
        assert.equal(line,columns.join(';'));
        for (let part=0;part<3;part++) await copy(part,line);
        continue;
      }
      assert.match(line,/^\d{4}-\d{2}-\d{2};SYN-WECHSEL-\d{12};/);
      const part=(count-2)%3;
      await copy(part,line);
      if (count < 5) await copy((part + 1)%3,line);
    }
    for (let part=0;part<3;part++) await files[part].writeFile(buffers[part]);
  } finally { await Promise.all(files.map(file=>file.close())); }
  return paths;
}

if (require.main === module) {
  (process.argv[2]==='--multipart' ? multipartFixture(process.argv[3],process.argv[4]) :
    generate(process.argv[2] ?? '', Number(process.argv[3] ?? 3_000_000), Number(process.argv[4] ?? 385052),
      { matchedReference: process.env.EWD_LW052_MATCH_REFERENCE === '1' }))
    .then(value => console.log(JSON.stringify(value)))
    .catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
}
module.exports = { generate, companionSources, multipartFixture };
