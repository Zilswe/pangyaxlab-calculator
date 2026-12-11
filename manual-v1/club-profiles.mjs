export const clubReferences = {
  '1W': { normal: 280, power: 298, card: 8 },
  '2W': { normal: 260, power: 278, card: 8 },
  '3W': { normal: 240, power: 258, card: 8 },
};

export const clubProfileFields = ['normal', 'power', 'card'];
export const shotMode = shot => shot === 'toma' ? 'power' : 'normal';

export const currentOneWood = { normal: 285, power: 303, card: 8 };
const defaults = { ...clubReferences, '1W': currentOneWood };
const keyFor = club => `pangyaxlab.manual.clubProfile.v1:${club}`;

export function createClubProfiles(storage) {
  const profiles = new Map();

  function load(club) {
    if (profiles.has(club)) return { ...profiles.get(club) };
    const profile = { ...defaults[club] };
    try {
      const saved = JSON.parse(storage.getItem(keyFor(club)));
      for (const field of clubProfileFields) {
        if (typeof saved?.[field] === 'string' && Number.isFinite(Number(saved[field]))) {
          profile[field] = saved[field];
        }
      }
    } catch {
      // A blocked or invalid store leaves the workbook defaults available.
    }
    profiles.set(club, profile);
    return { ...profile };
  }

  return {
    load,
    save(club, values) {
      const profile = { ...load(club), ...values };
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
