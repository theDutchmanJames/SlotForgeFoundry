import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultTrack, nativeTrackPoint } from '../src/track.ts';
import { offroadPlace, offroadPoint, offroadSite } from '../src/geometry/offroad-site.ts';

test('a place on the ground lies where the road is, on a straight and in a corner', () => {
  for (const kind of ['straight', 'curve']) {
    const p = { ...defaultTrack(), kind }, site = offroadSite(p);
    for (const t of [0, 0.3, 1]) for (const v of [-70, 0, 41]) {
      const at = offroadPoint(site, (t - 0.5) * site.length, v), road = nativeTrackPoint(p, t, v);
      assert.ok(Math.hypot(at[0] - road[0], at[1] - road[1]) < 1e-9);
      const [s, w] = offroadPlace(site, ...at);
      assert.ok(Math.abs(s - (t - 0.5) * site.length) < 1e-9 && Math.abs(w - v) < 1e-9);
    }
  }
});
