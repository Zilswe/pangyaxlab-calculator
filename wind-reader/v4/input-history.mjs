const key = 'pangyaxlab.windReader.inputHistory.v1';
const clubs = ['1W', '2W', '3W', '6I'];
const fields = ['distance', 'elevation', 'wind', 'club', ...clubs.map(club => 'normal:' + club)];

function normalized(field, value) {
  if (!fields.includes(field) || typeof value !== 'string' || !value.trim()) return null;
  if (field === 'club') return clubs.includes(value) ? value : null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  if (field === 'distance' && number <= 0) return null;
  if (field === 'wind' && (number < 0 || number > 9)) return null;
  if (field.startsWith('normal:') && (!Number.isSafeInteger(number) || number <= 0)) return null;
  return String(number);
}

export function createInputHistory(getStorage) {
  let state = {};
  try {
    const saved = JSON.parse(getStorage().getItem(key));
    for (const field of fields) {
      if (!Array.isArray(saved?.[field])) continue;
      state[field] = [...new Set(saved[field].map(value => normalized(field, value)).filter(Boolean))].slice(0, 5);
    }
  } catch {
    // A blocked browser store still permits history for this page session.
  }

  function save() {
    try { getStorage().setItem(key, JSON.stringify(state)); } catch {}
  }

  return {
    recent: field => fields.includes(field) ? [...(state[field] ?? [])] : [],
    record(field, value) {
      const clean = normalized(field, value);
      if (clean === null) return;
      state[field] = [clean, ...(state[field] ?? []).filter(entry => entry !== clean)].slice(0, 5);
      save();
    },
    clear() {
      state = {};
      save();
    },
  };
}
