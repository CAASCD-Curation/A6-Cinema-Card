(() => {
  const viewport = document.querySelector('.diagram-scroll');
  const sheet = document.querySelector('.diagram-sheet');
  const zoomIn = document.querySelector('[data-zoom="in"]');
  const zoomOut = document.querySelector('[data-zoom="out"]');
  const maxWidth = Number(sheet.dataset.maxWidth);
  let scale = 1;

  function resize(nextScale) {
    const width = viewport.clientWidth;
    const limit = Math.max(1, maxWidth / width);
    const x = (viewport.scrollLeft + width / 2) / sheet.offsetWidth;
    const y = (viewport.scrollTop + viewport.clientHeight / 2) / Math.max(1, sheet.offsetHeight);
    scale = Math.max(1, Math.min(limit, nextScale));
    sheet.style.setProperty('--diagram-width', scale * 100 + '%');
    viewport.scrollLeft = scale === 1 ? 0 : x * sheet.offsetWidth - width / 2;
    viewport.scrollTop = scale === 1 ? 0 : y * sheet.offsetHeight - viewport.clientHeight / 2;
    zoomIn.disabled = scale >= limit;
    zoomOut.disabled = scale <= 1;
  }
  zoomIn.addEventListener('click', () => resize(scale * 1.6));
  zoomOut.addEventListener('click', () => resize(scale / 1.6));
  document.querySelector('[data-zoom="fit"]').addEventListener('click', () => resize(1));
  window.addEventListener('resize', () => resize(scale));
  resize(1);
})();
