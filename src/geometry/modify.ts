import { applyHoleModify, validateHoleModify } from './hole-modify.ts';
import {
  applyWallEdgeModify,
  validateWallEdgeModify,
} from './wall-edge-modify.ts';
import { applyHealStretch, validateHealStretch } from './heal-stretch.ts';
import type { Manifold, Own, Wasm } from '../types.ts';

// any: a modify operation from saved project data or the page, checked by its validator.
type Operation = any;
type Check = (op: Operation) => unknown;
type Apply = (wasm: Wasm, solid: Manifold, op: Operation, own: Own) => Manifold;

const operations = new Map<string, [Check, Apply]>([
  ['modifyHoles', [validateHoleModify, applyHoleModify]],
  ['edgeGroup', [validateWallEdgeModify, applyWallEdgeModify]],
  ['wallModify', [validateWallEdgeModify, applyWallEdgeModify]],
  ['healFeature', [validateHealStretch, applyHealStretch]],
  ['stretchSection', [validateHealStretch, applyHealStretch]],
]);

export const isModification = (type: string) => operations.has(type);
// A known op.type: both callers (checkEditHistory, editBodies) check isModification() first.
export const validateModification = (op: Operation) => operations.get(op.type)![0](op);
export const applyModification = (wasm: Wasm, solid: Manifold, op: Operation, own: Own) =>
  operations.get(op.type)![1](wasm, solid, op, own);
