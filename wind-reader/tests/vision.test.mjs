import test from 'node:test';
import assert from 'node:assert/strict';
import { cropBounds, detectWindArrow, imageDegrees } from '../vision.mjs';

function image(direction, flat = false, offset = { x: 0, y: 0 }) {
  const width = 250, height = 250;
  const data = new Uint8ClampedArray(width * height * 4);
  const rotation = direction * Math.PI / 180;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - width / 2 - offset.x, dy = y - height / 2 - offset.y;
      const axis = dx * Math.sin(rotation) - dy * Math.cos(rotation);
      const across = dx * Math.cos(rotation) + dy * Math.sin(rotation);
      const tail = axis >= -46 && axis < 0 && Math.abs(across) < 12;
      const head = axis >= 0 && axis <= 48 && Math.abs(across) < (flat ? 12 : 14 * (1 - axis / 48));
      data.set(tail || head ? [15, 80, 180, 255] : [20, 120, 65, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

test('square crop clips to usable pixels without changing the aspect ratio', () => {
  assert.deepEqual(cropBounds(1895, 1067, 95.6, 88, 3.9), { x: 1738, y: 865, size: 148 });
  assert.deepEqual(cropBounds(1080, 1920, 100, 100, 5), { x: 972, y: 1812, size: 108 });
  assert.deepEqual(cropBounds(1000, 80, 0, 0, 12), { x: 0, y: 0, size: 80 });
});

test('image coordinates use clockwise degrees with screen-up as zero', () => {
  assert.deepEqual([[0, -1], [1, 0], [0, 1], [-1, 0]].map(axis => imageDegrees(...axis)), [0, 90, 180, 270]);
  assert.equal(imageDegrees(-0.0001, -1), 0);
});

for (const direction of [0, 45, 90, 135, 180, 225, 270, 315]) {
  test(`head and tail stay oriented correctly at ${direction} degrees`, () => {
    const result = detectWindArrow(image(direction));
    assert.ok(!result.reason, JSON.stringify(result));
    const error = ((result.degrees - direction + 540) % 360) - 180;
    assert.ok(Math.abs(error) < 2, `direction error ${error}`);
    const radians = direction * Math.PI / 180;
    const separation = (result.head.x - result.tail.x) * Math.sin(radians) -
      (result.head.y - result.tail.y) * Math.cos(radians);
    assert.ok(separation > 80);
  });
}

test('flat-ended component and empty crop do not produce angles', () => {
  assert.equal(detectWindArrow(image(0, true)).reason, 'ARROW_TIP');
  assert.equal(detectWindArrow({ width: 250, height: 250, data: new Uint8ClampedArray(250 ** 2 * 4) }).reason, 'ARROW_MASK');
});

test('final read rejects a directional fragment that does not cross the centre', () => {
  const fragment = image(90, false, { x: 0, y: -39 });
  assert.ok(Math.abs(detectWindArrow(fragment).degrees - 90) < 2);
  const result = detectWindArrow(fragment, { coarseDegrees: 90 });
  assert.equal(result.reason, 'ARROW_CENTER');
  assert.ok(result.support.centerGap > .075);
});

test('final read rejects an independent blue fragment even when the largest shape points cleanly', () => {
  const split = image(90);
  for (let y = 85; y < 96; y++) for (let x = 98; x < 144; x++) {
    split.data.set([15, 80, 180, 255], (y * split.width + x) * 4);
  }
  assert.ok(Math.abs(detectWindArrow(split).degrees - 90) < 2);
  assert.equal(detectWindArrow(split, { coarseDegrees: 90 }).reason, 'ARROW_FRAGMENT');
});

test('final read checks circular consistency with the resampled estimate', () => {
  assert.equal(detectWindArrow(image(0), { coarseDegrees: 359 }).reason, undefined);
  assert.equal(detectWindArrow(image(0), { coarseDegrees: 180 }).reason, 'ARROW_DISAGREEMENT');
});

test('relative blue contrast recovers a dim arrow but still rejects a uniform compass interior', () => {
  const picture = image(12);
  for (let i = 0; i < picture.data.length; i += 4) {
    picture.data.set(picture.data[i + 2] === 180 ? [39, 52, 67] : [44, 45, 47], i);
  }
  assert.equal(detectWindArrow(picture).reason, 'ARROW_MASK');
  const result = detectWindArrow(picture, { adaptive: true, coarseDegrees: 12 });
  assert.ok(!result.reason, JSON.stringify(result));
  assert.ok(Math.abs(result.degrees - 12) < 2);
  for (let i = 0; i < picture.data.length; i += 4) picture.data.set([0, 0, 0], i);
  assert.equal(detectWindArrow(picture, { adaptive: true }).reason, 'ARROW_MASK');
});
