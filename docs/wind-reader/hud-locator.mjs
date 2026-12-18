import { cropBounds, detectWindArrow } from './vision.mjs';

const arc = Array.from({ length: 32 }, (_, i) => {
  const angle = i * Math.PI / 16;
  return [Math.cos(angle), Math.sin(angle)];
});

function ringPixels({ data, width, height }) {
  const light = new Uint8Array(width * height);
  const neutral = new Uint8Array(light.length);
  for (let i = 0; i < light.length; i++) {
    const j = 4 * i;
    if (data[j + 3] < 128) continue;
    const r = data[j], g = data[j + 1], b = data[j + 2];
    light[i] = (r + 2 * g + b) / 4;
    neutral[i] = Math.max(r, g, b) - Math.min(r, g, b) <= 42;
  }
  return { light, neutral, width, height };
}

function ringScore({ light, neutral, width, height }, x, y, radius, stride) {
  let rim = 0, contrast = 0;
  const quarters = [0, 0, 0, 0];
  for (let i = 0; i < arc.length; i += stride) {
    const [dx, dy] = arc[i];
    const sample = factor => {
      const px = Math.round(x + dx * radius * factor);
      const py = Math.round(y + dy * radius * factor);
      return px >= 0 && px < width && py >= 0 && py < height ? py * width + px : -1;
    };
    let peak = 0;
    for (const factor of [0.92, 1, 1.08]) {
      const pixel = sample(factor);
      if (neutral[pixel]) peak = Math.max(peak, light[pixel]);
    }
    const inside = light[sample(0.70)];
    if (peak >= 135 && peak - inside >= 28) {
      rim++;
      contrast += Math.min(1, (peak - inside) / 120);
      quarters[i >> 3]++;
    }
  }
  const count = arc.length / stride;
  // Every quadrant needs evidence, so straight lines and clipped rings cannot supply the entire rim.
  if (rim < count * 0.70 || Math.min(...quarters) < count / 8) return 0;
  return (rim * 0.8 + contrast * 0.2) / count;
}

function findRings(frame, lowerRight) {
  const { width, height } = frame;
  const candidates = [];
  const minSide = Math.min(width, height);
  for (let r = Math.max(9, minSide * 0.025); r <= minSide * 0.22; r *= 1.17) {
    const step = Math.max(2, Math.round(r * 0.2));
    const startX = lowerRight ? width * 0.48 : r * 0.85;
    const startY = lowerRight ? height * 0.42 : r * 0.85;
    for (let y = Math.round(startY); y <= height - r * 0.86; y += step) {
      for (let x = Math.round(startX); x <= width - r * 0.86; x += step) {
        const ring = ringScore(frame, x, y, r, 2);
        if (ring) candidates.push({ x, y, r, ring });
      }
    }
  }
  candidates.sort((a, b) => b.ring - a.ring);
  const selected = [];
  for (const point of candidates) {
    if (selected.some(other => Math.hypot(point.x - other.x, point.y - other.y) < Math.max(point.r, other.r) * 0.7)) continue;
    selected.push(point);
    if (selected.length === 16) break;
  }
  return selected.map(point => {
    let best = { ...point, ring: 0 };
    const step = Math.max(1, Math.round(point.r * 0.08));
    for (const dy of [-step, 0, step]) for (const dx of [-step, 0, step]) {
      for (const dr of [-step, 0, step]) {
        const x = point.x + dx, y = point.y + dy, r = point.r + dr;
        const ring = ringScore(frame, x, y, r, 1);
        if (ring > best.ring) best = { x, y, r, ring };
      }
    }
    return best;
  }).filter(point => point.ring);
}

function squarePixels(image, bounds, size = 144) {
  const data = new Uint8ClampedArray(size * size * 4);
  const scale = bounds.size / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const source = (bounds.y + Math.floor((y + 0.5) * scale)) * image.width +
      bounds.x + Math.floor((x + 0.5) * scale);
    const dest = (y * size + x) * 4;
    for (let channel = 0; channel < 4; channel++) data[dest + channel] = image.data[source * 4 + channel];
  }
  return { data, width: size, height: size };
}

export function arrowConfidence(arrow) {
  if (arrow.reason) return 0;
  return Math.min(1, arrow.contrast / 0.65) * 0.7 + Math.min(1, (arrow.aspect - 1) / 2) * 0.3;
}

function compassInterior(image, { x, y, r }) {
  // Sample away from the shaft and rim. A blue control button tends to fill
  // this area with blue, while a wind compass has a dark backing here.
  let backing = 0;
  for (const [dx, dy] of arc) {
    const px = Math.round(x + dx * r * .65);
    const py = Math.round(y + dy * r * .65);
    const i = (py * image.width + px) * 4;
    const [red, green, blue] = image.data.subarray(i, i + 3);
    const light = (red + 2 * green + blue) / 4;
    const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
    if (light < 140 && (blue - green <= 25 || (light < 100 && chroma <= 80))) backing++;
  }
  return backing / arc.length;
}

function locateGameCompass(image, frame, adaptive) {
  const diagnostics = [];
  const ranked = [];
  const eligibleRings = [];
  for (const point of findRings(frame, true)) {
    const x = point.x / frame.width;
    const y = point.y / frame.height;
    const backing = compassInterior(image, point);
    const diagnostic = { x, y, ring: point.ring, backing, score: null };
    diagnostics.push(diagnostic);
    if (x < .71 || y < .65) {
      diagnostic.reason = 'OUTSIDE_COMPASS_ZONE';
      continue;
    }
    if (backing < .50) {
      diagnostic.reason = 'COMPASS_BACKING';
      continue;
    }
    eligibleRings.push(point);
    const bounds = cropBounds(image.width, image.height, x * 100, y * 100, point.r / frame.width * 114);
    const arrow = detectWindArrow(squarePixels(image, bounds), { adaptive });
    if (arrow.reason) {
      diagnostic.reason = arrow.reason;
      continue;
    }
    const score = .58 * point.ring + .36 * arrowConfidence(arrow) + .06 * backing;
    diagnostic.score = score;
    diagnostic.reason = 'COMPASS_CANDIDATE';
    ranked.push({ ...point, bounds, arrow, score, diagnostic });
  }
  ranked.sort((a, b) => b.score - a.score);
  const [best, second] = ranked;
  if (best) {
    if (best.score < .68 || (second && best.score - second.score < .055)) {
      best.diagnostic.reason = 'HUD_AMBIGUOUS';
      return { reason: 'HUD_AMBIGUOUS', ranked, diagnostics };
    }
    best.diagnostic.reason = 'COMPASS_SELECTED';
    return { selected: best, ranked, diagnostics };
  }
  const [ring] = eligibleRings;
  const ringOnly = eligibleRings.length === 1 && ring.ring >= .91 ? ring : undefined;
  return { reason: eligibleRings.length ? 'HUD_ARROW' : 'HUD_RING', ranked, diagnostics, ringOnly };
}

export function locateWindHud(image, { adaptive = false, gameHud = false } = {}) {
  const frame = ringPixels(image);
  if (gameHud) return locateGameCompass(image, frame, adaptive);
  let sawRing = false;
  let ringOnly;
  for (const lowerRight of [true, false]) {
    const rings = findRings(frame, lowerRight);
    sawRing ||= rings.length > 0;
    if (adaptive && lowerRight) {
      const [first, second] = rings.filter(point => point.x > image.width * .68 && point.y > image.height * .58)
        .sort((a, b) => b.ring - a.ring);
      if (first?.ring >= .91 && (!second || first.ring - second.ring >= .09)) ringOnly = first;
    }
    const ranked = rings.flatMap(point => {
      const { x, y, r, ring } = point;
      const bounds = cropBounds(image.width, image.height, x / image.width * 100,
        y / image.height * 100, r / image.width * 114);
      const pixels = squarePixels(image, bounds);
      let arrow = detectWindArrow(pixels);
      if (adaptive && arrow.reason === 'ARROW_MASK') arrow = detectWindArrow(pixels, { adaptive: true });
      if (arrow.reason) return [];
      const prior = (x / image.width + y / image.height) / 2;
      const score = 0.58 * ring + 0.36 * arrowConfidence(arrow) + 0.06 * prior;
      return [{ ...point, bounds, arrow, score }];
    }).sort((a, b) => b.score - a.score);
    if (ranked.length) {
      const [best, next] = ranked;
      if (best.score < 0.68 || (next && best.score - next.score < 0.055)) {
        return { reason: 'HUD_AMBIGUOUS', ranked };
      }
      return { selected: best, ranked };
    }
  }
  return { reason: sawRing ? 'HUD_ARROW' : 'HUD_RING', ranked: [], ...(ringOnly ? { ringOnly } : {}) };
}
