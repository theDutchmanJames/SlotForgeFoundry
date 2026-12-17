// The desktop app's native engine process (src/native/engine-host.ts), bundled for Node as dist/engine-host.cjs.
// Everything it imports is bundled in; only Node's own modules and the add-on (loaded at run time) stay outside.
import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    alias: [{ find: /^polygon-clipping$/, replacement: 'polygon-clipping/dist/polygon-clipping.esm.js' }],
  },
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: 'src/native/engine-host.ts',
    outDir: 'dist',
    emptyOutDir: false,
    target: 'node22',
    minify: false,
    rollupOptions: { output: { format: 'cjs', entryFileNames: 'engine-host.cjs' } },
  },
});
