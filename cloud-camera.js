function createCloudCamera(field, stage, onChange, onCancel) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const state = { x: 1000, y: 700, zoom: 1 };
  const pointers = new Map();
  let worldBounds = { left: -150, right: 2150, top: -150, bottom: 1550 };
  let animation, gesture, suppressUntil = 0;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  function box(zoom = state.zoom) {
    const rect = field.getBoundingClientRect();
    const width = 2200 / zoom;
    const height = width * (rect.height || 760) / (rect.width || 1200);
    return { x: state.x - width / 2, y: state.y - height / 2, width, height, rect };
  }
  function draw() {
    const b = box();
    field.setAttribute('viewBox', `${b.x} ${b.y} ${b.width} ${b.height}`);
    stage.dataset.zoom = state.zoom.toFixed(2);
    onChange?.(state.zoom);
  }
  function stop() { cancelAnimationFrame(animation); }
  function zoomBy(factor, clientX, clientY) {
    stop();
    const before = box();
    const px = clientX === undefined ? .5 : (clientX - before.rect.left) / before.rect.width;
    const py = clientY === undefined ? .5 : (clientY - before.rect.top) / before.rect.height;
    const worldX = before.x + px * before.width, worldY = before.y + py * before.height;
    state.zoom = clamp(state.zoom * factor, .18, 6);
    const after = box();
    state.x = worldX + (.5 - px) * after.width;
    state.y = worldY + (.5 - py) * after.height;
    draw();
  }
  function pan(dx, dy) {
    stop();
    const b = box();
    state.x = clamp(state.x - dx / (b.rect.width || 1200) * b.width, worldBounds.left - 300, worldBounds.right + 300);
    state.y = clamp(state.y - dy / (b.rect.height || 760) * b.height, worldBounds.top - 300, worldBounds.bottom + 300);
    draw();
  }
  function fit(bounds, animate = true) {
    stop();
    worldBounds = bounds;
    const rect = field.getBoundingClientRect();
    const aspect = (rect.width || 1200) / (rect.height || 760);
    const target = {
      x: (bounds.left + bounds.right) / 2,
      y: (bounds.top + bounds.bottom) / 2,
      zoom: clamp(Math.min(2200 / (bounds.right - bounds.left + 180), 2200 / aspect / (bounds.bottom - bounds.top + 180)), .18, 4.5),
    };
    if (!animate || reduced.matches || !rect.width) { Object.assign(state, target); draw(); return; }
    const from = { ...state }, start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / 580), ease = 1 - (1 - t) ** 3;
      for (const key of ['x', 'y', 'zoom']) state[key] = from[key] + (target[key] - from[key]) * ease;
      draw();
      if (t < 1) animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }
  field.addEventListener('wheel', event => {
    event.preventDefault();
    zoomBy(Math.exp(-clamp(event.deltaY, -120, 120) * .002), event.clientX, event.clientY);
  }, { passive: false });
  field.addEventListener('dragstart', event => event.preventDefault());
  field.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    stop();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) gesture = { x: event.clientX, y: event.clientY, active: false };
  });
  field.addEventListener('pointermove', event => {
    const old = pointers.get(event.pointerId);
    if (!old) return;
    const previous = [...pointers.values()];
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size > 1) {
      const next = [...pointers.values()];
      const distance = points => Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const before = distance(previous), after = distance(next);
      if (before > 0) zoomBy(after / before, (next[0].x + next[1].x) / 2, (next[0].y + next[1].y) / 2);
      gesture.active = true;
    } else {
      if (!gesture.active && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 6) return;
      gesture.active = true;
      pan(event.clientX - old.x, event.clientY - old.y);
    }
    event.preventDefault();
    field.setPointerCapture(event.pointerId);
    stage.classList.add('is-panning');
    suppressUntil = performance.now() + 350;
  });
  function release(event) {
    pointers.delete(event.pointerId);
    if (gesture?.active) suppressUntil = performance.now() + 350;
    if (!pointers.size) { gesture = undefined; stage.classList.remove('is-panning'); }
    else { const point = [...pointers.values()][0]; gesture = { ...point, active: true }; }
  }
  field.addEventListener('pointerup', release);
  field.addEventListener('pointercancel', release);
  field.addEventListener('pointerleave', event => { if (!field.hasPointerCapture(event.pointerId)) release(event); });
  field.addEventListener('click', event => {
    if (performance.now() < suppressUntil) { event.preventDefault(); event.stopPropagation(); }
  }, true);
  field.addEventListener('keydown', event => {
    const directions = { ArrowLeft: [55, 0], ArrowRight: [-55, 0], ArrowUp: [0, 55], ArrowDown: [0, -55] };
    if (directions[event.key]) { event.preventDefault(); pan(...directions[event.key]); }
    else if (['+', '=', '-', '_'].includes(event.key)) { event.preventDefault(); zoomBy(event.key === '-' || event.key === '_' ? .8 : 1.25); }
    else if (event.key === 'Escape') onCancel?.();
  });
  new ResizeObserver(draw).observe(stage);
  draw();
  return { fit, zoomBy };
}
