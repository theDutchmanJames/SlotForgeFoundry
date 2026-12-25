// Small pictures of a building's parts, for the list of parts: each part, or
// the whole building, drawn once with the 3D engine and kept as an image.
import * as THREE from 'three';

interface Solid {
  id: string;
  positions: Float32Array;
  indices: Uint32Array | Uint16Array;
}
/** Draws parts as pictures; null where this computer has no 3D drawing. */
export function createPartPictures(width = 88, height = 64) {
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(width, height, false);
  } catch {
    return null;
  }
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(),
    sun = new THREE.DirectionalLight(0xffffff, 2.2);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f98, 1.7), sun);
  return {
    /** `side` is where they are looked at from: a left wall from the left, a back wall from the back. */
    draw(parts: readonly Solid[], colour: (id: string) => number, side: { left?: boolean; back?: boolean } = {}) {
      const made: { mesh: THREE.Mesh; free: () => void }[] = [];
      for (const p of parts) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.positions, 3));
        g.setIndex(new THREE.BufferAttribute(p.indices, 1));
        const m = new THREE.MeshLambertMaterial({ color: colour(p.id), flatShading: true, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(g, m);
        scene.add(mesh);
        made.push({ mesh, free: () => (g.dispose(), m.dispose()) });
      }
      const box = new THREE.Box3();
      for (const { mesh } of made) box.expandByObject(mesh);
      const middle = box.getCenter(new THREE.Vector3()),
        eye = new THREE.Vector3(side.left ? -1 : 1, side.back ? 1.25 : -1.25, 0.85).normalize();
      camera.up.set(0, 0, 1);
      camera.position.copy(middle).addScaledVector(eye, 5000);
      camera.lookAt(middle);
      camera.updateMatrixWorld(true);
      sun.position.copy(middle).add(new THREE.Vector3(eye.x * 0.4, eye.y * 1.4, 1.5).multiplyScalar(1000));
      sun.target.position.copy(middle);
      sun.target.updateMatrixWorld();
      // The frame just round what is seen of it.
      const seen = new THREE.Box2(),
        point = new THREE.Vector3();
      for (let i = 0; i < 8; i++) {
        point.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
        seen.expandByPoint(new THREE.Vector2(point.x, point.y));
      }
      const half = Math.max((seen.max.x - seen.min.x) / 2 / (width / height), (seen.max.y - seen.min.y) / 2, 0.1) * 1.06,
        x = (seen.min.x + seen.max.x) / 2,
        y = (seen.min.y + seen.max.y) / 2;
      Object.assign(camera, { left: x - (half * width) / height, right: x + (half * width) / height, top: y + half, bottom: y - half, near: 1, far: 12000 });
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/png');
      for (const { mesh, free } of made) {
        scene.remove(mesh);
        free();
      }
      return url;
    },
  };
}
