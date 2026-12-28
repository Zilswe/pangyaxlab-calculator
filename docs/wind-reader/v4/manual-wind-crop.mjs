import { loadScreenshot } from '../image-loader.mjs';
import { outline, readCrop, reviewBearings } from '../screenshot-analysis.mjs';
import { cropBounds } from '../vision.mjs';

export function initWindCrop(byId, onReading) {
  const panel = byId('manual-crop');
  const source = byId('crop-source');
  const guide = byId('crop-guide');
  const radius = byId('crop-radius');
  const read = byId('read-crop');
  const status = byId('crop-status');
  const result = byId('crop-result');
  const canvas = Object.assign(document.createElement('canvas'), { width: 250, height: 250 });
  let loaded, center, bounds;
  let revision = 0;

  function frame() {
    const { naturalWidth: width, naturalHeight: height } = loaded.image;
    bounds = cropBounds(width, height, ...center, Number(radius.value));
    guide.style.left = `${bounds.x / width * 100}%`;
    guide.style.top = `${bounds.y / height * 100}%`;
    guide.style.width = `${bounds.size / width * 100}%`;
    guide.style.height = `${bounds.size / height * 100}%`;
    guide.hidden = false;
    read.disabled = false;
    result.hidden = true;
    status.textContent = 'เลือกกรอบแล้ว · กดอ่านลูกศรจากกรอบเพื่อใช้มุม';
  }

  source.addEventListener('click', event => {
    if (!loaded) return;
    const rect = source.getBoundingClientRect();
    center = [(event.clientX - rect.left) / rect.width * 100, (event.clientY - rect.top) / rect.height * 100];
    radius.disabled = false;
    frame();
  });
  radius.addEventListener('input', frame);
  read.addEventListener('click', () => {
    if (!bounds || !loaded) return;
    let reading;
    try {
      const { ctx, arrow, score, reason } = readCrop(loaded.image, bounds, canvas, null, { adaptive: true });
      const originalCrop = canvas.toDataURL('image/jpeg', .86);
      if (!reason) outline(ctx, arrow);
      result.src = canvas.toDataURL('image/jpeg', .86);
      result.hidden = false;
      reading = { reason, review: reason ? reviewBearings(arrow) : [], score: Math.round(score * 100), originalCrop, bounds,
        status: reason ? 'Abstained' : 'Returned Angle', currentAngle: reason ? null : arrow.degrees };
    } catch (error) {
      reading = { reason: error.message, status: 'Failed' };
    }
    status.textContent = reading.reason ? `Unable to determine angle [${reading.reason}] · ปรับกรอบหรือใช้หน้าปัดกรอกเอง`
      : `มุมจากกรอบที่เลือก ${reading.currentAngle.toFixed(1)}° · คะแนน ${reading.score}/100`;
    onReading(reading);
  });

  return async function show(file, keepOpen = false) {
    const current = ++revision;
    loaded?.dispose();
    loaded = center = bounds = null;
    panel.hidden = false;
    panel.open = keepOpen;
    guide.hidden = source.hidden = result.hidden = radius.disabled = read.disabled = true;
    source.removeAttribute('src');
    result.removeAttribute('src');
    radius.value = '4.5';
    if(!file){status.textContent='เปิดเมนูเพื่อโหลดภาพ';return;}
    status.textContent = 'กำลังเปิดภาพ';
    try {
      const decoded = await loadScreenshot(file, () => {});
      if (current !== revision) {
        decoded.dispose();
        return;
      }
      loaded = decoded;
      source.src = decoded.image.src;
      source.hidden = false;
      status.textContent = '';
    } catch (error) {
      if (current === revision) status.textContent = `เปิดภาพสำหรับเลือกกรอบไม่ได้ [${error.message}]`;
    }
  };
}
