import { solve } from '../src/engine.mjs';
import { KOOH } from '../src/profile.mjs';

// Consume only values explicitly entered by the user; OCR observations are not used.
export function calculateEntered(snapshot) {
  const required = ['distance', 'elevation', 'windSpeed', 'windAngle', 'club', 'powerShot', 'ground', 'spin', 'curve'];
  const missing = required.filter(field => !snapshot[field]?.selected);
  if (missing.length) return { missing };
  const value = name => snapshot[name].selected.value;
  const input = {
    ...KOOH,
    distance: value('distance'), elevation: value('elevation'), wind: value('windSpeed'),
    angle: value('windAngle'), ground: value('ground'), spin: value('spin'), curve: value('curve'),
    slope: 0, powerShot: value('powerShot') === 'power' ? KOOH.powerShotBonus : 0,
  };
  return { result: solve(input), assumedSlope: 0 };
}
