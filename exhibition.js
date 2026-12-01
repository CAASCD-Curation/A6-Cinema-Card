(() => {
  const root = document.documentElement;
  const pages = new Map([...document.querySelectorAll('[data-exhibition-page]')]
    .map(page => [page.dataset.exhibitionPage, page]));
  const links = [...document.querySelectorAll('[data-exhibition-link]')];
  const main = document.querySelector('#main');
  const imageDialog = document.querySelector('.exhibition-image-dialog');
  const fullImage = imageDialog.querySelector('img');
  main.addEventListener('click', event => {
    const link = event.target.closest('.exhibition-page .diagram-figure a[href^="exhibition-media/"]');
    if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    fullImage.alt = link.closest('figure')?.querySelector('img')?.alt || link.textContent.trim();
    fullImage.src = link.href;
    imageDialog.showModal();
  });
  imageDialog.addEventListener('close', () => fullImage.removeAttribute('src'));
  const lightToggle = document.querySelector('.house-light-toggle');
  const lightHome = lightToggle.nextSibling;
  const archiveLights = document.querySelector('.archive-lights');
  let current;

  function render() {
    const target = location.hash.slice(1);
    const section = pages.has(target) || target === 'diagrams' ? target : 'archive';
    for (const [name, page] of pages) page.hidden = name !== (section === 'diagrams' ? 'exhibition' : section);
    for (const link of links) {
      if (link.dataset.exhibitionLink === section) {
        link.setAttribute('aria-current', 'page');
        if (root.dataset.entry !== 'cover') document.title = link.getAttribute('aria-label') + ' — 影院 CINEMA';
      } else {
        link.removeAttribute('aria-current');
      }
    }
    if (section === 'archive' && lightToggle.parentNode !== archiveLights) {
      archiveLights.append(lightToggle);
    } else if (section !== 'archive' && lightToggle.parentNode === archiveLights) {
      lightHome.before(lightToggle);
    }
    root.dataset.exhibitionSection = section;
    if (current && current !== section && root.dataset.entry !== 'cover') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      main.focus({ preventScroll: true });
    }
    current = section;
    if (section === 'diagrams' && root.dataset.entry !== 'cover') {
      document.getElementById('diagrams').scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
  window.addEventListener('hashchange', render);
  window.addEventListener('popstate', render);
  window.addEventListener('exhibition:route', render);
  document.querySelector('[data-exhibition-top]').addEventListener('click', event => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: 'instant' });
    main.focus({ preventScroll: true });
  });
  const poster = document.querySelector('.motion-poster > a[aria-label]');
  if (poster) {
    const image = poster.querySelector('img');
    const still = image.src;
    poster.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') image.src = poster.href;
    });
    poster.addEventListener('pointerleave', () => { image.src = still; });
  }
  render();
})();
