# TypeScript

Foundry is TypeScript 7.0.2 in full strict mode, like Livery, Circuit, Telemetry and Decals. The move went in phases
(`docs/typescript-plan.md`); the app kept working and passing its tests after each batch.
`docs/typescript-conventions.md` says how the code is written.

## How it runs

- **The app** (`src/**/*.ts`, the geometry worker included) is ES modules. Vite bundles them into `dist/index.html`
  as before; Node runs the same files directly in the unit tests (type stripping). So only erasable TypeScript is
  used, imports name the `.ts` files and type-only imports say `import type`.
- **The desktop side** (`desktop/*.cts`) is TypeScript in CommonJS form. Electron's Node runs `main.cts` directly,
  packaged app included. The preload runs in a sandbox that cannot strip types, so `npm run build` writes
  `desktop/preload.cts` out as `desktop/preload.cjs` (`scripts/build-preload.ts`; generated, not in git, packaged).
  Each `.cts` module says what `require()` of it returns (`DataLocationModule`, `UpdateCheckModule`,
  `UiTestsModule`), and requires are typed with it: `const location: DataLocationModule = require('./data-location.cts')`.
- **Tests and scripts** (`tests/**/*.ts`, `scripts/*.ts`, `gadgets/dyno/*.ts`, `vite.config.ts`) are `.ts` run by
  Node 24 directly; the package is `"type": "module"`.
- **The update check and the update window** (`desktop/update-check.cts`, `src/update-ui.ts`) are TypeScript too.
  The update check takes its types from Circuit's typed copy; its code stays Foundry's own (Circuit has since added
  a NO_REPOSITORY guard to `releaseUrl()` and `startDownload()`; those places are marked `NOTE`).

## Type checking

```
npm run typecheck
```

runs `tsc` on three configs, nothing emitted:

| Config | Checks |
| --- | --- |
| `tsconfig.json` | the app and the worker (`src/`), bundler resolution, DOM and Vite types (and Node's: the update window reads the update check's status type) |
| `tsconfig.desktop.json` | `desktop/main.cts`, `preload.cts`, `data-location.cts`, `update-check.cts`, `ui-tests.cts` |
| `tsconfig.tools.json` | the tests, the desktop test runners, the scripts, the dyno gadget, `vite.config.ts` |

Each has `"strict": true` with nothing switched off, plus `noUnusedLocals`, `noUnusedParameters`,
`noImplicitReturns` and `noFallthroughCasesInSwitch`, and `erasableSyntaxOnly` and `verbatimModuleSyntax`. There is
no `@ts-nocheck`, `@ts-ignore` or `@ts-expect-error` anywhere. CI runs `npm run typecheck` before the tests.

- Shared shapes are in `src/types.ts` (kernel, vectors, `Own`, the desktop bridge and the app's globals); a shape
  that belongs to one module is exported from it. `src/vendor.d.ts` types the two third-party modules that ship
  none (three's meshopt simplifier, sql.js's browser build).
- `any` is kept for untrusted input only, each with a `// any:` comment: saved projects, layouts, buildings and
  settings before their validators check them, files read in, the geometry worker's messages, raw form values.
- Tests cast the partial or deliberately wrong objects they pass (`{ … } as Building`, `as never`).

## How the move was checked

`node scripts/check-erased.ts` prints every converted file with its types erased and compares it with the
JavaScript it replaced (the commit "TypeScript, phase 1b"), both minified the same way. Every file matches, apart
from these deliberate changes:

- unused names removed or given a `_` prefix where `noUnusedLocals` / `noUnusedParameters` asked (an unused
  import, an unread local such as `const r = pack.rules ?? {}`, a callback's `_parts`), each listed in its commit;
- `buildPropsKit(wasm, input, plate)` lost the `plate` argument it never took; the monkey run lost a
  `{ timeout }` option `page.evaluate()` never took;
- the desktop side: in automated runs (the desktop tests) the links, files and folders the app would open are only
  logged (see below), plus the new desktop UI test for that.

## JavaScript that is left

- `src/textures/cobbles.js`: generated data, written by `scripts/textures/3-write-module.py`.
- Generated output: `dist/`, `desktop/preload.cjs`.
- Third-party code in `node_modules`.

## Tests never reach the user's things

The desktop tests run on a throwaway portable data folder. In an automated run (`SLOTFORGE_DESKTOP_SMOKE`,
`SLOTFORGE_UI_TESTS`) `desktop/main.cts` replaces `shell.openExternal`, `openPath` and `showItemInFolder` with
stand-ins that only log, and shows no dialogs (failures go to the result file). The update window's downloads go to
a temporary folder. The browser and robustness runs use their own throwaway browser profiles.

## Possible bugs strict mode found

During the move, places where a value might really be missing, or a call did not match its function, were marked
`// NOTE: possibly` and left as they behaved. All 69 were then settled (no marker is left):

- **Fixed, each with a test that failed before:** exports, kits and test joints after a first build that failed
  (a TypeError, now a plain message); healing a picked face with no part loaded; a DXF polyline vertex without its
  y; an SVG group with an empty id losing its layer; a browser without a 2D canvas for text outlines; a shaped
  wall's outward direction without its z; reversing a section that is not in the layout; the update check's
  github.com/null links when the homepage is no repository; the Planner cache saying a write landed when it was
  aborted.
- **Fixed in the interface:** the Library card of a building with no size of its own (— × — × — mm); Download fit
  samples before a new design is started; an edit applied to a pack another window deleted; a connector check
  that failed without a message.
- **Fixed in code or tests:** the downpipe check read storey fields that do not exist; three calls passed
  arguments their function never took; two tests read fields that do not exist; the random-click run never held
  Shift and could not time out; the Circuit contract tests had skipped silently since Circuit's own move.
- **Guaranteed by the code:** the rest. Each now says why (a validator runs first, a button is disabled, every
  caller passes the value), or a tighter type does.
