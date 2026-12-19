import { locateWindHud, arrowConfidence } from './hud-locator.mjs';
import { cropBounds, detectWindArrow } from './vision.mjs';
import { angularError } from './calibration.mjs';

export function context(canvas, options) {
  const ctx = canvas.getContext('2d', options);
  if (!ctx) throw new Error('CANVAS_CONTEXT');
  return ctx;
}

export function outline(ctx, { head, tail }) {
  const bearing = Math.atan2(head.y - tail.y, head.x - tail.x);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffeb42';
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(head.x, head.y);
  ctx.lineTo(head.x - 13 * Math.cos(bearing - 0.5), head.y - 13 * Math.sin(bearing - 0.5));
  ctx.moveTo(head.x, head.y);
  ctx.lineTo(head.x - 13 * Math.cos(bearing + 0.5), head.y - 13 * Math.sin(bearing + 0.5));
  ctx.stroke();
  ctx.fillStyle = '#ffeb42';
  ctx.beginPath();
  ctx.arc(head.x, head.y, 4, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#ffa338';
  ctx.beginPath();
  ctx.arc(tail.x, tail.y, 4, 0, 2 * Math.PI);
  ctx.fill();
}

export function locateScreenshot(image, frame, options) {
  const width = image.naturalWidth ?? image.width;
  const height = image.naturalHeight ?? image.height;
  const scale = Math.min(1, 680 / Math.max(width, height));
  frame.width = Math.max(1, Math.round(width * scale));
  frame.height = Math.max(1, Math.round(height * scale));
  const ctx = context(frame, { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, frame.width, frame.height);
  const pixels = ctx.getImageData(0, 0, frame.width, frame.height);
  verifyPixels(pixels);
  const hud = locateWindHud(pixels, options);
  const candidate = hud.selected ?? hud.ringOnly ?? (!options?.gameHud ? hud.ranked[0] : null);
  if (!candidate) return hud;
  const dial = [candidate.x / frame.width * 100, candidate.y / frame.height * 100,
    candidate.r / frame.width * 114].map(value => Math.round(value * 10) / 10);
  return { ...hud, dial, bounds: cropBounds(width, height, ...dial) };
}

function verifyPixels(pixels) {
  if (!pixels.data.some((value, index) => index % 4 === 3 && value > 0)) throw new Error('CANVAS_EMPTY');
}

export function readCrop(image, bounds, crop, candidate, { adaptive = false, relativeInk = false } = {}) {
  const ctx = context(crop, { willReadFrequently: true });
  let pixels;
  try {
    ctx.clearRect(0, 0, crop.width, crop.height);
    ctx.drawImage(image, bounds.x, bounds.y, bounds.size, bounds.size, 0, 0, crop.width, crop.height);
    pixels = ctx.getImageData(0, 0, crop.width, crop.height);
  } catch {
    throw new Error('CANVAS_DRAW');
  }
  verifyPixels(pixels);
  const arrow = detectWindArrow(pixels, { coarseDegrees: candidate?.arrow.degrees, adaptive, relativeInk, reviewAxis: adaptive });
  // Preserve the shape score for debugging even when an independent geometry check withholds the angle.
  const shape = Number.isFinite(arrow.degrees) ? arrowConfidence({ ...arrow, reason: null }) : 0;
  const score = candidate ? (shape + candidate.score) / 2 : shape;
  return { ctx, arrow, score, reason: arrow.reason ?? (score < 0.55 ? 'ARROW_QUALITY' : null) };
}

// A confidently located ring can outlive a failed arrow check in the
// downsampled locator. Require a directed, supported arrow in both native
// recrops before promoting it. A changed crop must keep the same bearing.
export function recoverRingArrow(image, bounds, crop, verifyCrop, initial) {
  const inset = Math.round(bounds.size * .03);
  if (!inset) return null;
  const tighter = { x: bounds.x + inset, y: bounds.y + inset, size: bounds.size - 2 * inset };
  for (const relativeInk of [false, true]) {
    const reading = relativeInk ? readCrop(image, bounds, crop, null, { adaptive:true, relativeInk }) : initial;
    if (reading.reason) continue;
    const check = readCrop(image, tighter, verifyCrop, null, { adaptive:true, relativeInk });
    if (!check.reason && angularError(reading.arrow.degrees, check.arrow.degrees) <= 8) return reading;
  }
  return null;
}

// A full-resolution recrop may retain an axis lost in the 680px locator pass.
// Never promote this second look to an automatic angle or trust broken fragments.
export function reviewBearings(arrow) {
  if (arrow.reason && arrow.reason !== 'ARROW_TIP') return [];
  const axis = arrow.axis ?? arrow.degrees;
  if (!Number.isFinite(axis)) return [];
  return [axis, axis + 180].map(value => Math.round(value * 10) % 3600 / 10);
}
