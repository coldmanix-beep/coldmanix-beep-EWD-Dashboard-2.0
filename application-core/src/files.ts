import { ioMeasure, readBuffer, tagFile } from './io-metrics';
import { fail, type FileReader } from './contracts';

export interface Directory extends FileSystemDirectoryHandle {
  entries(): AsyncIterableIterator<[string, FileSystemHandle]>;
}
type Picker = (options: { mode: 'read' | 'readwrite' }) => Promise<Directory>;
export const roleFile = 'ewd-p2-ordner.json';
export const roleText = (role: 'workspace' | 'results') => JSON.stringify({ format: 'ewd-p2-folder-1', role });

export function directoryPicker(mode: 'read' | 'readwrite') {
  const picker = (window as Window & { showDirectoryPicker?: Picker }).showDirectoryPicker;
  if (!picker) return fail('Der Browser bietet hier keinen Ordnerzugriff an. Verwenden Sie die Paketdatei.');
  return picker.call(window, { mode });
}

export function asReader(directory: Directory, maxBytes: number, role = directory.name): FileReader {
  return {
    async blob(name) { return (await directory.getFileHandle(name)).getFile(); },
    async names() {
      const names:string[]=[];const iterator=directory.entries();for(;;){const next=await ioMeasure('Ordner-Eintrag lesen',directory.name,()=>iterator.next());if(next.done)break;const [name,handle]=next.value;if(handle.kind==='file')names.push(name);}return names;
    },
    async read(name, limitBytes) {
      const handle = await ioMeasure('Dateihandle öffnen', name, () => directory.getFileHandle(name));
      const file = tagFile(await ioMeasure('Dateimetadaten lesen', directory.name+'/'+name, () => handle.getFile()),directory.name+'/'+name);
      return readText(file, Math.min(maxBytes, limitBytes ?? maxBytes), role, name);
    },
  };
}

export class FileReadLimitError extends Error {
  constructor(role: string, name: string, actual: number, limit: number) {
    const bytes = new Intl.NumberFormat('de-DE');
    super('Lesen · ' + role + ' · „' + name + '“: ' + bytes.format(actual) +
      ' Byte überschreiten die Lesegrenze von ' + bytes.format(limit) +
      ' Byte. Der Dateiinhalt wurde nicht gelesen. Prüfen Sie unter Performance den letzten Lauf und verwenden Sie einen intakten Daten- oder Sicherungsstand. Bewahren Sie die Originaldatei auf.');
  }
}

export async function readText(file: File, maxBytes: number, role = 'Dateiauswahl', name = file.name) {
  if (file.size > maxBytes) throw new FileReadLimitError(role, name, file.size, maxBytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(await readBuffer(file)); }
  catch { return fail('Die Datei kann nicht als UTF-8 gelesen werden.'); }
}

export async function readResultsFolder() {
  const folder = asReader(await directoryPicker('read'), 128 * 1024);
  if (!(await folder.names()).includes(roleFile) || await folder.read(roleFile) !== roleText('results')) {
    fail('Wählen Sie den freigegebenen Ergebnisordner. Der private Arbeitsordner ist dafür ungeeignet.');
  }
  return folder;
}
