'use strict';

const { openAsBlob } = require('node:fs');
const fs = require('node:fs/promises');
const { join } = require('node:path');

function scratch(path) {
  return {
    async getDirectoryHandle(name, { create } = {}) {
      const child = join(path, name);
      if (create) await fs.mkdir(child);
      return scratch(child);
    },
    removeEntry(name, { recursive } = {}) {
      return fs.rm(join(path, name), { recursive: Boolean(recursive) });
    },
    async getFileHandle(name) {
      const file = join(path, name);
      return {
        getFile: () => openAsBlob(file),
        async createWritable() {
          const handle = await fs.open(file, 'wx');
          return {
            async write(bytes) { await handle.writeFile(bytes); },
            close: () => handle.close(),
            abort: () => handle.close(),
          };
        },
      };
    },
  };
}

module.exports = { scratch };
