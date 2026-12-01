(() => {
  const section = document.querySelector('.space-model');
  const launch = section.querySelector('[data-model-launch]');
  const reset = section.querySelector('[data-model-reset]');
  const fallback = section.querySelector('[data-model-fallback]');
  const status = section.querySelector('[role="status"]');
  const viewer = section.querySelector('model-viewer');
  const preview = section.querySelector('.space-model-stage img');
  const initialOrbit = viewer.getAttribute('camera-orbit');

  function loadScript(name) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'exhibition-media/installation/' + name;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  let modelUrl;
  let initialFieldOfView;
  function showLoadError() {
    viewer.hidden = true;
    preview.hidden = false;
    launch.hidden = true;
    reset.hidden = true;
    fallback.hidden = false;
    status.textContent = '三维模型加载失败。';
  }

  launch.addEventListener('click', async () => {
    launch.disabled = true;
    status.textContent = '正在加载三维模型…';
    try {
      await loadScript('model-viewer.js');
      await loadScript('cinema-space-data.js');
      modelUrl = window.cinemaSpaceModelUrl;
      delete window.cinemaSpaceModelUrl;
      if (!modelUrl) throw new Error('Missing model data');
      viewer.addEventListener('load', () => {
        initialFieldOfView = viewer.getFieldOfView() + 'deg';
        preview.hidden = true;
        launch.hidden = true;
        reset.hidden = false;
        status.textContent = '拖动旋转，滚轮或双指缩放。点击展面图片查看对应案例。';
      }, {once: true});
      viewer.addEventListener('error', showLoadError, {once: true});
      viewer.hidden = false;
      viewer.src = modelUrl;
    } catch {
      showLoadError();
    }
  }, {once: true});

  const caseDialog = section.querySelector('.space-model-case');
  const caseTitle = caseDialog.querySelector('h4');
  const caseImage = caseDialog.querySelector('img');
  const caseMeta = caseDialog.querySelector('.space-model-case-meta');
  const caseSummary = caseDialog.querySelector('.space-model-case-summary');
  const caseKeywords = caseDialog.querySelector('.space-model-case-keywords');
  const caseTheme = caseDialog.querySelector('.space-model-case-theme');
  let press;

  viewer.addEventListener('pointerdown', event => {
    press = event.isPrimary && event.button === 0
      ? {id: event.pointerId, x: event.clientX, y: event.clientY}
      : undefined;
  }, true);

  viewer.addEventListener('pointermove', event => {
    if (press?.id === event.pointerId &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) {
      press = undefined;
    }
  }, true);
  viewer.addEventListener('pointercancel', () => { press = undefined; }, true);

  viewer.addEventListener('pointerup', event => {
    const start = press;
    press = undefined;
    if (start?.id !== event.pointerId ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6 ||
        document.documentElement.hasAttribute('data-house-lights')) return;

    const material = viewer.materialFromPoint(event.clientX, event.clientY);
    const entry = spaceModelCases[material?.index];
    if (!entry) return;

    caseTitle.textContent = entry.title;
    caseImage.alt = entry.title;
    caseImage.src = 'media/' + entry.image;
    caseMeta.replaceChildren(...entry.fields.map(([label, value]) => {
      const row = document.createElement('div');
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      row.append(term, detail);
      return row;
    }));
    caseKeywords.textContent = entry.keywords;
    caseTheme.textContent = entry.theme;
    caseSummary.textContent = entry.summary;
    caseDialog.showModal();
  }, true);
  caseDialog.addEventListener('close', () => caseImage.removeAttribute('src'));

  reset.addEventListener('click', () => {
    viewer.cameraOrbit = initialOrbit;
    viewer.fieldOfView = initialFieldOfView;
    viewer.jumpCameraToGoal();
  });

  window.addEventListener('pagehide', event => {
    if (!event.persisted && modelUrl) URL.revokeObjectURL(modelUrl);
  });
})();
