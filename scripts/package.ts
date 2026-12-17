// After the build: the component notices, in the page's About box and beside the desktop program.
// Foundry is a desktop app only: there is no browser edition ZIP any more.
import { readFile, writeFile } from 'node:fs/promises';
import { clipAttribution } from '../src/geometry/clip-types.ts';

const root = new URL('../', import.meta.url);
const file = (path: string) => new URL(path, root);
// any: package.json, as read from disk
const pkg = JSON.parse(await readFile(file('package.json'), 'utf8'));
const notices = [];
// A Carrera clip type always has a credit.
const clipCredit = clipAttribution({ clipType: 'carrera-retained' })!;
notices.push(clipCredit);
notices.push(await readFile(file('scripts/notices/meshoptimizer.txt'), 'utf8'));
// The desktop app's native geometry engine (native/): Manifold is credited as manifold-3d below, with what it is built on.
for (const name of ['onetbb', 'clipper2', 'openvdb', 'node-addon-api'])
  notices.push(await readFile(file('scripts/notices/' + name + '.txt'), 'utf8'));
// Interface fonts shared with the other SlotForge apps (SIL Open Font License).
notices.push(
  'Barlow Condensed (Bold, Bold Italic)\nhttps://github.com/jpt/barlow\n\n' +
    (await readFile(file('src/fonts/OFL-BarlowCondensed.txt'), 'utf8')),
);
notices.push(
  'Roboto Mono\nhttps://github.com/googlefonts/RobotoMono\n\n' +
    (await readFile(file('src/fonts/OFL-RobotoMono.txt'), 'utf8')),
);
// The clipping engine also bundles its orientation predicates and splay tree.
const licenseFiles = { 'polygon-clipping': 'LICENSE.md', splaytree: 'Readme.md' };
for (const name of [...Object.keys(pkg.dependencies), 'robust-predicates', 'splaytree']) {
  const dir = 'node_modules/' + name + '/';
  const manifest = JSON.parse(
    await readFile(file(dir + 'package.json'), 'utf8'),
  );
  const source = await readFile(file(dir + ((licenseFiles as Record<string, string>)[name] ?? 'LICENSE')), 'utf8');
  const license = name === 'splaytree' ? source.split(/^## License\s*$/im).at(-1)!.trim() : source;
  notices.push(
    name +
      ' ' +
      manifest.version +
      '\n' +
      (manifest.homepage ?? '') +
      '\n\n' +
      license,
  );
}
notices.push(
  'The Manifold browser glue is bundled for a local worker. It uses embedded WASM and omits Node-only module loading.',
);
const text = notices.join('\n\n────────────────────\n\n');
// The desktop installers carry the same notices beside the program.
await writeFile(file('dist/THIRD-PARTY-NOTICES.txt'), text);
const safe = text
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;');
const html = (await readFile(file('dist/index.html'), 'utf8')).replace(
  '</body>',
  '<template id="component-notices">' + safe + '</template></body>',
);
await writeFile(file('dist/index.html'), html);
console.log('Added the component notices to dist/index.html and dist/THIRD-PARTY-NOTICES.txt');
