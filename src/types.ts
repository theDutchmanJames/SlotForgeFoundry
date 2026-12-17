// Shapes many modules share. Types only: Node and Vite erase this file's imports.
// Shapes that belong to one module are declared there and exported with `export type`.
import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';

export type { CrossSection, Manifold };

/** The loaded geometry kernel (manifold-3d), as `createEngine(wasm)` and the builders receive it. */
export type Wasm = ManifoldToplevel;

/** A point or direction in the plane, in mm. */
export type Vec2 = [number, number];
/** A point or direction in space, in mm. */
export type Vec3 = [number, number, number];
/** A closed outline in the plane. */
export type Ring = Vec2[];

/** Something the kernel made that must be deleted when no longer needed. */
export interface Deletable {
  delete(): void;
}
/** Keeps a kernel object for cleaning up later, and hands it back. */
export type Own = <T extends Deletable>(value: T) => T;

/** Formats a length for notes and messages (mm or inches, as set). */
export type Format = (mm: number) => string;

/** What the desktop app's preload offers the page (`window.slotforgeDesktop`). */
export interface DesktopBridge {
  desktop: true;
  platform: string;
  /** Update check; resolves to { ok, value } or { error }. */
  updateCheck(action: string, payload?: unknown): Promise<{ ok?: boolean; value?: unknown; error?: string }>;
  onUpdateChange(callback: () => void): void;
  /** Asks for a native geometry engine; its port comes back as a window message (src/native/engine-client.ts). */
  engineConnect?(token: number): void;
  /** Ends that native engine at once, even mid-calculation. */
  engineStop?(token: number): void;
}

declare global {
  // Set by vite.config.ts: identifies the code that makes geometry.
  const __FOUNDRY_GEOMETRY__: string | undefined;
  var slotforgeDesktop: DesktopBridge | undefined;
}
