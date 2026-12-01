(() => {
  const root = document.querySelector('.archive-timeline');
  const data = JSON.parse(document.querySelector('#screening-data').textContent).cases;
  const all = Object.entries(data).map(([id, item]) => ({ id, ...item }));
  const dated = all.filter(item => item.year !== null);
  const minimum = Math.floor(Math.min(...dated.map(item => item.year)) / 10) * 10;
  const maximum = Math.max(...dated.map(item => Math.max(item.year, item.time?.end ?? item.year)));
  const field = root.querySelector('.timeline-dot-field');
  const status = root.querySelector('.timeline-status');
  const yearForm = root.querySelector('.timeline-year-form');
  const yearInput = yearForm.querySelector('input');
  const yearNav = root.querySelector('.timeline-year-nav');
  const previousYear = yearNav.querySelector('[data-time-prev-year]');
  const nextYear = yearNav.querySelector('[data-time-next-year]');
  const preview = root.querySelector('.timeline-dot-preview');
  const track = root.querySelector('.timeline-brush-track');
  const windowBox = root.querySelector('.timeline-brush-window');
  const startInput = root.querySelector('[data-time-start-input]');
  const endInput = root.querySelector('[data-time-end-input]');
  const startHandle = root.querySelector('[data-time-handle="start"]');
  const endHandle = root.querySelector('[data-time-handle="end"]');
  const body = root.querySelector('.timeline-brush-body');
  const undated = root.querySelector('.timeline-undated');
  const details = root.querySelector('.timeline-zoom-details');
  const reelStage = details.querySelector('.timeline-reel-stage');
  const reel = reelStage.querySelector('.timeline-reel');
  const reelTrack = reel.querySelector('.timeline-reel-track');
  const reelCaption = details.querySelector('.timeline-reel-caption');
  const reelMeta = reelCaption.querySelector('.timeline-reel-meta');
  const reelTitle = reelCaption.querySelector('.timeline-reel-title');
  const reelSteps = [...reelCaption.querySelectorAll('[data-reel-step]')];
  let visible = all;
  let start = Math.max(minimum, 1800);
  let end = maximum;
  let selectedYear = null;
  let guidePointer = null;
  let drag;
  let pendingFrame;
  let settleTimer;
  let detailKey = '';
  let reelItems = [];
  let reelIndex = -1;
  let reelFrame;
  let reelDrag;
  let didDragReel = false;
  let previewId;
  let previewTimer;
  const eventNodes = new Map();
  const previousRows = new Map();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const baseline = 258;
  const axisInset = 25;
  const axisWidth = 1150;
  yearInput.min = minimum;
  yearInput.max = maximum;
  field.setAttribute('viewBox', '0 0 1200 ' + (baseline + 34));
  field.setAttribute('preserveAspectRatio', 'none');
  const yearGuide = svg('path', { class: 'timeline-year-guide', 'aria-hidden': 'true' });
  field.append(yearGuide, svg('path', { d: 'M25 ' + baseline + 'H1175', stroke: '#454545', fill: 'none' }));
  const ticks = Array.from({ length: 7 }, (_, index) => {
    const x = 25 + index / 6 * 1150;
    field.append(svg('path', { d: 'M' + x + ' ' + baseline + 'v6', stroke: '#777' }));
    const label = svg('text', { x, y: baseline + 27, fill: '#aaa', 'font-size': 13, 'text-anchor': index === 0 ? 'start' : index === 6 ? 'end' : 'middle' });
    field.append(label);
    return label;
  });
  for (const item of dated) {
    const link = svg('a', { href: item.href, 'data-screen-case': item.id, 'aria-label': timeLabel(item) + '，' + item.title + '，' + item.category, 'aria-controls': 'case-viewer', 'aria-haspopup': 'dialog', class: 'timeline-event is-hidden' + (item.time ? ' timeline-period' : ''), tabindex: -1 });
    const hit = svg('rect', { x: -10, y: -9, width: 20, height: 18, fill: 'transparent' });
    link.append(hit);
    let line, leftEdge, rightEdge;
    if (item.time) {
      line = svg('path', { class: 'timeline-period-line' + (item.time.approximate ? ' is-approximate' : '') });
      leftEdge = svg('path', { d: 'M4 -4l-4 4 4 4', class: 'timeline-period-edge' });
      rightEdge = svg('path', { class: 'timeline-period-edge' });
      link.append(line, leftEdge, rightEdge);
    }
    let marker;
    if (item.category === '放映机器') marker = svg('rect', { x: -3.5, y: -3.5, width: 7, height: 7 });
    else if (item.category === '银幕') marker = svg('circle', { cx: 0, cy: 0, r: 3.5 });
    else marker = svg('path', { d: 'M0 -3.5l3.5 7h-7z' });
    marker.classList.add('timeline-event-mark');
    link.append(marker);
    field.append(link);
    eventNodes.set(item.id, { link, hit, marker, line, leftEdge, rightEdge });
  }
  const guideLabel = svg('text', { class: 'timeline-year-label', y: baseline - 7, 'aria-hidden': 'true' });
  const ruler = svg('rect', { class: 'timeline-ruler', x: 0, y: baseline, width: 1200, height: 34, fill: 'transparent', 'aria-hidden': 'true' });
  const guideHit = svg('path', { fill: 'none', stroke: 'transparent', 'stroke-width': 14,
    'vector-effect': 'non-scaling-stroke', 'aria-hidden': 'true' });
  guideHit.style.cursor = 'ew-resize';
  field.append(guideLabel, ruler, guideHit);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function svg(tag, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }
  function yearLabel(year) {
    return year < 0 ? '公元前' + Math.abs(year) : String(year);
  }
  function timeLabel(item) {
    if (!item.time) {
      const approximate = /约\s*(?:公元前)?\s*\d|\d{4}(?:\s*年代|s\b|年?前后)/.test(item.date);
      return (approximate ? '近似年份 / ' : '年份 / ') + yearLabel(item.year);
    }
    return (item.time.approximate ? '近似时段 / ' : '时段 / ') + yearLabel(item.year) + '—' + (item.time.ongoing ? '持续中' : yearLabel(item.time.end));
  }
  function lastYear(item) {
    return item.time ? item.time.end ?? maximum : item.year;
  }
  function caseLink(item) {
    const link = element('a', 'timeline-case');
    link.href = item.href;
    link.dataset.screenCase = item.id;
    link.setAttribute('aria-label', '放映' + item.title);
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', 'case-viewer');
    const image = element('img', '');
    image.src = item.src;
    image.alt = '';
    image.loading = 'lazy';
    link.append(image, element('strong', '', item.title));
    if (item.year !== null) link.append(element('span', 'timeline-kind', timeLabel(item)));
    link.append(element('span', 'timeline-date', item.date || '原记录未标明确年'), element('span', 'timeline-date', item.category));
    return link;
  }
  function selectRange(first, last, deferred = false) {
    start = Math.max(minimum, Math.min(maximum - 4, first));
    end = Math.max(start + 4, Math.min(maximum, last));
    if (deferred) queuePaint();
    else paint();
  }
  function moveRange(delta) {
    const shift = Math.max(minimum - start, Math.min(maximum - end, delta));
    selectRange(start + shift, end + shift);
  }
  function yearX(year) {
    return axisInset + (year - start) / (end - start) * axisWidth;
  }
  function yearAtPointer(event) {
    const bounds = field.getBoundingClientRect();
    const ratio = ((event.clientX - bounds.left) / bounds.width * 1200 - axisInset) / axisWidth;
    return Math.round(start + Math.max(0, Math.min(1, ratio)) * (end - start));
  }
  function paintGuide() {
    const year = selectedYear ?? Math.ceil(start);
    const active = year !== null && year >= start && year <= end;
    yearGuide.style.display = guideLabel.style.display = guideHit.style.display = active ? '' : 'none';
    if (!active) return;
    const x = yearX(year);
    const atEnd = x > 1000;
    yearGuide.classList.add('is-selected');
    const path = 'M' + x + ' 20V' + baseline;
    yearGuide.setAttribute('d', path);
    guideHit.setAttribute('d', path);
    guideLabel.setAttribute('x', x + (atEnd ? -7 : 7));
    guideLabel.setAttribute('text-anchor', atEnd ? 'end' : 'start');
    guideLabel.textContent = yearLabel(year);
  }
  function selectYear(year) {
    if (!Number.isInteger(year) || year < minimum || year > maximum) return;
    clearTimeout(settleTimer);
    root.classList.remove('is-interacting');
    selectedYear = year;
    yearInput.value = year;
    const shift = year < start ? year - start : year > end ? year - end : 0;
    if (shift) moveRange(shift);
    else paint();

    const scroll = field.parentElement;
    const x = yearX(year) / 1200 * field.clientWidth;
    if (x < scroll.scrollLeft || x > scroll.scrollLeft + scroll.clientWidth) {
      scroll.scrollLeft = x - scroll.clientWidth / 2;
    }
  }
  function clearYearFocus() {
    selectedYear = null;
    yearInput.value = '';
  }
  function showPreview(id) {
    if (root.classList.contains('is-interacting') || eventNodes.get(id).link.getAttribute('aria-hidden') === 'true' || (id === previewId && !preview.hidden)) return;
    previewId = id;
    const item = data[id];
    preview.querySelector('img').src = item.src;
    preview.querySelector('img').alt = item.title;
    preview.querySelector('h3').textContent = item.title;
    preview.querySelector('.timeline-preview-year').textContent = timeLabel(item) + ' / ' + item.category;
    preview.querySelector('.timeline-preview-date').textContent = item.date;
    preview.hidden = false;
    if (!reducedMotion.matches) {
      preview.getAnimations().forEach(animation => animation.cancel());
      preview.animate([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 160, easing: 'ease-out' });
    }
    field.querySelectorAll('.is-current').forEach(node => node.classList.remove('is-current'));
    eventNodes.get(id).link.classList.add('is-current');
  }
  function filmFrame(item) {
    const frame = element('a', 'timeline-frame');
    frame.href = item.href;
    frame.dataset.screenCase = item.id;
    frame.setAttribute('aria-label', '放映' + item.title + '，' + timeLabel(item) + '，' + item.category);
    frame.setAttribute('aria-haspopup', 'dialog');
    frame.setAttribute('aria-controls', 'case-viewer');
    frame.draggable = false;
    frame.tabIndex = -1;
    const image = element('img', '');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.draggable = false;
    image.src = item.src;
    frame.append(image);
    return frame;
  }
  function setReelFrame(index) {
    if (index === reelIndex || !reelItems[index]) return;
    const lastFrame = reelTrack.children[reelIndex];
    if (lastFrame) {
      lastFrame.removeAttribute('aria-current');
      lastFrame.tabIndex = -1;
      eventNodes.get(reelItems[reelIndex].id).link.classList.remove('is-reel-frame');
    }
    reelIndex = index;
    const item = reelItems[index];
    const frame = reelTrack.children[index];
    frame.setAttribute('aria-current', 'true');
    frame.tabIndex = 0;
    eventNodes.get(item.id).link.classList.add('is-reel-frame');
    const [kind, date] = timeLabel(item).split(' / ');
    const relation = selectedYear === null ? '' : item.year === selectedYear ? ' · 定位于该年' : ' · 从更早延续至该年';
    reelMeta.textContent = (kind.startsWith('近似') ? '约 ' : '') + date + ' · ' + item.category + relation;
    reelTitle.textContent = item.title;
    reelSteps[0].disabled = index === 0;
    reelSteps[1].disabled = index === reelItems.length - 1;
  }
  function moveReel(index, behavior = 'instant') {
    const frame = reelTrack.children[index];
    if (!frame || !reel.clientWidth) return;
    reel.scrollTo({ left: frame.offsetLeft + (frame.offsetWidth - reel.clientWidth) / 2, behavior: reducedMotion.matches ? 'instant' : behavior });
  }
  function nearestReelFrame() {
    if (reelItems.length < 2) return 0;
    const [first, second] = reelTrack.children;
    const center = reel.scrollLeft + reel.clientWidth / 2;
    const spacing = second.offsetLeft - first.offsetLeft;
    if (spacing <= 0) return reelIndex;
    return Math.max(0, Math.min(reelItems.length - 1, Math.round((center - first.offsetLeft - first.offsetWidth / 2) / spacing)));
  }
  function renderDetails(matches, atYear, carried) {
    const hasYear = selectedYear !== null;
    const cards = hasYear ? [...atYear, ...carried] : matches;
    const key = selectedYear + ':' + cards.map(item => item.id).join('|');
    details.setAttribute('aria-busy', 'false');
    yearNav.hidden = !hasYear;
    if (hasYear) {
      const years = visible.filter(item => item.year !== null).map(item => item.year);
      for (const [control, target, arrow, label] of [
        [previousYear, Math.max(...years.filter(year => year < selectedYear)), '←', '上一处记录'],
        [nextYear, Math.min(...years.filter(year => year > selectedYear)), '→', '下一处记录']
      ]) {
        const available = Number.isFinite(target);
        control.disabled = !available;
        control.dataset.year = available ? target : '';
        control.textContent = available ? (control === previousYear ? arrow + ' ' + yearLabel(target) : yearLabel(target) + ' ' + arrow) : arrow;
        control.setAttribute('aria-label', available ? label + '，' + yearLabel(target) : label);
      }
    }
    if (key === detailKey) return;
    const sameFocus = detailKey.startsWith(selectedYear + ':');
    detailKey = key;
    const lastItem = reelItems[reelIndex];
    if (lastItem) eventNodes.get(lastItem.id).link.classList.remove('is-reel-frame');
    reelIndex = -1;
    reelItems = cards;
    details.querySelector('h2').textContent = hasYear ? yearLabel(selectedYear) + ' 年' : '年代胶片 / Filmstrip';
    reelStage.hidden = reelCaption.hidden = !cards.length;
    details.querySelector('.timeline-empty').hidden = !!cards.length;
    reelTrack.replaceChildren(...cards.map(filmFrame));
    const index = Math.max(0, sameFocus && lastItem ? cards.findIndex(item => item.id === lastItem.id) : 0);
    setReelFrame(index);
    moveReel(index);
    paintGuide();
  }
  function beginInteraction() {
    clearTimeout(settleTimer);
    clearTimeout(previewTimer);
    paintGuide();
    preview.hidden = true;
    if (previewId) eventNodes.get(previewId).link.classList.remove('is-current');
    previewId = undefined;
    root.classList.add('is-interacting');
    details.setAttribute('aria-busy', 'true');
  }
  function queuePaint() {
    if (pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => { pendingFrame = undefined; paint(); });
  }
  function paint() {
    const interacting = root.classList.contains('is-interacting');
    if (!interacting && selectedYear !== null && (selectedYear < start || selectedYear > end)) clearYearFocus();
    const matches = visible.filter(item => item.year !== null && item.year <= end && lastYear(item) >= start).sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
    const hasYear = selectedYear !== null;
    const atYear = hasYear ? matches.filter(item => item.year === selectedYear) : [];
    const carried = hasYear ? matches.filter(item => item.year < selectedYear && lastYear(item) >= selectedYear) : [];
    const focused = new Set([...atYear, ...carried].map(item => item.id));
    const rows = [];
    const positions = matches.map(item => {
      const x = yearX(Math.max(start, item.year));
      const x2 = yearX(Math.min(end, lastYear(item)));
      const prior = previousRows.get(item.id);
      let row = prior !== undefined && prior <= Math.max(4, Math.ceil(matches.length / 3)) && x - (rows[prior] ?? -Infinity) >= 22 ? prior : rows.findIndex(last => last === undefined || x - last >= 22);
      if (row < 0) row = rows.length;
      rows[row] = x2;
      previousRows.set(item.id, row);
      return { item, x, x2, row };
    });
    const rowSpacing = Math.min(17, (baseline - 48) / Math.max(1, rows.length - 1));
    const size = Math.min(7, Math.max(3, rowSpacing * .7));
    ticks.forEach((tick, index) => { tick.textContent = yearLabel(index === 0 ? Math.ceil(start) : index === 6 ? Math.floor(end) : Math.round(start + index / 6 * (end - start))); });
    const ids = new Set(matches.map(item => item.id));
    eventNodes.forEach(({ link }, id) => {
      const active = ids.has(id);
      link.classList.toggle('is-hidden', !active);
      link.classList.toggle('is-outside-year', hasYear && !focused.has(id));
      link.setAttribute('tabindex', active ? '0' : '-1');
      link.setAttribute('aria-hidden', String(!active));
    });
    for (const { item, x, x2, row } of positions) {
      const y = baseline - 18 - row * rowSpacing;
      const { link, hit, marker, line, leftEdge, rightEdge } = eventNodes.get(item.id);
      link.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      const hitHeight = Math.min(18, rowSpacing);
      hit.setAttribute('y', -hitHeight / 2);
      hit.setAttribute('width', x2 - x + 20);
      hit.setAttribute('height', hitHeight);
      if (item.time) {
        const width = x2 - x;
        line.setAttribute('d', 'M0 0H' + width);
        leftEdge.style.display = item.year < start ? '' : 'none';
        rightEdge.setAttribute('d', item.time.ongoing || lastYear(item) > end ? 'M' + (width - 4) + ' -4l4 4-4 4' : 'M' + width + ' -3v6');
      }
      marker.style.display = item.year >= start ? '' : 'none';
      marker.setAttribute('transform', 'scale(' + size / 7 + ')');
    }
    const statusText = hasYear ? yearLabel(selectedYear) + ' · ' + atYear.length + ' records / 本年 · ' + carried.length + ' ongoing / 延续' : matches.length + ' cases / ' + visible.filter(item => item.year !== null).length + ' dated records';
    if (status.textContent !== statusText) status.textContent = statusText;
    paintGuide();
    if (!interacting) renderDetails(matches, atYear, carried);
    windowBox.style.left = (start - minimum) / (maximum - minimum) * 100 + '%';
    windowBox.style.width = (end - start) / (maximum - minimum) * 100 + '%';
    const displayStart = Math.round(start);
    const displayEnd = Math.max(displayStart + 4, Math.round(end));
    for (const [handle, value, low, high] of [[startHandle, displayStart, minimum, displayEnd - 4], [endHandle, displayEnd, displayStart + 4, maximum]]) {
      handle.setAttribute('aria-valuemin', Math.ceil(low));
      handle.setAttribute('aria-valuemax', Math.floor(high));
      handle.setAttribute('aria-valuenow', Math.round(value));
      handle.setAttribute('aria-valuetext', yearLabel(Math.round(value)));
    }
    startInput.min = minimum;
    startInput.max = displayEnd - 4;
    endInput.min = displayStart + 4;
    endInput.max = maximum;
    startInput.value = displayStart;
    endInput.value = displayEnd;
  }
  reel.addEventListener('scroll', () => {
    if (reelFrame) return;
    reelFrame = requestAnimationFrame(() => {
      reelFrame = undefined;
      if (reel.clientWidth) setReelFrame(nearestReelFrame());
    });
  }, { passive: true });
  new ResizeObserver(() => moveReel(reelIndex)).observe(reel);
  let reelVisible = false;
  let direction = 1;
  let position = 0;
  let boost = 0;
  let previous = 0;
  function animateReel(now) {
    if (!reelVisible) return;
    const dt = previous ? Math.min(now - previous, 32) / 1000 : 0;
    previous = now;
    const speed = boost;
    boost *= Math.exp(-dt / .24);
    if (!document.hidden && !reelDrag && reelItems.length > 1 &&
        (Math.abs(speed) > 2 || (!reducedMotion.matches &&
          !reel.matches(':focus-within') && !reelCaption.matches(':focus-within')))) {
      if (Math.abs(reel.scrollLeft - position) > 1) position = reel.scrollLeft;
      const limit = reel.scrollWidth - reel.clientWidth;
      if (position >= limit - 1) direction = -1;
      else if (position <= 1) direction = 1;
      position = Math.max(0, Math.min(limit, position + dt * (direction * 80 + speed)));
      reel.scrollLeft = position;
    }
    motionFrame = requestAnimationFrame(animateReel);
  }
  let motionFrame;
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(motionFrame);
    previous = 0;
    reelVisible = entry.isIntersecting;
    if (reelVisible) motionFrame = requestAnimationFrame(animateReel);
    else boost = 0;
  }).observe(reel);
  reel.addEventListener('wheel', event => {
    if (event.ctrlKey || reelItems.length < 2 || reelDrag) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta || (delta < 0 && reel.scrollLeft <= 0) ||
        (delta > 0 && reel.scrollLeft >= reel.scrollWidth - reel.clientWidth - 1)) return;
    event.preventDefault();
    boost = Math.sign(delta) * Math.min(1200, Math.max(240, Math.abs(delta) * 7));
  }, { passive: false });
  reel.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const last = reelItems.length - 1;
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? last : Math.max(0, Math.min(last, reelIndex + (event.key === 'ArrowRight' ? 1 : -1)));
    moveReel(index);
    setReelFrame(index);
    if (event.target.closest('.timeline-frame')) reelTrack.children[index]?.focus({ preventScroll: true });
  });
  for (const control of reelSteps) {
    control.addEventListener('click', () => moveReel(reelIndex + Number(control.dataset.reelStep), 'smooth'));
  }
  reel.addEventListener('pointerdown', event => {
    if (!reelDrag) didDragReel = false;
    if (event.pointerType !== 'mouse' || event.button !== 0 || reelItems.length < 2) return;
    reelDrag = { pointer: event.pointerId, x: event.clientX, scroll: reel.scrollLeft };
  });
  window.addEventListener('pointermove', event => {
    if (event.pointerId !== reelDrag?.pointer) return;
    const delta = event.clientX - reelDrag.x;
    if (!didDragReel) {
      if (Math.abs(delta) < 6) return;
      didDragReel = true;
      reel.classList.add('is-dragging');
      reel.setPointerCapture(event.pointerId);
    }
    reel.scrollLeft = reelDrag.scroll - delta;
  });
  function finishReelDrag(event) {
    if (event.pointerId !== reelDrag?.pointer) return;
    reelDrag = undefined;
    if (!didDragReel) return;
    const index = nearestReelFrame();
    reel.classList.remove('is-dragging');
    moveReel(index, 'smooth');
  }
  window.addEventListener('pointerup', finishReelDrag);
  window.addEventListener('pointercancel', finishReelDrag);
  reel.addEventListener('click', event => {
    if (!didDragReel || !event.detail) return;
    didDragReel = false;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });
  ruler.addEventListener('click', event => selectYear(yearAtPointer(event)));
  guideHit.addEventListener('pointerdown', event => {
    if (event.button !== 0 || guidePointer !== null) return;
    event.preventDefault();
    event.stopPropagation();
    guidePointer = event.pointerId;
    guideHit.setPointerCapture(event.pointerId);
  });
  guideHit.addEventListener('pointermove', event => {
    if (guidePointer !== event.pointerId) return;
    const year = yearAtPointer(event);
    if (year !== selectedYear) selectYear(year);
  });
  guideHit.addEventListener('lostpointercapture', event => {
    if (guidePointer === event.pointerId) guidePointer = null;
  });
  yearForm.addEventListener('submit', event => {
    event.preventDefault();
    selectYear(yearInput.valueAsNumber);
  });
  for (const control of [previousYear, nextYear]) {
    control.addEventListener('click', () => {
      selectYear(Number(control.dataset.year));
      if (control.disabled) details.querySelector('h2').focus({ preventScroll: true });
    });
  }
  function refresh() {
    previousRows.clear();
    const overview = root.querySelector('.timeline-overview');
    overview.replaceChildren();
    const bins = Array.from({ length: 100 }, () => 0);
    visible.filter(item => item.year !== null).forEach(item => {
      const bin = Math.min(99, Math.floor((item.year - minimum) / (maximum - minimum) * 100));
      bins[bin]++;
    });
    const peak = Math.max(1, ...bins);
    bins.forEach((count, index) => {
      if (!count) return;
      const h = 5 + count / peak * 59;
      overview.append(svg('rect', { x: index * 12, y: 70 - h, width: 8, height: h, fill: '#666' }));
    });
    const others = visible.filter(item => item.year === null);
    undated.hidden = !others.length;
    undated.querySelector('summary').textContent = '其他年代记录 / ' + others.length + '件';
    undated.querySelector('.timeline-case-grid').replaceChildren(...others.map(caseLink));
    paint();
  }
  field.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const link = event.target.closest('[data-screen-case]');
    clearTimeout(previewTimer);
    if (link) previewTimer = setTimeout(() => showPreview(link.dataset.screenCase), 65);
  });
  field.addEventListener('focusin', event => {
    const link = event.target.closest('[data-screen-case]');
    if (link) showPreview(link.dataset.screenCase);
  });
  field.addEventListener('pointerleave', () => {
    clearTimeout(previewTimer);
    if (!field.contains(document.activeElement)) preview.hidden = true;
  });
  track.addEventListener('pointerdown', event => {
    const control = event.target.closest('.timeline-brush-handle, .timeline-brush-body');
    if (!control || event.button !== 0) return;
    event.preventDefault();
    beginInteraction();
    control.focus({ preventScroll: true });
    drag = { control, pointer: event.pointerId, x: event.clientX, start, end, width: track.getBoundingClientRect().width, field: false };
    control.setPointerCapture(event.pointerId);
  });
  field.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target === ruler || event.target.closest('[data-screen-case]')) return;
    event.preventDefault();
    beginInteraction();
    drag = { control: field, pointer: event.pointerId, x: event.clientX, start, end, width: field.getBoundingClientRect().width, field: true };
    field.setPointerCapture(event.pointerId);
  });
  function moveDrag(event) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const delta = (event.clientX - drag.x) / drag.width * (drag.field ? -(drag.end - drag.start) : maximum - minimum);
    if (drag.control === startHandle) start = Math.max(minimum, Math.min(drag.end - 4, drag.start + delta));
    else if (drag.control === endHandle) end = Math.max(drag.start + 4, Math.min(maximum, drag.end + delta));
    else {
      const shift = Math.max(minimum - drag.start, Math.min(maximum - drag.end, delta));
      start = drag.start + shift;
      end = drag.end + shift;
    }
    queuePaint();
  }
  track.addEventListener('pointermove', moveDrag);
  field.addEventListener('pointermove', moveDrag);
  function settle() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (drag) return;
      start = Math.max(minimum, Math.min(maximum - 4, Math.round(start)));
      end = Math.max(start + 4, Math.min(maximum, Math.round(end)));
      root.classList.remove('is-interacting');
      paint();
    }, reducedMotion.matches ? 0 : 130);
  }
  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    drag = undefined;
    cancelAnimationFrame(pendingFrame);
    pendingFrame = undefined;
    paint();
    settle();
  }
  track.addEventListener('pointerup', finishDrag);
  track.addEventListener('pointercancel', finishDrag);
  track.addEventListener('lostpointercapture', finishDrag);
  field.addEventListener('pointerup', finishDrag);
  field.addEventListener('pointercancel', finishDrag);
  field.addEventListener('lostpointercapture', finishDrag);
  field.addEventListener('wheel', event => {
    if (drag) return;
    event.preventDefault();
    beginInteraction();
    const width = field.getBoundingClientRect();
    const span = end - start;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      const shift = Math.max(minimum - start, Math.min(maximum - end, event.deltaX / width.width * span));
      selectRange(start + shift, end + shift, true);
    } else {
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 440 : 1);
      const ratio = Math.max(0, Math.min(1, ((event.clientX - width.left) / width.width * 1200 - 25) / 1150));
      const nextSpan = Math.max(4, Math.min(maximum - minimum, span * Math.exp(Math.max(-.4, Math.min(.4, delta * (event.ctrlKey ? .01 : .002))))));
      const anchor = start + ratio * span;
      const first = Math.max(minimum, Math.min(maximum - nextSpan, anchor - ratio * nextSpan));
      selectRange(first, first + nextSpan, true);
    }
    settle();
  }, { passive: false });
  for (const control of [startHandle, endHandle, body]) {
    control.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const delta = (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 10 : 1);
      if (control === startHandle) selectRange(event.key === 'Home' ? minimum : event.key === 'End' ? end - 4 : start + delta, end);
      else if (control === endHandle) selectRange(start, event.key === 'Home' ? start + 4 : event.key === 'End' ? maximum : end + delta);
      else moveRange(event.key === 'Home' ? minimum - start : event.key === 'End' ? maximum - end : delta);
    });
  }
  startInput.addEventListener('change', () => {
    if (Number.isFinite(startInput.valueAsNumber)) selectRange(Math.min(end - 4, startInput.valueAsNumber), end);
    else paint();
  });
  endInput.addEventListener('change', () => {
    if (Number.isFinite(endInput.valueAsNumber)) selectRange(start, endInput.valueAsNumber);
    else paint();
  });
  root.querySelector('[data-time-fit]').addEventListener('click', () => {
    clearYearFocus();
    selectRange(minimum, maximum);
  });
  const extents = root.querySelector('.timeline-brush-extents');
  extents.firstElementChild.textContent = yearLabel(minimum);
  extents.lastElementChild.textContent = yearLabel(maximum);
  document.addEventListener('archive:filters', event => {
    const ids = new Set(event.detail);
    visible = all.filter(item => ids.has(item.id));
    refresh();
  });
  const ids = new Set([...document.querySelectorAll('.record:not([hidden])')].map(record => record.dataset.caseId));
  visible = all.filter(item => ids.has(item.id));
  refresh();
})();
