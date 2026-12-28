'use strict';
// Saving what the page saves or exports. The page offers a file the browser's
// way (a download); this asks where it goes, starting in the folder that was
// used last, also after a restart. The page never learns the folder.
import type { SaveDialogOptions, SaveDialogReturnValue } from 'electron';
const fs: typeof import('node:fs') = require('node:fs');
const path: typeof import('node:path') = require('node:path');

const KINDS: Record<string, string> = {
  '.stl': 'STL model',
  '.3mf': '3MF model',
  '.zip': 'ZIP folder',
  '.slotfab': 'SlotForge Foundry project',
  '.slotplan': 'SlotForge Foundry layout',
  '.sqlite': 'Library backup',
  '.svg': 'SVG drawing',
};
const isFolder = (dir: unknown): dir is string => {
  try {
    return typeof dir === 'string' && path.isAbsolute(dir) && fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
};
const remove = (file: string) => {
  try {
    fs.rmSync(file, { force: true });
  } catch {} // still in use: the system clears its folder for temporary files
};

interface SaveOptions {
  /** The app's data folder, where the last folder is kept. */
  profile: string;
  /** Where to start when there is no last folder, or it is gone. */
  downloads: string;
  ask(options: SaveDialogOptions): Promise<SaveDialogReturnValue>;
  failed(name: string, message: string): void;
}

class SaveFiles {
  declare file: string;
  declare options: SaveOptions;
  declare last: unknown;
  /** One window at a time: files saved together are asked for one after another. */
  declare queue: Promise<void>;
  /** Temporary files not yet put in their place. */
  declare waiting: Set<string>;

  constructor(options: SaveOptions) {
    this.options = options;
    this.file = path.join(options.profile, 'save-folder.json');
    this.queue = Promise.resolve();
    this.waiting = new Set();
    try {
      this.last = JSON.parse(fs.readFileSync(this.file, 'utf8'))?.folder;
    } catch {}
  }

  folder() {
    return isFolder(this.last) ? this.last : this.options.downloads;
  }

  remember(folder: string) {
    if (folder === this.last) return;
    this.last = folder;
    // Not being able to keep it only means that the next start begins in Downloads.
    try {
      fs.writeFileSync(this.file, JSON.stringify({ folder }));
    } catch {}
  }

  /** Asks where `temp` goes and puts it there. `temp` is always removed. */
  save(temp: string, name: string) {
    this.waiting.add(temp);
    this.queue = this.queue.then(async () => {
      try {
        const ext = path.extname(name).toLowerCase(),
          all = { name: 'All files', extensions: ['*'] };
        const { canceled, filePath } = await this.options.ask({
          defaultPath: path.join(this.folder(), name),
          filters: KINDS[ext] ? [{ name: KINDS[ext], extensions: [ext.slice(1)] }, all] : [all],
          properties: ['showOverwriteConfirmation'],
        });
        if (canceled || !filePath) return;
        // A print kit can be large: the window keeps working while it is copied.
        await fs.promises.copyFile(temp, filePath);
        this.remember(path.dirname(filePath));
      } catch (e) {
        this.options.failed(name, (e as Error).message);
      } finally {
        this.drop(temp);
      }
    });
    return this.queue;
  }

  drop(temp: string) {
    this.waiting.delete(temp);
    remove(temp);
  }

  /** The app quits: what was not saved is not left behind. */
  clear() {
    for (const temp of [...this.waiting]) this.drop(temp);
  }
}

/** What `require('./save-files.cts')` returns. */
export type SaveFilesModule = { SaveFiles: typeof SaveFiles };
module.exports = { SaveFiles };
