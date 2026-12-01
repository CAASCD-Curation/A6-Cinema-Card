(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const latin = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/#%+'];
  const film = [...'幕影光机像帧片场时座银院'];
  const labels = new WeakMap();
  const seen = new WeakSet();
  const jobs = new Map();
  let frame = 0;

  // Keep the real names accessible and the filtering data untouched.
  function prepare(control, textOnly = false) {
    if (labels.has(control)) return labels.get(control);
    const textContainer = control.querySelector(':scope > strong') || control;
    const nodes = textOnly
      ? [...textContainer.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
      : [control];
    if (!nodes.length) return;
    const text = nodes.map(node => node.textContent).join('').trim();
    if (!control.hasAttribute('aria-label')) control.setAttribute('aria-label', control.textContent.trim());
    const label = document.createElement('em');
    label.className = 'archive-type-label';
    label.setAttribute('aria-hidden', 'true');
    const glyphs = [];
    const letters = [];
    for (const part of text.match(/([A-Za-z0-9]+|\s+|[^A-Za-z0-9\s])/gu) || []) {
      if (/^\s+$/.test(part)) { label.append(document.createTextNode(part)); continue; }
      const word = document.createElement('span');
      word.className = /^[A-Za-z0-9]+$/.test(part) ? 'archive-type-word' : 'archive-type-unit';
      for (const letter of part) {
        const glyph = document.createElement('span');
        glyph.className = 'archive-type-glyph';
        glyph.textContent = letter;
        word.append(glyph);
        glyphs.push(glyph);
        letters.push(letter);
      }
      label.append(word);
    }
    if (textOnly) { nodes[0].replaceWith(label); nodes.slice(1).forEach(node => node.remove()); }
    else control.replaceChildren(label);
    const state = { control, label, glyphs, letters };
    labels.set(control, state);
    return state;
  }

  function finish(state) {
    jobs.delete(state.control);
    state.label.classList.remove('is-type-running');
    state.glyphs.forEach((glyph, index) => {
      glyph.textContent = state.letters[index];
      glyph.removeAttribute('style');
    });
  }

  function tick(now) {
    for (const job of jobs.values()) {
      const { state, start, delay, flash, reveal } = job;
      const elapsed = now - start;
      if (elapsed >= flash + (state.glyphs.length - 1) * delay + 35) { finish(state); continue; }
      const step = Math.floor(elapsed / (1000 / 60));
      if (step === job.step) continue;
      job.step = step;
      state.glyphs.forEach((glyph, index) => {
        const local = elapsed - index * delay;
        if (local < 0) {
          glyph.style.opacity = reveal ? '0' : '1';
          glyph.textContent = state.letters[index];
        } else if (local >= flash) {
          glyph.style.opacity = '1';
          glyph.textContent = state.letters[index];
        } else {
          const pool = /[\u3400-\u9fff]/.test(state.letters[index]) ? film : latin;
          glyph.style.opacity = step % 5 === 0 ? '.55' : '1';
          glyph.textContent = pool[Math.floor(Math.random() * pool.length)];
        }
      });
    }
    frame = jobs.size ? requestAnimationFrame(tick) : 0;
  }

  function play(state, reveal = false) {
    finish(state);
    if (reducedMotion.matches || !state.control.getClientRects().length) return;
    // Fixed character advances prevent random glyph widths from moving rows or images.
    const widths = state.glyphs.map(glyph => glyph.getBoundingClientRect().width);
    state.label.classList.add('is-type-running');
    state.glyphs.forEach((glyph, index) => {
      glyph.style.width = `${widths[index]}px`;
      glyph.style.opacity = reveal ? '0' : '1';
    });
    const delay = reveal ? Math.max(6, Math.min(28, 440 / Math.max(1, state.glyphs.length - 1))) : 32;
    jobs.set(state.control, { state, start: performance.now(), delay, flash: reveal ? 135 : 200, reveal, step: -1 });
    if (!frame) frame = requestAnimationFrame(tick);
  }

  for (const control of document.querySelectorAll('.filters button, .house-light-toggle')) {
    const state = prepare(control, true);
    if (!state) continue;
    control.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') play(state); });
    control.addEventListener('focusin', () => play(state));
    control.addEventListener('pointerleave', () => finish(state));
    control.addEventListener('focusout', () => finish(state));
  }

  const hoverLabels = '.archive-list .index-title, .exhibition-page :is(h1, h2, .exhibition-archive-link, figcaption a), .exhibition-directory a > span:first-child, .index-bar .archive-view-switch button .masthead-label, .diagram-toolbar a, .diagram-toolbar h1, .detail .back';
  for (const control of document.querySelectorAll(hoverLabels)) {
    const textOnly = !control.matches('.archive-list .index-title');
    if (textOnly && ![...control.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())) continue;
    const parentLink = control.closest('.exhibition-directory a');
    if (parentLink) parentLink.setAttribute('aria-label', control.textContent.trim());
    const trigger = parentLink || control.closest('.archive-view-switch button') || control;
    const start = () => play(prepare(control, textOnly));
    const stop = () => {
      const state = labels.get(control);
      if (state) finish(state);
    };
    trigger.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') start(); });
    trigger.addEventListener('focusin', start);
    trigger.addEventListener('pointerleave', stop);
    trigger.addEventListener('focusout', stop);
  }

  const records = [...document.querySelectorAll('.archive-list .record')];
  if (!records.length) return;
  let observer;
  function watchRecords() {
    observer?.disconnect();
    const header = document.querySelector('.cinema-masthead').getBoundingClientRect().height;
    const strip = document.querySelector('.index-bar').getBoundingClientRect().height;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const record = entry.target;
        if (!entry.isIntersecting) {
          for (const title of record.querySelectorAll('.index-title')) {
            const state = labels.get(title);
            if (state && jobs.has(title)) finish(state);
          }
          continue;
        }
        if (seen.has(record)) continue;
        const title = [...record.querySelectorAll('.index-title')].find(element => element.getClientRects().length);
        if (!title) continue;
        seen.add(record);
        record.dataset.typeEntered = 'true';
        play(prepare(title), true);
      }
    }, { rootMargin: `-${Math.ceil(header + strip)}px 0px -110px 0px`, threshold: 0.01 });
    records.forEach(record => observer.observe(record));
  }
  document.fonts.ready.then(watchRecords);
  let resizeFrame;
  window.addEventListener('resize', () => {
    for (const job of [...jobs.values()]) finish(job.state);
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(watchRecords);
  });
  reducedMotion.addEventListener('change', () => {
    for (const job of [...jobs.values()]) finish(job.state);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) for (const job of [...jobs.values()]) finish(job.state);
  });
})();
