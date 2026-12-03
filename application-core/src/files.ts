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

export function asReader(directory: Directory, maxBytes: number): FileReader {
  return {
    async names() {
      const names = [];
      for await (const [name, handle] of directory.entries()) if (handle.kind === 'file') names.push(name);
      return names;
    },
    async read(name) {
      const file = await (await directory.getFileHandle(name)).getFile();
      return readText(file, maxBytes);
    },
  };
}

export async function readText(file: File, maxBytes: number) {
  if (file.size > maxBytes) fail('Die gewählte Datei ist zu groß.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()); }
  catch { return fail('Die Datei kann nicht als UTF-8 gelesen werden.'); }
}

export async function readResultsFolder() {
  const folder = asReader(await directoryPicker('read'), 128 * 1024);
  if (!(await folder.names()).includes(roleFile) || await folder.read(roleFile) !== roleText('results')) {
    fail('Wählen Sie den freigegebenen Ergebnisordner. Der private Arbeitsordner ist dafür ungeeignet.');
  }
  return folder;
}
