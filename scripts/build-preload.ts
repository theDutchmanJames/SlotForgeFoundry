// Electron runs the preload in a sandbox that cannot strip types, so this writes
// desktop/preload.cts out as plain JavaScript in desktop/preload.cjs (not in git).
// The types are replaced with spaces, so lines and columns match the .cts file.
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const source = readFileSync('desktop/preload.cts', 'utf8');
writeFileSync('desktop/preload.cjs', stripTypeScriptTypes(source) + '\n// Generated from preload.cts by scripts/build-preload.ts; do not edit.\n');
