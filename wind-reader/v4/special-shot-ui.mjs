import {fields,findSpecialShot,imageLimit,incompleteSpecialShots,missingSpecialFields} from './special-shot-model.mjs';
import {
  openSpecialShots,listSpecialShots,readShotImage,saveSpecialShot,deleteSpecialShot,
  exportSpecialShots,importSpecialShots,
} from './special-shot-store.mjs';

const element = (type, text) => {
  const node = document.createElement(type);
  if (text) node.textContent = text;
  return node;
};
const pageSize = 20;
const format = (row,key) => {
  const type = fields.find(field => field[0] === key)?.[2];
  return (typeof type === 'object' ? type[row[key]] : row[key]) ?? '—';
};

export function initSpecialShots(root,{currentInputs,currentImage,changed,courseOptions}) {
  const byId = id => root.querySelector('#special-'+id);
  const editor = byId('editor');
  const controls = byId('fields');
  const status = byId('status');
  const list = byId('list');
  const search = byId('search');
  const photo = byId('image');
  const thumb = byId('thumb');
  let rows = [], page = 0, editing, image, editRevision = 0;
  let busy = false;
  list.setAttribute('aria-busy','true');
  for (const [key,title,type,min,max] of fields) {
    const label = element('label',title);
    const input = element(typeof type === 'object' ? 'select' : type === 'textarea' ? 'textarea' : 'input');
    input.name = key;
    if (typeof type === 'object') {
      input.append(new Option('ไม่ระบุ',''));
      for (const [value,text] of Object.entries(type)) input.append(new Option(text,value));
    } else if (type !== 'textarea') {
      input.type = type;
      if (type === 'number') {
        input.step = key === 'spin' ? '1' : 'any';
        input.inputMode = key === 'spin' ? 'numeric' : 'decimal';
        if (min != null) input.min = String(min);
        if (max != null) input.max = String(max);
      }
    }
    label.append(input);
    controls.append(label);
  }

  function render() {
    const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const found = rows.filter(row => {
      const summary = fields.map(([key]) => format(row,key)).join(' ').toLowerCase();
      return terms.every(term => summary.includes(term));
    });
    const pages = Math.max(1,Math.ceil(found.length/pageSize));
    page = Math.min(page,pages-1);
    byId('count').textContent = `${rows.length} ช็อต · ยืนยันลงหลุม ${rows.filter(row => row.result === 'holed').length}`;
    byId('page').textContent = `${found.length} รายการ · หน้า ${page+1}/${pages}`;
    byId('previous').disabled = page === 0;
    byId('next').disabled = page >= pages-1;
    list.replaceChildren(...found.slice(page*pageSize,(page+1)*pageSize).map(row => {
      const item = element('article');
      const header = element('strong',`${row.course ?? 'สนามไม่ระบุ'} · หลุม ${row.hole ?? '—'}`);
      const conditions = element('p',`${format(row,'shot')} · ${format(row,'club')} · หลุม ${format(row,'distance')}y · สูง ${format(row,'elevation')}m · ลม ${format(row,'wind')}m · ${format(row,'result')}`);
      const edit = element('button','ดู / แก้ไข');
      edit.type = 'button';
      edit.onclick = () => void openEditor(row);
      item.append(header,conditions,edit);
      return item;
    }));
    if (!found.length) list.append(element('p','ไม่พบช็อต'));
  }

  const ready = openSpecialShots().then(async db => {
    try { await reload(db); }
    finally { list.removeAttribute('aria-busy'); }
    return db;
  });
  void ready.catch(error => {
    status.textContent = 'เปิดคลังไม่ได้ · '+error.message;
    list.removeAttribute('aria-busy');
  });

  async function reload(db) {
    rows = await listSpecialShots(db);
    rows.sort((a,b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    render();
    courseOptions.replaceChildren(...[...new Set(rows.flatMap(row => row.course ? [row.course] : []))]
      .sort().map(course => new Option(course)));
    changed();
  }

  function showImage(value) {
    image = value;
    thumb.hidden = !value;
    byId('remove-image').hidden = !value;
    if (value) thumb.src = value;
    else thumb.removeAttribute('src');
  }

  async function openEditor(row = null) {
    const token = ++editRevision;
    editing = row?.id ? row : null;
    editor.reset();
    showImage(undefined);
    editor.hidden = false;
    byId('delete').hidden = !editing;
    for (const [key] of fields) {
      const value = row?.[key];
      if (value != null && !(typeof value === 'number' && !Number.isFinite(value)))
        editor.elements[key].value = String(value);
    }
    const missing = byId('editor-missing');
    const updateMissing = () => {
      const fieldsMissing = missingSpecialFields(Object.fromEntries(fields.map(([key]) => {
        const field = editor.elements[key];
        return [key,field.value === '' ? null : field.type === 'number' ? field.valueAsNumber : field.value];
      })));
      missing.hidden = !fieldsMissing.length;
      missing.textContent = fieldsMissing.length ? 'ยังขาดสำหรับใช้คำนวณ · '+fieldsMissing.join(', ') : '';
    };
    if (editing) updateMissing();
    else missing.hidden = true;
    editor.oninput = updateMissing;
    byId('save').disabled = !!editing;
    if (!editing) return;
    try {
      const stored = await readShotImage(await ready,editing.id);
      if (token === editRevision) showImage(stored);
    } catch (error) { status.textContent = error.message; }
    finally { if (token === editRevision) byId('save').disabled = false; }
  }

  async function chooseImage(file) {
    if (!file) return;
    if (file.size > Math.floor(imageLimit*3/4)-100) throw new Error('รูปใหญ่เกิน 12 MB');
    if (!/^image\/(png|jpeg|webp|gif|avif|heic|heif)$/.test(file.type)) throw new Error('ชนิดไฟล์ภาพไม่รองรับ');
    const token = ++editRevision;
    byId('save').disabled = true;
    try {
      const value = await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      if (token === editRevision) showImage(value);
    } finally { if (token === editRevision) byId('save').disabled = false; }
  }

  async function run(work) {
    if (busy) return;
    busy = true;
    status.textContent = '';
    try { await work(await ready); }
    catch (error) { status.textContent = 'ทำรายการไม่ได้ · ' + error.message; }
    finally { busy = false; }
  }

  byId('new').onclick = () => void openEditor();
  byId('use-inputs').onclick = () => void openEditor(currentInputs());
  byId('cancel').onclick = () => { editRevision++; editor.hidden = true; };
  photo.onchange = () => void chooseImage(photo.files[0]).catch(error => {status.textContent = error.message;});
  byId('use-image').onclick = () => {
    const file = currentImage();
    if (!file) { status.textContent = 'ยังไม่มีภาพเกมที่เลือกไว้'; return; }
    void chooseImage(file).catch(error => {status.textContent = error.message;});
  };
  byId('remove-image').onclick = () => { editRevision++; photo.value = ''; showImage(undefined); byId('save').disabled = false; };
  editor.onsubmit = event => {
    event.preventDefault();
    const raw = {...Object.fromEntries(fields.map(([key]) => [key,editor.elements[key].value])),
      id:editing?.id,createdAt:editing?.createdAt,image};
    const token = editRevision;
    void run(async db => {
      await saveSpecialShot(db,raw);
      if (editRevision === token) editor.hidden = true;
      await reload(db);
      status.textContent = 'บันทึกช็อตแล้ว';
    });
  };
  byId('delete').onclick = () => {
    if (!editing || !window.confirm('ลบช็อตนี้จากคลังสนามพิเศษ?')) return;
    const id = editing.id;
    const token = editRevision;
    void run(async db => {
      await deleteSpecialShot(db,id);
      if (editRevision === token) editor.hidden = true;
      await reload(db);
      status.textContent = 'ลบช็อตแล้ว';
    });
  };
  search.oninput = () => { page = 0; render(); };
  byId('previous').onclick = () => { page--; render(); };
  byId('next').onclick = () => { page++; render(); };
  byId('import').onchange = event => {
    const input = event.currentTarget;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    void run(async db => {
      const result = await importSpecialShots(db,JSON.parse(await file.text()));
      await reload(db);
      status.textContent = `นำเข้า ${result.imported} · ซ้ำ ${result.duplicates} · ข้อมูลไม่ถูกต้อง ${result.invalid}`;
    });
  };
  byId('export').onclick = () => void run(async db => {
    const data = await exportSpecialShots(db);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
    const link = element('a');
    link.href = url;
    link.download = 'pangyaxlab-special-shots.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  });
  return {
    find: request => findSpecialShot(rows,request),
    showIncomplete(request, panel) {
      const entries = incompleteSpecialShots(rows,request);
      panel.hidden = !entries.length;
      panel.replaceChildren(...entries.slice(0,pageSize).map(({row,missing}) => {
        const item = element('div');
        const edit = element('button','ดู / แก้ไขรายการเดิม');
        edit.type = 'button';
        edit.onclick = async () => {
          root.open = true;
          await openEditor(row);
          editor.scrollIntoView({block:'nearest'});
        };
        item.append(element('p',`${row.course} · หลุม ${row.hole} · ขาด ${missing.join(', ')}`),edit);
        return item;
      }));
    },
  };
}
