import { takesRoadTexture } from './geometry/road-texture.ts';
import {
  starterPack,
  trackWithProfile,
  validateLibraryProfile,
} from './library-profile.ts';
import { currentJointSettings } from './geometry/joint-fit.ts';
import { takesOffroad } from './geometry/offroad.ts';
import {
  applyPackBorders,
  applyPackOffroad,
  packRuleExtras,
  rulesFromPieces,
  takesPackBorders,
  validatePackBorders,
  validatePackMarkings,
  validatePackOffroad,
  validatePackTexture,
  validatePackRules,
  validatePackTrackside,
} from './track-pack-rules.ts';
import { defaultStartingGrid } from './geometry/starting-grid.ts';
import { validateLayout } from './planner-model.ts';
import { checkProject } from './project.ts';
import { normaliseSlotPosition, slotForm } from './slot-position.ts';
import { checkTyre } from './geometry/tyre-design.ts';
import { validateBuilding } from './geometry/building.ts';
import { checkColours } from './building-colours.ts';
import type { Database, SqlJsStatic, SqlValue } from 'sql.js';
import type { TrackParams } from './track.ts';
import type { LibraryProfile, LibraryTrack } from './library-profile.ts';
import type {
  PackBorders,
  PackDimensions,
  PackMarkings,
  PackOffroad,
  PackRules,
  PackTexture,
  PackTrackside,
} from './track-pack-rules.ts';

// any: a row read from the library file; each use checks what it reads
type Row = Record<string, any>;
/** A piece of a track pack as the library keeps it. */
export interface PackPiece {
  id: string;
  name: string;
  track: LibraryTrack;
}
/** A piece before it has an id of its own. */
export interface NewPiece {
  id?: string;
  name: string;
  track: LibraryTrack;
}
/** A track pack (a collection): its shared profile, its rules and its pieces. */
export interface TrackPack {
  id: string;
  name: string;
  profile: LibraryProfile;
  rules: PackRules;
  revision: number;
  pieces: PackPiece[];
}
/** The packs of a library file, with its other shelves when the file has them. */
export type LibraryBackup = TrackPack[] & {
  layouts?: SavedLayout[];
  stlParts?: StlPart[];
  buildings?: SavedBuilding[];
  tyres?: SavedTyre[];
};
/** The revision of its pack a change was made from. */
export interface Expected {
  expectedRevision?: number;
}
/** A change to a pack's defaults: the piece open in the editor arrives as edited. */
export interface DefaultsOptions extends Expected {
  piece?: { id: string; track: LibraryTrack };
}
/** A layout as the Library lists it. */
export type LayoutSummary = ReturnType<typeof readLayouts>[number];
/** A layout with its plan. */
export type SavedLayout = ReturnType<typeof readLayout>;
/** The pack piece an STL part was made from. */
export type StlSource = NonNullable<ReturnType<typeof checkedSource>>;
/** An STL part as the Library lists it. */
export type StlPartSummary = ReturnType<typeof readStlParts>[number];
/** An STL part with its model. */
export type StlPart = ReturnType<typeof readStlPart>;
/** A building on the Library's shelf. */
export type SavedBuilding = ReturnType<typeof readBuilding>;
/** A tyre on the Library's shelf. */
export type SavedTyre = ReturnType<typeof readTyre>;

const applicationId = 0x53464c42; // SFLB
export const LIBRARY_VERSION = 7;
export const MAX_LIBRARY_BYTES = 128 * 1024 * 1024;
const legacyTables = {
  collections:
    'CREATE TABLE collections (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, profile TEXT NOT NULL, revision INTEGER NOT NULL CHECK (revision >= 1))',
  pieces:
    'CREATE TABLE pieces (id TEXT PRIMARY KEY NOT NULL, collection_id TEXT NOT NULL REFERENCES collections(id), name TEXT NOT NULL, track TEXT NOT NULL)',
};
const packTables = {
  ...legacyTables,
  collections:
    'CREATE TABLE collections (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, profile TEXT NOT NULL, revision INTEGER NOT NULL CHECK (revision >= 1), rules TEXT NOT NULL)',
};
// Version 5 adds the other two shelves of the Library. A layout keeps the
// pack it was planned with (it may outlive that pack: no foreign key), and an
// STL part may be based on another STL part or on a piece of a pack.
const shelfTables = {
  ...packTables,
  layouts:
    'CREATE TABLE layouts (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, collection_id TEXT, data TEXT NOT NULL, updated INTEGER NOT NULL)',
  stl_parts:
    'CREATE TABLE stl_parts (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, based_on TEXT, source TEXT, project TEXT NOT NULL, updated INTEGER NOT NULL)',
};
// Version 6 adds a shelf of buildings: each keeps its settings, not its STL.
const buildingTables = {
  ...shelfTables,
  buildings:
    'CREATE TABLE buildings (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL)',
};
// Version 7 adds a shelf of tyres, with the settings of their moulds.
const tables = {
  ...buildingTables,
  tyres: 'CREATE TABLE tyres (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL)',
};
const tablesFor = (version: number) =>
  version === 1 ? legacyTables : version < 5 ? packTables : version < 6 ? shelfTables : version < 7 ? buildingTables : tables;
const invalidFile = () =>
  Error('Choose a SlotForge track library (.sqlite) exported from Foundry.');

function rows(db: Database, sql: string, params: SqlValue[] = []): Row[] {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const result = [];
    while (stmt.step()) result.push(stmt.getAsObject());
    return result;
  } finally {
    stmt.free();
  }
}
function nameOf(value: unknown) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > 2048
  ) {
    throw Error('Enter a name between 1 and 2,048 characters.');
  }
  return value.trim();
}
function checkedId(value: unknown) {
  if (typeof value !== 'string' || !/^[\w.-]{1,128}$/.test(value))
    throw invalidFile();
  return value;
}
// any: a revision from the file or a caller, checked here
function checkedRevision(value: any): number {
  if (
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value === Number.MAX_SAFE_INTEGER
  )
    throw invalidFile();
  return value;
}
function collectionRow(db: Database, id: string, expectedRevision?: number) {
  const [row] = rows(
    db,
    'SELECT revision, profile, rules FROM collections WHERE id=?',
    [checkedId(id)],
  );
  if (!row)
    throw Error('This collection no longer exists. Reopen the library.');
  if (expectedRevision !== undefined && expectedRevision !== row.revision) {
    throw Error(
      'This collection changed in another window. Reopen it to use its latest settings.',
    );
  }
  return row;
}
function validateRecipe(piece: { name: string; track: LibraryTrack }, profile: LibraryProfile) {
  try {
    trackWithProfile(piece.track, profile);
  } catch (err) {
    throw Error(nameOf(piece.name) + ': ' + (err as Error).message);
  }
}
function savedTrack(track: LibraryTrack) {
  return JSON.stringify({
    ...track,
    params: currentJointSettings(track.params),
  });
}
function insertPiece(db: Database, collectionId: string, piece: NewPiece, profile: LibraryProfile, id: string) {
  const name = nameOf(piece.name);
  validateRecipe(piece, profile);
  db.run(
    'INSERT INTO pieces(id, collection_id, name, track) VALUES (?,?,?,?)',
    [id, collectionId, name, savedTrack(piece.track)],
  );
}

export function readCollections(db: Database, version = LIBRARY_VERSION): TrackPack[] {
  const collections = rows(
    db,
    'SELECT id, name, profile, revision' +
      (version === 1 ? '' : ', rules') +
      ' FROM collections ORDER BY rowid',
  ).map((row) => ({
    ...(row as TrackPack),
    profile: validateLibraryProfile(JSON.parse(row.profile)),
    // A version 1 file has no rules: they are made from its pieces below.
    rules: version === 1 ? null : validatePackRules(JSON.parse(row.rules)),
    pieces: [],
  }) as TrackPack);
  const byId = new Map(collections.map((c) => [c.id, c]));
  for (const row of rows(
    db,
    'SELECT id, collection_id, name, track FROM pieces ORDER BY rowid',
  )) {
    const owner = byId.get(row.collection_id);
    if (!owner) throw invalidFile();
    const track = JSON.parse(row.track);
    if (track?.params) track.params = currentJointSettings(track.params);
    owner.pieces.push({
      id: row.id,
      name: row.name,
      track,
    });
  }
  if (version === 1)
    for (const collection of collections)
      collection.rules = rulesFromPieces(collection.pieces, collection.name);
  return collections;
}
function insertCollection(
  db: Database,
  { id, name, profile, pieces, revision, rules }: Omit<TrackPack, 'rules'> & { rules?: PackRules | null },
) {
  profile = validateLibraryProfile(profile);
  rules = validatePackRules(rules ?? rulesFromPieces(pieces));
  db.run(
    'INSERT INTO collections(id, name, profile, revision, rules) VALUES (?,?,?,?,?)',
    [
      id,
      nameOf(name),
      JSON.stringify(profile),
      checkedRevision(revision),
      JSON.stringify(rules),
    ],
  );
  for (const p of pieces) insertPiece(db, id, p, profile, checkedId(p.id));
}
function newCollection(name: string, profile: LibraryProfile, pieces: readonly NewPiece[], rules?: PackRules): TrackPack {
  return {
    id: crypto.randomUUID(),
    name,
    profile,
    rules:
      rules === undefined
        ? rulesFromPieces(pieces)
        : validatePackRules(rules, profile),
    revision: 1,
    pieces: pieces.map((piece) => ({ ...piece, id: crypto.randomUUID() })),
  };
}
export function addCollection(
  db: Database,
  name: string,
  profile: LibraryProfile = {},
  pieces: readonly NewPiece[] = [],
  rules?: PackRules,
) {
  const collection = newCollection(name, profile, pieces, rules);
  insertCollection(db, collection);
  return collection.id;
}
function singleLanePreset(existing: readonly { name: string }[]) {
  const pack = starterPack(1);
  // A user may already have chosen the shipped name for their own pack.
  let name = pack.name;
  for (let i = 1; existing.some(c => c.name === name); i++)
    name = pack.name + (i === 1 ? ' (preset)' : ' (preset ' + i + ')');
  return newCollection(name, pack.profile, pack.pieces, pack.rules);
}

function addMissingStarterGrid(collections: TrackPack[], lanes: number) {
  const pack = starterPack(lanes);
  // Old seeds have random IDs. Recognize the stock road family as well as
  // its name so a same-named custom collection keeps its own members.
  const stockCurves = pack.pieces.filter(piece => piece.track.params.kind === 'curve');
  const stockRadii = new Map(stockCurves.map(piece => [piece.name, piece.track.params.radius]));
  const isStockCurve = ({ name, track: { params } }: NewPiece) =>
    params.kind === 'curve' && params.lanes === lanes && params.width === pack.rules.width &&
    (params.curveGridRadius === stockCurves[0].track.params.curveGridRadius || params.radius === stockRadii.get(name));
  const candidates = collections.filter(c => c.pieces.some(isStockCurve));
  // The single-lane seed was given a suffix if the name already existed.
  const preset = lanes === 1 && candidates.find(c => /^SlotForge Basic Single Lane \(preset(?: \d+)?\)$/.test(c.name));
  const collection = preset || candidates.find(c => c.name === pack.name);
  if (!collection || collection.pieces.some(piece => piece.track.params.startingGrid)) return;
  // The starter pack always has its starting grid.
  const grid = pack.pieces.find(piece => piece.track.params.startingGrid)!;
  grid.track.params.startingGrid = defaultStartingGrid({ ...grid.track.params, ...collection.profile } as Parameters<typeof defaultStartingGrid>[0]);
  try {
    trackWithProfile(grid.track, collection.profile);
  } catch {
    // Existing recipes were checked before migration. A custom profile
    // may leave no room for the new marks or their stock connectors.
    return;
  }
  const defaultName = grid.name;
  for (let i = 1; collection.pieces.some(piece => piece.name === grid.name); i++)
    grid.name = defaultName + (i === 1 ? ' (preset)' : ' (preset ' + i + ')');
  const firstCurve = collection.pieces.findIndex(piece => piece.track.params.kind === 'curve');
  collection.pieces.splice(firstCurve, 0, { ...grid, id: crypto.randomUUID() });
  collection.revision = checkedRevision(collection.revision + 1);
}
export function newLibraryDatabase(SQL: SqlJsStatic, seed: boolean) {
  const db = new SQL.Database();
  try {
    db.run(
      `PRAGMA application_id=${applicationId}; PRAGMA user_version=${LIBRARY_VERSION}; PRAGMA foreign_keys=ON;`,
    );
    for (const sql of Object.values(tables)) db.run(sql);
    if (seed) {
      const pack = starterPack();
      addCollection(db, pack.name, pack.profile, pack.pieces, pack.rules);
      insertCollection(db, singleLanePreset([]));
    }
    return db;
  } catch (err) {
    db.close();
    throw err;
  }
}

export function saveRecipe(
  db: Database,
  collectionId: string,
  piece: NewPiece,
  { profile, expectedRevision }: Expected & { profile?: LibraryProfile } = {},
) {
  const row = collectionRow(db, collectionId, expectedRevision);
  const chosenProfile = validateLibraryProfile(
    profile === undefined ? JSON.parse(row.profile) : profile,
  );
  const id = piece.id === undefined ? crypto.randomUUID() : checkedId(piece.id);
  if (profile !== undefined) {
    validateMembers(db, collectionId, chosenProfile, id);
    validatePackRules(JSON.parse(row.rules), chosenProfile);
  }
  if (piece.id === undefined) {
    insertPiece(db, collectionId, piece, chosenProfile, id);
  } else {
    validateRecipe(piece, chosenProfile);
    db.run('UPDATE pieces SET name=?, track=? WHERE id=? AND collection_id=?', [
      nameOf(piece.name),
      savedTrack(piece.track),
      id,
      collectionId,
    ]);
    if (db.getRowsModified() !== 1)
      throw Error('This piece no longer belongs to this collection.');
  }
  updateRevision(db, collectionId, chosenProfile, row.revision);
  return id;
}
function validateMembers(db: Database, id: string, profile: LibraryProfile, exceptId = '') {
  const members = rows(
    db,
    'SELECT name, track FROM pieces WHERE collection_id=? AND id<>?',
    [id, exceptId],
  );
  for (const row of members)
    validateRecipe({ name: row.name, track: JSON.parse(row.track) }, profile);
}
function updateRevision(db: Database, id: string, profile: LibraryProfile, previous: number) {
  db.run('UPDATE collections SET profile=?, revision=? WHERE id=?', [
    JSON.stringify(profile),
    checkedRevision(previous + 1),
    id,
  ]);
}
/**
 * The trackside accessories of a pack: kept in its rules for new pieces, and
 * written into every piece it has. A piece can be changed afterwards.
 */
export function setCollectionTrackside(db: Database, id: string, trackside: Partial<PackTrackside>, options?: DefaultsOptions) {
  return setCollectionDefaults(db, id, 'trackside', validatePackTrackside(trackside), options);
}
/** The white lines and kerbstones of a pack, kept and written the same way. */
export function setCollectionMarkings(db: Database, id: string, markings: Partial<PackMarkings>, options?: DefaultsOptions) {
  return setCollectionDefaults(db, id, 'markings', validatePackMarkings(markings), options);
}
/** The borders of a pack: for its plain straights and corners. */
export function setCollectionBorders(db: Database, id: string, borders: Partial<PackBorders>, options?: DefaultsOptions) {
  return setCollectionDefaults(db, id, 'borders', validatePackBorders(borders), options);
}
/** The road surface texture of a pack: for its plain straights and corners. */
export function setCollectionTexture(db: Database, id: string, texture: Partial<PackTexture>, options?: DefaultsOptions) {
  return setCollectionDefaults(db, id, 'texture', validatePackTexture(texture), options);
}
/** The off-road surface of a pack: for its plain straights and corners, a hill for its straights only. */
export function setCollectionOffroad(db: Database, id: string, offroad: Partial<PackOffroad>, options?: DefaultsOptions) {
  return setCollectionDefaults(db, id, 'offroad', validatePackOffroad(offroad), options);
}
function setCollectionDefaults(
  db: Database,
  id: string,
  kind: 'trackside' | 'markings' | 'borders' | 'texture' | 'offroad',
  chosen: PackTrackside | PackMarkings | PackBorders | PackTexture | PackOffroad,
  { expectedRevision, piece }: DefaultsOptions = {},
) {
  const row = collectionRow(db, id, expectedRevision);
  const profile = validateLibraryProfile(JSON.parse(row.profile));
  const rules = validatePackRules({ ...JSON.parse(row.rules), [kind]: chosen }, profile);
  const members = rows(
    db,
    'SELECT id, name, track FROM pieces WHERE collection_id=?',
    [id],
  );
  let changed = 0;
  for (const r of members) {
    // The piece open in the editor arrives as edited, not as last saved.
    const edited = piece && r.id === piece.id;
    const track = edited ? structuredClone(piece.track) : JSON.parse(r.track);
    // A turnout is a bare road: it takes no barriers, lines or kerbs, and
    // keeps the settings it has. A texture and an off-road surface are for
    // plain straights and corners.
    const takes =
      kind === 'texture'
        ? takesRoadTexture(track.params)
        : kind === 'borders'
          ? takesPackBorders(track.params)
          : kind === 'offroad'
            ? takesOffroad(track.params)
          : track.params.special?.type !== 'turnout';
    if (!takes && !edited) continue;
    if (takes) {
      if (kind === 'borders') applyPackBorders(track.params, chosen as PackBorders);
      else if (kind === 'offroad') applyPackOffroad(track.params, chosen as PackOffroad);
      else Object.assign(track.params, chosen);
      changed++;
    }
    validateRecipe({ name: r.name, track }, profile);
    db.run('UPDATE pieces SET track=? WHERE id=?', [savedTrack(track), r.id]);
  }
  const revision = checkedRevision(row.revision + 1);
  db.run('UPDATE collections SET rules=?, revision=? WHERE id=?', [
    JSON.stringify(rules),
    revision,
    id,
  ]);
  return { changed, revision };
}
/**
 * Every piece of a pack back to one road segment and one border segment.
 * Returns how many pieces were cut before, and the pack's revision after.
 */
export function resetCollectionSegments(db: Database, id: string, { expectedRevision }: Expected = {}) {
  const row = collectionRow(db, id, expectedRevision);
  const profile = validateLibraryProfile(JSON.parse(row.profile));
  const members = rows(
    db,
    'SELECT id, name, track FROM pieces WHERE collection_id=?',
    [id],
  );
  let changed = 0;
  for (const r of members) {
    const track = JSON.parse(r.track),
      p = track.params;
    if ((p.segments ?? 1) === 1 && (p.borderSegments ?? 1) === 1) continue;
    p.segments = 1;
    p.borderSegments = 1;
    validateRecipe({ name: r.name, track }, profile);
    db.run('UPDATE pieces SET track=? WHERE id=?', [savedTrack(track), r.id]);
    changed++;
  }
  if (changed) updateRevision(db, id, profile, row.revision);
  return { changed, revision: row.revision + (changed ? 1 : 0) };
}
export function setCollectionProfile(
  db: Database,
  id: string,
  profile: LibraryProfile,
  { expectedRevision }: Expected = {},
) {
  const row = collectionRow(db, id, expectedRevision);
  profile = validateLibraryProfile(profile);
  validateMembers(db, id, profile);
  validatePackRules(JSON.parse(row.rules), profile);
  updateRevision(db, id, profile, row.revision);
}

// The dimensions of a pack. Its lines, texture, off-road surface, trackside and borders stay
// unless the rules given set them.
export function setCollectionRules(db: Database, id: string, rules: Partial<PackRules>, { expectedRevision }: Expected = {}) {
  const row = collectionRow(db, id, expectedRevision);
  const checked = validatePackRules(
    { ...packRuleExtras(JSON.parse(row.rules)), ...rules },
    validateLibraryProfile(JSON.parse(row.profile)),
  );
  db.run('UPDATE collections SET rules=?, revision=? WHERE id=?', [
    JSON.stringify(checked),
    checkedRevision(row.revision + 1),
    id,
  ]);
}

// Only data from the two known ordinary tables may reach the local library.
// Opening a backup never installs its schema, indexes, triggers or views.
export function inspectLibraryBytes(SQL: SqlJsStatic, bytes: unknown): LibraryBackup {
  if (
    !(bytes instanceof Uint8Array) ||
    bytes.byteLength > MAX_LIBRARY_BYTES ||
    new TextDecoder().decode(bytes.subarray(0, 16)) !== 'SQLite format 3\0'
  )
    throw invalidFile();
  const db = new SQL.Database(bytes);
  try {
    db.run('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const [app] = rows(db, 'PRAGMA application_id');
    const [version] = rows(db, 'PRAGMA user_version');
    if (
      app.application_id !== applicationId ||
      !(Number.isInteger(version.user_version) && version.user_version >= 1 && version.user_version <= LIBRARY_VERSION)
    )
      throw invalidFile();
    const expectedTables = tablesFor(version.user_version);
    const schema = rows(
      db,
      'SELECT name, type, tbl_name, sql FROM sqlite_schema',
    );
    const definitions = schema.filter((s) => s.type === 'table');
    if (
      definitions.length !== Object.keys(expectedTables).length ||
      !definitions.every(
        (s) =>
          Object.hasOwn(expectedTables, s.name) &&
          (expectedTables as Record<string, string>)[s.name] === s.sql,
      ) ||
      !schema.every(
        (s) =>
          s.type === 'table' ||
          (s.type === 'index' &&
            Object.hasOwn(tables, s.tbl_name) &&
            s.sql === null &&
            s.name === 'sqlite_autoindex_' + s.tbl_name + '_1'),
      )
    )
      throw invalidFile();
    if (
      rows(db, 'PRAGMA quick_check(1)')[0]?.quick_check !== 'ok' ||
      rows(db, 'PRAGMA foreign_key_check').length
    )
      throw invalidFile();
    const collections = readCollections(db, version.user_version);
    for (const c of collections) {
      checkedId(c.id);
      nameOf(c.name);
      checkedRevision(c.revision);
      validateLibraryProfile(c.profile);
      for (const p of c.pieces) {
        checkedId(p.id);
        nameOf(p.name);
        validateRecipe(p, c.profile);
      }
    }
    if (version.user_version < LIBRARY_VERSION) {
      addMissingStarterGrid(collections, 2);
      if (version.user_version === 3) addMissingStarterGrid(collections, 1);
    }
    if (version.user_version < 3)
      collections.push(singleLanePreset(collections));
    // The other shelves ride along without changing the familiar array of
    // packs. A backup from before version 5 has none: restoring it keeps the
    // layouts and STL parts already on this device.
    if (version.user_version >= 5) {
      const layouts = readLayouts(db).map((l) => readLayout(db, l.id));
      const stlParts = readStlParts(db).map((p) => readStlPart(db, p.id));
      Object.defineProperty(collections, 'layouts', { value: layouts });
      Object.defineProperty(collections, 'stlParts', { value: stlParts });
    }
    if (version.user_version >= 6) {
      const buildings = readBuildings(db).map((b) => readBuilding(db, b.id));
      Object.defineProperty(collections, 'buildings', { value: buildings });
    }
    if (version.user_version >= 7) Object.defineProperty(collections, 'tyres', { value: readTyres(db) });
    return collections as LibraryBackup;
  } finally {
    db.close();
  }
}
export function replaceLibrary(
  db: Database,
  collections: LibraryBackup,
  expectedCollections?: readonly { id: string; revision: number }[],
  { restore = false } = {},
) {
  const old = new Map(
    rows(db, 'SELECT id, revision FROM collections').map((c) => [
      c.id,
      c.revision,
    ]),
  );
  if (
    expectedCollections &&
    (expectedCollections.length !== old.size ||
      expectedCollections.some((c) => old.get(c.id) !== c.revision))
  ) {
    throw Error(
      'The local library changed while this backup was open. Reopen the library and review the restore again.',
    );
  }
  db.run('DELETE FROM pieces; DELETE FROM collections');
  // Restored packs get a revision no window can still hold, including for a
  // pack deleted since: a window keeping the backup's revision of it must not
  // save over the restored pack. Saves count up by one from small numbers,
  // so the restore time in seconds stays above any revision reached that way.
  const floor = restore ? Math.floor(Date.now() / 1000) : 1;
  for (const c of collections) {
    const revision = Math.max(
      c.revision,
      old.has(c.id) ? old.get(c.id) + 1 : 1,
      floor,
    );
    insertCollection(db, { ...c, revision });
  }
  if (collections.layouts) {
    db.run('DELETE FROM layouts');
    for (const l of collections.layouts) saveLayout(db, l);
  }
  if (collections.stlParts) {
    db.run('DELETE FROM stl_parts');
    for (const p of collections.stlParts) saveStlPart(db, p);
  }
  // A backup from before version 6 has no buildings: the ones on this device stay.
  if (collections.buildings) {
    db.run('DELETE FROM buildings');
    for (const b of collections.buildings) saveBuilding(db, b);
  }
  // Nor has one from before version 7 any tyres.
  if (collections.tyres) {
    db.run('DELETE FROM tyres');
    for (const t of collections.tyres) saveTyre(db, t);
  }
}

/* ---------- Apply to collection ---------- */

// Road width, lanes and lane spacing are pack rules too: Apply to
// collection writes them into every piece, as the shared profile overlays
// the rest. Each piece is checked first; one that no longer works stops the
// whole change, so a pack is never left half updated.
export const COLLECTION_RULE_FIELDS = Object.freeze(['width', 'lanes', 'laneSpacing'] as const);

/**
 * A piece's params under the pack rules `ruleValues`, and what they do to its
 * slots: 'lanes' when a list set lane by lane is centred because it is for
 * another lane count, 'centre' when the rules put every slot where a centred
 * piece has it, 'together' when a list set lane by lane is now spaced exactly
 * the lane spacing and is stored as lanes moving together, otherwise null.
 * Apply to collection and the pack rules box both use it, so they agree.
 */
export function paramsUnderPackRules(params: TrackParams, ruleValues: Partial<PackDimensions>) {
  // A single-lane piece of a two-lane pack (a pit lane, say) keeps its own
  // lane count; the road width and spacing still follow the pack.
  const own = { ...ruleValues };
  if (own.lanes !== undefined && params.special) delete own.lanes;
  const next = { ...params, ...own };
  let change: 'lanes' | 'centre' | 'together' | null = null;
  // Lanes that move together keep the typed distance of slot 1 from its
  // edge under a new width, lane count or spacing; the others follow every
  // lane spacing. A list set lane by lane is for one lane count only: under
  // another the piece is centred again.
  if (slotForm(next) === 'each' && (next.slotPosition as { lanes: unknown[] }).lanes.length !== Number(next.lanes)) {
    delete next.slotPosition;
    change = 'lanes';
  }
  // Slots the new rules put where a centred piece has them are centred,
  // and a centred slot is never stored.
  if (next.slotPosition) {
    const each = slotForm(next) === 'each';
    const slot = normaliseSlotPosition(next);
    if (slot) {
      next.slotPosition = slot;
      if (each && slotForm(next) === 'together') change = 'together';
    } else {
      delete next.slotPosition;
      change = 'centre';
    }
  }
  return { params: next, change };
}

/**
 * How many pieces (their params) new pack rules change the slots of, by the
 * reasons of paramsUnderPackRules: { lanes, centre, together }.
 */
export function packRuleSlotChanges(pieces: readonly TrackParams[], ruleValues: Partial<PackDimensions>) {
  const counts = { lanes: 0, centre: 0, together: 0 };
  for (const params of pieces) {
    const { change } = paramsUnderPackRules(params, ruleValues);
    if (change) counts[change]++;
  }
  return counts;
}

export function applyToCollection(
  db: Database,
  id: string,
  {
    profile,
    values = {},
    piece,
  }: { profile?: LibraryProfile; values?: Partial<PackDimensions>; piece?: { id: string; track: LibraryTrack } },
  { expectedRevision }: Expected = {},
) {
  const row = collectionRow(db, id, expectedRevision);
  const chosen = validateLibraryProfile(profile ?? JSON.parse(row.profile));
  const ruleValues = Object.fromEntries(
    COLLECTION_RULE_FIELDS.filter((k) => values[k] !== undefined).map((k) => [
      k,
      values[k],
    ]),
  );
  const members = rows(
    db,
    'SELECT id, name, track FROM pieces WHERE collection_id=?',
    [id],
  );
  // Pieces whose off-centre slots the new rules take away, and pieces whose
  // lane-by-lane list they turn into lanes moving together, for the notice.
  // Counted by paramsUnderPackRules, as the pack rules box counts them.
  let centred = 0;
  let together = 0;
  const updated = members.map((r) => {
    const stored = JSON.parse(r.track);
    // The piece open in the editor is checked as edited, not as last saved:
    // its new values and the new rules arrive together.
    const track = piece && r.id === piece.id ? structuredClone(piece.track) : stored;
    const { params, change } = paramsUnderPackRules(track.params, ruleValues);
    track.params = params;
    if (change === 'lanes' || change === 'centre') centred++;
    if (change === 'together') together++;
    validateRecipe({ name: r.name, track }, chosen);
    return [r.id, track];
  });
  const rules = validatePackRules(
    { ...JSON.parse(row.rules), ...ruleValues },
    chosen,
  );
  for (const [pieceId, track] of updated)
    db.run('UPDATE pieces SET track=? WHERE id=?', [savedTrack(track), pieceId]);
  const revision = checkedRevision(row.revision + 1);
  db.run('UPDATE collections SET profile=?, rules=?, revision=? WHERE id=?', [
    JSON.stringify(chosen),
    JSON.stringify(rules),
    revision,
    id,
  ]);
  return { revision, pieces: updated.length, centred, together };
}

/* ---------- Managing packs and pieces ---------- */

export function renameCollection(db: Database, id: string, name: string) {
  const row = collectionRow(db, id);
  db.run('UPDATE collections SET name=?, revision=? WHERE id=?', [
    nameOf(name),
    checkedRevision(row.revision + 1),
    id,
  ]);
}
export function duplicateCollection(db: Database, id: string, name?: string) {
  const source = readCollections(db).find((c) => c.id === checkedId(id));
  if (!source) throw Error('This pack no longer exists. Reopen the library.');
  return addCollection(
    db,
    name ?? source.name + ' (copy)',
    source.profile,
    source.pieces.map(({ name, track }) => ({ name, track })),
    source.rules,
  );
}
// Layouts planned with a deleted pack keep their own copy of every piece.
export function deleteCollection(db: Database, id: string) {
  collectionRow(db, id);
  db.run('DELETE FROM pieces WHERE collection_id=?', [id]);
  db.run('DELETE FROM collections WHERE id=?', [id]);
}
function pieceRow(db: Database, id: string) {
  const [row] = rows(
    db,
    'SELECT id, collection_id, name, track FROM pieces WHERE id=?',
    [checkedId(id)],
  );
  if (!row) throw Error('This piece no longer exists. Reopen the library.');
  return row;
}
export function renamePiece(db: Database, id: string, name: string) {
  const row = pieceRow(db, id);
  const owner = collectionRow(db, row.collection_id);
  db.run('UPDATE pieces SET name=? WHERE id=?', [nameOf(name), id]);
  db.run('UPDATE collections SET revision=? WHERE id=?', [
    checkedRevision(owner.revision + 1),
    row.collection_id,
  ]);
}
export function duplicatePiece(db: Database, id: string, name?: string) {
  const row = pieceRow(db, id);
  return saveRecipe(db, row.collection_id, {
    name: name ?? row.name + ' (copy)',
    track: JSON.parse(row.track),
  });
}
export function deletePiece(db: Database, id: string) {
  const row = pieceRow(db, id);
  const owner = collectionRow(db, row.collection_id);
  db.run('DELETE FROM pieces WHERE id=?', [id]);
  db.run('UPDATE collections SET revision=? WHERE id=?', [
    checkedRevision(owner.revision + 1),
    row.collection_id,
  ]);
}

/* ---------- Layouts ---------- */

const MAX_ITEM_CHARS = 64 * 1024 * 1024;
function storedJson(value: unknown, what: string) {
  const text = JSON.stringify(value);
  if (text.length > MAX_ITEM_CHARS)
    throw Error('This ' + what + ' is too large to keep in the library.');
  return text;
}
// any: a saved time, checked here
function stamp(value: any): number {
  return Number.isSafeInteger(value) && value > 0 ? value : Date.now();
}
// Each layout also lists the pack pieces it uses (for "Used in").
export function readLayouts(db: Database) {
  return rows(
    db,
    'SELECT id, name, collection_id, updated, data FROM layouts ORDER BY updated DESC, rowid',
  ).map((r) => {
    let pieceIds: string[] = [],
      sections = 0;
    try {
      const data = JSON.parse(r.data);
      pieceIds = [
        ...new Set(
          Object.values(data.sources ?? {})
            // any: a source of the saved layout, not checked here
            .map((s: any) => s.ref?.pieceId)
            .filter(Boolean),
        ),
      ];
      sections = data.nodes?.length ?? 0;
    } catch {
      /* A damaged record still lists; opening it reports the problem. */
    }
    return {
      id: r.id,
      name: r.name,
      collectionId: r.collection_id ?? null,
      updated: r.updated,
      size: r.data.length,
      pieceIds,
      sections,
    };
  });
}
export function readLayout(db: Database, id: string) {
  const [row] = rows(
    db,
    'SELECT id, name, collection_id, data, updated FROM layouts WHERE id=?',
    [checkedId(id)],
  );
  if (!row) throw Error('This layout no longer exists. Reopen the library.');
  return {
    id: row.id,
    name: row.name,
    collectionId: row.collection_id ?? null,
    updated: row.updated,
    data: validateLayout(JSON.parse(row.data)),
  };
}
export function saveLayout(
  db: Database,
  {
    id,
    name,
    collectionId = null,
    data,
    updated,
  }: { id?: string; name: string; collectionId?: string | null; data: unknown; updated?: number },
) {
  const layoutId = id === undefined ? crypto.randomUUID() : checkedId(id);
  const text = storedJson(validateLayout(data), 'layout');
  const pack = collectionId === null ? null : checkedId(collectionId);
  db.run(
    'INSERT INTO layouts(id, name, collection_id, data, updated) VALUES (?,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET name=excluded.name, collection_id=excluded.collection_id, data=excluded.data, updated=excluded.updated',
    [layoutId, nameOf(name), pack, text, stamp(updated)],
  );
  return layoutId;
}
// Renames in place: the layout itself is read inside the same write, so a
// planner save made meanwhile is kept.
export function renameLayout(db: Database, id: string, name: string) {
  const layout = readLayout(db, checkedId(id));
  const data = { ...layout.data, name: nameOf(name) };
  db.run('UPDATE layouts SET name=?, data=? WHERE id=?', [
    nameOf(name),
    storedJson(validateLayout(data), 'layout'),
    layout.id,
  ]);
}
export function deleteLayout(db: Database, id: string) {
  db.run('DELETE FROM layouts WHERE id=?', [checkedId(id)]);
}

/* ---------- STL parts ---------- */

// A link to the pack piece a part was made from (Edit as STL). The revision
// tells whether that piece changed since.
// any: a saved link, checked here
function checkedSource(source: any) {
  if (source == null) return null;
  if (
    typeof source !== 'object' ||
    Array.isArray(source) ||
    typeof source.part !== 'string' ||
    source.part.length > 200 ||
    (source.label !== undefined &&
      (typeof source.label !== 'string' || source.label.length > 400))
  )
    throw invalidFile();
  return {
    collectionId: checkedId(source.collectionId),
    pieceId: checkedId(source.pieceId),
    part: source.part,
    revision: checkedRevision(source.revision),
    ...(source.label === undefined ? {} : { label: source.label }),
  };
}
export function readStlParts(db: Database) {
  return rows(
    db,
    'SELECT id, name, based_on, source, updated, length(project) AS size FROM stl_parts ORDER BY updated DESC, rowid',
  ).map((r) => ({
    id: r.id,
    name: r.name,
    basedOn: r.based_on ?? null,
    source: r.source ? checkedSource(JSON.parse(r.source)) : null,
    updated: r.updated,
    size: r.size,
  }));
}
export function readStlPart(db: Database, id: string) {
  const [row] = rows(
    db,
    'SELECT id, name, based_on, source, project, updated FROM stl_parts WHERE id=?',
    [checkedId(id)],
  );
  if (!row) throw Error('This STL part no longer exists. Reopen the library.');
  return {
    id: row.id,
    name: row.name,
    basedOn: row.based_on ?? null,
    source: row.source ? checkedSource(JSON.parse(row.source)) : null,
    updated: row.updated,
    project: checkProject(JSON.parse(row.project)),
  };
}
export function saveStlPart(
  db: Database,
  {
    id,
    name,
    basedOn = null,
    source = null,
    project,
    updated,
  }: { id?: string; name: string; basedOn?: string | null; source?: unknown; project: unknown; updated?: number },
) {
  const partId = id === undefined ? crypto.randomUUID() : checkedId(id);
  const checked = checkProject(project);
  if (checked.mode !== 'editor')
    throw Error('Only STL Edit models can be kept as STL parts.');
  const base = basedOn === null ? null : checkedId(basedOn);
  if (base === partId) throw Error('An STL part cannot be based on itself.');
  db.run(
    'INSERT INTO stl_parts(id, name, based_on, source, project, updated) VALUES (?,?,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET name=excluded.name, based_on=excluded.based_on, source=excluded.source, project=excluded.project, updated=excluded.updated',
    [
      partId,
      nameOf(name),
      base,
      source === null ? null : JSON.stringify(checkedSource(source)),
      storedJson(checked, 'STL part'),
      stamp(updated),
    ],
  );
  return partId;
}
export function renameStlPart(db: Database, id: string, name: string) {
  db.run('UPDATE stl_parts SET name=? WHERE id=?', [nameOf(name), checkedId(id)]);
  if (db.getRowsModified() !== 1)
    throw Error('This STL part no longer exists. Reopen the library.');
}
// Parts based on a deleted part keep their own model; only the link goes.
export function deleteStlPart(db: Database, id: string) {
  checkedId(id);
  db.run('UPDATE stl_parts SET based_on=NULL WHERE based_on=?', [id]);
  db.run('DELETE FROM stl_parts WHERE id=?', [id]);
}

/* ---------- Buildings ---------- */

// A building's data: its settings, and the colours it is shown in kept beside them.
function buildingData(data: string) {
  const { colours, ...building } = JSON.parse(data);
  return { building: validateBuilding(building), ...(colours !== undefined && { colours: checkColours(colours) }) };
}
export function readBuildings(db: Database) {
  return rows(db, 'SELECT id, name, data, updated FROM buildings ORDER BY updated DESC, rowid').map((r) => ({
    id: r.id,
    name: r.name,
    ...buildingData(r.data),
    updated: r.updated,
  }));
}
export function readBuilding(db: Database, id: string) {
  const [row] = rows(db, 'SELECT id, name, data, updated FROM buildings WHERE id=?', [checkedId(id)]);
  if (!row) throw Error('This building no longer exists. Reopen the library.');
  return { id: row.id, name: row.name, ...buildingData(row.data), updated: row.updated };
}
export function saveBuilding(
  db: Database,
  {
    id,
    name,
    building,
    colours,
    updated,
  }: { id?: string; name: string; building: unknown; colours?: unknown; updated?: number },
) {
  const buildingId = id === undefined ? crypto.randomUUID() : checkedId(id);
  db.run(
    'INSERT INTO buildings(id, name, data, updated) VALUES (?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET name=excluded.name, data=excluded.data, updated=excluded.updated',
    [buildingId, nameOf(name), JSON.stringify({ ...validateBuilding(building), ...(colours !== undefined && { colours: checkColours(colours) }) }), stamp(updated)],
  );
  return buildingId;
}
export function renameBuilding(db: Database, id: string, name: string) {
  db.run('UPDATE buildings SET name=? WHERE id=?', [nameOf(name), checkedId(id)]);
  if (db.getRowsModified() !== 1) throw Error('This building no longer exists. Reopen the library.');
}
export function deleteBuilding(db: Database, id: string) {
  db.run('DELETE FROM buildings WHERE id=?', [checkedId(id)]);
}

/* ---------- Tyres ---------- */

const tyreRow = (r: Row) => ({ id: r.id as string, name: r.name as string, tyre: checkTyre(JSON.parse(r.data)), updated: r.updated as number });
export function readTyres(db: Database) {
  return rows(db, 'SELECT id, name, data, updated FROM tyres ORDER BY updated DESC, rowid').map(tyreRow);
}
export function readTyre(db: Database, id: string) {
  const [row] = rows(db, 'SELECT id, name, data, updated FROM tyres WHERE id=?', [checkedId(id)]);
  if (!row) throw Error('This tyre no longer exists. Reopen the library.');
  return tyreRow(row);
}
export function saveTyre(db: Database, { id, name, tyre, updated }: { id?: string; name: string; tyre: unknown; updated?: number }) {
  const tyreId = id === undefined ? crypto.randomUUID() : checkedId(id);
  db.run(
    'INSERT INTO tyres(id, name, data, updated) VALUES (?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET name=excluded.name, data=excluded.data, updated=excluded.updated',
    [tyreId, nameOf(name), JSON.stringify(checkTyre(tyre)), stamp(updated)],
  );
  return tyreId;
}
export function renameTyre(db: Database, id: string, name: string) {
  db.run('UPDATE tyres SET name=? WHERE id=?', [nameOf(name), checkedId(id)]);
  if (db.getRowsModified() !== 1) throw Error('This tyre no longer exists. Reopen the library.');
}
export function deleteTyre(db: Database, id: string) {
  db.run('DELETE FROM tyres WHERE id=?', [checkedId(id)]);
}
