// Resolves manifold-3d (the package itself, not its .wasm) to the native engine's stand-in.
const standIn = new URL('../../src/native/load.ts', import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (specifier === 'manifold-3d') return { url: standIn, shortCircuit: true };
  return next(specifier, context);
}
