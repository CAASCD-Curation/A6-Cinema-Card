(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.querySelector('.cinema-masthead');
  const ticker = header.querySelector('.cinema-ticker');
  const viewport = document.createElement('div');
  viewport.className = 'ticker-viewport';
  const track = ticker.querySelector('.cinema-ticker-track');
  track.replaceWith(viewport);
  viewport.append(track);

  const handle = document.createElement('div');
  handle.className = 'ticker-resize';
  handle.tabIndex = 0;
  handle.setAttribute('role', 'slider');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-label', '字幕大小（与导航反向调节）');
  handle.setAttribute('aria-valuemin', '8');
  handle.setAttribute('aria-valuemax', '32');
  handle.title = '向上放大字幕，向下放大导航';
  ticker.append(handle);

  let fontSize = 12;
  let drag;
  function navScale(value) {
    return 1 - (value - 12) * (value < 12 ? .10 : .028);
  }
  function setTickerSize(value) {
    fontSize = Math.max(8, Math.min(32, Math.round(value)));
    document.documentElement.style.setProperty('--ticker-size', fontSize + 'px');
    document.documentElement.style.setProperty('--masthead-scale', navScale(fontSize));
    handle.setAttribute('aria-valuenow', fontSize);
    handle.setAttribute('aria-valuetext', fontSize + ' 像素');
  }
  function saveTickerSize() {
    try { localStorage.setItem('cinema-ticker-size', fontSize); } catch { /* Storage is optional. */ }
  }
  try { fontSize = Number(localStorage.getItem('cinema-ticker-size')) || fontSize; } catch { /* Storage is optional. */ }
  setTickerSize(fontSize);
  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const navHeight = (ticker.getBoundingClientRect().top - header.getBoundingClientRect().top) / navScale(fontSize);
    if (navHeight <= 0) return;
    drag = { id: event.pointerId, y: event.clientY, scale: navScale(fontSize), navHeight };
    handle.setPointerCapture(event.pointerId);
    handle.focus({ preventScroll: true });
    ticker.classList.add('is-resizing');
  });
  handle.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const targetScale = drag.scale + (event.clientY - drag.y) / drag.navHeight;
    setTickerSize(12 + (1 - targetScale) / (targetScale > 1 ? .10 : .028));
  });
  handle.addEventListener('lostpointercapture', () => {
    drag = undefined;
    ticker.classList.remove('is-resizing');
    saveTickerSize();
  });
  handle.addEventListener('keydown', event => {
    const sizes = { ArrowUp: fontSize + 1, ArrowDown: fontSize - 1, Home: 8, End: 32 };
    if (!Object.hasOwn(sizes, event.key)) return;
    event.preventDefault();
    setTickerSize(sizes[event.key]);
    saveTickerSize();
  });
  const controls = [...header.querySelectorAll('[data-nav-scramble]')];
  const latin = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/#%+'];
  const mixed = [...'幕影光机像帧片场时座银院'];
  let stopCurrent = () => {};
  let settling;
  for (const control of controls) {
    const label = control.querySelector('.masthead-label');
    const original = [...label.textContent];
    const glyphs = original.map(letter => {
      const glyph = document.createElement('span');
      glyph.className = 'nav-glyph';
      glyph.textContent = letter;
      return glyph;
    });
    label.replaceChildren(...glyphs);
    let frame = 0;
    function restore(smooth = true) {
      cancelAnimationFrame(frame);
      frame = 0;
      const previousTracks = getComputedStyle(header).gridTemplateColumns;
      glyphs.forEach((glyph, index) => { glyph.textContent = original[index]; glyph.removeAttribute('style'); });
      control.classList.remove('is-scrambling');
      header.style.removeProperty('grid-template-columns');
      settling?.cancel();
      if (smooth && !reducedMotion.matches) {
        settling = header.animate([
          { gridTemplateColumns: previousTracks },
          { gridTemplateColumns: getComputedStyle(header).gridTemplateColumns }
        ], { duration: 110, easing: 'cubic-bezier(.2,.7,.3,1)' });
      }
    }
    function scramble(event) {
      stopCurrent(false);
      settling?.cancel();
      if (reducedMotion.matches || event.pointerType === 'touch') return;
      stopCurrent = restore;
      const widths = getComputedStyle(header).gridTemplateColumns.split(/\s+/).map(Number.parseFloat);
      const total = widths.reduce((sum, width) => sum + width, 0);
      const active = controls.indexOf(control);
      const baseline = label.getBoundingClientRect().width;
      const limit = innerWidth <= 710 ? 1.2 : 2.5;
      const start = performance.now();
      const letterDelay = 32;
      const scrambleTime = 200;
      const duration = scrambleTime + (glyphs.length - 1) * letterDelay + 80;
      let previousTick = -1;
      control.classList.add('is-scrambling');
      function tick(now) {
        const elapsed = now - start;
        const tickIndex = Math.floor(elapsed / (1000 / 60));
        if (elapsed >= duration) { restore(); return; }
        if (tickIndex !== previousTick) {
          previousTick = tickIndex;
          glyphs.forEach((glyph, index) => {
            const begin = index * letterDelay;
            const end = begin + scrambleTime;
            if (elapsed < begin || elapsed >= end) {
              glyph.textContent = original[index];
              glyph.removeAttribute('style');
              return;
            }
            const pool = /[\u3400-\u9fff]/.test(original[index]) ? mixed : latin;
            glyph.textContent = pool[Math.floor(Math.random() * pool.length)];
            glyph.style.transform = `translateX(${(Math.random() - .5) * .3}px)`;
          });
          const delta = Math.max(-limit, Math.min(limit, (label.getBoundingClientRect().width - baseline) * .15 + (Math.random() - .5) * 2));
          const remaining = (total - widths[active] - delta) / (total - widths[active]);
          header.style.gridTemplateColumns = widths.map((width, index) => `${index === active ? width + delta : width * remaining}px`).join(' ');
        }
        frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    control.addEventListener('pointerenter', scramble);
    control.addEventListener('focusin', scramble);
    control.addEventListener('pointerleave', () => restore());
    control.addEventListener('focusout', () => restore());
  }
  reducedMotion.addEventListener('change', () => stopCurrent(false));
  window.addEventListener('resize', () => stopCurrent(false));
})();
