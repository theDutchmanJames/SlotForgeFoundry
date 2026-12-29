import { openStore } from './project.ts';
import {
  LIBRARY_VERSION,
  MAX_LIBRARY_BYTES,
  addCollection,
  applyToCollection,
  deleteCollection,
  deleteLayout,
  deletePiece,
  deleteStlPart,
  duplicateCollection,
  duplicatePiece,
  inspectLibraryBytes,
  newLibraryDatabase,
  readCollections,
  readLayout,
  readLayouts,
  readStlPart,
  readStlParts,
  renameCollection,
  renamePiece,
  renameStlPart,
  renameLayout,
  replaceLibrary,
  saveLayout,
  saveStlPart,
  saveRecipe,
  setCollectionProfile,
  setCollectionRules,
  resetCollectionSegments,
  setCollectionTrackside,
  setCollectionMarkings,
  setCollectionTexture,
  setCollectionOffroad,
  setCollectionBorders,
  readBuildings,
  readBuilding,
  saveBuilding,
  renameBuilding,
  deleteBuilding,
  readTyres,
  readTyre,
  saveTyre,
  renameTyre,
  deleteTyre,
} from './library-database.ts';
import type { Database, SqlJsConfig, SqlJsStatic } from 'sql.js';
import type { LibraryProfile } from './library-profile.ts';
import type {
  DefaultsOptions,
  Expected,
  NewPiece,
} from './library-database.ts';
import type {
  PackBorders,
  PackMarkings,
  PackOffroad,
  PackRules,
  PackTexture,
  PackTrackside,
} from './track-pack-rules.ts';

/** How a call opens the library: to read it, to change it, or to make sure it exists. */
type Mode = 'read' | 'write' | 'initialize';
/** The opened library database, and the revision token it was opened at. */
interface Cached {
  revision: unknown;
  db: Database;
}
/** The library on this device, as openTrackLibrary() opens it. */
export type TrackLibrary = Awaited<ReturnType<typeof openTrackLibrary>>;

const key = 'track-library';
// Every save also stores a new revision token. Reads keep the last opened
// database and use it while the stored token is unchanged, so they skip
// loading the whole file (which can be tens of MB with STL parts). Saves still
// read the latest file in their own transaction, so a change made in another
// window, even by an older version without tokens, is never lost.
const revisionKey = 'track-library-revision';
let cached: Cached | null = null; // { revision, db }
const newRevision = () =>
  globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random();
let sqliteLoad: Promise<SqlJsStatic> | undefined;
function sqlite() {
  // Vite embeds the browser build and WASM in the standalone HTML. Only
  // create the SQLite runtime when someone actually opens their library.
  sqliteLoad ??= Promise.all([
    import('sql.js/dist/sql-wasm-browser.js'),
    import('sql.js/dist/sql-wasm-browser.wasm?url&inline'),
  ])
    .then(async ([module, wasm]) => {
      const wasmBinary = new Uint8Array(
        await (await fetch(wasm.default)).arrayBuffer(),
      );
      // sql.js takes the bytes as a Uint8Array too; its types only say ArrayBuffer.
      return module.default({ wasmBinary } as unknown as SqlJsConfig);
    })
    .catch((err) => {
      sqliteLoad = undefined;
      throw err;
    });
  return sqliteLoad;
}

// IndexedDB serializes read-write transactions on the store across all
// windows. Read the latest binary, run the synchronous SQL operation, and
// publish its replacement in that same transaction. Release success only
// after the transaction commits, including on quota/connection failures.
async function access<T>(SQL: SqlJsStatic, mode: Mode, operation?: (db: Database) => T) {
  const idb = (await openStore()) as IDBDatabase;
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = idb.transaction(
        'workbench',
        mode === 'read' ? 'readonly' : 'readwrite',
      );
      const store = tx.objectStore('workbench');
      let result: T | undefined, failure: unknown;
      let keep: Cached | null = null; // the database to cache once the transaction commits
      tx.onabort = () => {
        // A save that failed to commit leaves its prepared database unused.
        if (keep && keep.db !== cached?.db) keep.db.close();
        keep = null;
        reject(
          failure ??
            tx.error ??
            Error('The library could not be saved on this device.'),
        );
      };
      tx.oncomplete = () => {
        if (keep) {
          if (cached?.db !== keep.db) cached?.db.close();
          cached = keep;
        }
        resolve(result as T);
      };
      const revisionRequest = store.get(revisionKey);
      revisionRequest.onsuccess = () => {
        const revision = revisionRequest.result;
        if (
          mode !== 'write' &&
          revision !== undefined &&
          cached?.revision === revision
        ) {
          try {
            // A revision was stored and the cached database has it, so there is one.
            result = mode === 'read' ? operation?.(cached!.db) : undefined;
          } catch (err) {
            failure = err;
            tx.abort();
          }
          return;
        }
        readFile(revision);
      };
      const readFile = (revision: unknown) => {
        const request = store.get(key);
        request.onsuccess = () => {
          let db: Database | null | undefined;
          try {
            const bytes = request.result;
            if (!bytes && mode === 'read')
              throw Error('The local library was cleared. Reopen the library.');
            db = bytes
              ? new SQL.Database(bytes)
              : newLibraryDatabase(SQL, true);
            if (bytes) {
              const version = db.exec('PRAGMA user_version')[0].values[0][0] as number;
              if (version >= 1 && version < LIBRARY_VERSION) {
                const collections = inspectLibraryBytes(SQL, bytes);
                db.close();
                db = newLibraryDatabase(SQL, false);
                replaceLibrary(db, collections);
              } else if (version !== LIBRARY_VERSION) {
                throw Error(
                  'This track library needs a different version of SlotForge Foundry.',
                );
              } else if (mode === 'initialize') {
                // An existing library from before revision tokens gets one now.
                const token = revision ?? newRevision();
                if (revision === undefined) store.put(token, revisionKey);
                keep = { revision: token, db };
                db = null;
                return;
              }
            }
            if (mode === 'write') db.run('PRAGMA foreign_keys=ON; BEGIN');
            result = operation?.(db);
            if (mode === 'write') db.run('COMMIT');
            if (mode !== 'read') {
              const updated = db.export();
              if (updated.length > MAX_LIBRARY_BYTES)
                throw Error('This library exceeds the 128 MiB file limit.');
              const token = newRevision();
              store.put(updated, key);
              store.put(token, revisionKey);
              keep = { revision: token, db };
              db = null;
            } else if (revision !== undefined) {
              keep = { revision, db };
              db = null;
            }
          } catch (err) {
            failure = err;
            keep = null;
            tx.abort();
          } finally {
            db?.close();
          }
        };
      };
    });
  } finally {
    idb.close();
  }
}

export async function openTrackLibrary() {
  const SQL = await sqlite();
  await access(SQL, 'initialize');
  const write = <T>(run: (db: Database) => T) => access(SQL, 'write', run);
  return {
    list: () => access(SQL, 'read', readCollections),
    createCollection: (name: string, profile: LibraryProfile = {}, pieces: readonly NewPiece[] = [], rules?: PackRules) =>
      write((db) => addCollection(db, name, profile, pieces, rules)),
    savePiece: (id: string, piece: NewPiece, options?: Expected & { profile?: LibraryProfile }) =>
      write((db) => saveRecipe(db, id, piece, options)),
    setProfile: (id: string, profile: LibraryProfile, options?: Expected) =>
      write((db) => setCollectionProfile(db, id, profile, options)),
    setRules: (id: string, rules: Partial<PackRules>, options?: Expected) =>
      write((db) => setCollectionRules(db, id, rules, options)),
    setMarkings: (id: string, markings: Partial<PackMarkings>, options?: DefaultsOptions) =>
      write((db) => setCollectionMarkings(db, id, markings, options)),
    setTexture: (id: string, texture: Partial<PackTexture>, options?: DefaultsOptions) =>
      write((db) => setCollectionTexture(db, id, texture, options)),
    setOffroad: (id: string, offroad: Partial<PackOffroad>, options?: DefaultsOptions) =>
      write((db) => setCollectionOffroad(db, id, offroad, options)),
    setBorders: (id: string, borders: Partial<PackBorders>, options?: DefaultsOptions) =>
      write((db) => setCollectionBorders(db, id, borders, options)),
    setTrackside: (id: string, trackside: Partial<PackTrackside>, options?: DefaultsOptions) =>
      write((db) => setCollectionTrackside(db, id, trackside, options)),
    resetSegments: (id: string, options?: Expected) =>
      write((db) => resetCollectionSegments(db, id, options)),
    applyToCollection: (id: string, change: Parameters<typeof applyToCollection>[2], options?: Expected) =>
      write((db) => applyToCollection(db, id, change, options)),
    renamePack: (id: string, name: string) => write((db) => renameCollection(db, id, name)),
    duplicatePack: (id: string, name?: string) =>
      write((db) => duplicateCollection(db, id, name)),
    deletePack: (id: string) => write((db) => deleteCollection(db, id)),
    renamePiece: (id: string, name: string) => write((db) => renamePiece(db, id, name)),
    duplicatePiece: (id: string, name?: string) => write((db) => duplicatePiece(db, id, name)),
    deletePiece: (id: string) => write((db) => deletePiece(db, id)),
    layouts: () => access(SQL, 'read', readLayouts),
    layout: (id: string) => access(SQL, 'read', (db) => readLayout(db, id)),
    saveLayout: (layout: Parameters<typeof saveLayout>[1]) => write((db) => saveLayout(db, layout)),
    deleteLayout: (id: string) => write((db) => deleteLayout(db, id)),
    renameLayout: (id: string, name: string) => write((db) => renameLayout(db, id, name)),
    stlParts: () => access(SQL, 'read', readStlParts),
    stlPart: (id: string) => access(SQL, 'read', (db) => readStlPart(db, id)),
    saveStlPart: (part: Parameters<typeof saveStlPart>[1]) => write((db) => saveStlPart(db, part)),
    renameStlPart: (id: string, name: string) => write((db) => renameStlPart(db, id, name)),
    deleteStlPart: (id: string) => write((db) => deleteStlPart(db, id)),
    buildings: () => access(SQL, 'read', readBuildings),
    building: (id: string) => access(SQL, 'read', (db) => readBuilding(db, id)),
    saveBuilding: (building: Parameters<typeof saveBuilding>[1]) => write((db) => saveBuilding(db, building)),
    renameBuilding: (id: string, name: string) => write((db) => renameBuilding(db, id, name)),
    deleteBuilding: (id: string) => write((db) => deleteBuilding(db, id)),
    tyres: () => access(SQL, 'read', readTyres),
    tyre: (id: string) => access(SQL, 'read', (db) => readTyre(db, id)),
    saveTyre: (tyre: Parameters<typeof saveTyre>[1]) => write((db) => saveTyre(db, tyre)),
    renameTyre: (id: string, name: string) => write((db) => renameTyre(db, id, name)),
    deleteTyre: (id: string) => write((db) => deleteTyre(db, id)),
    exportBytes: () => access(SQL, 'read', (db) => db.export()),
    inspectBytes: (bytes: Uint8Array) => inspectLibraryBytes(SQL, bytes),
    importBytes: async (
      bytes: Uint8Array,
      { expectedCollections }: { expectedCollections?: readonly { id: string; revision: number }[] } = {},
    ) => {
      const collections = inspectLibraryBytes(SQL, bytes);
      await write((db) =>
        replaceLibrary(db, collections, expectedCollections, { restore: true }),
      );
    },
  };
}
