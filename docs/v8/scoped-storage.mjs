// Candidate data must not share these GitHub Pages origin keys.
const prefix = 'xlab-pages:v8:';
export const localStorage = Object.freeze({
  getItem(key) { return globalThis.localStorage.getItem(prefix + key); },
  setItem(key,value) { globalThis.localStorage.setItem(prefix + key,value); },
  removeItem(key) { globalThis.localStorage.removeItem(prefix + key); },
});
