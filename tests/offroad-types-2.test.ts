import test from 'node:test';
import { types, CORNER, surface, check } from './offroad-checks.ts';

const half = 1, list = types.slice(15);
test('every surface on a hollow straight and a solid corner, part ' + (half + 1), () => {
  for (const [k, t] of list) {
    check(surface(k, t, { offroadBanks: 'both' }), t + ' on a straight');
    check(surface(k, t, { ...CORNER, hollow: false }), t + ' in a corner');
  }
});
