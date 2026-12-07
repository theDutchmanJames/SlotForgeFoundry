import test from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Viewport } from '../src/viewport.ts';
import type { Vec3 } from '../src/types.ts';
import {
  ViewNavigation,
  facePose,
  faceBounds,
  type FaceFrame,
} from '../src/view-orientation.ts';

function testStage(t: TestContext) {
  const canvas = new EventTarget() as EventTarget & { ownerDocument: EventTarget; style: object };
  canvas.ownerDocument = new EventTarget();
  canvas.style = {};
  const stage = Object.create(Viewport.prototype);
  stage.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.01, 1000);
  stage.camera.up.set(0, 0, 1);
  stage.camera.position.set(50, -30, 18);
  stage.controls = new ViewNavigation(stage.camera, canvas as unknown as HTMLElement);
  stage.group = new THREE.Group();
  stage.host = { clientWidth: 720, clientHeight: 400 };
  stage.span = 50;
  stage.resize = () => stage.camera.updateProjectionMatrix();
  t.after(() => stage.controls.dispose());
  return stage;
}
function mesh(stage: Viewport, id: string, lo: Vec3, hi: Vec3) {
  const geometry = new THREE.BufferGeometry();
  geometry.boundingBox = new THREE.Box3(
    new THREE.Vector3(...lo),
    new THREE.Vector3(...hi),
  );
  const object = new THREE.Mesh(geometry);
  object.userData.id = id;
  stage.group.add(object);
  return object;
}
function matches(v: THREE.Vector3, expected: number[], tolerance = 1e-8) {
  assert.ok(
    v.distanceTo(new THREE.Vector3(...expected)) < tolerance,
    JSON.stringify({ actual: v.toArray(), expected }),
  );
}
function cameraAxis(stage: Viewport, xyz: Vec3) {
  return new THREE.Vector3(...xyz).applyQuaternion(stage.camera.quaternion);
}

test('orthographic sides centre a visible selection and keep the expected axes upright', (t) => {
  const stage = testStage(t);
  const body = mesh(stage, 'A', [5, 0, 0], [15, 20, 30]);
  mesh(stage, 'B', [50, 90, 120], [80, 100, 140]);
  stage.focusIds = new Set(['A']);
  const cases = {
    top: [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ],
    bottom: [
      [0, 0, -1],
      [-1, 0, 0],
      [0, 1, 0],
    ],
    front: [
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
    back: [
      [0, 1, 0],
      [-1, 0, 0],
      [0, 0, 1],
    ],
    right: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    left: [
      [-1, 0, 0],
      [0, -1, 0],
      [0, 0, 1],
    ],
  };
  for (const [side, [eye, right, up]] of Object.entries(cases)) {
    stage.view(side);
    matches(stage.controls.target, [10, 10, 15]);
    matches(cameraAxis(stage, [0, 0, 1]), eye);
    matches(cameraAxis(stage, [1, 0, 0]), right);
    matches(cameraAxis(stage, [0, 1, 0]), up);
  }
  stage.fitView();
  matches(cameraAxis(stage, [0, 0, 1]), [-1, 0, 0]);
  stage.fitView(true);
  matches(cameraAxis(stage, [0, 0, 1]), [-1, 0, 0]);
  matches(stage.controls.target, [42.5, 50, 70]);
  stage.focusIds.add('B');
  stage.view('top');
  matches(stage.controls.target, [42.5, 50, 70]);
  stage.focusIds = new Set(['A']);
  body.visible = false;
  stage.view('iso');
  matches(stage.controls.target, [65, 95, 130]);
});

test('submillimetre parts use their actual orthographic extent', (t) => {
  const stage = testStage(t);
  mesh(stage, 'miniature', [0, 0, 0], [0.25, 0.12, 0.04]);
  stage.view('top');
  assert.ok(
    Math.abs(stage.span - 1.31 * Math.max(0.12, 0.25 / (720 / 400))) < 1e-12,
  );
});

test('face view frames the geometry with its assigned X axis even when the datum is off centre', (t) => {
  const stage = testStage(t);
  mesh(stage, 'body', [-30, -40, -10], [70, 80, 60]);
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(0.5, -0.8, 1.1),
  );
  const axis = (v: Vec3) => new THREE.Vector3(...v).applyQuaternion(q).toArray();
  const frame: FaceFrame = {
    origin: [8, -14, 11],
    normal: axis([0, 0, 1]),
    u: axis([1, 0, 0]),
    v: axis([0, 1, 0]),
    loops: [
      [
        [-3, 1],
        [77, 1],
        [77, 41],
        [-3, 41],
      ],
    ],
  };
  const center = new THREE.Vector3(...frame.origin)
    .addScaledVector(new THREE.Vector3(...frame.u), 37)
    .addScaledVector(new THREE.Vector3(...frame.v), 21);
  const pose = facePose(frame);
  matches(faceBounds(frame, pose!)!.center, center.toArray());
  stage.lookAtFace(frame);
  matches(stage.controls.target, center.toArray());
  matches(cameraAxis(stage, [1, 0, 0]), frame.u);
  matches(cameraAxis(stage, [0, 1, 0]), frame.v);
  matches(cameraAxis(stage, [0, 0, 1]), frame.normal);
  const position = stage.camera.position.clone(),
    quaternion = stage.camera.quaternion.clone(),
    span = stage.span;
  stage.view('bottom');
  stage.lookAtFace(frame);
  matches(stage.camera.position, position.toArray());
  assert.ok(1 - Math.abs(stage.camera.quaternion.dot(quaternion)) < 1e-10);
  assert.equal(stage.span, span);
  const rolled = {
    ...frame,
    u: frame.v,
    v: frame.u.map((x) => -x),
    loops: null,
    points: frame.loops![0].map(([x, y]) =>
      new THREE.Vector3(...frame.origin)
        .addScaledVector(new THREE.Vector3(...frame.u), x)
        .addScaledVector(new THREE.Vector3(...frame.v), y)
        .toArray(),
    ),
  };
  stage.lookAtFace(rolled);
  matches(stage.controls.target, center.toArray());
  matches(cameraAxis(stage, [1, 0, 0]), rolled.u);
  assert.equal(facePose({ ...frame, planar: false }), null);
});

test('a sketch drawn over the view: each workplane point is under the pixel the sketch draws it at, and the camera comes back', (t) => {
  const stage = testStage(t);
  mesh(stage, 'A', [0, 0, 0], [40, 30, 12]);
  stage.host.getBoundingClientRect = () => ({ left: 100, top: 50, width: 720, height: 400 });
  stage.resize = () => {
    stage.camera.top = stage.span / 2;
    stage.camera.bottom = -stage.span / 2;
    stage.camera.right = (stage.span * 720) / 400 / 2;
    stage.camera.left = -stage.camera.right;
    stage.camera.updateProjectionMatrix();
  };
  const before = stage.cameraState();
  // The sketch canvas: 8 px to the mm, its middle (the plane point 5, -3) at page point (440, 260).
  const scale = 8,
    centre = [5, -3],
    at = { x: 440, y: 260 };
  const tilted = { origin: [10, 0, 12], u: [0, 1, 0], v: [-Math.SQRT1_2, 0, Math.SQRT1_2], normal: [Math.SQRT1_2, 0, Math.SQRT1_2] };
  for (const frame of [{ origin: [0, 0, 12], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] }, tilted]) {
    stage.alignToPlane(frame, centre, scale, at);
    for (const p of [[5, -3], [0, 0], [20, 15], [-7, 9]]) {
      const world = new THREE.Vector3(...frame.origin)
        .addScaledVector(new THREE.Vector3(...frame.u), p[0])
        .addScaledVector(new THREE.Vector3(...frame.v), p[1]);
      const ndc = world.project(stage.camera);
      const page = [100 + ((ndc.x + 1) / 2) * 720, 50 + ((1 - ndc.y) / 2) * 400];
      const drawn = [at.x + (p[0] - centre[0]) * scale, at.y - (p[1] - centre[1]) * scale];
      assert.ok(Math.hypot(page[0] - drawn[0], page[1] - drawn[1]) < 1e-6, JSON.stringify({ frame: frame.normal, p, page, drawn }));
    }
    // Looking at the plane from in front of it, the part not cut away by the near plane.
    assert.ok(new THREE.Vector3(...frame.normal).dot(stage.camera.getWorldDirection(new THREE.Vector3())) < -0.999999);
  }
  stage.restoreCamera(before);
  matches(stage.camera.position, before.position.toArray());
  matches(stage.controls.target, before.target.toArray());
  matches(stage.camera.up, before.up.toArray());
  assert.equal(stage.span, before.span);
});
