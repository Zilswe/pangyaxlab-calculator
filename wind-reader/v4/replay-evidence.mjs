const imageTypes = new Set(['image/png','image/jpeg','image/webp','image/gif','image/avif']);
export function landingMeasurement({yards,grids,scale}) {
  if (grids === null) return yards;
  if (yards !== null) throw Error('เลือกกรอกเป็นหลาหรือช่องกรีนอย่างใดอย่างหนึ่งต่อแกน');
  const value = grids*scale;
  if (!Number.isFinite(value) || !(scale>0) || Math.abs(value)>999)
    throw Error('ระยะช่องกรีนหรือสเกลไม่ถูกต้อง');
  return value;
}

export function checkReplay(file) {
  if (!file || !imageTypes.has(file.type) || file.size===0 || file.size>10*1024*1024)
    throw Error('ใช้ภาพ PNG, JPEG, WebP, GIF หรือ AVIF ขนาดไม่เกิน 10 MB');
}

export async function replayImage(id,file) {
  // Store bytes rather than a File backed by Safari's temporary upload URL.
  const stored = file ? {bytes:await file.arrayBuffer(),type:file.type} : null;
  const database = await new Promise((resolve,reject)=>{
    const request = indexedDB.open('pangyaxlab-replays',1);
    request.onupgradeneeded = ()=>request.result.createObjectStore('images');
    request.onsuccess = ()=>resolve(request.result);
    request.onerror = ()=>reject(request.error);
  });
  try {
    const result = await new Promise((resolve,reject)=>{
      const tx = database.transaction('images',file ? 'readwrite':'readonly');
      const images = tx.objectStore('images');
      const request = file ? images.put(stored,id) : images.get(id);
      tx.oncomplete = ()=>resolve(request.result);
      tx.onabort = ()=>reject(tx.error);
      tx.onerror = ()=>reject(tx.error);
    });
    return file || !result ? null : new Blob([result.bytes],{type:result.type});
  } finally {
    database.close();
  }
}
