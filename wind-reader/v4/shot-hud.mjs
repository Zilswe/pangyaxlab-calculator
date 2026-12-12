// Fractional ROIs for the two known landscape HUD arrangements. Do not infer a
// mode on unsupported layouts. Phone geometry remains provisional until tested with originals.
const layouts = [
  { name: 'desktop', min: 1.68, max: 1.89, gauge: [.29, .831, .74, .843],
    rim: [.29, .818, .74, .827], strip: [.188, .776, .373, .797], range: [.008, .711, .051, .750] },
  { name: 'phone-landscape', min: 2.03, max: 2.32, gauge: [.30, .807, .71, .822],
    rim: [.30, .791, .71, .800], strip: [.215, .754, .397, .779], range: [.070, .674, .114, .712] },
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

export function detectShotMode(image) {
  const layout = hudLayout(image.width, image.height);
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
