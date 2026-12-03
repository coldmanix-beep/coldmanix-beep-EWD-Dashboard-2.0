'use strict';

const { copyFileSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '../fixtures/ka');
const target = join(root, 'Sammeltest');
const key = 'KA_003_UEBERFAELLIGE_ABRECHNUNGSAUFTRAEGE_2026-11-';
mkdirSync(target, { recursive: true });
function fixture(source, destination) {
  copyFileSync(join(root, 'Sonderfaelle', source, key + destination + '.csv'), join(target, key + destination + '.csv'));
}
fixture('Dublette', '02 (1)');
fixture('Verspaetet', '09');
const corrected = readFileSync(join(root, 'Sonderfaelle/Korrektur', key + '16.csv'), 'utf8');
writeFileSync(join(target, key + '16 (1).csv'), corrected);
writeFileSync(join(target, key + '16 (2).csv'), corrected.replace('Korrektur', 'Synthetische Alternative').replace('SYN-A78', 'SYN-A79'));
copyFileSync(join(root, 'Sonderfaelle/Fehler', key + '02.csv'), join(target, key + '23 (2).csv'));
writeFileSync(join(target, 'SYN_UNBEKANNTER_EXPORT.csv'), 'SYNTHESE;HINWEIS\nJa;Unbekannter Exporttyp für die Prüfung\n');
