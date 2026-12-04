import type { Directory } from '../files';
import type { Profile } from './profiles';
type Folders = { root?: Directory; data?: Directory; source?: Directory; results?: Directory };

async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('ewd-ka-local-folder-permissions', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('folders'); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
type PermissionKey = Profile | 'viewer';
export async function rememberFolders(profile: PermissionKey, folders: Folders | null) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('folders', 'readwrite');
      if (folders) transaction.objectStore('folders').put(folders, profile);
      else transaction.objectStore('folders').delete(profile);
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export async function permittedFolders(profile: PermissionKey) {
  const db = await database();
  let folders: Folders | undefined;
  try {
    folders = await new Promise<Folders | undefined>((resolve, reject) => {
      const request = db.transaction('folders').objectStore('folders').get(profile);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
  if (!folders) return null;
  const allowed: Folders = {};
  for (const [key, folder] of Object.entries(folders) as [keyof Folders, Directory][]) {
    const handle = folder as Directory & { queryPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<string> };
    if (await handle.queryPermission?.({ mode: key === 'source' || profile === 'viewer' ? 'read' : 'readwrite' }) === 'granted') allowed[key] = folder;
  }
  return allowed;
}
