// Fractional ROIs for the two known landscape HUD arrangements. Do not infer a
// mode on unsupported layouts. Phone geometry remains provisional until tested with originals.
const layouts = [
  { name: 'desktop', min: 1.68, max: 1.89, gauge: [.29, .831, .74, .843],
    rim: [.29, .818, .74, .827], strip: [.188, .776, .373, .797], range: [.008, .711, .051, .750],
    distance: [.4665, .120, .534, .153], elevation: [.5055, .088, .559, .114],
    club: [.0111, .790, .0364, .820], wind: [.9668, .9113, .990, .9335],
    windDigit: [.9673, .912, .9736, .9344], rangeGauge: [.754, .836, .814, .875] },
  { name: 'phone-landscape', min: 2.03, max: 2.32, gauge: [.30, .807, .71, .822],
    rim: [.30, .791, .71, .800], strip: [.215, .754, .397, .779], range: [.070, .674, .114, .712],
    distance: [.455, .119, .543, .166], elevation: [.508, .080, .575, .116],
    club: [.073, .749, .100, .797], wind: [.889, .854, .924, .895], rangeGauge: [.720, .856, .770, .903] },
];

export function hudLayout(width, height) {
  const ratio = width / height;
  return layouts.find(layout => ratio >= layout.min && ratio <= layout.max) ?? null;
}

const hue = {
  red: (r, g, b) => r > 58 && r > 1.3 * g && r > 1.12 * b,
  blue: (r, g, b) => b > 52 && b > 1.3 * r && b > .87 * g,
  yellow: (r, g, b) => r > 70 && g > 70 && b < .76 * Math.min(r, g),
  silver: (r, g, b) => Math.min(r, g, b) > 130 && Math.max(r, g, b) - Math.min(r, g, b) < 50,
};

export function pixelBounds([left, top, right, bottom], width, height) {
  const x = Math.round(left * width);
  const y = Math.round(top * height);
  return { x, y, width: Math.max(1, Math.round(right * width) - x),
    height: Math.max(1, Math.round(bottom * height) - y) };
}

function coverage(image, region, color) {
  const { data, width, height } = image;
  const roi = pixelBounds(region, width, height);
  let count = 0, total = 0;
  for (let y = roi.y; y < roi.y + roi.height; y++) for (let x = roi.x; x < roi.x + roi.width; x++) {
    const i = (y * width + x) * 4;
    total++;
    if (data[i + 3] > 128 && hue[color](data[i], data[i + 1], data[i + 2])) count++;
  }
  return count / total;
}

function stripScores(image, [left, top, right, bottom]) {
  const slotWidth = (right - left) / 3;
  return ['red', 'yellow', 'blue'].map((color, index) => {
    const start = left + index * slotWidth;
    return coverage(image, [start, top, start + slotWidth * .92, bottom], color);
  });
}

export function resolveHudLayout(image) {
  const known = hudLayout(image.width, image.height);
  if (known) return known;
  const ratio = image.width / image.height;
  if (ratio < 1.50 || ratio > 2.60) return null;
  const [desktop, phone] = layouts;
  const blend = Math.max(0, Math.min(1, (ratio - 1.89) / (2.03 - 1.89)));
  const interpolated = { name: 'adaptive-landscape' };
  for (const key of ['gauge', 'rim', 'strip', 'range', 'distance', 'elevation', 'club', 'wind', 'rangeGauge']) {
    interpolated[key] = desktop[key].map((value, index) => value + blend * (phone[key][index] - value));
  }
  const candidates = blend === 0 || blend === 1 ? [interpolated] : [interpolated, desktop, phone];
  const supported = candidates.filter(candidate => {
    const result = detectShotMode(image, candidate);
    return result.mode && result.evidence.frame >= .55 && Math.max(result.evidence.red, result.evidence.blue) >= .55;
  });
  // Geometry must identify one layout. Never pick one based on plausible OCR text.
  return supported.length === 1 ? supported[0] : null;
}

export function detectShotMode(image, layout = hudLayout(image.width, image.height)) {
  if (!layout) return { mode: null, reason: 'Unsupported HUD layout' };
  const [left, top, right, bottom] = layout.gauge;
  const middle = (left + right) / 2;
  const lanes = [[left, top, middle, bottom], [middle, top, right, bottom]];
  const red = Math.min(...lanes.map(region => coverage(image, region, 'red')));
  const blue = Math.min(...lanes.map(region => coverage(image, region, 'blue')));
  const frame = coverage(image, layout.rim, 'silver');
  const strip = stripScores(image, layout.strip);
  const activeStrip = strip.every(value => value >= .38);
  const partialStrip = strip.filter(value => value >= .38).length >= 2;
  const evidence = { layout: layout.name, red, blue, frame, strip };
  if (frame >= .4 && red >= .50 && activeStrip) return { mode: 'power', evidence };
  if (frame >= .4 && blue >= .40 && red < .15 && !partialStrip) return { mode: 'normal', evidence };
  return { mode: null, reason: 'Gauge and active-control evidence is incomplete or conflicts', evidence };
}

export function parseClubDistance(text, confidence) {
  // Input is OCR of the distance ROI only. Reject multiple tokens or partial readings.
  const match = /^\s*(\d{2,3})\s*[yY]?\s*$/.exec(text ?? '');
  if (!match || !Number.isFinite(confidence) || confidence < 75 || Number(match[1]) < 10) return null;
  return Number(match[1]);
}


export const ocrFields = {
  distance: { whitelist: '0123456789.yY', ink: 'red' },
  elevation: { whitelist: '0123456789.-+mM', ink: 'white' },
  club: { whitelist: '123Ww', ink: 'white' },
  wind: { whitelist: '0123456789mM', ink: 'white' },
  range: { whitelist: '0123456789yY', ink: 'white' },
};

export function clubLabel(text) {
  const match = /^([123])[^\S\r\n]*w$/i.exec(text.trim());
  return match ? match[1] + 'W' : null;
}

export function resolveWindLabels(fixedText, readings) {
  const labels = readings.map(({ text, confidence }) => parseHudOcr('wind', text, confidence))
    .filter(label => label.value !== null && /^\d\s*m$/i.test(label.raw));
  const fixed = /^(\d)\s*m$/i.exec(fixedText.trim())?.[1];
  if (new Set(labels.map(label => label.value)).size > 1 ||
      (fixed && labels.some(label => label.value !== Number(fixed)))) {
    return { value: null, reason: 'OCR_WIND_CONFLICT' };
  }
  if (labels.length >= 2) {
    return { ...labels[0], confidence: Math.min(...labels.map(label => label.confidence)), consensus: true };
  }
  if (labels[0]?.confidence >= 90) return labels[0];
  return { value: null, reason: labels.length ? 'OCR_WIND_NO_CONSENSUS' : null };
}

export function parseHudOcr(field, text, confidence) {
  const raw = (text ?? '').trim().replace(/−/g, '-');
  if (!raw) return { value: null, reason: 'OCR_EMPTY', confidence, raw };
  if (!Number.isFinite(confidence) || confidence < (field === 'range' ? 75 : 70)) {
    return { value: null, reason: 'OCR_LOW_CONFIDENCE', confidence, raw };
  }
  let value = null;
  if (field === 'range') value = parseClubDistance(raw, confidence);
  if (field === 'club') value = clubLabel(raw);
  if (field === 'wind' && /^[0-9]\s*m?$/i.test(raw)) value = Number.parseInt(raw, 10);
  if (field === 'distance' && /^\d{1,3}\.\d{2}\s*y?$/i.test(raw)) value = Number.parseFloat(raw);
  if (field === 'elevation' && /^[+-]?\d{1,2}\.\d{2}\s*m?$/i.test(raw)) value = Number.parseFloat(raw);
  return { value, reason: value === null ? 'OCR_INVALID_FORMAT' : null, confidence, raw };
}

// Confidence measures character recognition. Two compatible reads are needed
// before presenting critical numbers, and height must include its unit.
export function compareCriticalOcr(field, first, second) {
  const readings = [first, second].map(row => parseHudOcr(field, row.text, row.confidence));
  const [a, b] = readings;
  const strongest = readings.reduce((best, row) =>
    (row.confidence ?? 0) > (best.confidence ?? 0) && row.raw ? row : best);
  if (a.value !== null && b.value !== null && a.value !== b.value) {
    return { ...strongest, value: null, reason: 'OCR_CRITICAL_CONFLICT' };
  }
  if (a.value === null || b.value === null ||
      (field === 'elevation' && !readings.some(row => /m$/i.test(row.raw)))) {
    return { ...strongest, value: null, reason: field === 'elevation'
      ? 'OCR_ELEVATION_UNCERTAIN' : 'OCR_DISTANCE_UNCERTAIN' };
  }
  return { ...a, confidence: Math.min(a.confidence, b.confidence), consensus: true };
}

export function resolveClubRange(primary, gauge, repeatGauge) {
  if (primary.value !== null && gauge.value !== null && primary.value !== gauge.value) {
    return { ...primary, value: null, reason: 'OCR_RANGE_CONFLICT' };
  }
  if (primary.value !== null) return gauge.value === primary.value
    ? { ...primary, confidence: Math.min(primary.confidence, gauge.confidence), consensus: true } : primary;
  if (gauge.value !== null && repeatGauge?.value === gauge.value &&
      /y$/i.test(gauge.raw) && /y$/i.test(repeatGauge.raw)) {
    return { ...gauge, confidence: Math.min(gauge.confidence, repeatGauge.confidence), consensus: true };
  }
  return primary;
}
