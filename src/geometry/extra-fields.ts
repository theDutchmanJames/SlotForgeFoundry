// The settings of an extra (extras.ts), as its card shows them: numbers in mm at
// 1:32, choices and texts, each with what it starts as.
import { RAILING_STYLES } from './railing-panel.ts';
import type { Vec2 } from '../types.ts';

export type Field = { key: string; label: string; of: number; range: Vec2; real?: true; whole?: boolean } | { key: string; label: string; of: string; choices: readonly (readonly [string, string])[] } | { key: string; label: string; of: string; text: true } | { key: string; label: string; of: string; /** The user's own picture (signs-picture.ts). */ picture: true };
export const num = (key: string, label: string, of: number, lo: number, hi: number): Field => ({ key, label, of, range: [lo, hi] });
/** A size of a real thing, a cable or a plug, or a number of things: the same at every scale (its name is in model-scale.ts). */
export const real = (key: string, label: string, of: number, lo: number, hi: number, whole = false): Field => ({ key, label, of, range: [lo, hi], real: true, whole });
export const pick = (key: string, label: string, of: string, ...choices: [string, string][]): Field => ({ key, label, of, choices });
export const words = (key: string, label: string, of = ''): Field => ({ key, label, of, text: true });
export const onWallPick = (of: string) => pick('wall', 'Against', of, ['front', 'Front wall'], ['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']);
export const railingChoices = RAILING_STYLES.map(([id, label]): [string, string] => [id, label]);
/** A hole in the floor or slots in the roof: on no wall, whatever wall they had before. */
export const onNoWall = (e: { type?: unknown; kind?: unknown; in?: unknown }) => (e.type === 'cable' && e.kind === 'floor') || (e.type === 'vents' && e.in === 'roof');
