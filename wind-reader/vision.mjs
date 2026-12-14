import { angularError } from './calibration.mjs';

export function cropBounds(width, height, centerX, centerY, radiusPercent) {
  const size = Math.min(width, height, Math.max(1, Math.round(width * radiusPercent / 50)));
  const origin = (extent, percent) => Math.max(0, Math.min(extent - size, Math.round(extent * percent / 100 - size / 2)));
  return { x: origin(width, centerX), y: origin(height, centerY), size };
}

export function imageDegrees(x, y) {
  const degrees = ((Math.atan2(x, -y) * 180 / Math.PI) + 360) % 360;
  return Math.round(degrees * 10) % 3600 / 10;
}

function largestComponent({ data, width, height }, adaptive = false) {
  const mask = new Uint8Array(width * height);
  const radius = Math.min(width, height) * 0.38;
  const background = [];
  if (adaptive) {
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12;
      const x = Math.round(width / 2 + .87 * radius * Math.cos(angle));
      const y = Math.round(height / 2 + .87 * radius * Math.sin(angle));
      const at = (y * width + x) * 4;
      background.push(data[at + 2] - Math.max(data[at], data[at + 1]));
    }
    background.sort((a, b) => a - b);
  }
  const minExcess = adaptive ? Math.max(8, background[18] + 10) : 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((x - width / 2) ** 2 + (y - height / 2) ** 2 > radius ** 2) continue;
      const index = y * width + x;
      const [red, green, blue, alpha] = data.subarray(index * 4, index * 4 + 4);
      const blueInk = adaptive ? blue >= 38 && blue - Math.max(red, green) >= minExcess
        : blue > 70 && blue > green * 1.12 && blue > red * 1.35 && blue - red > 25;
      if (alpha > 128 && blueInk) {
        mask[index] = 1;
      }
    }
  }

  let best = [];
  let runnerUp = 0;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue;
    const component = [start];
    mask[start] = 0;
    for (let i = 0; i < component.length; i++) {
      const at = component[i];
      const x = at % width;
      for (const next of [at - width, at + width, x ? at - 1 : -1, x + 1 < width ? at + 1 : -1]) {
        if (!mask[next]) continue;
        mask[next] = 0;
        component.push(next);
      }
    }
    if (component.length > best.length) {
      runnerUp = best.length;
      best = component;
    } else {
      runnerUp = Math.max(runnerUp, component.length);
    }
  }
  return { points: best.map(index => [index % width, Math.floor(index / width)]), runnerUp };
}

function inspectSupport(image, points, runnerUp, arrow, coarseDegrees) {
  const { head, tail } = arrow;
  const size = Math.min(image.width, image.height);
  const dx = head.x - tail.x, dy = head.y - tail.y;
  const length = Math.hypot(dx, dy);
  const ux = dx / length, uy = dy / length;
  const cx = image.width / 2, cy = image.height / 2;
  const centerAlong = ((cx - tail.x) * ux + (cy - tail.y) * uy) / length;
  let centerGap = Infinity;
  const endPoints = [{ x: 0, y: 0, count: 0 }, { x: 0, y: 0, count: 0 }];
  const sections = new Uint16Array(9);
  for (const [x, y] of points) {
    centerGap = Math.min(centerGap, (x - cx) ** 2 + (y - cy) ** 2);
    const fraction = ((x - tail.x) * ux + (y - tail.y) * uy) / length;
    const section = Math.min(8, Math.max(0, Math.floor(fraction * 9)));
    sections[section]++;
    if (section <= 1 || section >= 7) {
      const end = endPoints[section <= 1 ? 0 : 1];
      end.x += x;
      end.y += y;
      end.count++;
    }
  }
  const [back, front] = endPoints;
  const tipBearing = imageDegrees(front.x / front.count - back.x / back.count,
    front.y / front.count - back.y / back.count);
  const support = {
    centerAlong, centerGap: Math.sqrt(centerGap) / size,
    fragmentRatio: runnerUp / points.length,
    tipDifference: angularError(tipBearing, arrow.degrees),
    resampleDifference: angularError(coarseDegrees, arrow.degrees),
  };
  // The principal axis of the largest visible fragment can still be oriented incorrectly.
  // A readable arrow must cover the centre of the dial, extend to both sides and survive resampling.
  if (support.centerGap > .075 || centerAlong < .19 || centerAlong > .82) {
    return { ...arrow, reason: 'ARROW_CENTER', support };
  }
  if (support.fragmentRatio >= .20 || sections.slice(2, 7).some(count => count < points.length * .025)) {
    return { ...arrow, reason: 'ARROW_FRAGMENT', support };
  }
  if (!Number.isFinite(tipBearing) || support.tipDifference > 8 || support.resampleDifference > 8) {
    return { ...arrow, reason: 'ARROW_DISAGREEMENT', support };
  }
  return { ...arrow, support };
}

export function detectWindArrow(image, verification) {
  const size = Math.min(image.width, image.height);
  let mask = largestComponent(image, verification?.relativeInk);
  // An empty mask misses dark ink. An overfilled mask can include a cool
  // compass backing. In either case compare blue excess against the backing.
  if (verification?.adaptive && (mask.points.length < size ** 2 * .003 ||
      mask.points.length > size ** 2 * .25)) mask = largestComponent(image, true);
  const { points, runnerUp } = mask;
  const pixels = points.length;
  if (pixels < size ** 2 * 0.003 || pixels > size ** 2 * 0.25) return { reason: 'ARROW_MASK', pixels };
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const x = mean(points.map(p => p[0]));
  const y = mean(points.map(p => p[1]));
  let xx = 0, xy = 0, yy = 0;
  for (const [px, py] of points) {
    xx += (px - x) ** 2;
    yy += (py - y) ** 2;
    xy += (px - x) * (py - y);
  }
  const dominant = Math.hypot(xx - yy, 2 * xy);
  const aspect = Math.sqrt((xx + yy + dominant) / Math.max(1, xx + yy - dominant));
  const axis = Math.atan2(2 * xy, xx - yy) / 2;
  const ux = Math.cos(axis), uy = Math.sin(axis);
  const projections = points.map(([px, py]) => (px - x) * ux + (py - y) * uy);
  let low = Infinity, high = -Infinity;
  for (const value of projections) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  const span = high - low;
  // Blue-tinted compass scenery can join the shaft without filling 25% of the crop.
  // Retry an invalid axis against the local backing, keeping all geometry checks.
  if (aspect < 1.35 && verification?.adaptive && !verification.relativeInk && pixels > size ** 2 * .10) {
    return detectWindArrow(image, { ...verification, relativeInk: true });
  }
  if (aspect < 1.35 || span < size * 0.2) return { reason: 'ARROW_AXIS', pixels, aspect };

  // Compare the area at the two axial ends. The pointed end tapers to a tip while the tail is cut flat.
  const end = span * 0.20;
  const lowEnd = projections.filter(t => t < low + end).length;
  const highEnd = projections.filter(t => t > high - end).length;
  const contrast = Math.abs(lowEnd - highEnd) / Math.max(lowEnd, highEnd);
  if (contrast < 0.20 && !verification?.reviewAxis) return { reason: 'ARROW_TIP', pixels, aspect, contrast };

  const tip = lowEnd < highEnd ? low : high;
  const tail = lowEnd < highEnd ? high : low;
  const arrow = { degrees: imageDegrees((tip - tail) * ux, (tip - tail) * uy), pixels, aspect, contrast,
    head: { x: x + tip * ux, y: y + tip * uy }, tail: { x: x + tail * ux, y: y + tail * uy } };
  const checked = verification ? inspectSupport(image, points, runnerUp, arrow, verification.coarseDegrees) : arrow;
  // An undirected axis is review evidence only. Never expose it as an accepted bearing.
  if (contrast < 0.20) return { reason: checked.reason ?? 'ARROW_TIP', pixels, aspect, contrast,
    axis: checked.reason ? null : arrow.degrees % 180 };
  return checked;
}
