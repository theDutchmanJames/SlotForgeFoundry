# TypeScript conventions

How Foundry's TypeScript is written. See `docs/typescript-plan.md` for the phases of the move.

## Running it

- Vite bundles `src/` for the page; Node runs the same files in the unit tests with type stripping. So only
  erasable TypeScript: types, interfaces, `as`, `satisfies`, `!`. No `enum`, no `namespace` with code, no
  parameter properties (`constructor(private x)`), no decorators (`erasableSyntaxOnly`).
- Imports name the `.ts` file. A type-only import is `import type { X } from './x.ts'`, or `import { a, type X }`
  (`verbatimModuleSyntax`): Node removes nothing else, so a type imported as a value fails at run time.
- A class field that is only a type is `declare x: T;`. A plain `x: T;` is not erased: it becomes a field set to
  `undefined` and changes behaviour.

## Types

- Shared shapes are in `src/types.ts`: `Wasm` (the kernel), `Manifold`, `CrossSection`, `Vec2`, `Vec3`, `Ring`,
  `Own`, `Format`, `DesktopBridge`. A shape that belongs to one module is declared there and exported with
  `export type`; other modules import it from there.
- Parameters, returns of exported functions where it helps, and object shapes get types. Locals are inferred.
- `any` only for untrusted input (a file read, saved data, a message from the page or the worker, JSON), with a
  comment saying so: `// any: saved project data, checked by validate()`. Elsewhere `unknown` and a check, or the
  real type.
- `!` (non-null) only where the code itself guarantees a value: a `Map.get` after `has`, an element that is in
  `index.html`, a lookup of an id taken from the same list. Where that isn't plain, a short comment says why.
- A place where a value might really be missing is left as it behaves today and marked `// NOTE: possibly …`;
  such bugs are fixed separately, after the move, with a test.
- Numbers written to text properties (`input.value`, `textContent`, `setAttribute`) go through `String()` only
  when the browser would do the same (it always does for these); never where `null` or `undefined` can arrive.

## Checking

- `npm run typecheck`: 0 errors.
- `node scripts/check-erased.ts`: every changed file, with its types erased, is the same JavaScript as before the
  move. Where a change is deliberate (a `String()`, a guard), it is listed in the commit message.
