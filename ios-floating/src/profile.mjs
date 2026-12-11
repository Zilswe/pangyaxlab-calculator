export const KOOH = Object.freeze({
  character: 'Kooh', power: 41, control: 34, accuracy: 18, spinStat: 11, curveStat: 6,
  range: 281, powerShotBonus: 10, powerShotCard: 8,
});

export function shotRange(profile, enabled) {
  return profile.range + (enabled ? profile.powerShotBonus + profile.powerShotCard : 0);
}
