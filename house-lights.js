(() => {
  const page = document.documentElement;
  const theme = document.querySelector('meta[name="theme-color"]');
  const attribute = 'data-house-lights';
  let toggle;

  function updateTheme() {
    theme.content = page.hasAttribute(attribute) && page.dataset.entry !== 'cover' ? '#ffffff' : '#000000';
  }

  function applyLights(on) {
    page.toggleAttribute(attribute, on);
    updateTheme();
    if (!toggle) return;
    toggle.setAttribute('aria-checked', String(on));
    for (const link of document.querySelectorAll('.detail [data-open-image], .detail [data-view-preset]')) {
      link.inert = on;
    }
  }

  applyLights(false);
  new MutationObserver(updateTheme).observe(page, { attributeFilter: ['data-entry'] });
  document.addEventListener('DOMContentLoaded', () => {
    toggle = document.querySelector('.house-light-toggle');
    applyLights(page.hasAttribute(attribute));
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      const on = !page.hasAttribute(attribute);
      applyLights(on);
    });
  });
})();
