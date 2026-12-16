import test from 'node:test';
import assert from 'node:assert/strict';
import { agreeOnClub, locateClubBadge } from '../v4/club-badge.mjs';

test('badge finder locates the dark center and excludes the bright rim', () => {
  const width = 100, height = 96;
  const data = new Uint8ClampedArray(width * height * 4);
  const center = { x: 52, y: 46 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const distance = Math.hypot(x - center.x, y - center.y);
      const color = distance <= 19 ? [24, 24, 24] : distance <= 25 ? [188, 186, 182] : [23, 125, 68];
      data.set([...color, 255], (y * width + x) * 4);
    }
  }
  const hint = { x: 30, y: 34, width: 42, height: 22 };
  const result = locateClubBadge({ data, width, height }, hint);
  assert.ok(result);
  const [left, top, right, bottom] = result.map((value, index) => value * (index % 2 ? height : width));
  assert.ok(Math.abs((left + right) / 2 - center.x) <= 3);
  assert.ok(Math.abs((top + bottom) / 2 - center.y) <= 3);
  assert.ok(left > center.x - 23 && right < center.x + 23);
  data.fill(0);
  assert.equal(locateClubBadge({ data, width, height }, hint), null);
});

test('constrained OCR requires matching club candidates and rejects conflicting votes', () => {
  for (const club of ['1W', '2W', '3W']) {
    const votes = [{ text: club, confidence: 57 }, { text: club.toLowerCase(), confidence: 65 }];
    assert.deepEqual(agreeOnClub(votes), { value: club, raw: club, confidence: 57, consensus: true });
    assert.equal(agreeOnClub(votes.slice(0, 1)).value, null);
  }
  const votes = [{ text: '1W', confidence: 80 }, { text: '2W', confidence: 64 }];
  assert.equal(agreeOnClub(votes).reason, 'OCR_CLUB_CONFLICT');
  assert.equal(agreeOnClub([{ text: '4W', confidence: 100 }, { text: '1W', confidence: 49 }]).value, null);
});
