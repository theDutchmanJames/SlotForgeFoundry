import type { Vec3 } from '../types.ts';

export const add3 = (a: Vec3, b: Vec3) => a.map((x, i) => x + b[i]) as Vec3;
export const sub3 = (a: Vec3, b: Vec3) => a.map((x, i) => x - b[i]) as Vec3;
export const mul3 = (a: Vec3, k: number) => a.map((x) => x * k) as Vec3;
export const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length3 = (a: Vec3) => Math.hypot(...a);
export const unit3 = (a: Vec3): Vec3 => {
  const n = length3(a);
  return n ? mul3(a, 1 / n) : [0, 0, 0];
};
