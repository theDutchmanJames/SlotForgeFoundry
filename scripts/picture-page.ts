// The page scripts/ground-pictures.ts draws in: one model in soft light, on
// nothing, cropped to what is drawn and scaled down.
import * as THREE from 'three';

const W = 1100, H = 800;
const render = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
render.setSize(W, H);
render.shadowMap.enabled = true;
render.shadowMap.type = THREE.PCFSoftShadowMap;
const floats = (text: string) => new Float32Array(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);

/** Points and colours of its triangles, the way it is looked at, and the size of the picture. */
export function draw({ points, colours, from, size: [w, h] }: { points: string; colours: string; from: [number, number, number]; size: [number, number] }) {
  const scene = new THREE.Scene(), shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(floats(points), 3));
  shape.setAttribute('color', new THREE.BufferAttribute(floats(colours), 3));
  shape.computeVertexNormals();
  shape.computeBoundingSphere();
  const { center, radius } = shape.boundingSphere!; // just computed
  const model = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
  model.castShadow = model.receiveShadow = true;
  const sun = new THREE.DirectionalLight(0xfff4e2, 3);
  sun.position.copy(center).add(new THREE.Vector3(-0.75, -1, 1.25).multiplyScalar(radius * 2));
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 0.1, far: radius * 6 });
  sun.shadow.normalBias = radius / 500;
  scene.add(model, sun, sun.target, new THREE.HemisphereLight(0xe6edff, 0x8a8076, 1.7));
  const camera = new THREE.PerspectiveCamera(24, W / H, radius / 50, radius * 20);
  camera.up.set(0, 0, 1);
  camera.position.copy(center).add(new THREE.Vector3(...from).normalize().multiplyScalar(radius * 5));
  camera.lookAt(center);
  render.render(scene, camera);
  shape.dispose();
  const all = document.createElement('canvas');
  all.width = W;
  all.height = H;
  const ink = all.getContext('2d', { willReadFrequently: true })!; // a new canvas always gives a 2d context
  ink.drawImage(render.domElement, 0, 0);
  const { data } = ink.getImageData(0, 0, W, H);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < x0) throw Error('The picture is empty.');
  const pw = x1 - x0 + 1, ph = y1 - y0 + 1, k = Math.min((w * 0.97) / pw, (h * 0.97) / ph), small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const out = small.getContext('2d')!;
  out.imageSmoothingQuality = 'high';
  out.drawImage(all, x0, y0, pw, ph, (w - pw * k) / 2, (h - ph * k) / 2, pw * k, ph * k);
  return small.toDataURL('image/webp', 0.84);
}
