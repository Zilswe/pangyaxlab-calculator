import {openSpecialShots, exportSpecialShots, importSpecialShots} from '/wind-reader/v4/special-shot-store.mjs';
import {createShotLearning, importShots} from '/wind-reader/v4/shot-learning.mjs';
import {createSmartHistory} from '/wind-reader/v5/smart-history.mjs';

function mergeExisting(existing, incoming) {
  if (Array.isArray(existing) && Array.isArray(incoming)) {
    const result = [...existing];
    const signatures = new Set(existing.map(row => row?.id ? 'id:' + row.id : JSON.stringify(row)));
    for (const row of incoming) {
      const signature = row?.id ? 'id:' + row.id : JSON.stringify(row);
      if (!signatures.has(signature)) { result.push(row); signatures.add(signature); }
    }
    return result;
  }
  if (existing && incoming && typeof existing === 'object' && typeof incoming === 'object'
      && !Array.isArray(existing) && !Array.isArray(incoming)) {
    const result = {...existing};
    for (const [key, value] of Object.entries(incoming)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) throw Error('Invalid backup property');
      result[key] = Object.hasOwn(result, key) ? mergeExisting(result[key], value) : value;
    }
    return result;
  }
  return existing;
}

export async function exportBackup() {
  const values = {};
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key.startsWith('pangyaxlab.')) values[key] = localStorage.getItem(key);
  }
  const db = await openSpecialShots();
  try { return JSON.stringify({schema: 'xlab-native-v1', local: values, special: await exportSpecialShots(db)}); }
  finally { db.close(); }
}

export async function importBackup(text) {
  const backup = JSON.parse(text);
  if (backup.version === 1 && Array.isArray(backup.entries) && Array.isArray(backup.pairs)) {
    createSmartHistory(localStorage).merge(text);
    return {format: 'V6.0.6 input history'};
  }
  if (backup.schema === 1 && Array.isArray(backup.shots)) {
    if (backup.shots.length && backup.shots.every(row => row.input && row.actual)) {
      createShotLearning(() => localStorage).import(importShots(text, 'json'));
      return {format: 'shot history'};
    }
    const db = await openSpecialShots();
    try { return await importSpecialShots(db, backup); } finally { db.close(); }
  }
  if (backup.schema !== 'xlab-native-v1' || !backup.local || typeof backup.local !== 'object'
      || backup.special?.schema !== 1 || !Array.isArray(backup.special.shots)) throw Error('Invalid native backup');
  const writes = [];
  for (const [key, incoming] of Object.entries(backup.local)) {
    if (!key.startsWith('pangyaxlab.') || typeof incoming !== 'string') throw Error('Invalid storage entry');
    const current = localStorage.getItem(key);
    if (current === null) { writes.push([key, incoming]); continue; }
    if (key === 'pangyaxlab.v5.smartInputHistory.v1') {
      let value = current;
      const memory = {getItem: () => value, setItem: (_, next) => { value = next; }};
      createSmartHistory(memory).merge(incoming);
      writes.push([key, value]);
      continue;
    }
    try { writes.push([key, JSON.stringify(mergeExisting(JSON.parse(current), JSON.parse(incoming)))]); }
    catch { /* Preserve existing opaque settings and malformed legacy records. */ }
  }
  const db = await openSpecialShots();
  let special;
  try { special = await importSpecialShots(db, backup.special); } finally { db.close(); }
  const previous = writes.map(([key]) => [key, localStorage.getItem(key)]);
  try { for (const [key, value] of writes) localStorage.setItem(key, value); }
  catch (error) {
    for (const [key, value] of previous) {
      if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    }
    throw error;
  }
  return {localKeys: writes.length, special};
}
