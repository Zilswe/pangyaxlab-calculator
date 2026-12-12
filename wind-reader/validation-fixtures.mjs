import { loadScreenshot } from './image-loader.mjs';

export const realBaselines = [
  { id: 'Real-01', predicted: 108.7, quality: 82, wind: 7 },
  { id: 'Real-02', predicted: 187.2, quality: 98, wind: 2 },
  { id: 'Real-03', predicted: 335.4, quality: 78, wind: 7 },
  { id: 'Real-04', predicted: 93.8, quality: 83, wind: 5 },
];

const angles = [...Array.from({ length: 24 }, (_, i) => i * 15), 359, 1, 89, 91, 179, 181, 269, 271];
const sizes = [[1895, 1067], [2796, 1290]];
const variations = ['small', 'large', 'blur', 'jpeg', 'dim', 'bright', 'shifted', 'ui-border',
  'bonus', 'bonus-light', 'bonus-medium', 'bonus-heavy', 'wind-value', 'background', 'one-decoy'];
const controls = ['no-circle', 'ring-only', 'two-circles', 'covered'];

function spec(group, variation, angle, size, index) {
  const [width, height] = sizes[size];
  const x = variation === 'shifted' ? 0.70 : variation === 'ui-border' ? 0.84 : 0.925;
  const y = variation === 'shifted' ? 0.57 : variation === 'ui-border' ? 0.75 : 0.825;
  const radius = variation === 'small' ? 0.023 : variation === 'large' ? 0.057 : 0.04;
  const id = `${variation}-${width}-${angle}-${index}`;
  return { id, group, variation, angle, width, height, index,
    expected: group === 'control' ? null : { angle, x: width * x, y: height * y, radius: width * radius },
    shouldAbstain: group === 'control' || variation === 'bonus-heavy',
    hud: { x: width * x, y: height * y, radius: width * radius } };
}

export function validationCases() {
  return [
    ...sizes.flatMap((_, size) => angles.map((angle, index) => spec('normal', 'standard', angle, size, index))),
    ...variations.flatMap(variation => [1, 45, 89, 135, 181, 225, 269, 315]
      .map((angle, index) => spec('adverse', variation, angle, index % 2, index))),
    ...controls.flatMap(variation => [0, 91, 181, 271]
      .map((angle, index) => spec('control', variation, angle, index % 2, index))),
  ];
}

function polygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function drawHud(ctx, { x, y, radius }, angle, options) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  if (options.ring !== false) {
    const rim = ctx.createLinearGradient(0, -1, 0, 1);
    rim.addColorStop(0, '#f9fafb');
    rim.addColorStop(1, '#bbc1c5');
    ctx.fillStyle = '#343539';
    ctx.beginPath(); ctx.arc(0, 0, 1.03, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rim;
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#153d27';
    ctx.beginPath(); ctx.arc(0, 0, 0.80, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#636770';
    for (const [dx, dy] of [[0, .92], [0, -.92], [.92, 0], [-.92, 0]]) {
      ctx.beginPath(); ctx.arc(dx, dy, .033, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (options.arrow) {
    ctx.save();
    // Shape is authored pointing right along +X. Canvas positive rotation is clockwise.
    ctx.rotate((angle - 90) * Math.PI / 180);
    const scale = options.arrowScale ?? 1;
    ctx.scale(scale, scale);
    const blue = ctx.createLinearGradient(-.65, 0, .67, 0);
    blue.addColorStop(0, '#103d82');
    blue.addColorStop(1, '#178edc');
    ctx.fillStyle = blue;
    const classic = [[-.62, -.17], [-.05, -.17], [-.05, -.34], [.70, 0], [-.05, .34], [-.05, .17], [-.62, .17]];
    const wedge = [[-.65, -.26], [.66, 0], [-.65, .26]];
    polygon(ctx, options.classic ? classic : wedge);
    ctx.restore();
  }
  ctx.restore();
}

const makeCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });

export function drawFixture(canvas, fixture) {
  const { width, height, hud, variation, angle, index } = fixture;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const field = ctx.createLinearGradient(0, 0, width, height);
  field.addColorStop(0, variation === 'background' ? '#544633' : '#157198');
  field.addColorStop(.65, variation === 'background' ? '#945245' : '#12765f');
  field.addColorStop(1, variation === 'background' ? '#d3b07e' : '#155735');
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, width, height);
  // Repeatable broad highlights give the locator boundaries outside the HUD to reject.
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 2 ? '#f4eea82b' : '#083a2e25';
    ctx.fillRect((i * 173) % width, (i * 131) % height, width / 7, height / 19);
  }
  drawHud(ctx, hud, angle, {
    arrow: variation !== 'ring-only' && variation !== 'covered',
    ring: variation !== 'no-circle', classic: index % 2 === 0,
    arrowScale: variation === 'small' ? .76 : variation === 'large' ? 1.1 : 1,
  });
  if (variation === 'one-decoy' || variation === 'two-circles') {
    drawHud(ctx, { ...hud, x: hud.x - hud.radius * 3.5, y: hud.y - hud.radius * .55 }, angle + 90,
      { arrow: variation === 'two-circles', classic: index % 2 === 0 });
  }
  ctx.textBaseline = 'middle';
  if (variation === 'bonus-light') {
    // The banner clips the outer wing, while most of the shaft and both ends remain.
    ctx.save();
    ctx.translate(hud.x, hud.y);
    ctx.rotate((angle - 90) * Math.PI / 180);
    const h = hud.radius * .19;
    const y = hud.radius * .28;
    ctx.fillStyle = '#151522e8';
    ctx.fillRect(-hud.radius * .37, y, hud.radius * .60, h);
    ctx.font = `bold ${Math.round(h * .64)}px sans-serif`;
    ctx.fillStyle = '#ffd65a';
    ctx.fillText('BONUS', -hud.radius * .33, y + h / 2);
    ctx.restore();
  }
  if (['bonus', 'bonus-medium', 'bonus-heavy', 'covered'].includes(variation)) {
    const relativeHeight = { 'bonus-medium': .20, 'bonus-heavy': .69, covered: .75 };
    const h = hud.radius * (relativeHeight[variation] ?? (index % 2 ? .34 : .48));
    ctx.fillStyle = '#151522e8';
    ctx.fillRect(hud.x - hud.radius * .75, hud.y - h / 2, hud.radius * 1.5, h);
    ctx.font = `bold ${Math.round(h * .64)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd65a';
    ctx.fillText('BONUS', hud.x, hud.y + 1);
  }
  if (variation === 'wind-value') {
    ctx.font = `bold ${Math.round(hud.radius * .44)}px sans-serif`;
    ctx.lineWidth = hud.radius * .05;
    ctx.strokeStyle = '#202b39';
    ctx.fillStyle = '#a7d7fa';
    ctx.strokeText('7m', hud.x + hud.radius * .44, hud.y + hud.radius * .70);
    ctx.fillText('7m', hud.x + hud.radius * .44, hud.y + hud.radius * .70);
  }
  if (variation === 'ui-border') {
    ctx.fillStyle = '#191926';
    ctx.fillRect(width * .95, 0, width * .05, height);
    ctx.fillRect(0, height * .93, width, height * .07);
  }
  if (variation === 'dim' || variation === 'bright') {
    ctx.fillStyle = variation === 'dim' ? '#0004' : '#fff4';
    ctx.fillRect(0, 0, width, height);
  }
  if (variation === 'blur') {
    const source = makeCanvas(width, height);
    source.getContext('2d').drawImage(canvas, 0, 0);
    const offset = Math.round(hud.radius * .055);
    // Weighted shifted copies are supported without relying on Canvas filter implementation.
    for (const [x, y] of [[-offset, 0], [offset, 0], [0, -offset], [0, offset]]) {
      ctx.globalAlpha = .23;
      ctx.drawImage(source, x, y);
    }
    ctx.globalAlpha = 1;
  }
}

export async function fixtureImage(canvas, fixture) {
  drawFixture(canvas, fixture);
  if (fixture.variation !== 'jpeg') return { image: canvas, dispose() {} };
  const file = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .16));
  if (file?.type !== 'image/jpeg') throw new Error('JPEG_ENCODING');
  return loadScreenshot(file, () => {});
}
