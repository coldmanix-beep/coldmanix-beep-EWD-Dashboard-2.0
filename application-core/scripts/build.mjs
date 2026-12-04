import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = file => readFile(join(root, file), 'utf8');
// The retained P2 application keeps its own schema/program version.
const version = /^export const appVersion = '([^']+)';/.exec(await read('src/contracts.ts'))?.[1];
if (!version) throw new Error('Die Version des erhaltenen P2-Programms fehlt.');
const css = await read('templates/style.css');
const target = ['chrome110', 'edge110'];
async function bundle(entry, define) {
  const result = await build({ absWorkingDir: root, entryPoints: ['src/' + entry + '.ts'], bundle: true,
    write: false, format: 'iife', target, define, legalComments: 'none' });
  return result.outputFiles[0].text;
}

const worker = await bundle('worker');
const inline = source => {
  if (/<\/script/i.test(source)) throw new Error('JavaScript kann nicht sicher eingebettet werden.');
  return '<script>\n' + source + '</script>';
};
const contents = [
  ['Admin.html', inline(await bundle('admin', { __WORKER_SOURCE__: JSON.stringify(worker) }))],
  ['Dashboard.html', inline(await bundle('viewer'))],
  ['START_HIER.html', ''],
];
await mkdir(join(root, 'dist'), { recursive: true });
for (const [file, script] of contents) {
  const html = (await read('templates/' + file)).replaceAll('@@VERSION@@', version)
    .replace('<!-- STYLE -->', () => '<style>\n' + css + '</style>')
    .replace('<!-- SCRIPT -->', () => script);
  await writeFile(join(root, 'dist', file), html);
}
await build({
  absWorkingDir: root, entryPoints: ['contracts', 'importer', 'kpi', 'observability', 'release', 'publish', 'workspace']
    .map(entry => 'src/' + entry + '.ts'),
  bundle: true, platform: 'node', format: 'cjs', outExtension: { '.js': '.cjs' }, outdir: 'dist/test',
});
