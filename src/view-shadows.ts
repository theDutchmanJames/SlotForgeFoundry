// Shadows in a 3D view: a sun that stands still over the model, so that sills,
// railings and raised letters stand out from the wall behind them. The shadows
// are worked out again only when the model changes, not while it is turned.
import * as THREE from 'three';

/** The sun: from the front left, high; most of its light falls on the front and the roof. */
const SUN = new THREE.Vector3(-0.8, -1, 1.35).normalize();
const DETAIL = 4096;

export class ViewShadows {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly key: THREE.DirectionalLight;
  private readonly group: THREE.Object3D;
  private readonly box = new THREE.Box3();
  private readonly middle = new THREE.Vector3();
  private stale = true;
  private cut: THREE.Plane[] = [];

  /** Takes over the lights a view already has. */
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, group: THREE.Object3D, key: THREE.DirectionalLight, sky: THREE.HemisphereLight) {
    this.renderer = renderer;
    this.key = key;
    this.group = group;
    sky.intensity = 1.75;
    key.intensity = 3.3;
    key.castShadow = true;
    const side = Math.min(DETAIL, renderer.capabilities.maxTextureSize);
    key.shadow.mapSize.set(side, side);
    key.shadow.intensity = 0.85;
    scene.add(key.target);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.localClippingEnabled = true;
  }
  /** The model changed: its shadows are worked out again with the next picture. */
  changed() {
    this.stale = true;
  }
  /** What is cut away over a height casts no shadow either. */
  cutAt(z: number | null) {
    this.cut = z === null ? [] : [new THREE.Plane(new THREE.Vector3(0, 0, -1), z)];
    this.stale = true;
  }
  /** Before a picture is drawn. */
  update() {
    if (!this.stale) return;
    this.stale = false;
    const { key, box, middle } = this;
    box.makeEmpty();
    for (const mesh of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      if (!mesh.isMesh) continue;
      mesh.castShadow = mesh.receiveShadow = true;
      if (mesh.material.clippingPlanes !== this.cut) {
        mesh.material.clippingPlanes = this.cut;
        mesh.material.clipShadows = true;
      }
      if (mesh.visible) box.expandByObject(mesh);
    }
    if (box.isEmpty()) return;
    box.getCenter(middle);
    const reach = Math.max(1, box.getSize(new THREE.Vector3()).length() / 2);
    key.target.position.copy(middle);
    key.position.copy(middle).addScaledVector(SUN, reach * 2);
    const eye = key.shadow.camera;
    eye.left = eye.bottom = -reach;
    eye.right = eye.top = reach;
    eye.near = reach * 0.9;
    eye.far = reach * 3.1;
    eye.updateProjectionMatrix();
    // Off the surface by about one and a half dots of the shadow, or it shades itself in stripes.
    key.shadow.normalBias = (reach * 3) / key.shadow.mapSize.x;
    key.shadow.bias = -0.0002;
    key.target.updateMatrixWorld();
    this.renderer.shadowMap.needsUpdate = true;
  }
  dispose() {
    this.key.shadow.dispose();
  }
}
