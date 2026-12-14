export function normalizeAngle(value) {
  return ((value % 360) + 360) % 360;
}

export function quadrantAngle(angle) {
  const half = normalizeAngle(angle) % 180;
  return Math.min(half, 180 - half);
}

export function dialDirection(angle) {
  const tenths = Math.round(angle * 10) % 3600;
  return ((tenths + 3600) % 3600) / 10;
}

export function windFromDirection(direction) {
  return {
    angle: Math.round(quadrantAngle(direction) * 10) / 10,
    windSide: direction > 90 && direction < 270 ? 'VB' : 'VF',
    crosswind: direction === 90 || direction === 270,
  };
}

export function directionForAngle(quadrant, angle) {
  return dialDirection([angle, 180 - angle, 180 + angle, 360 - angle][quadrant]);
}

export function pointAngle(x, y) {
  return normalizeAngle(Math.atan2(x, -y) * 180 / Math.PI);
}

export function polar(angle, radius, center = 100) {
  const rad = angle * Math.PI / 180;
  return [center + Math.sin(rad) * radius, center - Math.cos(rad) * radius];
}
