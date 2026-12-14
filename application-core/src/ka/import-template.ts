import { exportContracts, headerRevisions, type ActiveSource } from '../export-contract';

export function csvHeader(header: readonly string[]) {
  return header.map(field => /[;"\r\n]/.test(field) ? '"' + field.replaceAll('"', '""') + '"' : field).join(';') + '\r\n';
}

export function importTemplate(source: ActiveSource, revisionIndex: number, base: boolean, local = new Date()) {
  const header = headerRevisions(source)[revisionIndex];
  if (!header || source === 'REF_001' && base) throw Error('Diese Vorlagenrevision ist nicht verfügbar.');
  const two = (n: number) => String(n).padStart(2, '0');
  const day = [String(local.getFullYear()).padStart(4,'0'), two(local.getMonth()+1), two(local.getDate())];
  const name = source === 'REF_001'
    ? 'Prozess-Status_' + day.join('') + '_' + [local.getHours(),local.getMinutes(),local.getSeconds()].map(two).join('') + '.csv'
    : exportContracts[source].exportName + (base ? '_BASE_' : '_') + day.join('-') + '.csv';
  return { name, text: csvHeader(header) };
}
