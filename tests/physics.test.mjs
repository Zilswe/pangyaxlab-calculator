import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { CASE_001, PROFILE, simulate, solve, windVector } from '../web/physics.mjs';

const input = { ...PROFILE, ...CASE_001 };
function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
}

test('001: ระยะตกที่ 100% สั้นกว่าหลุมและแสดงแรงเกินช่วงเป็นค่าจำลอง', () => {
  const result = solve(input);
  assert.equal(result.reachable, false);
  near(result.carry, 220.18908698);
  near(result.fraction * 100, 103.58441686);
  near(result.shotPower, 266.21195132);
  near(result.aimPB, -7.95111098);
  near(result.aimDegrees, -0.64153070);
  near(result.hwi, 1.01924473);
  assert.ok(result.miss < 0.001);
  assert.ok(result.path.at(-2).y > result.path.at(-1).y);
  near(result.path.at(-1).y, -3.1 * 1.094 * 3.2);
});

test('เมื่อหลุมใกล้ขึ้นจะพบแรงที่ใช้ได้พร้อมชดเชยลม', () => {
  const result = solve({ ...input, distance: 210 });
  assert.ok(result.reachable);
  assert.ok(result.fraction > 0 && result.fraction <= 1);
  assert.ok(result.miss < 0.001);
  assert.ok(result.aimPB < 0);
});

test('มุมหลักของลมและความสมมาตรซ้ายขวา', () => {
  near(windVector(4, 0).z, 4);
  near(windVector(4, 90).x, -4);
  near(windVector(4, 180).z, -4);
  near(windVector(4, 270).x, 4);
  const left = solve({ ...input, distance: 210, angle: 155 });
  const right = solve({ ...input, distance: 210, angle: 205 });
  near(left.aimPB, -right.aimPB);
  near(left.fraction, right.fraction);
});

test('ศูนย์ลมข้างไม่ให้ HWI และลมส่งเพิ่ม carry', () => {
  const calm = solve({ ...input, distance: 210, wind: 0 });
  near(calm.aimPB, 0);
  assert.equal(calm.hwi, null);
  const tail = solve({ ...input, angle: 0 });
  const head = solve({ ...input, angle: 180 });
  assert.equal(tail.hwi, null);
  assert.ok(tail.carry > head.carry);
});

test('พื้น สปิน เคิร์ฟ และความเอียงเปลี่ยนวิถีตามโมเดล', () => {
  const base = simulate(input, 0.9);
  assert.ok(simulate({ ...input, ground: 90 }, 0.9).z < base.z);
  assert.ok(simulate({ ...input, spin: 5 }, 0.9).z > base.z);
  assert.notEqual(simulate({ ...input, curve: 3 }, 0.9).x, base.x);
  assert.notEqual(simulate({ ...input, slope: 2 }, 0.9).x, base.x);
  assert.ok(simulate({ ...input, elevation: -10 }, 0.9).z > base.z);
});

test('หลุมไกลเกินและระดับสูงกว่าวิถีสูงสุด', () => {
  assert.equal(solve({ ...input, distance: 1000 }).fraction, undefined);
  const high = solve({ ...input, elevation: 300 });
  assert.equal(high.fraction, undefined);
  assert.equal(high.carry, null);
});

test('เทียบตำแหน่งตกกับซอร์สอ้างอิงโดยตรง', {
  skip: !process.env.PANGYA_REFERENCE_JS,
}, () => {
  const source = readFileSync(process.env.PANGYA_REFERENCE_JS, 'utf8');
  const reference = vm.runInNewContext(source + `
    (i, fraction, aim) => {
      const diff = i.range - (230 + (i.power - 15) * 2);
      const b = new Ball();
      b.slope = new Vector3D(-i.slope * slope_break_to_curve_slope, 1, 0);
      const c = new Club();
      c.init(CLUB_INFO._1W);
      const w = new Wind();
      w.wind = i.wind;
      w.degree = i.angle;
      const qt = new QuadTree();
      qt.initShot(b, c, w, {
        position: new Vector3D(0, 0, 0), distance: i.distance,
        percentShot: fraction, ground: i.ground, mira_rad: aim, slope_mira_rad: 0,
        shot: SHOT_TYPE.DUNK, ps: 0, spin: i.spin / 30, curva: i.curve / 30,
        power: { pwr: i.power, options: { auxpart: diff, mascot: 0, card: 0, total: () => diff } },
      });
      const elevation = i.elevation * 1.094 * 3.2;
      const previous = new Ball();
      do {
        previous.copy(b);
        qt.ballProcess(0.02);
      } while (b.num_max_height === -1 || b.position.y > elevation);
      const ratio = (elevation - previous.position.y) / (b.position.y - previous.position.y);
      const linear = Object.fromEntries(['x', 'y', 'z'].map(axis =>
        [axis, previous.position[axis] + ratio * (b.position[axis] - previous.position[axis])]));
      b.copy(previous);
      qt.ballProcess(0.02, 0.02 * ratio);
      return { linear, upstream: b.position };
    }
  `);
  for (const scenario of [input, { ...input, spin: 7, slope: 3, curve: -4, ground: 93 },
    { ...input, distance: 40, spin: 7, elevation: 1 }]) {
    const actual = simulate(scenario, 0.91, 0.012);
    const expected = reference(scenario, 0.91, 0.012);
    for (const axis of ['x', 'y', 'z']) {
      near(actual[axis], expected.linear[axis]);
      near(actual[axis], expected.upstream[axis], 0.001);
    }
  }
});
