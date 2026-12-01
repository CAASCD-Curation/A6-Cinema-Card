const buttons = [...document.querySelectorAll('[data-filter]')];
const categories = [...document.querySelectorAll('.category[data-category]')];
const search = document.querySelector('#search');
const clear = document.querySelector('#clear');
const count = document.querySelector('#count');
const empty = document.querySelector('#empty');
const results = document.querySelector('#archive-results');
const keywordChip = document.querySelector('#active-keyword');
const keywordLabel = document.querySelector('#keyword-label');
const playFiltered = document.querySelector('[data-play-filtered]');
const archiveList = document.querySelector('.archive-list');
const archiveTools = document.querySelector('.archive-tools');
const expandArchive = document.querySelector('.archive-expand');
const records = [...archiveList.querySelectorAll('.record')];
const params = new URLSearchParams(location.search);
const densityControls = document.querySelector('.screen-density-controls');
const densityInput = document.querySelector('#screen-density');
const densityOutput = document.querySelector('#screen-density-value');
const densityMobile = matchMedia('(max-width: 600px)');
const densityTablet = matchMedia('(max-width: 1000px)');
let preferredDensity = 1;
let savedPictures;
try {
  const saved = Number(localStorage.getItem('cinema-screen-density'));
  if (Number.isInteger(saved) && saved >= 1 && saved <= 4) preferredDensity = saved;
  savedPictures = localStorage.getItem('cinema-archive-images');
} catch { /* Density remains available without storage. */ }
const initialView = params.get('view');
const initialLayout = params.get('layout');
const legacyImageList = initialLayout === 'images';
const linkedDensity = Number(params.get('density'));
if (Number.isInteger(linkedDensity) && linkedDensity >= 1 && linkedDensity <= 4) preferredDensity = linkedDensity;
else if (legacyImageList) preferredDensity = 1;
let bulkOpen = legacyImageList || initialView === 'screens' || (params.get('images') ?? (initialLayout === 'text' ? '0' : savedPictures)) === '1';
let archiveAnchor;

function updateScreenDensity() {
  const maximum = densityMobile.matches ? 2 : densityTablet.matches ? 3 : 4;
  const columns = Math.min(preferredDensity, maximum);
  const imageRows = bulkOpen && columns === 1;
  const changedRows = imageRows !== archiveList.classList.contains('is-image-list');
  densityInput.max = maximum;
  densityInput.value = columns;
  densityInput.setAttribute('aria-valuetext', imageRows ? '1列，横排图像条目' : columns + '列');
  densityOutput.textContent = columns + '列';
  archiveList.style.setProperty('--screen-columns', columns);
  archiveList.classList.toggle('is-dense', bulkOpen && columns > 1);
  archiveList.classList.toggle('is-image-list', imageRows);
  if (changedRows) {
    for (const record of records) record.querySelector('.record-panel').inert = !imageRows && !record.classList.contains('is-open');
  }
}

function preserveArchivePosition(change) {
  const toolbarBottom = document.body.classList.contains('cinema-index') ? document.querySelector('.index-bar').getBoundingClientRect().bottom + 12 : archiveTools.getBoundingClientRect().bottom;
  const first = records.find(record => !record.hidden && record.getBoundingClientRect().bottom > toolbarBottom + 8);
  const sameRow = first && archiveAnchor && !archiveAnchor.hidden &&
    Math.abs(archiveAnchor.getBoundingClientRect().top - first.getBoundingClientRect().top) < 1;
  archiveAnchor = sameRow ? archiveAnchor : first;
  const titleTop = () => archiveAnchor?.querySelector(archiveList.classList.contains('is-image-list') ? '.record-title-link' : 'button.index-title').getBoundingClientRect().top;
  const top = archiveAnchor ? Math.max(toolbarBottom + 6, titleTop()) : 0;
  const wasScrolled = window.scrollY > 0;
  change(archiveAnchor);
  if (archiveAnchor && wasScrolled) window.scrollBy({ top: titleTop() - top, behavior: 'instant' });
}

function setRecordExpanded(record, open, slide = false) {
  const toggle = record.querySelector('button.index-title');
  const panel = record.querySelector('.record-panel');
  record.classList.toggle('is-sliding', slide);
  record.classList.toggle('is-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  panel.inert = !archiveList.classList.contains('is-image-list') && !open;
}

function setArchivePictures(open, anchor) {
  bulkOpen = open;
  expandArchive.textContent = open ? '收起图片 / Hide Images' : '展开图片 / Show Images';
  expandArchive.setAttribute('aria-expanded', String(open));
  densityControls.hidden = !open;
  updateScreenDensity();
  records.forEach(record => setRecordExpanded(record, open, record === anchor));
}

archiveList.addEventListener('click', event => {
  if (archiveList.classList.contains('is-image-list')) return;
  const row = event.target.closest('.record-row');
  if (!row) return;
  const record = row.closest('.record');
  const toggle = row.querySelector('button.index-title');
  if (!toggle.contains(event.target)) toggle.focus({ preventScroll: true });
  setRecordExpanded(record, !record.classList.contains('is-open'), true);
});
expandArchive.addEventListener('click', () => {
  animateArchiveChange(() => {
    preserveArchivePosition(anchor => setArchivePictures(!bulkOpen, anchor));
    try { localStorage.setItem('cinema-archive-images', bulkOpen ? '1' : '0'); } catch { /* Keep the current setting. */ }
    updateArchiveURL();
  });
});
densityInput.addEventListener('input', () => {
  preferredDensity = Number(densityInput.value);
  preserveArchivePosition(updateScreenDensity);
  try { localStorage.setItem('cinema-screen-density', String(preferredDensity)); } catch { /* Keep the current setting. */ }
  updateArchiveURL();
});
densityMobile.addEventListener('change', updateScreenDensity);
densityTablet.addEventListener('change', updateScreenDensity);
setArchivePictures(bulkOpen);
const timeline = document.querySelector('.archive-timeline');
const cloud = document.querySelector('.archive-cloud');
const viewButtons = [...document.querySelectorAll('[data-archive-view]')];
const entryCover = document.querySelector('.entry-cover');
const entryEnter = document.querySelector('.entry-enter');
const entryScreen = entryEnter.querySelector('.entry-screen');
const archiveMain = document.querySelector('#main');
const reducedEntryMotion = matchMedia('(prefers-reduced-motion: reduce)');
let entryFlight;

function updateEntry(focus = false) {
  entryFlight?.cancel();
  const query = new URLSearchParams(location.search);
  const covered = !['category', 'view', 'keyword', 'topic', 'q'].some(key => query.has(key)) && (!location.hash || location.hash === '#entry');
  document.documentElement.dataset.entry = covered ? 'cover' : 'archive';
  entryCover.hidden = !covered;
  document.querySelector('.site-header').hidden = covered;
  archiveMain.hidden = covered;
  document.querySelector('footer').hidden = covered;
  document.querySelector('.skip').href = covered ? '#entry' : '#main';
  document.title = covered ? '影院 CINEMA — 现实，正在放映' : '内容档案 — 影院 CINEMA';
  if (focus) (covered ? entryEnter : archiveMain).focus({ preventScroll: true });
}

function screenPosition({ left, top, width, height }) {
  return { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` };
}

function expandEntryScreen(screen, caption, glow) {
  const archive = archiveMain.getBoundingClientRect();
  const end = screenPosition({
    left: archive.left,
    top: archive.top,
    width: archive.width,
    height: Math.max(1, document.documentElement.clientHeight - archive.top - Math.min(archive.left, 24))
  });
  const frame = document.createElement('div');
  frame.className = 'entry-flight';
  frame.setAttribute('aria-hidden', 'true');
  const label = caption.clone;
  label.className = 'entry-flight-label';
  label.setAttribute('aria-hidden', 'true');
  Object.assign(label.style, screenPosition(caption.rect));
  document.body.append(frame, label);

  // The last shadow masks the archive outside the expanding silver screen.
  const mask = '0 0 0 150vmax';
  const flight = frame.animate([
    { ...screenPosition(screen), backgroundColor: '#fff', borderColor: '#fff', boxShadow: `${glow}, ${mask} #000`, easing: 'cubic-bezier(.3,.7,.3,1)' },
    { ...end, backgroundColor: '#fff0', borderColor: '#fff5', boxShadow: `0 0 8px 2px #fff2, 0 0 20px #fff1, ${mask} #000`, offset: .76 },
    { ...end, backgroundColor: '#fff0', borderColor: '#fff0', boxShadow: `0 0 8px 2px #fff0, 0 0 20px #fff0, ${mask} #0000` }
  ], { duration: 820, fill: 'both' });
  label.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'both' });
  entryFlight = flight;
  const cleanup = () => {
    frame.remove();
    label.remove();
    if (entryFlight === flight) entryFlight = undefined;
  };
  flight.finished.then(cleanup, cleanup);
}

entryEnter.addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const animate = !reducedEntryMotion.matches && typeof entryScreen.animate === 'function';
  const label = entryEnter.lastElementChild;
  const screen = animate ? entryScreen.getBoundingClientRect() : null;
  const caption = animate ? { rect: label.getBoundingClientRect(), clone: label.cloneNode(true) } : null;
  const glow = animate ? getComputedStyle(entryScreen).boxShadow : null;
  history.pushState(null, '', entryEnter.hash);
  updateEntry(true);
  window.dispatchEvent(new Event('exhibition:route'));
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (animate) expandEntryScreen(screen, caption, glow);
});
reducedEntryMotion.addEventListener('change', () => entryFlight?.cancel());
window.addEventListener('popstate', () => updateEntry(true));
window.addEventListener('hashchange', () => updateEntry());
updateEntry();
let category = buttons.some(button => button.dataset.filter === params.get('category')) ? params.get('category') : 'all';
let keyword = (params.get('keyword') ?? '').trim();
let view = ['timeline', 'cloud'].includes(initialView) ? initialView : 'archive';
search.value = params.get('q') ?? '';

function setArchiveView(value) {
  view = value;
  archiveList.hidden = view !== 'archive';
  timeline.hidden = view !== 'timeline';
  cloud.hidden = view !== 'cloud';
  viewButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.archiveView === view)));
}

function updateArchiveURL() {
  const url = new URL(location.href);
  url.searchParams.set('view', view);
  url.searchParams.delete('layout');
  if (view === 'archive') {
    url.searchParams.set('images', bulkOpen ? '1' : '0');
    url.searchParams.set('density', String(preferredDensity));
  } else {
    url.searchParams.delete('images');
    url.searchParams.delete('density');
  }
  if (category === 'all') url.searchParams.delete('category');
  else url.searchParams.set('category', category);
  if (search.value.trim()) url.searchParams.set('q', search.value.trim());
  else url.searchParams.delete('q');
  if (keyword) url.searchParams.set('keyword', keyword);
  else url.searchParams.delete('keyword');
  try { history.replaceState(null, '', url); } catch { /* Some browsers restrict history for local files. */ }
}

function applyFilters(updateURL = false) {
  const tokens = search.value.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  let visibleCount = 0;

  for (const section of categories) {
    const active = category === 'all' || section.dataset.category === 'all' || section.dataset.category === category;
    let sectionCount = 0;
    for (const card of section.querySelectorAll('[data-query]')) {
      const haystack = card.dataset.query.normalize('NFKC').toLowerCase();
      const matchesKeyword = !keyword || card.dataset.keywords.split(' ').includes(keyword);
      const matchesCategory = category === 'all' || card.dataset.caseCategory === category;
      card.hidden = !active || !matchesCategory || !matchesKeyword || !tokens.every(token => haystack.includes(token));
      if (!card.hidden) sectionCount++;
    }
    section.hidden = sectionCount === 0;
    visibleCount += sectionCount;
  }

  buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === category)));
  count.textContent = visibleCount + ' 件案例 / ' + visibleCount + ' cases';
  empty.hidden = visibleCount !== 0;
  archiveTools.hidden = visibleCount === 0;
  archiveList.classList.toggle('is-empty', visibleCount === 0);
  clear.hidden = !search.value;
  keywordChip.hidden = !keyword;
  keywordLabel.textContent = keyword;
  playFiltered.hidden = !keyword || !visibleCount;
  document.dispatchEvent(new CustomEvent('archive:filters', { detail: [...document.querySelectorAll('.record:not([hidden])')].map(record => record.dataset.caseId) }));

  if (updateURL) updateArchiveURL();
}

function animateArchiveChange(update) {
  const pane = () => view === 'archive' ? (empty.hidden ? archiveList.querySelector('.category') : empty) : view === 'cloud' ? cloud : timeline;
  if (window.CinemaMotion) return window.CinemaMotion.change(update, pane);
  update();
}

viewButtons.forEach(button => button.addEventListener('click', () => {
  animateArchiveChange(() => {
    setArchiveView(button.dataset.archiveView);
    applyFilters(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}));

buttons.forEach(button => button.addEventListener('click', () => {
  animateArchiveChange(() => {
    category = button.dataset.filter;
    applyFilters(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}));
search.addEventListener('input', () => applyFilters(true));
clear.addEventListener('click', () => {
  search.value = '';
  search.focus();
  applyFilters(true);
});
document.querySelector('#clear-keyword').addEventListener('click', () => {
  keyword = '';
  applyFilters(true);
  count.setAttribute('tabindex', '-1');
  count.focus();
});

setArchiveView(view);
applyFilters();
