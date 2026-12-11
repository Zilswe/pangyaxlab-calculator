import { createInputHistory } from './history-store.mjs';

export function attachInputHistory(form, fields, keyFor = input => input.name) {
  // Access storage inside the adapter so blocked storage still permits in-page use.
  const history = createInputHistory({
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  });
  const inputs = new Set(fields.map(field => form.elements[field]));
  const panel = document.createElement('div');
  panel.id = 'input-history';
  panel.hidden = true;
  panel.setAttribute('role', 'group');
  document.body.append(panel);
  for (const input of inputs) input.setAttribute('aria-controls', panel.id);

  let active;
  let activeKey;
  let draft;

  function placePanel() {
    if (panel.hidden) return;
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const right = left + (viewport?.width ?? window.innerWidth);
    const bottom = top + (viewport?.height ?? window.innerHeight);
    const anchor = active.getBoundingClientRect();
    const gap = 6;
    const width = Math.min(Math.max(anchor.width, 210), right - left - gap * 2);
    const belowStart = Math.max(top + gap, Math.min(anchor.bottom + gap, bottom - gap));
    const aboveEnd = Math.min(bottom - gap, Math.max(anchor.top - gap, top + gap));
    const below = bottom - gap - belowStart;
    const above = aboveEnd - top - gap;
    const openBelow = below >= 145 || below >= above;
    panel.style.width = `${width}px`;
    panel.style.left = `${Math.max(left + gap, Math.min(anchor.left, right - width - gap))}px`;
    panel.style.maxHeight = `${Math.max(0, Math.min(310, openBelow ? below : above))}px`;
    const position = openBelow ? belowStart : aboveEnd - panel.offsetHeight;
    panel.style.top = `${Math.max(top + gap, position)}px`;
  }

  function render(query = '') {
    const { frequent, recent } = history.lists(activeKey, query);
    panel.replaceChildren();
    panel.hidden = false;
    if (!recent.length) {
      const message = document.createElement('p');
      message.textContent = query ? 'ไม่พบตัวเลขที่ตรงกัน' : 'ยังไม่มีประวัติในช่องนี้';
      panel.append(message);
    }
    for (const [label, entries] of [['เลขที่ใช้บ่อย', frequent.slice(0, 4)], ['ประวัติล่าสุด', recent]]) {
      if (!entries.length) continue;
      const section = document.createElement('section');
      section.setAttribute('aria-label', label);
      const heading = document.createElement('h3');
      heading.textContent = label;
      section.append(heading);
      for (const entry of entries) {
        const row = document.createElement('div');
        row.className = 'history-row';
        const use = document.createElement('button');
        use.type = 'button';
        use.dataset.use = entry.value;
        use.textContent = entry.value;
        const count = document.createElement('span');
        count.textContent = `${entry.count} ครั้ง`;
        use.append(count);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.dataset.remove = entry.value;
        remove.setAttribute('aria-label', `ลบ ${entry.value} จากประวัติ`);
        remove.textContent = 'ลบ';
        row.append(use, remove);
        section.append(row);
      }
      panel.append(section);
    }
    panel.scrollTop = 0;
    placePanel();
  }

  function open(input) {
    if (active === input && !panel.hidden) return;
    if (active !== input) {
      active = input;
      activeKey = keyFor(input);
      draft = undefined;
    }
    panel.setAttribute('aria-label', `ประวัติตัวเลข · ${input.labels[0].textContent.trim()}`);
    render(draft ?? '');
  }

  function commit() {
    if (draft !== undefined && active.validity.valid && active.value === draft) {
      history.record(activeKey, draft);
    }
    draft = undefined;
  }

  function close() {
    commit();
    panel.hidden = true;
    active = undefined;
  }

  form.addEventListener('focusin', event => {
    if (inputs.has(event.target)) open(event.target);
  });
  form.addEventListener('click', event => {
    if (inputs.has(event.target)) open(event.target);
  });
  form.addEventListener('input', event => {
    const input = event.target;
    if (!inputs.has(input) || document.activeElement !== input) return;
    if (active !== input) open(input);
    draft = input.value;
    render(draft);
  });
  document.addEventListener('focusout', event => {
    if (!active || (event.target !== active && !panel.contains(event.target))) return;
    if (event.relatedTarget === active || panel.contains(event.relatedTarget)) return;
    close();
  });
  document.addEventListener('pointerdown', event => {
    if (active && event.target !== active && !panel.contains(event.target)) close();
  });

  panel.addEventListener('mousedown', event => {
    // Keep the input open until a tapped suggestion has been handled.
    if (event.target.closest('button')) event.preventDefault();
  });
  panel.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!active || !button) return;
    const input = active;
    if (button.dataset.remove !== undefined) {
      history.remove(activeKey, button.dataset.remove);
      if (document.activeElement === button) input.focus({ preventScroll: true });
      render(draft ?? '');
      return;
    }
    input.value = button.dataset.use;
    if (input.validity.valid) history.record(activeKey, input.value);
    draft = undefined;
    close();
    input.blur();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  document.addEventListener('keydown', event => {
    if (!active || (event.target !== active && !panel.contains(event.target))) return;
    if (event.key === 'Enter' && event.target === active) close();
    if (event.key === 'Escape') {
      active.focus({ preventScroll: true });
      panel.hidden = true;
    }
    if (event.key === 'ArrowDown' && event.target === active && !panel.hidden) {
      const first = panel.querySelector('[data-use]');
      if (first) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }
  });

  window.addEventListener('resize', placePanel);
  window.addEventListener('scroll', placePanel, { passive: true });
  window.visualViewport?.addEventListener('resize', placePanel);
  window.visualViewport?.addEventListener('scroll', placePanel);
  return () => { if (active) close(); };
}
