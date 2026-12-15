import { ioMeasure } from './io-metrics';
import { fail, type FileWriter } from './contracts';
import { asReader, directoryPicker, roleText, roleFile, type Directory } from './files';

export type FolderWriter = FileWriter & { directory: Directory; fileBytes(name: string): Promise<number> };

export async function chooseWritable(role: 'workspace' | 'results', other?: Directory | Directory[], allowPilot = false): Promise<FolderWriter> {
  const directory = await directoryPicker('readwrite');
  for (const related of (Array.isArray(other) ? other : other ? [other] : [])) {
    if (await directory.resolve(related) !== null || await related.resolve(directory) !== null) {
      fail('Arbeitsordner, Eingang und Ergebnisordner dürfen nicht ineinander liegen. Wählen Sie getrennte Ordner.');
    }
  }
  const writer = openWriter(directory, role === 'workspace' ? 192 * 1024 * 1024 : 128 * 1024);
  const entries = [];
  for await (const [name] of directory.entries()) entries.push(name);
  if (!allowPilot && entries.includes('ka-profile.json')) fail('Dieser Ordner gehört zum geschützten KA-Echtdatenpilot.');
  if (!entries.length) await writer.create(roleFile, roleText(role));
  else if (!entries.includes(roleFile) || await writer.read(roleFile) !== roleText(role)) {
    fail('Wählen Sie einen leeren Testordner oder einen Ordner derselben Art. Arbeits- und Ergebnisordner müssen getrennt sein.');
  }
  return writer;
}

export function openWriter(directory: Directory, maxBytes: number): FolderWriter {
  const reader = asReader(directory, maxBytes);
  async function write(handle: FileSystemFileHandle, text: string | Blob, emptyOnly = false) {
    const name = directory.name+'/'+handle.name;
    const writable = await ioMeasure('Schreibstrom öffnen',name,()=>handle.createWritable());
    try {
      if (emptyOnly && (await handle.getFile()).size !== 0) fail('Die vorhandene Datei wurde zwischenzeitlich befüllt. Öffnen Sie den Datenordner erneut.');
      await ioMeasure('Inhalt schreiben',name,()=>writable.write(text),()=>({written:typeof text === 'string' ? new TextEncoder().encode(text).byteLength : text.size}));
      await ioMeasure('Schreiben abschließen',name,()=>writable.close());
    } catch (error) {
      await ioMeasure('Schreibstrom abbrechen',name,()=>writable.abort()).catch(() => {});
      throw error;
    }
  }
  async function create(name: string, text: string | Blob) {
      try {
        await ioMeasure('Vorhandensein prüfen',directory.name+'/'+name,()=>directory.getFileHandle(name));
        fail('Eine Datei mit diesem Namen ist bereits vorhanden. Vorhandene Dateien bleiben erhalten.');
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error;
      }
      const handle = await ioMeasure('Datei anlegen',directory.name+'/'+name,()=>directory.getFileHandle(name, { create: true }));
      await write(handle,text);
  }
  return {
    ...reader,
    directory,
    async fileBytes(name) { return (await (await directory.getFileHandle(name)).getFile()).size; },
    async completeEmpty(name, text) {
      const handle = await ioMeasure('Dateihandle öffnen',directory.name+'/'+name,()=>directory.getFileHandle(name));
      await write(handle,text,true);
    },
    create, createBlob: create,
  };
}
