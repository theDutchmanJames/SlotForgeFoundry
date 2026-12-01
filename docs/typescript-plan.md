# TypeScript plan

Foundry moves from JavaScript to TypeScript 7.0.2 with full strict mode, as Livery, Circuit, Telemetry and Decals
did. The app keeps working and passing every test after each batch, and each batch is committed on its own.

**Done** (December 2026): every phase below is finished. `docs/typescript.md` describes the result.

## End state

- `typescript` 7.0.2 (exact). Every config has `"strict": true` with nothing switched off, plus `noUnusedLocals`,
  `noUnusedParameters`, `noImplicitReturns` and `noFallthroughCasesInSwitch`.
- The app and its geometry worker (`src/**/*.ts`) are ES modules that Vite bundles as before. Node runs the same
  files directly in the unit tests (type stripping), so only erasable TypeScript is used (`erasableSyntaxOnly`),
  type-only imports are written `import type` (`verbatimModuleSyntax`) and imports name the `.ts` files.
- The desktop side (`desktop/*.cts`: main, data location, update check, the test runners) is TypeScript in CommonJS
  form, which Electron's Node 24 runs directly. The preload runs in a sandbox that cannot strip types, so
  `npm run build` compiles `desktop/preload.cts` to `desktop/preload.cjs` (generated, not in git).
- The tests and scripts are `.ts` (the package is `"type": "module"`), type-checked by `tsconfig.tools.json`.
- `npm run typecheck` runs the three configs (`tsconfig.json` for the app, `tsconfig.desktop.json`,
  `tsconfig.tools.json`) and reports 0 errors.
- `any` only for untrusted input (file contents, saved data, messages from the page), with a comment.

## Phases

| Phase | What | Batches |
| --- | --- | --- |
| 1 | Toolchain: TypeScript 7.0.2 and the type packages, the three configs, `npm run typecheck`. Every file renamed (`.js`/`.mjs` to `.ts`, `.cjs` to `.cts`), imports and paths rewritten, the preload build. Every renamed file starts with `// @ts-nocheck`, so the checks are strict from the start and pass. | 1 |
| 2 | The geometry (`src/geometry`, `src/drawings`, the kernel and mesh helpers): `@ts-nocheck` removed and the types added, a few dozen files per batch, leaves first. | ~4 |
| 3 | The rest of the app (`src/*.ts`): panels, planner, buildings page, editor, `main.ts`; the update window (`src/update-ui.ts`). | ~5 |
| 4 | The desktop side: `main.cts`, `preload.cts`, `data-location.cts`, `update-check.cts`, the desktop test runners. | 1 |
| 5 | Tests and scripts: unit tests, browser tests, robustness runs, scripts. | ~3 |
| 6 | Check: no `@ts-nocheck` left, the full test set (`npm test`, `test:ui`, `test:desktop`, `test:desktop-ui`, robustness runs), a review of the compiled output against the JavaScript, docs. | 1 |

## JavaScript that stays

- `src/textures/cobbles.js`: generated data, written by `scripts/textures/3-write-module.py`.
- Build output (`dist/`, `desktop/preload.cjs`) and third-party code in `node_modules`.

## Rules for every batch

- `npm test`, `npm run typecheck` and the browser tests pass; the desktop tests when the desktop side changed.
- Behaviour stays the same once the types are removed: no renamed exports, no changed defaults, class fields that are
  only types are written `declare x: T`.
- No test touches the user's real things: the desktop tests use a throwaway profile, and `shell.openExternal`,
  `openPath`, `showItemInFolder` and the dialogs are stubbed.
- Commit locally after each batch. Nothing is pushed.
