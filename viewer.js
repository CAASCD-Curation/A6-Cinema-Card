const viewer = document.querySelector('.viewer');
const auditorium = viewer.querySelector('.viewer-auditorium');
const title = viewer.querySelector('#viewer-title');
const stage = viewer.querySelector('.viewer-stage');
const projection = viewer.querySelector('.viewer-projection');
const caption = viewer.querySelector('.viewer-caption');
const frames = [...viewer.querySelectorAll('.viewer-frame img')];
const choices = [...viewer.querySelectorAll('.viewer-choice')];
const triggers = [...document.querySelectorAll('[data-open-image]')];
const previous = viewer.querySelector('.viewer-prev');
const next = viewer.querySelector('.viewer-next');
const controls = viewer.querySelector('.viewer-controls');
const toggle = viewer.querySelector('.viewer-toggle');
const reset = viewer.querySelector('.viewer-reset');
const framing = viewer.querySelector('.viewer-framing');
const viewfinder = viewer.querySelector('.viewer-viewfinder');
const cropBox = viewer.querySelector('.viewer-crop-box');
const sound = viewer.querySelector('.viewer-sound');
const fullscreen = viewer.querySelector('.viewer-fullscreen');
const programPanel = viewer.querySelector('.viewer-program');
const programTitle = viewer.querySelector('.viewer-program-title');
const caseLink = viewer.querySelector('.viewer-case-link');
const autoplay = viewer.querySelector('.viewer-autoplay');
const screeningData = document.querySelector('#screening-data');
const data = screeningData ? JSON.parse(screeningData.textContent) : {};
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const defaults = { machine: 'steady', screen: 'single', seat: 'middle' };
let items = [];
let program;
let itemLabel = '图';
let current = 0;
let requestedImage = 0;
let imageRun = 0;
let openRun = 0;
let opener;
let viewerMotion = [];
let changeover;
let imageCut;
let screenChange;
let queuedScreen;
let audio;
let playing = false;
let timer;
let playbackRun = 0;
let crop;
let framingSession;
let selectionDrag;
let choiceDrag;
let draggedChoice;
let dragGhost;
let suppressChoiceClickUntil = 0;
let suppressedChoice;
const dragType = 'application/x-cinema-setting';
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const screenRims = frames.map(image => {
  const panel = image.closest('.viewer-frame');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('viewer-screen-rim');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  path.setAttribute('d', rimContour(screenContour(getComputedStyle(panel).clipPath)));
  svg.append(path);
  panel.append(svg);
  return { panel, path };
});

function rimContour(contour) {
  return contour.map(([x, y], index) => `${index ? 'L' : 'M'}${x} ${y}`).join(' ') + ' Z';
}

function updateScreenRims() {
  screenRims.forEach(({ panel, path }) => {
    path.setAttribute('d', rimContour(screenContour(getComputedStyle(panel).clipPath)));
  });
}

function prepareImage(src) {
  const image = new Image();
  image.src = src;
  return image.decode().catch(() => {});
}

function displayImage(index) {
  settleScreenChange();
  if (framingSession) finishFraming(false, false);
  applyCrop();
  current = requestedImage = index;
  const item = items[current];
  frames.forEach(image => { image.src = item.src; });
  frames[0].alt = item.title;
  caption.textContent = `${itemLabel} ${current + 1} / ${items.length}`;
  if (program) {
    programTitle.textContent = item.title;
    caseLink.href = item.href;
  }
}

async function showImage(index) {
  const selected = requestedImage = (index + items.length) % items.length;
  const run = ++imageRun;
  await prepareImage(items[selected].src);
  if (run !== imageRun || !viewer.open || viewer.classList.contains('is-closing')) return false;
  imageCut?.cancel();
  displayImage(selected);
  if (!reducedMotion.matches) {
    imageCut = projection.animate([
      { clipPath: 'inset(0 1% 0 1%)', opacity: .92 },
      { clipPath: 'inset(0)', opacity: 1 }
    ], { duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)' });
  }
  return true;
}

function fadeProjection() {
  if (reducedMotion.matches) return;
  changeover?.cancel();
  changeover = projection.animate([
    { opacity: .48 },
    { opacity: 1 },
  ], { duration: 260, easing: 'ease-out' });
}

function screenLayout() {
  const panels = [...projection.children].filter(panel => panel.offsetWidth && panel.offsetHeight).map(panel => {
    const image = panel.querySelector('img');
    const style = getComputedStyle(panel);
    const picture = getComputedStyle(image);
    const border = parseFloat(style.borderLeftWidth);
    const width = parseFloat(picture.width);
    const height = parseFloat(picture.height);
    const naturalWidth = image.naturalWidth || width;
    const naturalHeight = image.naturalHeight || height;
    const fit = picture.objectFit === 'cover' ? Math.max : Math.min;
    const ratio = fit(width / naturalWidth, height / naturalHeight);
    const imageWidth = picture.objectFit === 'fill' ? width : naturalWidth * ratio;
    const imageHeight = picture.objectFit === 'fill' ? height : naturalHeight * ratio;
    const [x, y] = picture.objectPosition.split(' ').map(value => parseFloat(value) / 100);
    return {
      panel, image, border,
      x: panel.offsetLeft, y: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight,
      transform: style.transform, transformOrigin: style.transformOrigin,
      contour: screenContour(style.clipPath), backgroundColor: style.backgroundColor,
      borderColor: style.borderColor, boxShadow: style.boxShadow,
      picture: {
        x: (image.offsetLeft || 0) + (width - imageWidth) * x,
        y: (image.offsetTop || 0) + (height - imageHeight) * y,
        width: imageWidth, height: imageHeight, transform: picture.transform,
      },
    };
  });
  return { width: projection.offsetWidth, height: projection.offsetHeight, panels };
}

function screenContour(clipPath) {
  if (clipPath.startsWith('ellipse(')) {
    const steps = 64;
    return Array.from({ length: steps + 2 }, (_, index) => {
      const angle = Math.PI * (index <= steps / 2 ? index / (steps / 2) : (index - 1) / (steps / 2));
      return [50 - 49 * Math.cos(angle), 50 - 48 * Math.sin(angle)];
    });
  }
  const points = clipPath.startsWith('polygon(')
    ? clipPath.slice(8, -1).split(',').map(point => point.trim().split(/\s+/).map(parseFloat))
    : [[0, 0], [100, 0], [100, 100], [0, 100]];
  // Keep the same vertex count so the outline can interpolate between shapes.
  const middle = points.length / 2;
  return [points.slice(0, middle), points.slice(middle)].flatMap(edge => Array.from({ length: 33 }, (_, index) => {
    const position = index * (edge.length - 1) / 32;
    const start = Math.floor(position);
    const next = edge[Math.min(start + 1, edge.length - 1)];
    return edge[start].map((value, axis) => value + (next[axis] - value) * (position - start));
  }));
}

function splitScreenLayout(fewer, more) {
  if (fewer.length === more.length) return fewer;
  // Split each existing screen into tiles in the visual order of the larger layout.
  const ordered = more.map((rect, index) => ({ rect, index })).sort((a, b) => a.rect.x - b.rect.x || a.rect.y - b.rect.y);
  const tiles = [];
  fewer.forEach((base, group) => {
    const start = Math.ceil(group * more.length / fewer.length);
    const end = Math.ceil((group + 1) * more.length / fewer.length);
    const members = ordered.slice(start, end);
    const columns = [...new Set(members.map(({ rect }) => rect.x))];
    const width = base.width / columns.length;
    const [originX, originY] = base.transformOrigin.split(' ').map(parseFloat);
    columns.forEach((column, columnIndex) => {
      const rows = members.filter(({ rect }) => rect.x === column);
      const height = base.height / rows.length;
      const x = columnIndex * width;
      rows.forEach(({ index }, rowIndex) => {
        const y = rowIndex * height;
        tiles[index] = {
          ...base, x: base.x + x, y: base.y + y, width, height,
          border: 0, boxShadow: 'none',
          transformOrigin: `${originX - x}px ${originY - y}px`,
          contour: base.contour.map(([u, v]) => [(u * base.width - x * 100) / width, (v * base.height - y * 100) / height]),
          picture: { ...base.picture, x: base.picture.x + base.border - x, y: base.picture.y + base.border - y },
        };
      });
    });
  });
  return tiles;
}

function screenBox({ x, y, width, height }) {
  return { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` };
}

function screenPanelStyle(rect, clipped) {
  const { transform, transformOrigin, contour, backgroundColor, border, borderColor, boxShadow } = rect;
  const clipPath = clipped ? `polygon(${contour.map(([x, y]) => `${x}% ${y}%`).join(', ')})` : 'none';
  return { ...screenBox(rect), transform, transformOrigin, clipPath, backgroundColor, borderWidth: `${border}px`, borderColor, boxShadow };
}

function clearScreenChange() {
  const active = screenChange;
  screenChange = undefined;
  queuedScreen = undefined;
  if (!active) return;
  projection.dataset.screen = active.value;
  projection.classList.remove('is-morphing-screen');
  active.animations.forEach(animation => animation.cancel());
  updateScreenRims();
  stage.classList.remove('is-changing-screen');
}

function settleScreenChange() {
  const pending = queuedScreen;
  clearScreenChange();
  if (pending) choose('screen', pending, false);
}

reducedMotion.addEventListener('change', event => {
  if (!event.matches) return;
  settleScreenChange();
  cancelViewerMotion();
  changeover?.cancel();
});
window.addEventListener('resize', settleScreenChange);

function animateScreenChange(value) {
  changeover?.cancel();
  const previousValue = projection.dataset.screen;
  stage.classList.add('is-changing-screen');
  const before = screenLayout();
  projection.dataset.screen = value;
  const after = screenLayout();
  if (!before.panels.length || !after.panels.length) {
    stage.classList.remove('is-changing-screen');
    return;
  }

  const folding = before.panels.length > after.panels.length;
  const live = folding ? before.panels : after.panels;
  const start = folding ? before.panels : splitScreenLayout(before.panels, live);
  const end = folding ? splitScreenLayout(after.panels, live) : after.panels;
  if (folding) projection.dataset.screen = previousValue;
  projection.classList.add('is-morphing-screen');
  const timing = { duration: 580, easing: 'cubic-bezier(.36,.02,.20,1)', fill: 'both' };
  const bounds = ({ width, height }) => ({ width: `${width}px`, height: `${height}px` });
  const motion = projection.animate([bounds(before), bounds(after)], timing);
  const animations = [motion];
  const clipped = ['curve', 'skew', 'dome'].some(mode => mode === previousValue || mode === value);
  live.forEach(({ panel, image }, index) => {
    const from = start[index];
    const to = end[index];
    const paneMotion = [screenPanelStyle(from, clipped), screenPanelStyle(to, clipped)];
    if (value === 'seven') {
      // Settle the fan profile before the screen positions finish opening.
      paneMotion.splice(1, 0, { offset: .64, transform: to.transform, transformOrigin: to.transformOrigin });
    }
    animations.push(panel.animate(paneMotion, timing));
    const rim = panel.querySelector('.viewer-screen-rim path');
    animations.push(rim.animate([
      { d: `path("${rimContour(from.contour)}")` },
      { d: `path("${rimContour(to.contour)}")` },
    ], timing));
    const imageStyle = picture => from.picture.transform === to.picture.transform
      ? screenBox(picture) : { ...screenBox(picture), transform: picture.transform };
    animations.push(image.animate([imageStyle(from.picture), imageStyle(to.picture)], timing));
  });
  const active = screenChange = { value, animations };
  motion.finished.then(() => {
    if (screenChange !== active) return;
    const pending = queuedScreen;
    clearScreenChange();
    if (pending) choose('screen', pending);
  }, () => {});
}

function choose(group, value, transition = true) {
  if (framingSession) finishFraming(false, false);
  const isScreen = group === 'screen';
  const settings = isScreen ? projection.dataset : stage.dataset;
  if (isScreen && screenChange && transition && !reducedMotion.matches) {
    queuedScreen = screenChange.value === value ? undefined : value;
    return;
  }
  if (!isScreen) settleScreenChange();
  if (settings[group] === value) return;
  if (isScreen && transition && viewer.open && !reducedMotion.matches && projection.animate) {
    animateScreenChange(value);
  } else {
    settings[group] = value;
  }
  for (const choice of choices) {
    if (choice.dataset.setting === group) choice.setAttribute('aria-pressed', String(choice.dataset.value === value));
  }
  if (group === 'machine' && transition) fadeProjection();
  if (isScreen && !screenChange) updateScreenRims();
}

function setView(preset) {
  for (const [group, value] of Object.entries(defaults)) {
    choose(group, preset?.[0] === group ? preset[1] : value, false);
  }
}

function setPlaying(value) {
  clearTimeout(timer);
  const run = ++playbackRun;
  playing = value;
  autoplay.textContent = playing ? '暂停 / Pause' : current === items.length - 1 ? '重播 / Replay' : '继续放映 / Resume';
  caption.setAttribute('aria-live', playing ? 'off' : 'polite');
  if (!playing) return;

  frames[0].decode().catch(() => {}).then(() => {
    if (run !== playbackRun) return;
    timer = setTimeout(async () => {
      if (current === items.length - 1) {
        setPlaying(false);
        return;
      }
      const advanced = await showImage(current + 1);
      if (advanced && run === playbackRun) setPlaying(true);
    }, 7000);
  });
}

function turnPage(direction) {
  if (program) setPlaying(false);
  showImage(requestedImage + direction);
}

function showControls(expanded) {
  controls.hidden = !expanded;
  reset.hidden = !expanded && !crop;
  toggle.setAttribute('aria-expanded', String(expanded));
}

function stopSound() {
  const context = audio;
  audio = undefined;
  sound.setAttribute('aria-pressed', 'false');
  context?.close().catch(() => {});
}

function startSound() {
  const context = new AudioContext();
  audio = context;
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) {
    const phase = index % (context.sampleRate / 24) / (context.sampleRate / 24);
    samples[index] = (Math.random() * 2 - 1) * (.22 + .78 * Math.exp(-phase * 13));
  }
  const motor = context.createBufferSource();
  motor.buffer = buffer;
  motor.loop = true;
  const tone = context.createBiquadFilter();
  tone.type = 'bandpass';
  tone.frequency.value = 410;
  tone.Q.value = .65;
  const volume = context.createGain();
  volume.gain.setValueAtTime(0, context.currentTime);
  volume.gain.linearRampToValueAtTime(.12, context.currentTime + .25);
  motor.connect(tone).connect(volume).connect(context.destination);
  motor.start();
  sound.setAttribute('aria-pressed', 'true');
  context.resume().catch(() => {
    if (audio === context) stopSound();
  });
}

function pictureBounds(image) {
  const bounds = image.getBoundingClientRect();
  if (!image.naturalWidth || getComputedStyle(image).objectFit !== 'contain') return bounds;
  const scale = Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return { left: bounds.left + (bounds.width - width) / 2, top: bounds.top + (bounds.height - height) / 2, width, height };
}

function viewerAnchor(trigger, width, height) {
  const picture = trigger.querySelector('img, image');
  const bounds = picture ? pictureBounds(picture) : trigger.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  const halfWidth = picture ? bounds.width / 2 : Math.min(bounds.width / 2, 70);
  const halfHeight = picture ? bounds.height / 2 : 32;
  const left = clamp(x - halfWidth, 0, width);
  const right = clamp(x + halfWidth, 0, width);
  const top = clamp(y - halfHeight, 0, height);
  const bottom = clamp(y + halfHeight, 0, height);
  if (right - left >= 12 && bottom - top >= 12) return { left, top, right, bottom };
  return { left: width * .35, top: height * .37, right: width * .65, bottom: height * .63 };
}

function cancelViewerMotion() {
  viewerMotion.forEach(animation => animation.cancel());
  viewerMotion = [];
}

function animateViewer(anchor, closing = false) {
  const openPicture = { translate: '0px 0px', scale: '1' };
  const opacity = getComputedStyle(auditorium).opacity;
  const picture = getComputedStyle(projection);
  const currentPicture = { translate: picture.translate === 'none' ? openPicture.translate : picture.translate, scale: picture.scale === 'none' ? openPicture.scale : picture.scale };
  cancelViewerMotion();
  const target = projection.dataset.screen === 'single' && !crop ? pictureBounds(frames[0]) : projection.getBoundingClientRect();
  const closedPicture = {
    translate: `${(anchor.left + anchor.right) / 2 - target.left - target.width / 2}px ${(anchor.top + anchor.bottom) / 2 - target.top - target.height / 2}px`,
    scale: String(clamp(Math.min((anchor.right - anchor.left) / Math.max(1, target.width), (anchor.bottom - anchor.top) / Math.max(1, target.height)), .05, 1.3))
  };
  const timing = { duration: closing ? 240 : 340, easing: 'cubic-bezier(.22,.65,.32,1)', fill: closing ? 'both' : 'backwards' };
  viewerMotion = [
    auditorium.animate(closing ? [{ opacity }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], timing),
    projection.animate(closing ? [currentPicture, closedPicture] : [closedPicture, openPicture], timing)
  ];
  return Promise.allSettled(viewerMotion.map(animation => animation.finished));
}

async function hideViewer() {
  if (!viewer.open || viewer.classList.contains('is-closing')) return;
  viewer.classList.add('is-closing');
  imageRun++;
  imageCut?.cancel();
  clearScreenChange();
  if (framingSession) finishFraming(false, false);
  clearChoiceDrag();
  const trigger = opener;
  setPlaying(false);
  changeover?.cancel();
  stopSound();
  if (document.fullscreenElement === auditorium) await document.exitFullscreen().catch(() => {});
  if (!reducedMotion.matches && viewer.animate) {
    await animateViewer(viewerAnchor(trigger, viewer.clientWidth, viewer.clientHeight), true);
  }
  viewer.close();
  cancelViewerMotion();
  viewer.classList.remove('is-closing');
  trigger.focus({ preventScroll: true });
}

async function openViewer(trigger, sequence, { index = 0, label = '', preset, auto = true, unit = '案例' } = {}) {
  if (viewer.open) return;
  const run = ++openRun;
  await prepareImage(sequence[index].src);
  if (run !== openRun || viewer.open || document.documentElement.hasAttribute('data-house-lights')) return;
  const anchor = viewerAnchor(trigger, document.documentElement.clientWidth, document.documentElement.clientHeight);
  opener = trigger;
  items = sequence;
  program = label;
  itemLabel = program ? unit : '图';
  programPanel.hidden = !program;
  autoplay.hidden = items.length < 2;
  previous.hidden = next.hidden = items.length < 2;
  title.textContent = program || '放映厅 / Screening Room';
  setView(preset);
  displayImage(index);
  showControls(false);
  viewer.showModal();
  title.focus({ preventScroll: true });
  if (!reducedMotion.matches && viewer.animate) animateViewer(anchor);
  setPlaying(Boolean(auto && program && items.length > 1 && !reducedMotion.matches));
}

const gallery = triggers.map(trigger => ({ src: trigger.href, title: trigger.querySelector('img').alt }));
function recordItem(record) {
  const link = record.querySelector('.record-image');
  return { src: link.querySelector('img').src, href: link.href, title: record.dataset.caseTitle };
}

document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-open-image], [data-view-preset], [data-keyword-play], [data-play-filtered], [data-screen-case], [data-index-case]');
  if (!trigger) return;
  if (document.documentElement.hasAttribute('data-house-lights')) {
    if (!trigger.matches('[data-screen-case], [data-index-case]')) event.preventDefault();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  let sequence;
  let options;
  if (trigger.dataset.screenCase || trigger.dataset.indexCase) {
    const item = data.cases[trigger.dataset.screenCase || trigger.dataset.indexCase];
    sequence = item.images.map(src => ({ ...item, src }));
    options = { label: item.title, auto: false, unit: '图' };
  } else if (trigger.hasAttribute('data-open-image')) {
    sequence = gallery;
    options = { index: triggers.indexOf(trigger) };
  } else if (trigger.dataset.viewPreset) {
    const preset = trigger.dataset.viewPreset.split(':');
    const record = trigger.closest('.record');
    sequence = record ? [recordItem(record)] : gallery;
    options = { preset, label: record ? '观看方式' : '' };
  } else if (trigger.dataset.keywordPlay) {
    const word = trigger.dataset.keywordPlay;
    const ids = trigger.dataset.programIds ? trigger.dataset.programIds.split(' ') : data.keywords[word];
    sequence = ids.map(id => data.cases[id]);
    options = { label: word };
  } else {
    sequence = [...document.querySelectorAll('.record:not([hidden])')].map(recordItem);
    options = { label: document.querySelector('#keyword-label').textContent };
  }
  if (!sequence.length) return;
  event.preventDefault();
  openViewer(trigger, sequence, options);
});

viewer.querySelector('.viewer-close').addEventListener('click', hideViewer);
window.addEventListener('pagehide', () => { openRun++; });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !viewer.open) openRun++;
});
viewer.addEventListener('cancel', event => {
  event.preventDefault();
  if (framingSession) finishFraming(false);
  else hideViewer();
});
fullscreen.hidden = !document.fullscreenEnabled || !auditorium.requestFullscreen;
fullscreen.addEventListener('click', () => {
  cancelViewerMotion();
  const request = document.fullscreenElement === auditorium ? document.exitFullscreen() : auditorium.requestFullscreen();
  request.catch(() => {});
});
document.addEventListener('fullscreenchange', () => {
  fullscreen.setAttribute('aria-pressed', String(document.fullscreenElement === auditorium));
});
toggle.addEventListener('click', () => {
  settleScreenChange();
  if (framingSession) finishFraming(false, false);
  showControls(controls.hidden);
  if (!controls.hidden && playing) setPlaying(false);
});
autoplay.addEventListener('click', async () => {
  if (!playing && current === items.length - 1 && !await showImage(0)) return;
  setPlaying(!playing);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) setPlaying(false);
});
sound.hidden = typeof AudioContext !== 'function';
sound.addEventListener('click', () => {
  if (audio) stopSound();
  else startSound();
});
previous.addEventListener('click', () => turnPage(-1));
next.addEventListener('click', () => turnPage(1));
viewer.addEventListener('keydown', event => {
  if (framingSession || viewer.classList.contains('is-closing')) return;
  if (items.length < 2 || event.target.closest('.viewer-options') || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    turnPage(event.key === 'ArrowLeft' ? -1 : 1);
  }
});

choices.forEach(button => button.addEventListener('click', event => {
  if (button === suppressedChoice && performance.now() < suppressChoiceClickUntil) { event.preventDefault(); return; }
  choose(button.dataset.setting, button.dataset.value);
}));
reset.addEventListener('click', () => {
  if (framingSession) finishFraming(false, false);
  applyCrop();
  choose('machine', defaults.machine);
  choose('seat', defaults.seat);
  choose('screen', defaults.screen);
});

// A crop changes the projected source, leaving the archive image untouched.
function applyCrop(value) {
  crop = value;
  reset.hidden = controls.hidden && !crop;
  framing.title = crop ? '重新取景' : '取景放大';
  const { x = 0, y = 0, size = 1 } = value || {};
  stage.style.setProperty('--crop-inset', `${y * 100}% ${(1 - x - size) * 100}% ${(1 - y - size) * 100}% ${x * 100}%`);
  const image = frames[0];
  const frame = image.closest('.viewer-frame');
  const width = frame.clientWidth || 1, height = frame.clientHeight || 1;
  const ratio = Math.min(width / (image.naturalWidth || width), height / (image.naturalHeight || height));
  const contentWidth = (image.naturalWidth || width) * ratio;
  const contentHeight = (image.naturalHeight || height) * ratio;
  const centerX = .5 + (x + size / 2 - .5) * contentWidth / width;
  const centerY = .5 + (y + size / 2 - .5) * contentHeight / height;
  stage.style.setProperty('--crop-scale', 1 / size);
  stage.style.setProperty('--crop-x', `${(0.5 - centerX / size) * 100}%`);
  stage.style.setProperty('--crop-y', `${(0.5 - centerY / size) * 100}%`);
}

function sourceBounds() {
  const frame = frames[0].closest('.viewer-frame').getBoundingClientRect();
  const ratio = Math.min(frame.width / frames[0].naturalWidth, frame.height / frames[0].naturalHeight);
  const width = frames[0].naturalWidth * ratio, height = frames[0].naturalHeight * ratio;
  return { x: frame.x + (frame.width - width) / 2, y: frame.y + (frame.height - height) / 2, width, height };
}

function drawSelection() {
  if (!framingSession) return;
  const bounds = sourceBounds();
  const parent = stage.getBoundingClientRect();
  const { x, y, size } = framingSession.selection;
  Object.assign(cropBox.style, {
    left: `${bounds.x - parent.x + x * bounds.width}px`,
    top: `${bounds.y - parent.y + y * bounds.height}px`,
    width: `${size * bounds.width}px`, height: `${size * bounds.height}px`,
  });
}

function beginFraming() {
  if (!frames[0].complete || !frames[0].naturalWidth) return;
  settleScreenChange();
  setPlaying(false);
  framingSession = {
    previous: crop, screen: projection.dataset.screen, seat: stage.dataset.seat,
    selection: crop ? { ...crop } : { x: .2, y: .2, size: .6 },
  };
  stage.classList.add('is-framing');
  // Set directly so selecting a neutral view does not cancel the new session.
  projection.dataset.screen = 'single';
  stage.dataset.seat = 'middle';
  applyCrop();
  framing.setAttribute('aria-pressed', 'true');
  viewfinder.hidden = false;
  drawSelection();
  viewfinder.focus({ preventScroll: true });
}

function finishFraming(commit, focus = true) {
  const session = framingSession;
  if (!session) return;
  framingSession = undefined;
  selectionDrag = undefined;
  viewfinder.hidden = true;
  stage.classList.remove('is-framing');
  projection.dataset.screen = session.screen;
  stage.dataset.seat = session.seat;
  applyCrop(commit ? session.selection : session.previous);
  framing.setAttribute('aria-pressed', 'false');
  if (commit) fadeProjection();
  if (focus) framing.focus({ preventScroll: true });
}

framing.addEventListener('click', () => framingSession ? finishFraming(true) : beginFraming());
viewfinder.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !framingSession) return;
  event.preventDefault();
  const bounds = sourceBounds();
  const point = { x: clamp((event.clientX - bounds.x) / bounds.width, 0, 1), y: clamp((event.clientY - bounds.y) / bounds.height, 0, 1) };
  selectionDrag = { pointerId: event.pointerId, point, previous: { ...framingSession.selection }, move: Boolean(event.target.closest('.viewer-crop-box')) };
  viewfinder.setPointerCapture(event.pointerId);
});
viewfinder.addEventListener('pointermove', event => {
  if (!selectionDrag || !framingSession) return;
  const bounds = sourceBounds();
  const x = clamp((event.clientX - bounds.x) / bounds.width, 0, 1);
  const y = clamp((event.clientY - bounds.y) / bounds.height, 0, 1);
  const { point, previous: old, move } = selectionDrag;
  if (move) {
    framingSession.selection = { ...old, x: clamp(old.x + x - point.x, 0, 1 - old.size), y: clamp(old.y + y - point.y, 0, 1 - old.size) };
  } else {
    const size = clamp(Math.max(Math.abs(x - point.x), Math.abs(y - point.y)), .12, 1);
    framingSession.selection = { size, x: clamp(x < point.x ? point.x - size : point.x, 0, 1 - size), y: clamp(y < point.y ? point.y - size : point.y, 0, 1 - size) };
  }
  drawSelection();
});
viewfinder.addEventListener('pointerup', event => {
  if (!selectionDrag || event.pointerId !== selectionDrag.pointerId) return;
  selectionDrag = undefined;
  finishFraming(true);
});
viewfinder.addEventListener('pointercancel', () => finishFraming(false));
viewfinder.addEventListener('keydown', event => {
  if (!framingSession) return;
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); finishFraming(true); return; }
  if (['+', '=', '-', '_'].includes(event.key)) {
    event.preventDefault();
    const selection = framingSession.selection;
    const size = clamp(selection.size + (event.key === '-' || event.key === '_' ? .06 : -.06), .12, 1);
    selection.x = clamp(selection.x + (selection.size - size) / 2, 0, 1 - size);
    selection.y = clamp(selection.y + (selection.size - size) / 2, 0, 1 - size);
    selection.size = size;
    drawSelection();
    return;
  }
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const direction = directions[event.key];
  if (!direction) return;
  event.preventDefault();
  const selection = framingSession.selection;
  const step = event.shiftKey ? .06 : .015;
  selection.x = clamp(selection.x + direction[0] * step, 0, 1 - selection.size);
  selection.y = clamp(selection.y + direction[1] * step, 0, 1 - selection.size);
  drawSelection();
});
new ResizeObserver(drawSelection).observe(stage);

function isOverStage(x, y) {
  const bounds = stage.getBoundingClientRect();
  return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}

function clearChoiceDrag() {
  draggedChoice?.classList.remove('is-dragging');
  draggedChoice = undefined;
  choiceDrag = undefined;
  dragGhost?.remove();
  dragGhost = undefined;
  stage.classList.remove('is-drop-target');
}

function dropChoice(button) {
  choose(button.dataset.setting, button.dataset.value);
  if (playing) setPlaying(false);
  if (!reducedMotion.matches) stage.animate([{ boxShadow: 'inset 0 0 0 2px #fff' }, { boxShadow: 'inset 0 0 0 2px #fff0' }], { duration: 420 });
}

choices.forEach(button => {
  button.addEventListener('dragstart', event => {
    draggedChoice = button;
    button.classList.add('is-dragging');
    event.dataTransfer.setData(dragType, `${button.dataset.setting}:${button.dataset.value}`);
    event.dataTransfer.effectAllowed = 'copy';
  });
  button.addEventListener('dragend', () => {
    suppressedChoice = button;
    suppressChoiceClickUntil = performance.now() + 300;
    clearChoiceDrag();
  });
  button.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || event.button !== 0) return;
    choiceDrag = { button, pointerId: event.pointerId, x: event.clientX, y: event.clientY, active: false };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove', event => {
    if (!choiceDrag || event.pointerId !== choiceDrag.pointerId) return;
    if (!choiceDrag.active && Math.hypot(event.clientX - choiceDrag.x, event.clientY - choiceDrag.y) < 7) return;
    event.preventDefault();
    if (!choiceDrag.active) {
      choiceDrag.active = true;
      draggedChoice = button;
      button.classList.add('is-dragging');
      dragGhost = document.createElement('div');
      dragGhost.className = 'viewer-drag-ghost';
      dragGhost.setAttribute('aria-hidden', 'true');
      dragGhost.append(button.querySelector('svg').cloneNode(true));
      auditorium.append(dragGhost);
    }
    dragGhost.style.left = `${event.clientX}px`;
    dragGhost.style.top = `${event.clientY}px`;
    stage.classList.toggle('is-drop-target', isOverStage(event.clientX, event.clientY));
  });
  button.addEventListener('pointerup', event => {
    if (!choiceDrag || event.pointerId !== choiceDrag.pointerId) return;
    if (choiceDrag.active) {
      suppressedChoice = button;
      suppressChoiceClickUntil = performance.now() + 350;
      if (isOverStage(event.clientX, event.clientY)) dropChoice(button);
    }
    clearChoiceDrag();
  });
  button.addEventListener('pointercancel', clearChoiceDrag);
});
stage.addEventListener('dragover', event => {
  if (!draggedChoice || !event.dataTransfer.types.includes(dragType)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  stage.classList.add('is-drop-target');
});
stage.addEventListener('dragleave', event => {
  if (!stage.contains(event.relatedTarget)) stage.classList.remove('is-drop-target');
});
stage.addEventListener('drop', event => {
  if (!draggedChoice || !event.dataTransfer.types.includes(dragType)) return;
  event.preventDefault();
  dropChoice(draggedChoice);
  clearChoiceDrag();
});
