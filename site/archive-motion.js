(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const easing = 'cubic-bezier(.22,.75,.23,1)';
  let request = 0;
  let animations = [];
  function stop() {
    animations.forEach(animation => animation.cancel());
    animations = [];
  }
  function boxes(pane) {
    if (!pane) return new Map();
    const nodes = pane.matches('.category') ? pane.querySelectorAll('.record:not([hidden])') :
      pane.matches('.archive-cloud') && pane.dataset.cloudMode === 'words' ? pane.querySelectorAll('.cloud-word') : pane.children;
    return new Map([...nodes].filter(node => !node.hidden).map(node => [node, node.getBoundingClientRect()])
      .filter(([, rect]) => rect.width && rect.height));
  }
  async function change(update, pane) {
    const own = ++request;
    // Capture moving positions before cancellation to keep rapid clicks continuous.
    const before = reduce.matches ? new Map() : boxes(pane());
    stop();
    update();
    if (reduce.matches) return;
    const after = boxes(pane());
    const top = document.querySelector('.index-bar').getBoundingClientRect().bottom;
    const bottom = innerHeight - 100;
    let incoming = 0;
    for (const [node, rect] of after) {
      if (rect.bottom <= top || rect.top >= bottom) continue;
      const previous = before.get(node);
      const wasVisible = previous && previous.bottom > top && previous.top < bottom;
      if (wasVisible) {
        const dx = previous.left - rect.left;
        const dy = previous.top - rect.top;
        if (Math.abs(dx) + Math.abs(dy) < .5) continue;
        animations.push(node.animate([
          { translate: dx + 'px ' + dy + 'px' }, { translate: '0px 0px' }
        ], { duration: 540, easing }));
      } else {
        const dx = previous ? Math.max(-100, Math.min(100, previous.left - rect.left)) : 36;
        const dy = previous ? Math.max(-64, Math.min(64, previous.top - rect.top)) : 24;
        animations.push(node.animate([
          { opacity: .25, translate: dx + 'px ' + (dy || 24) + 'px', scale: '.97' },
          { opacity: 1, translate: '0px 0px', scale: '1' }
        ], { duration: 480, delay: Math.min(incoming++ * 18, 90), easing, fill: 'backwards' }));
      }
    }
    await Promise.allSettled(animations.map(animation => animation.finished));
    if (own === request) stop();
  }
  window.CinemaMotion = { change };
  reduce.addEventListener('change', () => { request++; stop(); });
})();
