export async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) return null;
  try {
    return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)),
      byte => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}
