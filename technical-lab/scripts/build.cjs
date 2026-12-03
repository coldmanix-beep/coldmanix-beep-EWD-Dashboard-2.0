'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sql = read('node_modules/sql.js/dist/sql-wasm.js');
const wasm = fs.readFileSync(path.join(root, 'node_modules/sql.js/dist/sql-wasm.wasm')).toString('base64');
const embedded = value => JSON.stringify(value).replaceAll('<', '\\u003c');

const script = [
  'const SQL_JS_SOURCE = ' + embedded(sql) + ';',
  'const WASM_BASE64 = ' + embedded(wasm) + ';',
  sql,
  read('src/core.js'),
  read('src/browser.js'),
].join('\n');
if (/<\/script/i.test(script)) throw new Error('JavaScript enthält ein schließendes HTML-Script-Tag');

const html = read('src/offline.html').replace('<!-- INLINE_LAB -->', () => '<script>\n' + script + '\n</script>');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/EWD-Technical-Lab.html'), html);
