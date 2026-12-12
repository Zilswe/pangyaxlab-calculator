export function cropBounds(width, height, centerX, centerY, radiusPercent) {
  const size = Math.min(width, height, Math.max(1, Math.round(width * radiusPercent / 50)));
  const origin = (extent, percent) => Math.max(0, Math.min(extent - size, Math.round(extent * percent / 100 - size / 2)));
  return { x: origin(width, centerX), y: origin(height, centerY), size };
}

export function imageDegrees(x, y) {
  const degrees = ((Math.atan2(x, -y) * 180 / Math.PI) + 360) % 360;
  return Math.round(degrees * 10) % 3600 / 10;
}

function largestComponent({ data, width, height }) {
  const mask = new Uint8Array(width * height);
  const radius = Math.min(width, height) * 0.38;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((x - width / 2) ** 2 + (y - height / 2) ** 2 > radius ** 2) continue;
      const index = y * width + x;
      const [red, green, blue, alpha] = data.subarray(index * 4, index * 4 + 4);
      if (alpha > 128 && blue > 70 && blue > green * 1.12 && blue > red * 1.35 && blue - red > 25) {
        mask[index] = 1;
      }
    }
  }

  let best = [];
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
    if (component.length > best.length) best = component;
  }
  return best.map(index => [index % width, Math.floor(index / width)]);
}

export function detectWindArrow(image) {
  const points = largestComponent(image);
  const pixels = points.length;
  const size = Math.min(image.width, image.height);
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
  if (aspect < 1.35 || span < size * 0.2) return { reason: 'ARROW_AXIS', pixels, aspect };

  // Compare the area at the two axial ends. The pointed end tapers to a tip while the tail is cut flat.
  const end = span * 0.20;
  const lowEnd = projections.filter(t => t < low + end).length;
  const highEnd = projections.filter(t => t > high - end).length;
  const contrast = Math.abs(lowEnd - highEnd) / Math.max(lowEnd, highEnd);
  if (contrast < 0.20) return { reason: 'ARROW_TIP', pixels, aspect, contrast };

  const tip = lowEnd < highEnd ? low : high;
  const tail = lowEnd < highEnd ? high : low;
  return { degrees: imageDegrees((tip - tail) * ux, (tip - tail) * uy), pixels, aspect, contrast,
    head: { x: x + tip * ux, y: y + tip * uy }, tail: { x: x + tail * ux, y: y + tail * uy } };
}
