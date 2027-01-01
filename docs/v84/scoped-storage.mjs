import {localStorage as v83Storage} from '../v83/scoped-storage.mjs';

const prefix = 'xlab-pages:v84:';
const inheritedProfileKeys = new Set(['pangyaxlab.v8.player.v1', 'pangyaxlab.v5.clubSet.v1']);

export const localStorage = Object.freeze({
  getItem(key) {
    return globalThis.localStorage.getItem(prefix + key)
      ?? (inheritedProfileKeys.has(key) ? v83Storage.getItem(key) : null);
  },
  setItem(key,value) { globalThis.localStorage.setItem(prefix + key,value); },
  removeItem(key) { globalThis.localStorage.removeItem(prefix + key); },
});
