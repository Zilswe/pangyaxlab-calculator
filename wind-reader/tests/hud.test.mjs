import test from 'node:test';
import assert from 'node:assert/strict';
import { locateWindHud } from '../hud-locator.mjs';
import { angularError, parseReference, calibrationHistory } from '../calibration.mjs';

function scene(width, height, dials = []) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([25, 125, 78, 255], i);
  for (const { x, y, r, angle, arrow = 'point', backing = [18, 70, 40, 255] } of dials) {
    const radians = angle * Math.PI / 180;
    for (let py = Math.max(0, Math.floor(y - r)); py < Math.min(height, y + r + 1); py++) {
      for (let px = Math.max(0, Math.floor(x - r)); px < Math.min(width, x + r + 1); px++) {
        const dx = px - x, dy = py - y;
        const distance = Math.hypot(dx, dy);
        if (distance > r) continue;
        const t = (dx * Math.sin(radians) - dy * Math.cos(radians)) / r;
        const s = Math.abs(dx * Math.cos(radians) + dy * Math.sin(radians)) / r;
        const isBlue = t >= -0.65 && t < 0.65 && s < (arrow === 'flat' ? 0.15 : (0.65 - t) * 0.21);
        const color = distance > r * 0.79 ? [228, 229, 230, 255] : isBlue && arrow !== 'none'
          ? [18, 80, 187, 255] : backing;
        data.set(color, (py * width + px) * 4);
      }
    }
  }
  return { width, height, data };
}

for (const [width, height, x, y, r, angle] of [
  [680, 383, 644, 336, 25, 108.6], [680, 314, 594, 257, 39, 270],
  [520, 430, 448, 366, 32, 359], [560, 300, 390, 202, 20, 45],
  [620, 320, 100, 70, 27, 180],
]) test(`auto finds and crops a ring at ${width}×${height}, ${angle}°`, context => {
  const result = locateWindHud(scene(width, height, [{ x, y, r, angle }]));
  assert.ok(result.selected, result.reason);
  const found = result.selected;
  assert.ok(Math.hypot(found.x - x, found.y - y) <= 4);
  assert.ok(found.bounds.size >= r * 1.75 && found.bounds.size <= r * 2.5);
  const error = angularError(found.arrow.degrees, angle);
  context.diagnostic(`Expected ${angle}°, read ${found.arrow.degrees}°, circular error ${error.toFixed(1)}°`);
  assert.ok(error <= 4);
});

test('game locator withholds a control-shaped angle even when the compass arrow is absent', () => {
  const control = { x: 335, y: 168, r: 27, angle: 35 };
  const obscured = { x: 470, y: 219, r: 28, angle: 150, arrow: 'none' };
  const image = scene(520, 260, [control, obscured]);
  assert.ok(Math.abs(locateWindHud(image, { adaptive: true }).selected.x - control.x) < 4);
  const result = locateWindHud(image, { adaptive: true, gameHud: true });
  assert.equal(result.reason, 'HUD_ARROW');
  assert.equal(result.selected, undefined);
  assert.ok(result.ringOnly);
  assert.ok(result.diagnostics.some(item => item.reason === 'OUTSIDE_COMPASS_ZONE'));
});

test('game locator rejects blue controls in the search zone and accepts the compass', () => {
  const control = { x: 395, y: 188, r: 20, angle: 35, backing: [18, 65, 130, 255] };
  const compass = { x: 470, y: 219, r: 28, angle: 150 };
  const result = locateWindHud(scene(520, 260, [control, compass]), { adaptive: true, gameHud: true });
  assert.ok(result.selected, result.reason);
  assert.ok(Math.abs(result.selected.x - compass.x) < 4);
  assert.ok(result.diagnostics.some(item => item.reason === 'COMPASS_BACKING'));
  assert.ok(angularError(result.selected.arrow.degrees, 150) <= 4);
});

test('dark cool compass backing does not require a green interior', () => {
  const coolCompass = { x: 470, y: 219, r: 28, angle: 22, backing: [52, 65, 100, 255] };
  const result = locateWindHud(scene(520, 260, [coolCompass]), { adaptive: true, gameHud: true });
  assert.ok(result.selected, result.reason);
  assert.ok(angularError(result.selected.arrow.degrees, 22) <= 4);
});

test('game locator withholds tied compass candidates without a fallback for wind OCR', () => {
  const image = scene(680, 314, [
    { x: 525, y: 245, r: 26, angle: 135 }, { x: 625, y: 245, r: 26, angle: 135 },
  ]);
  const result = locateWindHud(image, { adaptive: true, gameHud: true });
  assert.equal(result.reason, 'HUD_AMBIGUOUS');
  assert.equal(result.selected, undefined);
  assert.equal(result.ringOnly, undefined);
  assert.equal(result.diagnostics.filter(item => item.score != null).length, 2);
});

test('a background without a circle does not yield an angle', () => {
  assert.equal(locateWindHud(scene(320, 200)).reason, 'HUD_RING');
});

test('a ring with an ambiguous arrow is rejected', () => {
  assert.equal(locateWindHud(scene(420, 220, [{ x: 359, y: 179, r: 24, angle: 90, arrow: 'flat' }])).reason, 'HUD_ARROW');
});

test('multiple candidates are checked and ranked by rim and arrow evidence', () => {
  const good = { x: 340, y: 200, r: 27, angle: 35 };
  const falseHud = { x: 480, y: 225, r: 33, angle: 150, arrow: 'none' };
  const clear = locateWindHud(scene(560, 270, [good, falseHud]));
  assert.ok(clear.selected, clear.reason);
  assert.ok(Math.abs(clear.selected.x - good.x) <= 3);
  const ambiguous = locateWindHud(scene(560, 270, [good, { ...falseHud, arrow: 'point' }]));
  assert.equal(ambiguous.reason, 'HUD_AMBIGUOUS');
  assert.equal(ambiguous.ranked.length, 2);
  assert.ok(ambiguous.ranked[0].score >= ambiguous.ranked[1].score);
});

test('circular error and optional reference wrap through north', () => {
  assert.equal(angularError(359, 1), 2);
  assert.equal(angularError(1, 359), 2);
  assert.equal(angularError(0, 180), 180);
  assert.equal(angularError(90, null), null);
  assert.equal(parseReference(''), null);
  assert.equal(parseReference('360'), 0);
  assert.ok(Number.isNaN(parseReference('361')));
});

test('calibration persists separately from image loading and preserves Unverified entries', () => {
  let saved;
  const storage = { getItem: () => saved, setItem: (_, payload) => { saved = payload; } };
  const history = calibrationHistory(storage);
  const sample = { predicted: 359, reference: null, confidence: 90, crop: 'data:image/jpeg;base64,QQ==' };
  history.add(sample);
  history.add({ ...sample, reference: 1 });
  assert.deepEqual(calibrationHistory(storage).list().map(item => angularError(item.predicted, item.reference)), [2, null]);
});

test('an unambiguous lower-right rim is available for manual comparison without an arrow angle', () => {
  const data = scene(420, 220, [{ x: 359, y: 179, r: 24, angle: 90, arrow: 'none' }]);
  const result = locateWindHud(data, { adaptive: true });
  assert.equal(result.reason, 'HUD_ARROW');
  assert.equal(result.selected, undefined);
  assert.ok(result.ringOnly);
  assert.ok(Math.hypot(result.ringOnly.x - 359, result.ringOnly.y - 179) <= 4);
});
