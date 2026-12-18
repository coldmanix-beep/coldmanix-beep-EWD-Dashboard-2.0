import { version } from './build-ka.mjs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, 'dist/ka');
const roles = ['workspace', 'results'];
await mkdir(join(dist, '03_DATA'), { recursive: true });
for (const [index, path] of ['03_DATA', '04_RELEASE'].entries()) {
  await writeFile(join(dist, path, 'ewd-p2-ordner.json'), JSON.stringify({ format: 'ewd-p2-folder-1', role: roles[index] }));
}

const programs = ['START_HIER.html', '01_ADMIN/Admin.html', '01_ADMIN/P2-Admin.html',
  '04_RELEASE/Dashboard.html', '04_RELEASE/P2-Dashboard.html', '08_DOKUMENTATION/047_ANWENDERPRUEFUNG.html', '08_DOKUMENTATION/048_ANWENDERPRUEFUNG.html', '08_DOKUMENTATION/049_ANWENDERPRUEFUNG.html', '08_DOKUMENTATION/0410_BETRIEBSPRUEFUNG.html','08_DOKUMENTATION/P410_PERFORMANCE_DIAGNOSE.html','08_DOKUMENTATION/P410_WIEDERANLAUF.html'];
const programInputs = Object.fromEntries(programs.map(name => [name, join(dist, name)]));
const updateDoc = join(dist, '08_DOKUMENTATION/UPDATE.html');
const measures = join(root, '../docs/P31_MESSUNGEN.json');
const archive = (name, members, dirs) => {
  const full = join(dist, name);
  const code = [
    'from pathlib import Path',
    'import json, sys, zipfile',
    'members, dirs = json.load(sys.stdin)',
    'with zipfile.ZipFile(sys.argv[1], "w") as archive:',
    '    for directory in dirs:',
    '        info = zipfile.ZipInfo(directory + "/", (2026, 12, 3, 0, 0, 0))',
    '        info.external_attr = (0o40755 << 16) | 0x10',
    '        archive.writestr(info, b"")',
    '    for member, location in members.items():',
    '        info = zipfile.ZipInfo(member, (2026, 12, 3, 0, 0, 0))',
    '        info.external_attr = 0o100644 << 16',
    '        archive.writestr(info, Path(location).read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)',
  ].join('\n');
  execFileSync('python3', ['-c', code, full], { input: JSON.stringify([members, dirs]), stdio: ['pipe', 'inherit', 'inherit'] });
  return full;
};
const hash = data => createHash('sha256').update(data).digest('hex');
async function withChecksums(entries, filename) {
  const rows = [];
  for (const [name, path] of Object.entries(entries)) rows.push(hash(await readFile(path)) + '  ' + name);
  const file = join(dist, filename);
  await writeFile(file, rows.join('\n') + '\n');
  return { ...entries, 'SHA256SUMS.txt': file };
}
async function checksum(path, name) {
  await writeFile(path + '.sha256', hash(await readFile(path)) + '  ' + name + '\n');
}

if (version === '0.6.0-beta.3' || version === '0.6.0-alpha.2' || version === '0.6.0-alpha.3') {
  const docs = {
    'UPDATE.html': updateDoc,
    '08_DOKUMENTATION/UPDATE.html': updateDoc,
    '08_DOKUMENTATION/P4_PRUEFUNG.html': join(dist,'08_DOKUMENTATION/P4_PRUEFUNG.html'),
    '08_DOKUMENTATION/EXPORTVERTRAG.md': join(root,'../docs/EXPORTVERTRAG.md'),
    '08_DOKUMENTATION/ALPHA1_PRUEFSTAND.md': join(root,'../docs/P5A_ALPHA1_ARBEITSSTAND04.md'),
    '08_DOKUMENTATION/ALPHA1_KORREKTUR1.md': join(root,'../docs/P5A_ALPHA1_KORREKTUR1.md'),
    '08_DOKUMENTATION/ALPHA2_PRUEFSTAND.md': join(root,'../docs/P5A_ALPHA2.md'),
  };
  if(version==='0.6.0-alpha.3')docs['08_DOKUMENTATION/ALPHA3_PRUEFSTAND.md']=join(root,'../docs/P5A_ALPHA3.md');
  for(const [component,file] of [['echarts','LICENSE'],['echarts','NOTICE'],['zrender','LICENSE'],['tslib','LICENSE.txt']]) docs['08_DOKUMENTATION/LIZENZEN/'+component+'-'+file+'.txt']=join(root,'node_modules',component,file);
  if(version==='0.6.0-beta.3'){
    for(const key of Object.keys(docs))if(key.includes('/ALPHA'))delete docs[key];
    for(const name of ['P5A_LW_ABNAHME.md','P5A_KPI_PRUEFUNG.md','P5A_LW003_JAHRESLAUF.md','P5A_BETA3.md','P5A_PLAETZE.md','P5A_W009.png','P5A_GEO.png','P5A_PROZESSMONITOR.png']){
      docs['08_DOKUMENTATION/'+name]=join(root,'../docs',name);
    }
    const report=process.env.EWD_BETA3_REPORT;
    if(!report)throw Error('Konsolidierter Prüfbericht fehlt.');
    docs['08_DOKUMENTATION/PRUEFBERICHT.txt']=report;
  }
  const members={...programInputs,...docs};
  const updateName='EWD-Dashboard-'+version+'-Update.zip';
  await checksum(archive(updateName,await withChecksums(members,'update-SHA256SUMS.txt'),[]),updateName);
  const name='EWD-Dashboard-'+version+'.zip';
  await checksum(archive(name,await withChecksums({...members,'03_DATA/ewd-p2-ordner.json':join(dist,'03_DATA/ewd-p2-ordner.json'),'04_RELEASE/ewd-p2-ordner.json':join(dist,'04_RELEASE/ewd-p2-ordner.json')},'install-SHA256SUMS.txt'),['01_ADMIN','02_IMPORT','03_DATA','04_RELEASE','05_UPDATE','06_ARCHIV','07_BACKUP','08_DOKUMENTATION']),name);
  process.exit(0);
}
const update = 'EWD-Dashboard-' + version + '-Update.zip';
const guide = join(dist, '08_DOKUMENTATION/P4_PRUEFUNG.html');
const updatePath = archive(update, await withChecksums({ ...programInputs, 'UPDATE.html': updateDoc, '08_DOKUMENTATION/UPDATE.html': updateDoc,
  '08_DOKUMENTATION/P4_PRUEFUNG.html': guide, ...((version === '0.4.8' || ['0.4.9','0.4.12'].includes(version)) ? { '08_DOKUMENTATION/EXPORTVERTRAG.md': join(root, '../docs/EXPORTVERTRAG.md') } : {}) }, 'update-SHA256SUMS.txt'), []);
await checksum(updatePath, update);

const fixtures = join(root, 'fixtures/ka');
async function* find(directory, matches = /\.csv$/) {
  const entries = (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* find(path, matches);
    else if (entry.isFile() && matches.test(entry.name)) yield path;
  }
}
const inputs = {
  ...programInputs,
  '03_DATA/ewd-p2-ordner.json': join(dist, '03_DATA/ewd-p2-ordner.json'),
  '04_RELEASE/ewd-p2-ordner.json': join(dist, '04_RELEASE/ewd-p2-ordner.json'),
  ['05_UPDATE/' + update]: updatePath,
  ['05_UPDATE/' + update + '.sha256']: updatePath + '.sha256',
  '08_DOKUMENTATION/UPDATE.html': updateDoc,
  '08_DOKUMENTATION/ADR-002.md': join(root, '../docs/ADR-002.md'),
  '08_DOKUMENTATION/ENTWICKLUNG.md': join(root, '../docs/P31_ENTWICKLUNG.md'),
  '08_DOKUMENTATION/P3_BASIS.md': join(root, '../docs/P3_ENTWICKLUNG.md'),
  '08_DOKUMENTATION/P3_MESSUNGEN.json': join(root, '../docs/P3_MESSUNGEN.json'),
  '08_DOKUMENTATION/DESIGNSYSTEM.md': join(root, '../docs/P31_DESIGNSYSTEM.md'),
  '08_DOKUMENTATION/LIZENZEN.md': join(root, '../docs/P2_LIZENZEN.md'),
  '08_DOKUMENTATION/ABSCHLUSS_032.md': join(root, '../docs/P31_ABSCHLUSS.md'),
  '08_DOKUMENTATION/TESTBERICHT.md': join(root, '../docs/P31_TESTBERICHT.md'),
  '08_DOKUMENTATION/MESSUNGEN.json': measures,
  '08_DOKUMENTATION/ANWENDERPROTOKOLL.txt': join(root, '../docs/P31_ANWENDERPROTOKOLL.txt'),
};
for await (const path of find(fixtures)) {
  inputs['08_DOKUMENTATION/Testdaten/' + relative(fixtures, path).replaceAll('\\', '/')] = path;
}
inputs['08_DOKUMENTATION/P4_ALPHA.md'] = join(root, '../docs/P4_ALPHA.md');
inputs['08_DOKUMENTATION/KA_FACHKONZEPT.md'] = join(root, '../docs/fachboards/kundenabrechnung/FACHKONZEPT_KA.md');
inputs['08_DOKUMENTATION/WIDGET_REGISTRY.json'] = join(root, '../docs/fachboards/kundenabrechnung/widget_registry_KA.json');
const alphaCaptures = join(root, '../docs/P4_ALPHA_SCREENSHOTS');
for (const name of (await readdir(alphaCaptures)).filter(name => name.endsWith('.png')).sort()) {
  inputs['08_DOKUMENTATION/P4_ALPHA_SCREENSHOTS/' + name] = join(alphaCaptures, name);
}
const captures = join(root, '../docs/P31_SCREENSHOTS');
const views = ['01-Cockpit', '02-Import-Laeuft', '03-Import-Ergebnis', '04-Import-Fehler',
  '05-Data-Manager', '06-Performance', '07-KA-Viewer'];
for (const view of views) {
  for (const dimensions of ['1366x768', '1920x1080']) {
    const name = view + '-' + dimensions + '.png';
    inputs['08_DOKUMENTATION/P31_SCREENSHOTS/' + name] = join(captures, name);
  }
}
inputs['08_DOKUMENTATION/P4_PRUEFUNG.html'] = guide;
for (const name of ['P4_BERECHNUNGEN.md', 'P4_WIDGET_ABDECKUNG.md', 'P4_PRUEFBERICHT.md', 'P4_PERFORMANCE.json',
  'P4_TESTPROTOKOLL.json', 'P4_CHANGELOG.md']) {
  inputs['08_DOKUMENTATION/' + name] = join(root, '../docs', name);
}
const finalCaptures = join(root, '../docs/P4_SCREENSHOTS');
for (const name of (await readdir(finalCaptures)).filter(name => name.endsWith('.png')).sort()) {
  inputs['08_DOKUMENTATION/P4_SCREENSHOTS/' + name] = join(finalCaptures, name);
}
for (const name of ['P41_ENTWICKLUNG.md', 'P41_CHANGELOG.md', 'P41_PRUEFBERICHT.md', 'P41_WIDGET_ABDECKUNG.md', 'P41_MESSUNGEN.json']) {
  inputs['08_DOKUMENTATION/' + name] = join(root, '../docs', name);
}
const currentCaptures = join(root, '../docs/P41_SCREENSHOTS');
for (const name of (await readdir(currentCaptures)).filter(name => name.endsWith('.png')).sort()) {
  inputs['08_DOKUMENTATION/P41_SCREENSHOTS/' + name] = join(currentCaptures, name);
}
const intakeDocs = join(root, '../docs/P42_SCREENSHOTS');
for (const name of (await readdir(intakeDocs)).filter(name => name.endsWith('.png')).sort()) {
  inputs['08_DOKUMENTATION/P42_SCREENSHOTS/' + name] = join(intakeDocs, name);
}
inputs['08_DOKUMENTATION/P42_PRUEFBERICHT.md'] = join(root, '../docs/P42_PRUEFBERICHT.md');
inputs['08_DOKUMENTATION/P42_TESTPROTOKOLL.txt'] = join(root, '../docs/P42_TESTPROTOKOLL.txt');
inputs['08_DOKUMENTATION/P41_WIDGET_ABDECKUNG.md'] = join(root, '../docs/P41_WIDGET_ABDECKUNG.md');
if (version !== '0.4.2') {
  for (const name of ['P43_PRUEFBERICHT.md', 'P43_WIDGET_ABDECKUNG.md', 'P43_TESTPROTOKOLL.txt']) {
    inputs['08_DOKUMENTATION/' + name] = join(root, '../docs', name);
  }
  const outputCaptures = join(root, '../docs/P43_SCREENSHOTS');
  for (const name of (await readdir(outputCaptures)).filter(name => name.endsWith('.png')).sort()) {
    inputs['08_DOKUMENTATION/P43_SCREENSHOTS/' + name] = join(outputCaptures, name);
  }
}
if (['0.4.4', '0.4.5', '0.4.6', '0.4.7', '0.4.8', '0.4.9', '0.4.12'].includes(version)) {
  for (const name of ['P44_PRUEFBERICHT.md', 'P44_WIDGET_ABDECKUNG.md', 'P44_TESTPROTOKOLL.txt']) {
    inputs['08_DOKUMENTATION/' + name] = join(root, '../docs', name);
  }
  const snapshots = join(root, '../docs/P44_SCREENSHOTS');
  for (const name of (await readdir(snapshots)).filter(name => name.endsWith('.png')).sort()) {
    inputs['08_DOKUMENTATION/P44_SCREENSHOTS/' + name] = join(snapshots, name);
  }
}
if (version === '0.4.5' || version === '0.4.6' || version === '0.4.7' || (version === '0.4.8' || ['0.4.9','0.4.12'].includes(version))) {
  const require = createRequire(import.meta.url);
  const { registry, availability } = require(join(dist, 'test/widget-config.cjs'));
  const { kpis } = require(join(dist, 'test/kpi.cjs'));
  const catalog = join(dist, '08_DOKUMENTATION/KA_WIDGET_KATALOG.json');
  const widgets = Object.values(registry).map(widget => ({ ...widget, definition: kpis[widget.id] ?? null,
    ...(availability(widget.id) ? { qualification: availability(widget.id) } : {}) }));
  await writeFile(catalog, JSON.stringify({ program: version, widgets }, null, 2) + '\n');
  inputs['08_DOKUMENTATION/KA_WIDGET_KATALOG.json'] = catalog;
  for (const name of ['P45_PRUEFBERICHT.md', 'P45_WIDGET_ABDECKUNG.md', 'P45_TESTPROTOKOLL.txt', 'P45_PERFORMANCE.json']) {
    inputs['08_DOKUMENTATION/' + name] = join(root, '../docs', name);
  }
  const projections = join(root, '../docs/P45_SCREENSHOTS');
  for (const name of (await readdir(projections)).filter(name => name.endsWith('.png')).sort()) {
    inputs['08_DOKUMENTATION/P45_SCREENSHOTS/' + name] = join(projections, name);
  }
}
if (version === '0.4.6' || version === '0.4.7' || (version === '0.4.8' || ['0.4.9','0.4.12'].includes(version))) {
  for (const name of ['P46_PRUEFBERICHT.md', 'P46_TESTPROTOKOLL.txt', 'P46_PERFORMANCE.json']) {
    inputs['08_DOKUMENTATION/' + name] = join(root, '../docs', name);
  }
  const screenshots = join(root, '../docs/P46_SCREENSHOTS');
  for (const name of (await readdir(screenshots)).filter(name => name.endsWith('.png')).sort()) {
    inputs['08_DOKUMENTATION/P46_SCREENSHOTS/' + name] = join(screenshots, name);
  }
}
if (version === '0.4.7' || (version === '0.4.8' || ['0.4.9','0.4.12'].includes(version))) {
  inputs['08_DOKUMENTATION/ADR-005.md'] = join(root, '../docs/ADR-005.md');
  inputs['08_DOKUMENTATION/PROJEKTSTATUS.md'] = join(root, '../docs/PROJECT_STATUS.md');
  inputs['QUELLCODE/README.md'] = join(root, '../README.md');
  inputs['QUELLCODE/AGENTS.md'] = join(root, '../AGENTS.md');
  for (const name of (await readdir(join(root, '../docs'))).filter(name => /^P47_|^FACHKONZEPT_KA_0\.4\.7/.test(name) && /\.(md|json|txt)$/.test(name))) inputs['08_DOKUMENTATION/' + name] = join(root, '../docs', name);
  for (const name of (await readdir(join(root, '../docs/P47_SCREENSHOTS'))).filter(name => name.endsWith('.png'))) inputs['08_DOKUMENTATION/P47_SCREENSHOTS/' + name] = join(root, '../docs/P47_SCREENSHOTS', name);
}
if ((version === '0.4.8' || ['0.4.9','0.4.12'].includes(version))) {
  for (const name of ['EXPORTVERTRAG.md', 'ARCHITEKTUR.md', 'FACHBOARD_AUFTRAG_STANDARD.md', ...(await readdir(join(root, '../docs'))).filter(name => /^P48_.*\.(md|json|txt)$/.test(name))]) inputs['08_DOKUMENTATION/' + name] = join(root, '../docs', name);
  for (const name of (await readdir(join(root, '../docs/P48_SCREENSHOTS'))).filter(name => name.endsWith('.png'))) inputs['08_DOKUMENTATION/P48_SCREENSHOTS/' + name] = join(root, '../docs/P48_SCREENSHOTS', name);
}
if (['0.4.9','0.4.12'].includes(version)) {
  for (const name of (await readdir(join(root,'../docs'))).filter(name=>/^P49_.*\.(md|json|txt)$/.test(name))) inputs['08_DOKUMENTATION/'+name]=join(root,'../docs',name);
  for (const name of (await readdir(join(root,'../docs/P49_SCREENSHOTS'))).filter(name=>name.endsWith('.png'))) inputs['08_DOKUMENTATION/P49_SCREENSHOTS/'+name]=join(root,'../docs/P49_SCREENSHOTS',name);
}
if(version==='0.4.12'){for(const name of (await readdir(join(root,'../docs'))).filter(n=>/^P410_.*\.(md|json|txt|html)$/.test(n)))inputs['08_DOKUMENTATION/'+name]=join(root,'../docs',name);for(const name of(await readdir(join(root,'../docs/P410_SCREENSHOTS'))).filter(n=>n.endsWith('.png')))inputs['08_DOKUMENTATION/P410_SCREENSHOTS/'+name]=join(root,'../docs/P410_SCREENSHOTS',name);}
for (const [component, file] of [['echarts', 'LICENSE'], ['echarts', 'NOTICE'], ['zrender', 'LICENSE'], ['tslib', 'LICENSE.txt']]) {
  inputs['08_DOKUMENTATION/LIZENZEN/' + component + '-' + file + '.txt'] = join(root, 'node_modules', component, file);
}
for (const name of ['package.json', 'package-lock.json', 'tsconfig.json']) {
  inputs['QUELLCODE/application-core/' + name] = join(root, name);
}
for (const directory of ['src', 'scripts', 'templates', 'test', 'fixtures']) {
  for await (const path of find(join(root, directory), /\.(?:ts|mjs|cjs|js|css|html|json|csv)$/)) {
    inputs['QUELLCODE/application-core/' + relative(root, path).replaceAll('\\', '/')] = path;
  }
}
for (const path of new Set(Object.values(inputs))) {
  if (path.startsWith(join(root, '../docs') + '/') && !path.endsWith('.png')) {
    inputs['QUELLCODE/docs/' + relative(join(root, '../docs'), path).replaceAll('\\', '/')] = path;
  }
}
inputs['QUELLCODE/docs/fachboards/kundenabrechnung/widget_registry_KA.json'] =
  join(root, '../docs/fachboards/kundenabrechnung/widget_registry_KA.json');
inputs['QUELLCODE/docs/fachboards/kundenabrechnung/FACHKONZEPT_KA.md'] =
  join(root, '../docs/fachboards/kundenabrechnung/FACHKONZEPT_KA.md');
inputs['QUELLCODE/docs/fachboards/kundenabrechnung/forecast_reference.synthetic.json'] =
  join(root, '../docs/fachboards/kundenabrechnung/forecast_reference.synthetic.json');
const folders = ['01_ADMIN', '02_IMPORT', '03_DATA', '04_RELEASE', '05_UPDATE', '06_ARCHIV', '07_BACKUP', '08_DOKUMENTATION'];
const name = 'EWD-Dashboard-' + version + '.zip';
await checksum(archive(name, await withChecksums(inputs, 'install-SHA256SUMS.txt'), folders), name);
