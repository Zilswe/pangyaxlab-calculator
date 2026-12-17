import test from 'node:test';
import assert from 'node:assert/strict';
import { corroborateRangeDigits, corroborateWindDigit, detectShotMode, parseClubDistance, parseHudOcr, pinLabelRegions, resolveClubRange, resolveHudLayout, resolveWindLabels,
  resolveRangeEvidence, reviewCandidate, summarizeWindFailure, validateCriticalPasses } from '../v4/shot-hud.mjs';
import { sharedShot } from '../v4/integration.mjs';

function frame({ gauge, active = false, width = 1000, height = 563 }) {
  const data = new Uint8ClampedArray(width * height * 4);
  const fill = (x0, y0, x1, y1, color) => {
    for (let y = Math.floor(y0 * height); y < Math.ceil(y1 * height); y++) {
      for (let x = Math.floor(x0 * width); x < Math.ceil(x1 * width); x++) {
        data.set(color, (y * width + x) * 4);
      }
    }
  };
  fill(0, 0, 1, 1, [30, 130, 60, 255]);
  if (gauge) {
    fill(.29, .818, .74, .827, [210, 220, 221, 255]);
    fill(.29, .831, .74, .843, gauge === 'red' ? [157, 64, 57, 255] : [36, 100, 130, 255]);
  }
  if (active) {
    fill(.188, .776, .247, .797, [147, 62, 43, 255]);
    fill(.249, .776, .309, .797, [179, 189, 66, 255]);
    fill(.311, .776, .372, .797, [48, 111, 173, 255]);
  }
  // PS icon can be visible in either mode, outside the active combo strip.
  fill(.66, .73, .69, .76, [155, 155, 155, 255]);
  return { width, height, data };
}

test('Normal is selected from a standard gauge, not mere presence of a PS icon', () => {
  assert.equal(detectShotMode(frame({ gauge: 'blue' })).mode, 'normal');
});

test('Power Shot requires the red gauge and active multicolor strip', () => {
  assert.equal(detectShotMode(frame({ gauge: 'red', active: true })).mode, 'power');
  for (const sample of [{ gauge: 'red' }, { gauge: 'blue', active: true }, { active: true }, {}]) {
    assert.equal(detectShotMode(frame(sample)).mode, null, JSON.stringify(sample));
  }
  assert.equal(detectShotMode(frame({ width: 600, height: 1000 })).mode, null);
});

test('pin label crops follow a shifted red text line and reject large control graphics', () => {
  const image = frame({width:1280,height:590});
  const layout = resolveHudLayout(image);
  const fill = (left, top, right, bottom) => {
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
      image.data.set([226,28,35,255],(y * image.width + x) * 4);
    }
  };
  fill(545,98,694,140);
  assert.equal(pinLabelRegions(image,layout),null);
  for (let column = 0; column < 6; column++) fill(613+column*14,77,620+column*14,94);
  const pin = pinLabelRegions(image,layout);
  assert.ok(pin.distance[2] > layout.distance[2]);
  assert.ok(pin.distance[3] <= layout.distance[3]);
  assert.ok(pin.elevation[0] > layout.elevation[0]);
  assert.ok(pin.elevation[2] > layout.elevation[2]);
});

test('club range OCR is independent of mode and refuses ambiguous text', () => {
  for (const value of [245, 267, 285, 303, 319]) assert.equal(parseClubDistance(value + 'y', 90), value);
  for (const text of ['285 303', '1 PS', '', '285y 1']) assert.equal(parseClubDistance(text, 90), null);
  assert.equal(parseClubDistance('285y', 71), null);
});

test('calculator modes preserve distinct shot selections and unsupported combinations', () => {
  const base = { club: '1W', distance: 227.73, elevation: -3.65, wind: 5, normal: 285, powerBonus: 10, card: 8 };
  assert.equal(sharedShot({ ...base, mode: 'normal', shot: 'dunk' }).mode, 'normal');
  assert.equal(sharedShot({ ...base, mode: 'power', shot: 'toma' }).power, 303);
  for (const shot of ['dunk', 'cobra', 'spike', '']) assert.ok(sharedShot({ ...base, mode: 'power', shot }).error);
  assert.match(sharedShot({ ...base, mode: '', shot: 'dunk' }).error, /Unverified/);
});


test('autofill OCR preserves the sign and refuses incomplete or suspicious fields', () => {
  assert.equal(parseHudOcr('distance', '227.73y', 90).value, 227.73);
  assert.equal(parseHudOcr('elevation', '−3.65m', 90).value, -3.65);
  assert.equal(parseHudOcr('club', '1w', 90).value, '1W');
  assert.equal(parseHudOcr('wind', '5m', 90).value, 5);
  for (const [field, raw] of [['distance', '22773'], ['elevation', '365'], ['wind', '15m'], ['club', '1WW']]) {
    assert.equal(parseHudOcr(field, raw, 90).reason, 'OCR_INVALID_FORMAT');
  }
  assert.equal(parseHudOcr('elevation', '-3.65m', 40).reason, 'OCR_LOW_CONFIDENCE');
  assert.equal(parseHudOcr('distance', '', 0).reason, 'OCR_EMPTY');
});

test('OCR club names accept a split label on one line without accepting stacked HUD text', () => {
  assert.equal(parseHudOcr('club', '1 W', 82).value, '1W');
  assert.equal(parseHudOcr('club', '2\tw', 70).value, '2W');
  assert.equal(parseHudOcr('club', '1 W', 69).value, null);
  assert.equal(parseHudOcr('club', '1\nW', 99).value, null);
});

test('ring-relative wind readings require a complete label, strength and matching evidence', () => {
  const reading = (text, confidence) => ({ text, confidence });
  assert.equal(resolveWindLabels('', [reading('6m', 72)]).reason, 'OCR_WIND_NO_CONSENSUS');
  assert.equal(resolveWindLabels('', [reading('6m', 72), reading('6 m', 76)]).value, 6);
  assert.equal(resolveWindLabels('', [reading('6m', 90)]).value, 6);
  assert.equal(resolveWindLabels('', [reading('6', 99), reading('Bonus Pang', 99)]).value, null);
  assert.equal(resolveWindLabels('', [reading('6m', 93), reading('7m', 72)]).reason, 'OCR_WIND_CONFLICT');
  assert.equal(resolveWindLabels('7m', [reading('6m', 93)]).reason, 'OCR_WIND_CONFLICT');
});

test('two high scores cannot override an 8 versus 3 conflict in the hole distance', () => {
  const first = { text: '231.83y', confidence: 87 };
  const second = { text: '281.83y', confidence: 92 };
  assert.deepEqual(validateCriticalPasses('distance', [first, second]),
    { value: null, raw: '281.83y', confidence: 92, reason: 'OCR_CRITICAL_CONFLICT' });
  assert.equal(validateCriticalPasses('distance', [second, { text: '', confidence: 0 }]).value, null);
  assert.equal(validateCriticalPasses('distance', [second, { text: '281.83', confidence: 83 }]).value, 281.83);
});

test('signed high-drop elevation is valid OCR but a sign conflict is withheld', () => {
  const read = text => ({text,confidence:87});
  const accepted = validateCriticalPasses('elevation',[read('−79.53 m'), read('-79.53')]);
  assert.equal(accepted.value,-79.53);
  assert.equal(validateCriticalPasses('elevation',[read('-79.53m'),read('79.53m')]).reason,'OCR_CRITICAL_CONFLICT');
  assert.equal(parseHudOcr('wind','7m',87).value,7);
  assert.equal(parseHudOcr('wind','17m',87).reason,'OCR_INVALID_FORMAT');
});

test('elevation with missing evidence is withheld and near-zero heights remain valid', () => {
  const read = (text, confidence = 92) => ({ text, confidence });
  assert.equal(validateCriticalPasses('elevation', [read('-3.65'), read('-3.65')]).reason, 'OCR_ELEVATION_UNCERTAIN');
  assert.equal(validateCriticalPasses('elevation', [read('-3.65m'), read('')]).value, null);
  assert.equal(validateCriticalPasses('elevation', [read('0.00m'), read('0.00')]).value, 0);
});

test('the landscape aspect gap needs positive gauge evidence and rejects empty or portrait frames', () => {
  const gap = frame({ gauge: 'blue', width: 980, height: 500 });
  assert.equal(detectShotMode(gap).mode, null);
  const layout = resolveHudLayout(gap);
  assert.equal(layout.name, 'desktop');
  assert.equal(detectShotMode(gap, layout).mode, 'normal');
  assert.equal(resolveHudLayout(frame({ width: 980, height: 500 })), null);
  assert.equal(resolveHudLayout(frame({ gauge: 'blue', width: 500, height: 980 })), null);
});

test('competing range values are withheld and gauge-only recovery requires a second full label', () => {
  const parse = text => parseHudOcr('range', text, 90);
  assert.equal(resolveClubRange(parse('291y'), parse('291y')).consensus, true);
  assert.equal(resolveClubRange(parse('291y'), parse('289y')).reason, 'OCR_RANGE_CONFLICT');
  assert.equal(resolveClubRange(parse(''), parse('291y'), parse('291')).value, null);
  assert.equal(resolveClubRange(parse(''), parse('291y'), parse('291y')).value, 291);
});

test('original-color range recovers a missing binary result only with corroborating evidence', () => {
  const parse = text => parseHudOcr('range', text, 90);
  assert.equal(resolveRangeEvidence(parse(''), parse('291y'), parse('291')).value, 291);
  assert.equal(resolveRangeEvidence(parse(''), parse('291y'), parse('')).value, null);
  assert.equal(resolveRangeEvidence(parse(''), parse('291y'), parse('289y')).reason, 'OCR_RANGE_CONFLICT');
  assert.equal(resolveRangeEvidence(parse(''), parse('291'), parse('291')).value, null);
  assert.equal(resolveRangeEvidence(parse(''), parse('291y'), parse(''), parse('291')).consensus, true);
});

test('an isolated wind digit corroborates a full label with the unit and cannot overrule disagreement', () => {
  const read = (text, confidence = 96) => ({ text, confidence });
  assert.equal(corroborateWindDigit([read('4m', 74)], read('4')).evidence, 'wind-label-and-digit');
  assert.equal(corroborateWindDigit([read('4', 96)], read('4')), undefined);
  assert.equal(corroborateWindDigit([read('4m', 74)], read('4', 89)), null);
  assert.equal(corroborateWindDigit([read('4m', 74), read('5m', 80)], read('4')).reason, 'OCR_WIND_CONFLICT');
});

test('all HUD wind digits can be corroborated without accepting a mismatched digit', () => {
  for (let digit = 0; digit <= 9; digit++) {
    const label = { text: digit + ' m', confidence: 74 };
    const isolated = { text: String(digit), confidence: 96 };
    assert.equal(corroborateWindDigit([label], isolated).value, digit);
    assert.equal(corroborateWindDigit([label], { ...isolated, text: String((digit + 1) % 10) }).reason, 'OCR_WIND_CONFLICT');
  }
});

test('wind status uses the later nonempty read instead of inheriting OCR_EMPTY', () => {
  const pass = (text, score) => ({ parsed: parseHudOcr('wind', text, score) });
  const empty = pass('', 0);
  const outcome = summarizeWindFailure(empty.parsed, [empty, pass('m', 66)]);
  assert.deepEqual([outcome.reason, outcome.raw, outcome.confidence, outcome.candidate],
    ['OCR_LOW_CONFIDENCE', 'm', 66, null]);
  assert.equal(summarizeWindFailure(empty.parsed, [empty]).reason, 'OCR_EMPTY');
});

test('uncertain wind candidates are review-only and are withheld on disagreement', () => {
  const pass = (text, score, leadingDigit) => ({ parsed: parseHudOcr('wind', text, score), options: { leadingDigit } });
  const empty = pass('', 0).parsed;
  for (const attempts of [[pass('6m', 66)], [pass('6', 96, true)], [pass('6m', 66), pass('6', 96, true)]]) {
    const result = summarizeWindFailure(empty, attempts);
    assert.equal(result.value, null);
    assert.equal(result.candidate.value, 6);
  }
  assert.equal(summarizeWindFailure(empty, [pass('7m', 66), pass('6', 96, true)]).reason, 'OCR_WIND_CONFLICT');
  assert.equal(summarizeWindFailure(empty, [pass('6', 96)]).candidate, null);
  assert.equal(summarizeWindFailure(empty, [pass('6m', 59)]).candidate, null);
});

test('the gauge digit crop must agree with a complete club HUD label', () => {
  const parse = (text, confidence = 96) => parseHudOcr('range', text, confidence);
  assert.equal(corroborateRangeDigits(parse('284y', 83), parse('284')).evidence, 'range-badge-and-gauge');
  assert.equal(corroborateRangeDigits(parse('284', 83), parse('284')), null);
  assert.equal(corroborateRangeDigits(parse('284y', 83), parse('284', 89)), null);
  assert.equal(corroborateRangeDigits(parse('284y', 83), parse('283')).reason, 'OCR_RANGE_CONFLICT');
});

test('distance auto-fill requires three agreeing readings and never discards conflicting digits', () => {
  const read = (text, confidence = 94) => ({ text, confidence });
  assert.equal(validateCriticalPasses('distance', [read('212.46y'), read('212.46'), read('212.46y')]).auto, true);
  assert.equal(validateCriticalPasses('distance', [read('212.46y'), read('212.46'), read('212.46y', 89)]).auto, false);
  assert.equal(validateCriticalPasses('distance', [read(''), read('212.46y'), read('212.46y')]).value, 212.46);
  assert.equal(validateCriticalPasses('distance', [read('212.46y'), read('213.46y'), read('212.46y')]).reason, 'OCR_CRITICAL_CONFLICT');
  assert.equal(validateCriticalPasses('distance', [read(''), read('')]).reason, 'OCR_EMPTY');
});

test('a review suggestion requires a valid strong value, known units and no conflicting candidates', () => {
  const attempts = (field, ...texts) => texts.map(text => ({ parsed: parseHudOcr(field, text, 90) }));
  const result = { value: null, reason: 'OCR_ELEVATION_UNCERTAIN' };
  assert.equal(reviewCandidate('elevation', result, attempts('elevation', '-1.23m', '')).value, -1.23);
  assert.equal(reviewCandidate('elevation', result, attempts('elevation', '-1.23', '')), null);
  assert.equal(reviewCandidate('elevation', result, attempts('elevation', '-1.23m', '1.23m')), null);
  assert.equal(reviewCandidate('elevation', { ...result, reason: 'OCR_CRITICAL_CONFLICT' }, attempts('elevation', '-1.23m')), null);
});

test('verified compass anchor can locate text ROIs without a readable gauge in the aspect gap', () => {
  const image = frame({ width: 980, height: 500 });
  const layout = resolveHudLayout(image, { x: .88, y: .8 });
  assert.equal(layout.name, 'phone-landscape-compass');
  assert.equal(detectShotMode(image, layout).mode, null);
  assert.equal(resolveHudLayout(image, { x: .25, y: .8 }), null);
});
