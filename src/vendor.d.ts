// Types for third-party modules that ship none. Only what Foundry uses.

declare module 'three/examples/jsm/libs/meshopt_simplifier.module.js' {
  type Indices = Uint32Array | Int32Array | Uint16Array | Int16Array;
  export const MeshoptSimplifier: {
    supported: boolean;
    ready: Promise<void>;
    generatePositionRemap(positions: Float32Array, stride: number): Uint32Array;
    /** Returns the simplified indices and the error reached. */
    simplifyWithAttributes(
      indices: Indices,
      positions: Float32Array,
      positionStride: number,
      attributes: Float32Array,
      attributeStride: number,
      weights: number[],
      locks: Uint8Array | null,
      targetIndexCount: number,
      targetError: number,
      flags?: string[],
    ): [Uint32Array, number];
  };
}

// sql.js's browser build: the same initSqlJs as the package's main entry, which @types/sql.js types.
declare module 'sql.js/dist/sql-wasm-browser.js' {
  import initSqlJs from 'sql.js';
  export default initSqlJs;
}
