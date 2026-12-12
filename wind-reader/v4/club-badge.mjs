// Locate the dark, silver-rimmed club badge geometrically. The letters and digits
// are subsequently recognized by OCR. No image or glyph template is assumed.
const spokes = Array.from({ length: 16 }, (_, index) => {
  const angle = index * Math.PI / 8;
  return [Math.cos(angle), Math.sin(angle)];
});

export function locateClubBadge({ data, width, height }, hint) {
  const size = hint.width;
  const minRadius = Math.max(6, Math.round(size * .30));
  const maxRadius = Math.round(size * .75);
  const step = Math.max(1, Math.round(size / 26));
  let best = null;

  const matches = (x, y, light) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const index = (y * width + x) * 4;
    if (data[index + 3] < 200) return false;
    const r = data[index], g = data[index + 1], b = data[index + 2];
    return light ? Math.min(r, g, b) >= 100 && Math.max(r, g, b) - Math.min(r, g, b) <= 52
      : Math.max(r, g, b) < 80;
  };

  for (let y = Math.round(hint.y - hint.height * .40); y <= hint.y + hint.height * 1.40; y += step) {
    for (let x = Math.round(hint.x - size * .30); x <= hint.x + size * 1.30; x += step) {
      for (let radius = minRadius; radius <= maxRadius; radius += step) {
        let dark = 0;
        let light = 0;
        for (const [dx, dy] of spokes) {
          const sample = (distance, bright) =>
            matches(Math.round(x + dx * distance), Math.round(y + dy * distance), bright);
          dark += Number(sample(radius * .80, false) && sample(radius * .94, false));
          light += Number(sample(radius * 1.12, true) || sample(radius * 1.30, true));
        }
        if (dark < 12 || light < 9) continue;
        const score = dark + light;
        if (!best || score > best.score) best = { x, y, radius, score };
      }
    }
  }
  if (!best) return null;
  const { x, y, radius } = best;
  // Keep the frame outside the crop while leaving room for both glyphs.
  return [Math.max(0, x - radius * .89) / width, Math.max(0, y - radius * .67) / height,
    Math.min(width, x + radius * .89) / width, Math.min(height, y + radius * .67) / height];
}

export function agreeOnClub(readings) {
  const votes = new Map();
  for (const { text, confidence } of readings) {
    const club = text.trim().toUpperCase().replace(/\s+/g, '');
    if (!/^[123]W$/.test(club) || !Number.isFinite(confidence) || confidence < 55) continue;
    const scores = votes.get(club) ?? [];
    scores.push(confidence);
    votes.set(club, scores);
  }
  if (votes.size > 1) return { value: null, reason: 'OCR_CLUB_CONFLICT' };
  const [match] = votes;
  if (!match || match[1].length < 2) return { value: null, reason: 'OCR_CLUB_INSUFFICIENT' };
  return { value: match[0], raw: match[0], confidence: Math.min(...match[1]), consensus: true };
}
