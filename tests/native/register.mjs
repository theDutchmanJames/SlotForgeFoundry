// node --import ./tests/native/register.mjs --test ...: the tests run on Foundry's native engine. Every
// import of manifold-3d gets src/native/load.ts instead, which has the same default export.
import { register } from 'node:module';

register(new URL('./hooks.mjs', import.meta.url));
