export function normalizeAngle(value) {
  return ((value % 360) + 360) % 360;
}

export function quadrantAngle(angle) {
  const half = normalizeAngle(angle) % 180;
  return Math.min(half, 180 - half);
}

export function pointAngle(x, y) {
  return normalizeAngle(Math.atan2(x, -y) * 180 / Math.PI);
}

export function polar(angle, radius, center = 100) {
  const rad = angle * Math.PI / 180;
  return [center + Math.sin(rad) * radius, center - Math.cos(rad) * radius];
}
