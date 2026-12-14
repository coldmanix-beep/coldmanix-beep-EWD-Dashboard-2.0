import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import './build.mjs';
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
export const version = '0.5.3';
const buildHash=createHash('sha256');
async function fingerprintSources(directory){for(const e of(await readdir(join(root,directory),{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){const name=directory+'/'+e.name;if(e.isDirectory())await fingerprintSources(name);else if(/\.(ts|json)$/.test(e.name)){buildHash.update(name+'\0');buildHash.update(await readFile(join(root,name)));}}}
await fingerprintSources('src');buildHash.update(await readFile(join(root,'package-lock.json')));
export const fingerprint=buildHash.digest('hex');

const dist = 'dist/ka';
const read = file => readFile(join(root, file), 'utf8');
const css = await read('templates/style.css') + '\n' + await read('templates/ka/style.css');
const target = ['chrome110', 'edge110'];
async function bundle(name, define) {
  const result = await build({ absWorkingDir: root, entryPoints: ['src/ka/' + name + '.ts'], bundle: true,
    write: false, minify: true, format: 'iife', target, define: { __KA_VERSION__: JSON.stringify(version),__KA_BUILD__:JSON.stringify(fingerprint), ...define }, legalComments: 'none' });
  return result.outputFiles[0].text;
}
const worker = await bundle('worker');
const programs = [
  ['08_DOKUMENTATION/052_ANWENDERANLEITUNG.html','052_ANWENDERANLEITUNG.html',''],
  ['08_DOKUMENTATION/051_ANWENDERANLEITUNG.html','051_ANWENDERANLEITUNG.html',''],
  ['01_ADMIN/Admin.html', 'Admin.html', await bundle('admin', { __KA_WORKER__: JSON.stringify(worker) })],
  ['04_RELEASE/Dashboard.html', 'Dashboard.html', await bundle('viewer')],
  ['START_HIER.html', 'START_HIER.html', ''],
  ['08_DOKUMENTATION/050_ANWENDERANLEITUNG.html','050_ANWENDERANLEITUNG.html',''],
  ['08_DOKUMENTATION/047_ANWENDERPRUEFUNG.html', '047_ANWENDERPRUEFUNG.html', ''],
  ['08_DOKUMENTATION/048_ANWENDERPRUEFUNG.html', '048_ANWENDERPRUEFUNG.html', ''],
  ['08_DOKUMENTATION/0410_BETRIEBSPRUEFUNG.html','0410_BETRIEBSPRUEFUNG.html',''],
  ['08_DOKUMENTATION/049_ANWENDERPRUEFUNG.html', '049_ANWENDERPRUEFUNG.html', ''],
  ['08_DOKUMENTATION/UPDATE.html', 'UPDATE.html', ''],
  ['08_DOKUMENTATION/P4_PRUEFUNG.html', 'P4_PRUEFUNG.html', ''],
];
for (const name of ['P410_PERFORMANCE_DIAGNOSE.html','P410_WIEDERANLAUF.html']) {await mkdir(join(root,dist,'08_DOKUMENTATION'),{recursive:true});await writeFile(join(root,dist,'08_DOKUMENTATION',name),await readFile(join(root,'../docs',name)));}
for (const [file, template, script] of programs) {
  if (/<\/script/i.test(script)) throw new Error('JavaScript kann nicht eingebettet werden.');
  await mkdir(join(root, dist, dirname(file)), { recursive: true });
  const html = (await read('templates/ka/' + template)).replaceAll('{{VERSION}}', version).replace('<!-- STYLE -->', () => '<style>\n' + css + '</style>')
    .replace('<!-- SCRIPT -->', () => script ? '<script>\n' + script + '</script>' : '');
  await writeFile(join(root, dist, file), html);
}
await writeFile(join(root, dist, '01_ADMIN/P2-Admin.html'), (await read('dist/Admin.html'))
  .replace('href="START_HIER.html"', 'href="../START_HIER.html"')
  .replace('href="Dashboard.html"', 'href="../04_RELEASE/P2-Dashboard.html"'));
await writeFile(join(root, dist, '04_RELEASE/P2-Dashboard.html'), (await read('dist/Dashboard.html'))
  .replace('href="START_HIER.html"', 'href="../START_HIER.html"'));
await build({
  absWorkingDir: root, entryPoints: Object.fromEntries([...['snapshot-transitions','order-booking-evidence-stream','booking-relations-stream','order-relations-stream','snapshot-entity-stream','ka-snapshot-cube-stream','ka005-cube-stream','analytical-input','invoice-history-spill','ka001-cube-stream','contract-pair-sort','contract-pattern-stream','import-template','cube-blocks','base-assignment','performance-view', 'operational', 'axis-format', 'error-coverage', 'error-catalog', 'categories', 'comparisons', 'definitions', 'cube', 'schema', 'forecast', 'analysis', 'ledger', 'publication', 'batch', 'full-backup', 'snapshots', 'kpi', 'widget-config', 'planning', 'output', 'business', 'weekly', 'intake-archive', 'calendar-filter', 'risk-outlook', 'freeze', 'finance', 'profiles', 'mappings', 'relations']
    .map(file => [file, 'src/ka/' + file + '.ts']), ...['model','query','registry','settings','geo','report','relations','structures','status-library','sliced-kpis','public-projection','public-contract','sliced-history'].map(file=>['lw-'+file,'src/lw/'+file+'.ts']), ['csv-stream','src/csv-stream.ts'], ['platform-registry','src/platform-registry.ts'], ['kpi-operators','src/kpi-operators.ts'], ['io-metrics','src/io-metrics.ts'], ['locale', 'src/locale.ts'], ['export-contract', 'src/export-contract.ts']]),
  bundle: true, define: { __KA_VERSION__: JSON.stringify(version),__KA_BUILD__:JSON.stringify(fingerprint) }, platform: 'node', format: 'cjs', outExtension: { '.js': '.cjs' }, outdir: dist + '/test',
});
