export function makeDraggable(handle, panel, save) {
  let drag;
  const clamp = () => {
    const maxX = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxY = Math.max(0, window.innerHeight - panel.offsetHeight);
    const rect = panel.getBoundingClientRect();
    const left = Math.min(maxX, Math.max(0, rect.left));
    const top = Math.min(maxY, Math.max(0, rect.top));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  };
  handle.addEventListener('pointerdown', event => {
    if (event.target.closest('button') || event.button !== 0 || !event.isPrimary) return;
    const rect = panel.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top };
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  handle.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    panel.style.left = event.clientX - drag.x + 'px';
    panel.style.top = event.clientY - drag.y + 'px';
    clamp();
  });
  const finish = event => {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    save({ x: parseFloat(panel.style.left), y: parseFloat(panel.style.top) });
  };
  handle.addEventListener('pointerup', finish);
  handle.addEventListener('pointercancel', finish);
  window.addEventListener('resize', clamp);
  clamp();
  return () => window.removeEventListener('resize', clamp);
}
