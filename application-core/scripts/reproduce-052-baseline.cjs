// Reproduces the 0.5.1 limits using exclusively synthetic inputs.
const assert = require('node:assert/strict');
const path = require('node:path');
const baseline = path.resolve(process.argv[2] ?? '.');
const moduleAt = name => require(path.join(baseline, 'dist/ka/test', name + '.cjs'));
const { headers003 } = moduleAt('lw-structures');
const { KaLedger } = moduleAt('ledger');
const { parseFile } = moduleAt('csv-stream');

async function main() {
  const members = new Map();
  const ledger = await new KaLedger({
    names: async () => [...members.keys()],
    read: async name => members.get(name),
    create: async (name, payload) => {
      assert.ok(!members.has(name));
      members.set(name, payload);
    },
  }).open();
  const rows = 1_000_001;
  const parts = [headers003.join(';') + '\n'];
  let chunk = '';
  for (let i = 0; i < rows; i++) {
    const row = { TAG: '01.12.2026', GPKUWECHSELID: 'SYN-' + i, SPARTE: i % 2 ? 'Gas' : 'Strom' };
    chunk += headers003.map(header => row[header] ?? '').join(';') + '\n';
    if (i % 10_000 === 9_999) {
      parts.push(chunk);
      chunk = '';
    }
  }
  const input = new File([...parts, chunk], 'LW_003_VERSORGERWECHSEL_BASE_2026-12-07.csv');
  let staged = 0, stagedRows = 0;
  await assert.rejects(parseFile(input, async (payload, segment) => {
    await ledger.stage(payload, segment);
    staged++;
    stagedRows += segment.rows;
  }), /einer Million logischen Datensätzen/);
  assert.equal(ledger.active().length, 0);
  console.log(JSON.stringify({ rows, inputBytes: input.size, staged, stagedRows, active: 0,
    node: process.version, maxRSSBytes: process.resourceUsage().maxRSS * 1024 }));

  const { buildSync } = require(path.join(baseline, 'node_modules/esbuild'));
  const built = buildSync({ entryPoints: [path.join(baseline, 'src/files.ts')], bundle: true,
    format: 'cjs', platform: 'node', write: false });
  const readerModule = { exports: {} };
  new Function('module', 'exports', built.outputFiles[0].text)(readerModule, readerModule.exports);
  for (const [role, limit] of [['Ergebnis', 64 * 1024 ** 2], ['Privater Datenbestand', 192 * 1024 ** 2]]) {
    let reads = 0;
    const directory = {
      name: role,
      async getFileHandle(name) {
        return { getFile: async () => ({ name, size: limit + 1, arrayBuffer: async () => {
          reads++;
          throw new Error('Unerwarteter Lesezugriff');
        } }) };
      },
    };
    const message = 'Die gewählte Datei ist zu groß.';
    await assert.rejects(readerModule.exports.asReader(directory, limit).read('synthetisch.json'), { message });
    assert.equal(reads, 0);
    console.log(JSON.stringify({ role, limit, bytes: limit + 1, reads, message }));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
