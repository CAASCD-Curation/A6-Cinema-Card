(() => {
  const section = document.querySelector('.exhibition-fixtures');
  const playAll = section.querySelector('[data-fixtures-toggle]');
  const controls = [...section.querySelectorAll('[data-fixture-video]')].map(button => ({
    button,
    video: button.querySelector('video'),
    hovered: false,
    pinned: false
  }));
  let globalPlayback = false;

  function syncPlayback(control) {
    const {button, video} = control;
    const playing = globalPlayback || control.hovered || control.pinned;
    button.setAttribute('aria-pressed', String(globalPlayback || control.pinned));
    if (!playing) {
      video.pause();
      return;
    }
    if (!video.paused) return;
    video.src ||= button.dataset.fixtureVideo;
    video.play().catch(error => {
      if (error.name !== 'AbortError' && video.paused) {
        button.setAttribute('aria-pressed', 'false');
      }
    });
  }

  function setGlobalPlayback(playing) {
    globalPlayback = playing;
    playAll.textContent = playing ? '全部暂停' : '全部播放';
    for (const control of controls) {
      if (!playing) {
        control.hovered = false;
        control.pinned = false;
      }
      syncPlayback(control);
    }
  }

  for (const control of controls) {
    control.button.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      control.hovered = true;
      syncPlayback(control);
    });
    control.button.addEventListener('pointerleave', () => {
      control.hovered = false;
      syncPlayback(control);
    });
    control.button.addEventListener('click', () => {
      if (globalPlayback) return;
      control.pinned = !control.pinned;
      if (!control.pinned) control.hovered = false;
      syncPlayback(control);
    });
  }

  playAll.addEventListener('click', () => setGlobalPlayback(!globalPlayback));
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#space') setGlobalPlayback(false);
  });
})();
