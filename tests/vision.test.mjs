import assert from 'node:assert/strict';
import test from 'node:test';
import { detectArrow, imageToEngineAngle } from '../docs/vision.mjs';
import { windVector } from '../docs/physics.mjs';

function arrow(direction) {
  const width = 120, height = 120, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let dx = x - 60, dy = y - 60;
    const angle = direction * Math.PI / 180;
    const axial = dx * Math.sin(angle) - dy * Math.cos(angle);
    const side = dx * Math.cos(angle) + dy * Math.sin(angle);
    const isTail = axial >= -33 && axial < 0 && Math.abs(side) <= 7;
    const isHead = axial >= 0 && axial < 35 && Math.abs(side) <= 20 * (1 - axial / 35);
    const i = (y * width + x) * 4;
    data[i + 3] = 255;
    if (isTail || isHead) { data[i] = 10; data[i + 1] = 55; data[i + 2] = 150; }
    else { data[i] = 20; data[i + 1] = 100; data[i + 2] = 25; }
  }
  return { width, height, data };
}

test('blue arrow direction in synthetic image coordinates', () => {
  for (const angle of [0, 90, 180, 270]) {
    const result = detectArrow(arrow(angle));
    assert.ok(result);
    assert.ok(Math.abs(((result.imageDegrees - angle + 540) % 360) - 180) < 3);
  }
});

test('uncolored frame does not invent a direction', () => {
  assert.equal(detectArrow({ width: 100, height: 100, data: new Uint8ClampedArray(40000) }), null);
});


test('image-to-engine conversion preserves the chosen vector convention', () => {
  for (const degrees of [0, 37.5, 90, 180, 270, 359.9]) {
    const imageRadians = degrees * Math.PI / 180;
    const toward = imageToEngineAngle(degrees, 'toward');
    const from = imageToEngineAngle(degrees, 'from');
    const vector = windVector(1, toward);
    const reverse = windVector(1, from);
    assert.ok(Math.abs(vector.x - Math.sin(imageRadians)) < 1e-12);
    assert.ok(Math.abs(vector.z - Math.cos(imageRadians)) < 1e-12);
    assert.ok(Math.abs(reverse.x + vector.x) < 1e-12);
    assert.ok(Math.abs(reverse.z + vector.z) < 1e-12);
  }
  assert.equal(imageToEngineAngle(75, 'toward'), 285);
  assert.equal(imageToEngineAngle(75, 'from'), 105);
  assert.equal(imageToEngineAngle(0, 'unknown'), null);
  assert.equal(imageToEngineAngle(NaN, 'toward'), null);
});
