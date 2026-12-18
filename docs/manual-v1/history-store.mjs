const prefix = 'pangyaxlab.manual.inputHistory.v1:';
const numericText = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const isNumber = value => typeof value === 'string' && numericText.test(value) && Number.isFinite(Number(value));

export function createInputHistory(storage, now = Date.now) {
  const fallback = new Map();

  function read(field) {
    if (fallback.has(field)) return fallback.get(field);
    try {
      const entries = JSON.parse(storage.getItem(prefix + field));
      return Array.isArray(entries) ? entries.filter(entry => entry && isNumber(entry.value) &&
        Number.isSafeInteger(entry.count) && entry.count > 0 && Number.isFinite(entry.lastUsed)) : [];
    } catch {
      return [];
    }
  }

  function write(field, entries) {
    try {
      storage.setItem(prefix + field, JSON.stringify(entries));
      fallback.delete(field);
    } catch {
      fallback.set(field, entries);
    }
  }

  return {
    record(field, value) {
      if (!isNumber(value)) return;
      const entries = read(field);
      const previous = entries.find(entry => Number(entry.value) === Number(value));
      const lastUsed = entries.reduce((latest, entry) => Math.max(latest, entry.lastUsed + 1), now());
      write(field, [
        { value, count: (previous?.count ?? 0) + 1, lastUsed },
        ...entries.filter(entry => entry !== previous),
      ]);
    },
    remove(field, value) {
      write(field, read(field).filter(entry => Number(entry.value) !== Number(value)));
    },
    lists(field, query = '') {
      const recent = read(field).filter(({ value }) => value.startsWith(query) || String(Number(value)).startsWith(query))
        .sort((a, b) => b.lastUsed - a.lastUsed);
      const frequent = [...recent].sort((a, b) => b.count - a.count || b.lastUsed - a.lastUsed);
      return { frequent, recent };
    },
  };
}
