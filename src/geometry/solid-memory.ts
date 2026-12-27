// What a building was made of, remembered from one build to the next. A
// building is made again as a whole after every change, but most of its parts
// come out as they were. Every solid here goes by a key: the operation that
// makes it, its numbers and the keys of the solids it is made from. An
// operation with a key met before is not done again, so only what a change
// really touches is calculated. A key covers everything that goes in, so
// nothing has to know which setting changes which part.
//
// The builders see the same face as manifold-3d's: remember(wasm).wasm stands
// in for the kernel, on either engine. Cross-sections stay the kernel's own;
// their outline is what counts in the key of what is extruded from them.
import type { CrossSection, Manifold, Wasm } from '../types.ts';

// any: the kernel's classes are used by the names of their methods here.
type Raw = any;
/** Methods that give a new solid from this one and from numbers or solids. */
const MAKES = ['add', 'subtract', 'intersect', 'translate', 'rotate', 'scale', 'mirror', 'transform', 'trimByPlane', 'hull', 'simplify', 'refine', 'refineToLength', 'refineToTolerance', 'setTolerance', 'smoothOut', 'smoothByNormals', 'calculateNormals', 'minkowskiSum', 'minkowskiDifference'];
/** Methods that take a function: what they do shows only in what comes out. */
const BY_FUNCTION = ['warp', 'warpBatch', 'setProperties'];
/** Makers of a solid from numbers, outlines or solids. */
const MAKERS = ['cube', 'sphere', 'cylinder', 'tetrahedron', 'extrude', 'revolve', 'union', 'difference', 'intersection', 'compose', 'hull'];

/** Two running hashes of 32 bits each over everything that goes into a key. */
class Hash {
  private a = 0x811c9dc5;
  private b = 0x9e3779b9;
  private static readonly f = new Float64Array(1);
  private static readonly u = new Uint32Array(Hash.f.buffer);
  word(w: number) {
    this.a = Math.imul(this.a ^ w, 0x01000193);
    this.a ^= this.a >>> 15;
    this.b = Math.imul(this.b ^ w, 0x85ebca6b);
    this.b = (this.b << 13) | (this.b >>> 19);
    this.b = (Math.imul(this.b, 5) + 0xe6546b64) | 0;
  }
  number(n: number) {
    Hash.f[0] = n;
    this.word(Hash.u[0]);
    this.word(Hash.u[1]);
  }
  text(s: string) {
    this.word(s.length);
    for (let i = 0; i < s.length; i++) this.word(s.charCodeAt(i));
  }
  get key() {
    return (this.a >>> 0).toString(36) + '.' + (this.b >>> 0).toString(36);
  }
}

interface Node {
  key: string;
  /** The kernel's solid, once it was needed. */
  real: Raw | null;
  /** Makes it, from the solids it waits for. */
  make: (() => Raw) | null;
  from: Node[];
  /** How many hold it now. */
  refs: number;
  /** Its triangles, while it is kept for a later build. */
  kept: number;
  gone: boolean;
}
export interface SolidMemory {
  wasm: Wasm;
  /** Runs a build with it: outlines extruded meanwhile are remembered too. */
  run<T>(build: () => T): T;
  /** Lets go of everything kept. */
  clear(): void;
  readonly stats: { made: number; reused: number; kept: number; triangles: number };
}

/** The ids a labelled solid has had, the latest last: parts kept from before can still carry an older one. */
export const idsOf = (solid: Manifold): number[] => (solid as Raw).everyID?.() ?? [solid.originalID()];
/** solid.asOriginal() for a mark by its label: with a memory, two labels on the same solid stay two solids. */
export const asLabelled = (solid: Manifold, label: string): Manifold => ((solid as Raw).labelled ? (solid as Raw).labelled(label) : solid.asOriginal());

const MOST_IDS = 40000;

/**
 * budget: how many triangles are kept at most. renamed: told when a labelled
 * solid had to be made again and has a new id, to pass its mark on.
 */
export function remember(kernel: Wasm, budget: number, renamed: (old: number, now: number) => void = () => {}): SolidMemory {
  const { Manifold: M, CrossSection: CS } = kernel as Raw;
  const nodes = new Map<string, Node>();
  const kept = new Map<string, Node>(); // the longest unused first
  const ids = new Map<string, number[]>();
  const stats = { made: 0, reused: 0, kept: 0, triangles: 0 };
  let active = false,
    working = false; // the kernel makes a solid now: what it extrudes for itself stays its own

  const mix = (h: Hash, v: Raw): void => {
    if (typeof v === 'number') return h.word(1), h.number(v);
    if (typeof v === 'string') return h.word(2), h.text(v);
    if (typeof v === 'boolean') return h.word(v ? 3 : 4);
    if (v === undefined || v === null) return h.word(5);
    if (v instanceof Solid) return h.word(6), h.text(v.node.key);
    if (v instanceof M) throw Error('This solid was not made with the memory of this build.');
    if (v instanceof CS) return h.word(7), mix(h, v.toPolygons());
    if (Array.isArray(v) || ArrayBuffer.isView(v)) {
      const list = v as ArrayLike<Raw>;
      h.word(8);
      h.word(list.length);
      for (let i = 0; i < list.length; i++) mix(h, list[i]);
      return;
    }
    if (typeof v !== 'object') throw Error('A solid cannot be remembered by a ' + typeof v + '.');
    h.word(9);
    for (const k of Object.keys(v).sort()) h.text(k), mix(h, v[k]);
  };
  const keyOf = (what: string, args: readonly Raw[]) => {
    const h = new Hash();
    h.text(what);
    for (const a of args) mix(h, a);
    return h.key;
  };
  const free = (n: Node) => {
    if (n.refs > 0 || n.kept || n.gone) return;
    n.gone = true;
    if (nodes.get(n.key) === n) nodes.delete(n.key);
    n.real?.delete();
    n.real = n.make = null;
    letGo(n);
  };
  const letGo = (n: Node) => {
    for (const f of n.from.splice(0)) {
      f.refs--;
      free(f);
    }
  };
  const drop = (n: Node) => {
    kept.delete(n.key);
    stats.triangles -= n.kept;
    n.kept = 0;
    free(n);
  };
  /** The kernel's solid itself. */
  const real = (n: Node): Raw => {
    if (n.gone) throw Error('A solid was used after it was deleted.');
    if (!n.real) {
      const outer = working;
      working = true;
      try {
        n.real = n.make!();
        // Worked out one step at a time, in the order asked for. Left to the kernel, the order depends on what it
        // has already, and with it which colour shows where two lie in one plane: a change taken back would not be.
        n.real.numTri();
      } finally {
        working = outer;
      }
      n.make = null;
      stats.made++;
      letGo(n);
    }
    return n.real;
  };
  /** Worked out, so worth keeping for the next build. */
  const needed = (n: Node): Raw => {
    const solid = real(n);
    if (n.kept) {
      kept.delete(n.key);
      kept.set(n.key, n);
      return solid;
    }
    const size = solid.numTri() + 50;
    if (size > budget / 2 || nodes.get(n.key) !== n) return solid;
    n.kept = size;
    stats.triangles += size;
    kept.set(n.key, n);
    for (const old of kept.values()) {
      if (stats.triangles <= budget) break;
      if (old !== n) drop(old);
    }
    return solid;
  };
  const known = (key: string, from: readonly Node[], make: () => Raw): Solid => {
    const had = nodes.get(key);
    if (had) {
      if (had.real) stats.reused++;
      return new Solid(had);
    }
    const n: Node = { key, real: null, make, from: [...from], refs: 0, kept: 0, gone: false };
    for (const f of from) f.refs++;
    nodes.set(key, n);
    return new Solid(n);
  };
  /** A solid the kernel made by itself, by what it looks like. */
  const adopt = (solid: Raw): Solid => {
    const mesh = solid.getMesh();
    const key = keyOf('mesh', [mesh.numProp, mesh.vertProperties, mesh.triVerts, mesh.runIndex, mesh.runOriginalID, mesh.faceID]);
    const had = nodes.get(key);
    if (had?.real) {
      solid.delete();
      stats.reused++;
      return new Solid(had);
    }
    const n: Node = { key, real: solid, make: null, from: [], refs: 0, kept: 0, gone: false };
    nodes.set(key, n);
    return new Solid(n);
  };
  const solidsIn = (args: readonly Raw[]): Node[] => args.flatMap((a) => (a instanceof Solid ? [a.node] : Array.isArray(a) ? solidsIn(a) : []));
  /** The arguments as the kernel takes them, once it needs them. */
  const plain = (args: readonly Raw[]): Raw[] => args.map((a) => (a instanceof Solid ? real(a.node) : Array.isArray(a) && a.some((x) => x instanceof Solid || Array.isArray(x)) ? plain(a) : a));
  /** What is handed over now and used later may be changed or deleted meanwhile: the nodes, and copies of the rest. */
  const hold = (args: readonly Raw[]): (() => Raw[]) => {
    const copy = (a: Raw): Raw => (a instanceof Solid ? { node: a.node } : a instanceof CS ? { rings: a.toPolygons() } : Array.isArray(a) ? a.map(copy) : a);
    const held = args.map(copy);
    const back = (a: Raw): Raw => (a?.node ? real(a.node) : a?.rings ? a.rings : Array.isArray(a) ? a.map(back) : a);
    return () => held.map(back);
  };

  class Solid {
    node: Node;
    private dead = false;
    constructor(n: Node) {
      this.node = n;
      n.refs++;
    }
    delete() {
      if (this.dead) return;
      this.dead = true;
      this.node.refs--;
      free(this.node);
    }
    isDeleted() {
      return this.dead;
    }
    clone() {
      return new Solid(this.node);
    }
    asOriginal() {
      return this.labelled('');
    }
    labelled(label: string): Solid {
      const n = this.node, key = keyOf('original', [this, label]);
      return known(key, [n], () => {
        const solid = needed(n).asOriginal(), now = solid.originalID(), before = ids.get(key);
        if (before) renamed(before.at(-1)!, now);
        ids.delete(key);
        ids.set(key, [...(before ?? []).slice(-7), now]);
        if (ids.size > MOST_IDS) ids.delete(ids.keys().next().value!);
        return solid;
      });
    }
    /** Every id it has had; made only when it never had one. */
    everyID(): number[] {
      const had = ids.get(this.node.key);
      if (had) return had;
      const id = needed(this.node).originalID();
      return ids.get(this.node.key) ?? [id];
    }
    originalID() {
      return this.everyID().at(-1)!;
    }
    decompose(): Solid[] {
      const n = this.node, count = parts.get(n.key), nameOf = (i: number) => n.key + '#' + i;
      if (count === 1) return [new Solid(n)];
      const had = count ? Array.from({ length: count }, (_, i) => nodes.get(nameOf(i))) : [];
      if (count && had.every((q) => q?.real)) {
        stats.reused++;
        return had.map((q) => (needed(q!), new Solid(q!)));
      }
      const bodies: Raw[] = needed(n).decompose();
      parts.set(n.key, bodies.length);
      if (parts.size > MOST_IDS) parts.delete(parts.keys().next().value!);
      if (bodies.length === 1) {
        bodies[0].delete();
        return [new Solid(n)];
      }
      return bodies.map((body, i) => {
        const now = nodes.get(nameOf(i));
        if (now?.real) {
          body.delete();
          return new Solid(now);
        }
        const q: Node = { key: nameOf(i), real: body, make: null, from: [], refs: 0, kept: 0, gone: false };
        nodes.set(q.key, q);
        const solid = new Solid(q);
        needed(q);
        return solid;
      });
    }
    private halves(name: string, args: Raw[]): Solid[] {
      const now = needed(this.node)[name](...plain(args));
      return [...now].map(adopt);
    }
    split(cutter: Solid) {
      return this.halves('split', [cutter]);
    }
    splitByPlane(...args: Raw[]) {
      return this.halves('splitByPlane', args);
    }
  }
  const parts = new Map<string, number>(); // how many bodies a solid came apart in
  const proto = Solid.prototype as Raw;
  for (const name of MAKES)
    proto[name] = function (this: Solid, ...args: Raw[]) {
      const all = [this, ...args], held = hold(all);
      return known(keyOf(name, all), solidsIn(all), () => {
        const [self, ...rest] = held();
        return self[name](...rest);
      });
    };
  for (const name of BY_FUNCTION)
    proto[name] = function (this: Solid, ...args: Raw[]) {
      return adopt(needed(this.node)[name](...args));
    };
  // The rest asks something of the solid: its size, its mesh, a slice.
  for (let p = M.prototype; p && p !== Object.prototype; p = Object.getPrototypeOf(p))
    for (const name of Object.getOwnPropertyNames(p)) {
      if (name in proto || name.startsWith('_') || typeof Object.getOwnPropertyDescriptor(p, name)?.value !== 'function') continue;
      proto[name] = function (this: Solid, ...args: Raw[]) {
        const out = needed(this.node)[name](...plain(args));
        return out instanceof M ? adopt(out) : out;
      };
    }

  const statics = Object.create(M);
  Object.defineProperty(statics, Symbol.hasInstance, { value: (v: unknown) => v instanceof Solid });
  Object.defineProperty(statics, 'prototype', { value: proto });
  for (const name of MAKERS)
    Object.defineProperty(statics, name, {
      value: (...args: Raw[]) => {
        const held = hold(args);
        return known(keyOf('make ' + name, args), solidsIn(args), () => M[name](...held()));
      },
    });
  for (const name of ['ofMesh', 'smooth', 'levelSet']) Object.defineProperty(statics, name, { value: (...args: Raw[]) => adopt(M[name](...args)) });
  const wasm = Object.create(kernel);
  // `new Manifold(mesh)`, as well as its makers.
  const maker = new Proxy(function () {} as Raw, {
    get: (_, name) => (name === 'prototype' ? proto : statics[name]),
    apply: (_, __, args) => adopt(M(...args)),
    construct: (_, args) => adopt(new M(...args)),
  });
  Object.defineProperty(wasm, 'Manifold', { value: maker });
  const vdb = (kernel as Raw).vdb;
  if (vdb)
    Object.defineProperty(wasm, 'vdb', {
      value: Object.fromEntries(Object.entries(vdb).map(([name, f]) => [name, (...args: Raw[]) => {
        const out = (f as Raw)(...plain(args));
        return out instanceof M ? adopt(out) : out;
      }])),
    });

  // An outline is the kernel's own; while a build runs, what is extruded from it goes by its rings.
  // The web engine's outlines have their methods one class further down than its CrossSection shows.
  let cs = CS.prototype as Raw;
  while (!Object.hasOwn(cs, 'extrude') || !Object.hasOwn(cs, 'toPolygons')) cs = Object.getPrototypeOf(cs);
  const { extrude, revolve } = cs;
  const raised = (name: string, does: Raw) =>
    function (this: CrossSection, ...args: Raw[]) {
      if (!active || working) return does.apply(this, args);
      const rings = this.toPolygons();
      return known(keyOf(name, [rings, ...args]), [], () => {
        const outline = new CS(rings, 'Positive');
        try {
          return does.apply(outline, args);
        } finally {
          outline.delete();
        }
      });
    };

  return {
    wasm: wasm as Wasm,
    run(build) {
      if (active) return build();
      active = true;
      cs.extrude = raised('extrude', extrude);
      cs.revolve = raised('revolve', revolve);
      try {
        return build();
      } finally {
        active = false;
        cs.extrude = extrude;
        cs.revolve = revolve;
        stats.kept = kept.size;
      }
    },
    clear() {
      for (const n of [...kept.values()]) drop(n);
      parts.clear();
      ids.clear();
      stats.kept = 0;
    },
    stats,
  };
}
