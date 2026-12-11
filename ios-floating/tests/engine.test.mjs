import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import { KOOH, shotRange } from '../src/profile.mjs';
import { simulate } from '../src/engine.mjs';
import { normalizeAngle, quadrantAngle, pointAngle, polar } from '../src/geometry.mjs';

test('Kooh ranges keep base and card bonuses separate', () => {
  assert.equal(shotRange(KOOH, false), 281);
  assert.equal(shotRange(KOOH, true), 299);
});

test('wind geometry cardinal points and mirrored quadrant', () => {
  for (const [angle, x, y, quadrant] of [[0,0,-1,0],[90,1,0,90],[180,0,1,0],[270,-1,0,90],[315,-Math.SQRT1_2,-Math.SQRT1_2,45]]) {
    const [px, py] = polar(angle, 1, 0);
    assert.ok(Math.abs(px - x) < 1e-10);
    assert.ok(Math.abs(py - y) < 1e-10);
    assert.ok(Math.abs(pointAngle(px, py) - angle) < 1e-10);
    assert.equal(quadrantAngle(angle), quadrant);
  }
  assert.equal(normalizeAngle(-10), 350);
});

test('Kooh 1W trajectory matches SuperSS for normal and one Power Shot with card', {
  skip: !process.env.PANGYA_REFERENCE_JS,
}, () => {
  const source = readFileSync(process.env.PANGYA_REFERENCE_JS, 'utf8');
  const reference = vm.runInNewContext(source + `
    (i, fraction, aim, enabled) => {
      const diff = i.range - (230 + (i.power - 15) * 2);
      const b = new Ball();
      const c = new Club(); c.init(CLUB_INFO._1W);
      const w = new Wind(); w.wind = i.wind; w.degree = i.angle;
      const qt = new QuadTree();
      qt.initShot(b, c, w, {
        position: new Vector3D(0, 0, 0), distance: i.distance,
        percentShot: fraction, ground: i.ground, mira_rad: aim, slope_mira_rad: 0,
        shot: SHOT_TYPE.DUNK, ps: enabled ? 1 : 0, spin: i.spin / 30, curva: i.curve / 30,
        power: { pwr: i.power, options: { auxpart: diff, mascot: 0, card: 0,
          ps_card: 8, total: ps => diff + (ps ? 8 : 0) } },
      });
      const height = i.elevation * 1.094 * 3.2;
      const prev = new Ball(); let count = 0;
      do { prev.copy(b); qt.ballProcess(0.02); } while ((b.num_max_height === -1 || b.position.y > height) && ++count < 3000);
      const ratio = (height - prev.position.y) / (b.position.y - prev.position.y);
      return Object.fromEntries(['x','y','z'].map(axis => [axis, prev.position[axis] + ratio * (b.position[axis] - prev.position[axis])]));
    }
  `);
  const input = { ...KOOH, distance: 230.83, elevation: -3.1, wind: 4, angle: 205, ground: 100, slope: 0, spin: 0, curve: 0 };
  for (const enabled of [false, true]) {
    const actual = simulate({ ...input, powerShot: enabled ? 10 : 0 }, 0.91, 0.012);
    const expected = reference(input, 0.91, 0.012, enabled);
    for (const axis of ['x','y','z']) assert.ok(Math.abs(actual[axis] - expected[axis]) < 1e-6, axis);
  }
});
