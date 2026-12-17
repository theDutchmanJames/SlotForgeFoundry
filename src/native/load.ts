// Foundry's native engine, loaded as manifold-3d's default export is: a function that resolves to the module.
// In Node (the tests, the desktop app's engine) the add-on comes from native/build or native/bin.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { nativeToplevel } from './manifold.ts';

const require = createRequire(import.meta.url);
/** Where the add-on is: the packaged copy for this platform, or the one just built. */
export function addonPath(root = new URL('../../', import.meta.url)) {
  const tries = [
    new URL('native/bin/' + process.platform + '-' + process.arch + '/foundry_native.node', root),
    new URL('native/build/Release/foundry_native.node', root),
    new URL('native/build/' + process.platform + '-' + process.arch + '/Release/foundry_native.node', root),
  ];
  const found = tries.find((u) => existsSync(u));
  if (!found) throw Error('Foundry’s native engine is not built. Run npm run native.');
  return found;
}
let toplevel: ReturnType<typeof nativeToplevel> | undefined;
export default async function Module() {
  toplevel ??= nativeToplevel(require(addonPath().pathname.replace(/^\/([A-Za-z]:)/, '$1')));
  return toplevel;
}
