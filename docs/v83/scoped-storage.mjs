// Scoped writes. V8.3 may read the two existing profile keys only.
const prefix = 'xlab-pages:v83:';
export const localStorage = Object.freeze({
  getItem(key) {
    const current=globalThis.localStorage.getItem(prefix + key);
    if(current!==null) return current;
    if(key==='pangyaxlab.v8.player.v1') return globalThis.localStorage.getItem('xlab-pages:v8:' + key);
    if(key==='pangyaxlab.v5.clubSet.v1') return globalThis.localStorage.getItem('xlab-pages:v8:' + key) ?? globalThis.localStorage.getItem(key);
    return null;
  },
  setItem(key,value) { globalThis.localStorage.setItem(prefix + key,value); },
  removeItem(key) { globalThis.localStorage.removeItem(prefix + key); },
});
