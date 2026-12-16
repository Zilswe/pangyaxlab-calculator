import {exampleShot,fingerprint,normalizeShot} from './special-shot-model.mjs';

const storeName = 'shots';
const imageStore = 'images';

export function openSpecialShots(factory = globalThis.indexedDB, name = 'pangyaxlab.specialShots.v1') {
  return new Promise((resolve,reject) => {
    if (!factory) return reject(new Error('เบราว์เซอร์นี้เปิด IndexedDB ไม่ได้'));
    const request = factory.open(name,1);
    request.onupgradeneeded = () => {
      const db = request.result;
      const shots = db.createObjectStore(storeName,{keyPath:'id'});
      shots.createIndex('fingerprint','fingerprint',{unique:true});
      db.createObjectStore(imageStore,{keyPath:'id'});
      const sample = normalizeShot(exampleShot);
      shots.add({...sample,fingerprint:fingerprint(sample)});
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('ปิด PangyaXlab แท็บอื่นแล้วลองใหม่'));
  });
}

function transaction(db, stores, mode, run) {
  return new Promise((resolve,reject) => {
    const tx = db.transaction(stores,mode);
    let result, cause;
    const fail = error => { cause = error; tx.abort(); };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(cause ?? tx.error ?? new Error('บันทึก IndexedDB ไม่สำเร็จ'));
    tx.onerror = event => { cause ??= event.target.error; };
    try { run(tx,value => {result = value;},fail); }
    catch (error) { fail(error); }
  });
}

export function listSpecialShots(db) {
  return transaction(db,[storeName],'readonly',(tx,done) => {
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => done(request.result.map(({fingerprint,...row}) => row));
  });
}

export function readShotImage(db,id) {
  return transaction(db,[imageStore],'readonly',(tx,done) => {
    const request = tx.objectStore(imageStore).get(id);
    request.onsuccess = () => done(request.result?.image);
  });
}

function writeRow(tx,row,operation) {
  const {image,...record} = row;
  tx.objectStore(storeName)[operation]({...record,fingerprint:fingerprint(record)});
  const images = tx.objectStore(imageStore);
  if (image) images.put({id:row.id,image});
  else if (operation === 'put') images.delete(row.id);
}

export function saveSpecialShot(db,raw) {
  const clean = normalizeShot(raw);
  const row = {
    ...clean,id:clean.id ?? crypto.randomUUID(),createdAt:clean.createdAt ?? new Date().toISOString(),
  };
  return transaction(db,[storeName,imageStore],'readwrite',tx => writeRow(tx,row,'put'))
    .then(() => row.id).catch(error => {
      if (error.name === 'ConstraintError') throw new Error('มีช็อตข้อมูลเดียวกันอยู่ในคลังแล้ว');
      throw error;
    });
}

export function deleteSpecialShot(db,id) {
  return transaction(db,[storeName,imageStore],'readwrite',tx => {
    tx.objectStore(storeName).delete(id);
    tx.objectStore(imageStore).delete(id);
  });
}

export function exportSpecialShots(db) {
  return transaction(db,[storeName,imageStore],'readonly',(tx,done) => {
    const shots = tx.objectStore(storeName).getAll();
    const images = tx.objectStore(imageStore).getAll();
    // Requests are processed in order in one transaction.
    images.onsuccess = () => {
      const byId = new Map(images.result.map(row => [row.id,row.image]));
      done({schema:1,shots:shots.result.map(({fingerprint,...row}) => {
        const image = byId.get(row.id);
        return image ? {...row,image} : row;
      })});
    };
  });
}

export function importSpecialShots(db, data) {
  if (data?.schema !== 1 || !Array.isArray(data.shots))
    throw new Error('เลือกไฟล์ JSON ที่ส่งออกจาก Special Shot Library');
  const rows = [];
  let invalid = 0;
  for (const raw of data.shots) {
    try { rows.push(normalizeShot(raw)); }
    catch { invalid++; }
  }
  return transaction(db,[storeName,imageStore],'readwrite',(tx,done) => {
    const request = tx.objectStore(storeName).getAll();
    request.onsuccess = () => {
      const ids = new Set(request.result.map(row => row.id));
      const fingerprints = new Set(request.result.map(row => row.fingerprint));
      let imported = 0, duplicates = 0;
      for (const record of rows) {
        const sig = fingerprint(record);
        if (ids.has(record.id) || fingerprints.has(sig)) { duplicates++; continue; }
        const row = {...record,id:record.id ?? crypto.randomUUID(),createdAt:record.createdAt ?? new Date().toISOString()};
        writeRow(tx,row,'add');
        ids.add(row.id);
        fingerprints.add(sig);
        imported++;
      }
      done({imported,duplicates,invalid});
    };
  });
}
