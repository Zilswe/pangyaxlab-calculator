export const clubReferences = {
  '1W': { normal: 280, power: 298, card: 8 },
  '2W': { normal: 260, power: 278, card: 8 },
  '3W': { normal: 240, power: 258, card: 8 },
};

export const clubProfileFields = ['normal', 'power', 'card', 'powerBonus'];
export const shotMode = shot => shot === 'toma' ? 'power' : 'normal';

export const currentOneWood = { normal: 285, power: 303, card: 8 };
const defaults = { ...clubReferences, '1W': currentOneWood };
const keyFor = club => `pangyaxlab.manual.clubProfile.v1:${club}`;

function numeric(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return NaN;
  return Number(value);
}

export function powerShotRange({ normal, powerBonus, card }) {
  const base = numeric(normal);
  const bonus = numeric(powerBonus);
  const cardBonus = numeric(card);
  return Number.isInteger(base) && base > 0 && Number.isInteger(bonus) && bonus >= 0 &&
    Number.isInteger(cardBonus) && cardBonus >= 0 && Number.isSafeInteger(base + bonus + cardBonus)
    ? base + bonus + cardBonus : NaN;
}

export function totalToPowerBonus({ normal, power, card }) {
  const bonus = numeric(power) - numeric(normal) - numeric(card);
  return Number.isInteger(bonus) && bonus >= 0 ? bonus : NaN;
}

export function createClubProfiles(storage) {
  const profiles = new Map();

  function load(club) {
    if (profiles.has(club)) return { ...profiles.get(club) };
    let profile = { ...defaults[club], powerBonus: totalToPowerBonus(defaults[club]) };
    try {
      const saved = JSON.parse(storage.getItem(keyFor(club)));
      const migrated = { ...saved, powerBonus: saved?.powerBonus ?? totalToPowerBonus(saved ?? {}) };
      const total = powerShotRange(migrated);
      // Older profiles stored only the explicit total. Recover the bonus once.
      if (Number.isFinite(total)) profile = { ...migrated, power: total };
    } catch {
      // A blocked or invalid store leaves the defaults available.
    }
    profiles.set(club, profile);
    return { ...profile };
  }

  return {
    load,
    save(club, values) {
      const profile = { ...load(club), ...values };
      if (Object.hasOwn(values, 'power') && !Object.hasOwn(values, 'powerBonus')) {
        profile.powerBonus = totalToPowerBonus(profile);
      }
      profile.power = powerShotRange(profile);
      if (!Number.isFinite(profile.power)) return;
      profiles.set(club, profile);
      try {
        storage.setItem(keyFor(club), JSON.stringify(Object.fromEntries(
          clubProfileFields.map(field => [field, String(profile[field])]),
        )));
      } catch {
        // Keep the profile in memory when the browser blocks storage.
      }
    },
  };
}
