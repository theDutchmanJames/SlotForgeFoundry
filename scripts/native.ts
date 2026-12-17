// npm run native: builds Foundry's native geometry add-on (native/) with cmake-js and puts it in
// native/bin/<platform>-<arch>/, where the desktop app, its packaging and the tests look for it.
// Needs CMake and a C++ compiler (Windows: Visual Studio Build Tools with C++).
// npm run native -- --arch=x64 builds for another processor (macOS builds both for its universal app).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';

const arch = process.argv.find((a) => a.startsWith('--arch='))?.slice(7) ?? process.arch;
const target = process.platform + '-' + arch;
const build = 'native/build/' + target;
const args = ['node_modules/cmake-js/bin/cmake-js', 'compile', '-d', 'native', '-O', build, '--arch', arch];
if (process.platform === 'darwin')
  args.push('--CDCMAKE_OSX_ARCHITECTURES=' + (arch === 'x64' ? 'x86_64' : 'arm64'), '--CDCMAKE_OSX_DEPLOYMENT_TARGET=12.0');
// Node runs cmake-js itself: no shell, so no argument is read twice.
execFileSync(process.execPath, args, { stdio: 'inherit' });

const built = [build + '/Release/foundry_native.node', build + '/foundry_native.node'].find((p) => existsSync(p));
if (!built) throw Error('The add-on build finished, but foundry_native.node was not found in ' + build + '.');
const dir = 'native/bin/' + target;
mkdirSync(dir, { recursive: true });
copyFileSync(built, dir + '/foundry_native.node');
console.log('Foundry native engine: ' + dir + '/foundry_native.node');
