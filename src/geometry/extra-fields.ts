// The settings of an extra (extras.ts), as its card shows them: numbers in mm at
// 1:32, choices and texts, each with what it starts as.
import { RAILING_STYLES } from './railing-panel.ts';
import type { Vec2 } from '../types.ts';

export type Field = { key: string; label: string; of: number; range: Vec2 } | { key: string; label: string; of: string; choices: readonly (readonly [string, string])[] } | { key: string; label: string; of: string; text: true };
export const num = (key: string, label: string, of: number, lo: number, hi: number): Field => ({ key, label, of, range: [lo, hi] });
export const pick = (key: string, label: string, of: string, ...choices: [string, string][]): Field => ({ key, label, of, choices });
export const words = (key: string, label: string, of = ''): Field => ({ key, label, of, text: true });
export const onWallPick = (of: string) => pick('wall', 'Against', of, ['front', 'Front wall'], ['back', 'Back wall'], ['left', 'Left wall'], ['right', 'Right wall']);
export const railingChoices = RAILING_STYLES.map(([id, label]): [string, string] => [id, label]);
