// Experimental image-space arrow detection, not a calibrated Pangya wind angle.
export function detectArrow(image) {
  const { data, width, height } = image;
  const points = [];
  const stride = Math.max(1, Math.ceil(Math.max(width, height) / 300));
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const index = (y * width + x) * 4;
      const red = data[index], green = data[index + 1], blue = data[index + 2];
      if (data[index + 3] > 128 && blue > 65 && blue > green * 1.12 && blue > red * 1.35) points.push([x, y]);
    }
  }
  if (points.length < 30 || points.length > (width / stride) * (height / stride) * 0.4) return null;
  const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of points) {
    xx += (x - cx) ** 2;
    yy += (y - cy) ** 2;
    xy += (x - cx) * (y - cy);
  }
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  let ux = Math.cos(angle), uy = Math.sin(angle);
  const projection = points.map(([x, y]) => (x - cx) * ux + (y - cy) * uy);
  let low = Infinity, high = -Infinity;
  for (const value of projection) { low = Math.min(low, value); high = Math.max(high, value); }
  const span = high - low;
  if (span < Math.min(width, height) * 0.15) return null;
  const endWidth = span * 0.18;
  const lowCount = projection.filter(p => p < low + endWidth).length;
  const highCount = projection.filter(p => p > high - endWidth).length;
  // A pointed end has fewer colored pixels than a flat tail end.
  const contrast = Math.abs(lowCount - highCount) / Math.max(lowCount, highCount);
  if (contrast < 0.2) return null;
  if (lowCount < highCount) { ux = -ux; uy = -uy; }
  return { imageDegrees: (Math.atan2(ux, -uy) * 180 / Math.PI + 360) % 360, contrast };
}


// Image degrees increase clockwise from screen-up. The engine's positive angle
// rotates toward negative X, so the two coordinate systems have opposite signs.
// This conversion assumes screen-up aligns with +Z and screen-right with +X.
export function imageToEngineAngle(imageDegrees, arrowMeaning) {
  if (!Number.isFinite(imageDegrees) || !['toward', 'from'].includes(arrowMeaning)) return null;
  const reversed = arrowMeaning === 'from' ? 180 : 0;
  return ((reversed - imageDegrees) % 360 + 360) % 360;
}
