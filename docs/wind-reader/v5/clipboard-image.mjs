// Each capture destination has its own clipboard generation and preview.
function bindClipboard({button,input,status,pasteTarget,preview}) {
  let generation = 0;
  let previewUrl;
  let handingOff = false;

  input.addEventListener('change', () => {
    generation++;
    if (!handingOff && previewUrl) {
      if (preview) { preview.hidden = true; preview.parentElement.hidden=true; preview.parentElement.open=false; }
      preview?.removeAttribute('src');
      URL.revokeObjectURL(previewUrl);
      previewUrl = undefined;
      status.textContent = '';
    }
  });

  async function acceptImage(blob, token) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) {
      throw new Error('IMAGE_TYPE');
    }
    if (!preview) input.dispatchEvent(new Event('capture-pending'));
    const url = URL.createObjectURL(blob);
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      if (token !== generation) return;
      const extension = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], 'clipboard-capture.' + extension, {type: blob.type}));
      input.files = transfer.files;
      if (preview) {
        preview.src = url;
        preview.hidden = false;
        preview.parentElement.hidden=false;
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = url;
      }
      status.textContent = 'รับภาพจากคลิปบอร์ดแล้ว · ' + image.naturalWidth + ' × ' + image.naturalHeight;
      pasteTarget.hidden = Boolean(preview);
      pasteTarget.textContent = preview ? '' : 'วางภาพลูกเอียงที่นี่';
      handingOff = true;
      try {
        input.dispatchEvent(new Event('change', {bubbles: true}));
      } finally {
        handingOff = false;
      }
    } finally {
      if (previewUrl !== url) URL.revokeObjectURL(url);
    }
  }

  function requestPaste(message) {
    status.textContent = message + ' · แตะช่องวางภาพค้างไว้แล้วเลือก “วาง” หรือใช้ปุ่มเลือกไฟล์';
    pasteTarget.hidden = false;
    pasteTarget.focus();
  }

  button.addEventListener('click', async () => {
    const token = ++generation;
    button.disabled = true;
    status.textContent = 'กำลังขออ่านภาพ · หากระบบถาม ให้เลือกอนุญาตวางภาพ';
    try {
      if (!navigator.clipboard?.read) {
        requestPaste('เบราว์เซอร์นี้ต้องวางภาพด้วยตนเอง');
        return;
      }
      const items = await navigator.clipboard.read();
      if (token !== generation) return;
      for (const item of items) {
        const type = item.types.find(type => ['image/png', 'image/jpeg', 'image/webp'].includes(type));
        if (!type) continue;
        await acceptImage(await item.getType(type), token);
        return;
      }
      requestPaste('ไม่พบภาพที่รองรับในคลิปบอร์ด');
    } catch (error) {
      if (token === generation) requestPaste(error.name === 'NotAllowedError'
        ? 'ยังไม่ได้รับอนุญาตให้อ่านคลิปบอร์ด' : 'นำเข้าภาพจากคลิปบอร์ดไม่ได้');
    } finally {
      button.disabled = false;
    }
  });

  pasteTarget.addEventListener('paste', async event => {
    event.preventDefault();
    const image = [...(event.clipboardData?.items ?? [])].find(item => item.kind === 'file' && item.type.startsWith('image/'));
    const file = image?.getAsFile();
    if (!file) {
      status.textContent = 'ข้อมูลที่วางไม่มีภาพ · ใช้ปุ่มเลือกไฟล์ได้';
      return;
    }
    const token = ++generation;
    try {
      await acceptImage(file, token);
    } catch {
      if (token === generation) requestPaste('อ่านภาพที่วางไม่ได้');
    }
  });
}

const byId=id=>document.getElementById(id);
bindClipboard({button:byId('clipboard-image'),input:byId('photo'),status:byId('clipboard-status'),
  pasteTarget:byId('clipboard-paste'),preview:byId('capture-preview')});
if (byId('tilt-photo')) {
  bindClipboard({button:byId('tilt-clipboard'),input:byId('tilt-photo'),status:byId('tilt-clipboard-status'),
    pasteTarget:byId('tilt-paste')});
}
