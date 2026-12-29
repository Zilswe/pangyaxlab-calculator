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

export function resolveHudLayout(image, compass, mainPowerBar = false) {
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
    const result = (mainPowerBar ? detectMainPowerBar : detectShotMode)(image, candidate);
    return result.mode && result.evidence.frame >= .55 && Math.max(result.evidence.red, result.evidence.blue) >= .55;
  });
  if (supported.length === 1) return supported[0];
  // An independently located compass can identify text ROIs even if the shot
  // gauge is not readable. It cannot establish Normal or Power Shot.
  if (compass && Math.abs(compass.y - .83) <= .065) {
    const anchored = layouts.filter(layout => {
      const x = layout.name === 'desktop' ? .956 : .876;
      return Math.abs(compass.x - x) <= .032;
    });
    if (anchored.length === 1) return { ...anchored[0], name: anchored[0].name + '-compass' };
  }
  return null;
}

// Find the red distance line in the upper HUD, above the shot controls.
export function pinLabelRegions(image, layout, frame = image) {
  const {data,width:stride}=image;
  const {width,height,x:offsetX=0,y:offsetY=0}=frame;
  const [, top, , bottom] = layout.distance;
  const search = pixelBounds([.423, top - .008, .590, bottom], width, height);
  let left = width, right = 0, first = height, last = 0;
  for (let y = search.y; y < search.y + search.height; y++) {
    let count = 0, rowLeft = width, rowRight = 0;
    for (let x = search.x; x < search.x + search.width; x++) {
      const i = ((y-offsetY)*stride+x-offsetX)*4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r < 150 || r - g < 70 || r - b < 65) continue;
      count++;
      rowLeft = Math.min(rowLeft, x);
      rowRight = Math.max(rowRight, x);
    }
    if (count < width * .012) continue;
    left = Math.min(left, rowLeft);
    right = Math.max(right, rowRight);
    first = Math.min(first, y);
    last = y;
  }
  const center = (left + right) / (2 * width);
  const span = (right - left) / width;
  if (center < .466 || center > .55 || span < .042 || span > .115 ||
      (last - first) / height < .013 || last >= search.y + search.height - 1) return null;

  return {
    distance: [left / width - .009, Math.min(top, (first - 2) / height),
      right / width + .017, Math.min(bottom, (last + 5) / height)],
    elevation: [center + .007, layout.elevation[1] - .004,
      center + .096, layout.elevation[3] + .004],
  };
}

function mainGaugeEvidence(image, layout) {
  const [left, top, right, bottom] = layout.gauge;
  const middle = (left + right) / 2;
  const lanes = [[left, top, middle, bottom], [middle, top, right, bottom]];
  return {
    layout:layout.name,
    red:Math.min(...lanes.map(region=>coverage(image,region,'red'))),
    blue:Math.min(...lanes.map(region=>coverage(image,region,'blue'))),
    frame:coverage(image,layout.rim,'silver'),
  };
}

export function detectMainPowerBar(image, layout = hudLayout(image.width,image.height)) {
  if (!layout) return {mode:null,reason:'Unsupported HUD layout'};
  const evidence = mainGaugeEvidence(image,layout);
  const {red,blue,frame} = evidence;
  if (frame>=.4 && red>=.50 && blue<.22) return {mode:'power',evidence};
  if (frame>=.4 && blue>=.40 && red<.15) return {mode:'normal',evidence};
  return {mode:null,reason:'Main gauge colour unconfirmed',evidence};
}

export function detectShotMode(image, layout = hudLayout(image.width, image.height)) {
  if (!layout) return { mode: null, reason: 'Unsupported HUD layout' };
  const gauge = mainGaugeEvidence(image,layout);
  const {red,blue,frame} = gauge;
  const strip = stripScores(image, layout.strip);
  const activeStrip = strip.every(value => value >= .38);
  const partialStrip = strip.filter(value => value >= .38).length >= 2;
  const evidence = {...gauge,strip};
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
  club: { whitelist: '123456789WwIiPpSs', ink: 'white' },
  wind: { whitelist: '0123456789mM', ink: 'white' },
  range: { whitelist: '0123456789yY', ink: 'white' },
};

export function clubLabel(text) {
  const label = text.trim().replace(/\s+/g, '').toUpperCase();
  return /^(?:[123]W|[1-9]I|PW|SW)$/.test(label) ? label : null;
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

export function corroborateWindDigit(labels, isolated) {
  const digit = parseHudOcr('wind', isolated.text, isolated.confidence);
  if (digit.value === null || !/^\d$/.test(digit.raw) || digit.confidence < 90) return null;
  const full = labels.map(({ text, confidence }) => parseHudOcr('wind', text, confidence))
    .filter(reading => reading.value !== null && /^\d\s*m$/i.test(reading.raw));
  if (full.some(reading => reading.value !== digit.value)) return { ...digit, value: null, reason: 'OCR_WIND_CONFLICT' };
  const label = full.sort((a, b) => b.confidence - a.confidence)[0];
  return label && { ...label, consensus: true, evidence: 'wind-label-and-digit' };
}

export function summarizeWindFailure(result, attempts) {
  if (result.value !== null) return result;
  const nonempty = attempts.map(attempt => attempt.parsed).filter(row => row.raw)
    .sort((a, b) => b.confidence - a.confidence);
  if (!nonempty.length) return { ...result, raw: '', reason: 'OCR_EMPTY', confidence: 0 };
  const strongest = nonempty[0];
  const full = attempts.map(attempt => attempt.parsed).filter(row => /^\d\s*m$/i.test(row.raw) && row.confidence >= 60);
  const digits = attempts.filter(attempt => attempt.options?.leadingDigit)
    .map(attempt => attempt.parsed).filter(row => /^\d$/.test(row.raw) && row.confidence >= 90);
  const evidence = [...full, ...digits].sort((a, b) => b.confidence - a.confidence);
  const conflict = result.reason === 'OCR_WIND_CONFLICT' ||
    new Set(evidence.map(row => Number.parseInt(row.raw, 10))).size > 1;
  const best = evidence[0] ?? strongest;
  return { ...result, raw: best.raw, confidence: best.confidence,
    reason: conflict ? 'OCR_WIND_CONFLICT' : evidence.length ? 'OCR_WIND_NO_CONSENSUS'
      : strongest.reason ?? 'OCR_WIND_NO_CONSENSUS',
    candidate: !conflict && evidence.length ? { ...best, value: Number.parseInt(best.raw, 10) } : null };
}

// A visible separator is required. Keep sign disagreements for consensus.
export function normalizeElevationOcr(text) {
  const value = (text ?? '').trim().replace(/[−–－]/g, '-').replace(/＋/g, '+');
  const label = /^([+-]?)\s*(\d{1,2})\s*[.,]\s*(\d{2})(\s*m)?$/i.exec(value);
  return label ? label[1]+label[2]+'.'+label[3]+(label[4] ?? '') : value;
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

// Confidence measures character recognition. Keep every credible reading
// in the cross-check so a retry cannot discard a disagreement.
export function validateCriticalPasses(field, passes) {
  const readings = passes.map(({ text, confidence }) => parseHudOcr(field, text, confidence));
  const usable = readings.filter(row => row.value !== null);
  const values = new Set(usable.map(row => row.value));
  const strongest = readings.reduce((best, row) =>
    row.raw && (!best.raw || row.confidence > best.confidence) ? row : best);
  if (values.size > 1) return { ...strongest, value: null, reason: 'OCR_CRITICAL_CONFLICT' };
  if (!readings.some(row => row.raw)) return strongest;
  if (usable.length < 2 || (field === 'elevation' && !usable.some(row => /m$/i.test(row.raw)))) {
    return { ...strongest, value: null, reason: field === 'elevation' ? 'OCR_ELEVATION_UNCERTAIN' : 'OCR_DISTANCE_UNCERTAIN' };
  }
  const confidence = Math.min(...usable.map(row => row.confidence));
  const auto = field === 'distance' && usable.length === 3 && confidence >= 90 &&
    usable.filter(row => /y$/i.test(row.raw)).length >= 2;
  return { ...usable[0], confidence, consensus: true, auto };
}

export function reviewCandidate(field, result, attempts) {
  if (result.value !== null || result.reason?.includes('CONFLICT')) return null;
  const valid = attempts.map(({ parsed }) => parsed).filter(row => row.value !== null);
  if (new Set(valid.map(row => row.value)).size !== 1) return null;
  const unit = { distance: /y$/i, elevation: /m$/i, wind: /m$/i, range: /y$/i };
  return valid.filter(row => row.confidence >= 85 && (!unit[field] || unit[field].test(row.raw)))
    .sort((a, b) => b.confidence - a.confidence)[0] ?? null;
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

export function resolveRangeEvidence(primary, original, gauge, badge, repeatGauge) {
  const usable = [primary, original, gauge, badge, repeatGauge].filter(row => row?.value != null);
  if (new Set(usable.map(row => row.value)).size > 1) {
    return { ...usable[0], value: null, reason: 'OCR_RANGE_CONFLICT' };
  }
  if (primary.value !== null) return resolveClubRange(primary, gauge, repeatGauge);
  if (original?.value != null && (gauge?.value === original.value || badge?.value === original.value) &&
      usable.some(row => /y$/i.test(row.raw))) {
    return { ...original, confidence: Math.min(...usable.map(row => row.confidence)), consensus: true };
  }
  return resolveClubRange(primary, gauge, repeatGauge);
}

export function corroborateRangeDigits(label, digits) {
  if (label.value === null || !/y$/i.test(label.raw) || digits.value === null ||
      !/^\d{2,3}$/.test(digits.raw) || digits.confidence < 90) return null;
  if (label.value !== digits.value) return { ...label, value: null, reason: 'OCR_RANGE_CONFLICT' };
  return { ...label, confidence: Math.min(label.confidence, digits.confidence),
    consensus: true, evidence: 'range-badge-and-gauge' };
}
