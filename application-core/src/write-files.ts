import { ioMeasure } from './io-metrics';
import { fail, newId, type FileWriter } from './contracts';
import { asReader, directoryPicker, roleText, roleFile, type Directory } from './files';

export type FolderWriter = FileWriter & { directory: Directory; fileBytes(name: string): Promise<number>; withScratch<T>(run:(scratch:FolderWriter)=>Promise<T>):Promise<T> };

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
  return {
    ...reader,
    directory,
    // Only a newly generated, private scratch directory can be removed.
    async withScratch<T>(run:(scratch:FolderWriter)=>Promise<T>){
      const name='lw-scratch-'+newId();
      try{await directory.getDirectoryHandle(name);fail('LW-Arbeitsordner bereits vorhanden.');}catch(e){if(!(e instanceof DOMException)||e.name!=='NotFoundError')throw e;}
      const scratch=await directory.getDirectoryHandle(name,{create:true}) as Directory;
      try{return await run(openWriter(scratch,48*1024*1024));}
      finally{try{const current=await directory.getDirectoryHandle(name);if(await current.isSameEntry(scratch))await directory.removeEntry(name,{recursive:true});}catch{/* Unvollstaendige Arbeitsordner bleiben privat und werden nicht als Datenbestand gewertet. */}}
    },
    async fileBytes(name) { return (await (await directory.getFileHandle(name)).getFile()).size; },
    async create(name, text) {
      try {
        await ioMeasure('Vorhandensein prüfen',directory.name+'/'+name,()=>directory.getFileHandle(name));
        fail('Eine Datei mit diesem Namen ist bereits vorhanden. Vorhandene Dateien bleiben erhalten.');
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error;
      }
      const handle = await ioMeasure('Datei anlegen',directory.name+'/'+name,()=>directory.getFileHandle(name, { create: true }));
      const writable = await ioMeasure('Schreibstrom öffnen',directory.name+'/'+name,()=>handle.createWritable());
      try {
        await ioMeasure('Inhalt schreiben',directory.name+'/'+name,()=>writable.write(text),()=>({written:new TextEncoder().encode(text).byteLength}));
        await ioMeasure('Schreiben abschließen',directory.name+'/'+name,()=>writable.close());
      } catch (error) {
        await ioMeasure('Schreibstrom abbrechen',directory.name+'/'+name,()=>writable.abort()).catch(() => {});
        throw error;
      }
    },
  };
}
