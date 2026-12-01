// Checks that the TypeScript move changes no behaviour: each file, with its types erased,
// must be the same JavaScript as before the move. Both sides are printed without comments
// or whitespace by Vite's minifier (no compression, no renaming), then compared.
//
//   node scripts/check-erased.ts [files…]   (default: every .ts/.cts file changed since BASE)
//
// BASE is the commit that renamed the files and rewrote their imports (phase 1 of
// docs/typescript-plan.md, the commit titled "TypeScript, phase 1b"), where each file still held
// its JavaScript. A difference prints both versions around the first change.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { minifySync } from 'vite';

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const BASE = process.env.ERASED_BASE ?? git('log', '-1', '--format=%H', '--grep=^TypeScript, phase 1b:').trim();
if (!BASE) throw Error('No base commit: set ERASED_BASE.');
const changed = (): string[] =>
  git('diff', '--name-only', BASE, '--', 'src', 'desktop', 'tests', 'scripts')
    .split('\n')
    .filter((f) => /\.c?ts$/.test(f) && !f.endsWith('.d.ts'));
const files = process.argv.slice(2).length ? process.argv.slice(2) : changed();

const print = (name: string, code: string): string => minifySync(name.replace(/\.c?ts$/, '.js'), code, { compress: false, mangle: false, codegen: { removeWhitespace: false } }).code;

let bad = 0;
let same = 0;
for (const file of files) {
  let before: string;
  try {
    before = git('show', BASE + ':' + file);
  } catch {
    continue; // a new file
  }
  const after = stripTypeScriptTypes(readFileSync(file, 'utf8'));
  const a = print(file, stripTypeScriptTypes(before));
  const b = print(file, after);
  if (a === b) {
    same++;
    continue;
  }
  bad++;
  const al = a.split('\n'),
    bl = b.split('\n');
  let i = 0;
  while (i < al.length && al[i] === bl[i]) i++;
  console.log('✗ ' + file + ' (line ' + (i + 1) + ' of the printed code)');
  console.log('  before: ' + al.slice(i, i + 3).join('\n          '));
  console.log('  after:  ' + bl.slice(i, i + 3).join('\n          '));
}
console.log(same + ' files the same with their types erased' + (bad ? ', ' + bad + ' different' : ''));
process.exitCode = bad ? 1 : 0;
