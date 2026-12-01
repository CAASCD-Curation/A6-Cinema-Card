(() => {
  const root = document.querySelector('.archive-cloud');
  const { cases: data, lenses } = JSON.parse(document.querySelector('#screening-data').textContent);
  const all = Object.entries(data).map(([id, item]) => ({ id, ...item }));
  const field = root.querySelector('.cloud-field');
  const words = root.querySelector('.cloud-words');
  const search = root.querySelector('#cloud-search');
  const preview = root.querySelector('.cloud-preview');
  const play = root.querySelector('.cloud-play');
  const wordPanel = root.querySelector('#cloud-keywords');
  const imagePanel = root.querySelector('#cloud-images');
  const modeButtons = [...root.querySelectorAll('[data-cloud-switch]')];
  const lensButtons = [...root.querySelectorAll('[data-cloud-lens]')];
  const narrow = matchMedia('(max-width: 760px)');
  const initialParams = new URLSearchParams(location.search);
  const nodes = new Map();
  const positions = new Map();
  const lensTitles = Object.fromEntries(Object.entries(lenses).map(([key, groups]) => [
    key, new Map(groups.flatMap(group => group.ids.map(id => [id, group.title])))
  ]));
  const stage = root.querySelector('.cloud-scroll');
  let inspected;
  let currentBounds = { left: 0, top: 0, right: 2000, bottom: 1400 };
  let visible = all;
  let lens = initialParams.get('cloudlens') === 'back' ? 'back' : 'front';
  let topic = initialParams.get('topic') || '';
  if (!all.some(item => item.keywords.includes(topic))) topic = '';
  let mode = ['words', 'images'].includes(initialParams.get('cloudmode')) ? initialParams.get('cloudmode') : topic || initialParams.has('cloudlens') ? 'images' : 'words';

  function updateURL() {
    const url = new URL(location.href);
    url.searchParams.set('view', 'cloud');
    url.searchParams.set('cloudmode', mode);
    url.searchParams.set('cloudlens', lens);
    if (topic) url.searchParams.set('topic', topic);
    else url.searchParams.delete('topic');
    try { history.replaceState(null, '', url); } catch { /* Local previews may restrict history. */ }
  }
  function setMode(value, update = true) {
    mode = value;
    root.dataset.cloudMode = value;
    wordPanel.hidden = value !== 'words';
    imagePanel.hidden = value !== 'images';
    modeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cloudSwitch === value)));
    if (value === 'images') layout();
    if (update) updateURL();
  }
  modeButtons.forEach(button => button.addEventListener('click', () => setMode(button.dataset.cloudSwitch)));
  lensButtons.forEach(button => button.addEventListener('click', () => {
    if (lens === button.dataset.cloudLens) return;
    lens = button.dataset.cloudLens;
    layout();
    updateURL();
  }));
  narrow.addEventListener('change', () => { if (mode === 'images') layout(); });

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
  const scene = svg('g', { class: 'cloud-world' });
  const links = svg('g', { class: 'cloud-connections', 'aria-hidden': 'true' });
  const relations = svg('g', { class: 'cloud-relations', 'aria-hidden': 'true' });
  const relationship = root.querySelector('.cloud-relationship');
  const relationshipScroll = relationship.querySelector('.cloud-relationship-scroll');
  const relationshipMap = relationship.querySelector('.cloud-relationship-map');
  const relationshipArcs = relationship.querySelector('.cloud-relationship-arcs');
  const relationshipWords = relationship.querySelector('.cloud-relationship-words');
  const relationshipCases = relationship.querySelector('.cloud-relationship-cases');
  const arcsByWord = new Map();
  let relationshipSource, highlightedArcs;
  const imageLayer = svg('g', { class: 'cloud-image-layer' });
  const groupLabels = svg('g', { class: 'cloud-cluster-labels', 'aria-hidden': 'true' });
  scene.append(links, relations, imageLayer, groupLabels);
  field.append(scene);
  const camera = createCloudCamera(field, stage, zoom => {
    root.querySelector('.cloud-zoom-level').textContent = Math.round(zoom * 100) + '%';
  }, clearInspection);
  root.querySelector('[data-cloud-zoom="in"]').addEventListener('click', () => camera.zoomBy(1.3));
  root.querySelector('[data-cloud-zoom="out"]').addEventListener('click', () => camera.zoomBy(1 / 1.3));
  root.querySelector('[data-cloud-fit]').addEventListener('click', () => camera.fit(currentBounds));
  function hash(value) { return [...value].reduce((sum, character) => (sum * 31 + character.codePointAt(0)) >>> 0, 7); }
  function sizeNode(item, width, height) {
    const node = nodes.get(item.id);
    const image = node.querySelector('image'), frame = node.querySelector('rect');
    for (const target of [image, frame]) {
      target.setAttribute('x', -width / 2);
      target.setAttribute('y', -height / 2);
      target.setAttribute('width', width);
      target.setAttribute('height', height);
    }
    node.querySelector('.cloud-node-title').setAttribute('y', height / 2 + 17);
    node.querySelector('.cloud-node-meta').setAttribute('y', height / 2 + 33);
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const image = entry.target.querySelector('image');
      image.setAttribute('href', image.dataset.src);
      observer.unobserve(entry.target);
    }
  });
  all.forEach(item => {
    const link = svg('a', { href: item.href, class: 'cloud-node', 'data-screen-case': item.id, 'aria-label': '放映' + item.title, 'aria-controls': 'case-viewer', 'aria-haspopup': 'dialog', tabindex: 0 });
    const title = svg('title', {});
    title.textContent = item.title;
    const image = svg('image', { 'data-src': item.src, x: -39, y: -27, width: 78, height: 54, preserveAspectRatio: 'xMidYMid meet' });
    const caption = svg('text', { x: 0, y: 39, 'text-anchor': 'middle', class: 'cloud-node-title' });
    caption.textContent = item.title.length > 13 ? item.title.slice(0, 12) + '…' : item.title;
    const meta = svg('text', { x: 0, y: 55, 'text-anchor': 'middle', class: 'cloud-node-meta' });
    meta.textContent = [item.category, item.year].filter(value => value !== null && value !== undefined).join(' / ');
    link.append(title, image, svg('rect', { x: -40, y: -28, width: 80, height: 56 }), caption, meta);
    imageLayer.append(link);
    nodes.set(item.id, link);
    const number = hash(item.id), featured = number % 11 === 0;
    link.classList.toggle('is-featured', featured);
    const width = featured ? 198 : 82 + number % 5 * 15;
    const height = featured ? 124 : Math.min(128, Math.max(62, width / [.85, 1.25, 1.6, 1.9][number % 4]));
    item.atlasSize = { width, height };
    sizeNode(item, width, height);
    observer.observe(link);
  });

  function keywordCounts() {
    const counts = new Map();
    visible.forEach(item => item.keywords.forEach(word => counts.set(word, (counts.get(word) || 0) + 1)));
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
  }
  function highlightRelationships(word) {
    const arcs = arcsByWord.get(word);
    if (arcs === highlightedArcs) return;
    highlightedArcs?.classList.remove('is-highlighted');
    arcs?.classList.add('is-highlighted');
    relationshipMap.classList.toggle('is-highlighted', Boolean(arcs));
    highlightedArcs = arcs;
  }

  function drawRelationships(entries) {
    const rowHeight = 36, left = 162, right = 290;
    const height = Math.max(rowHeight, entries.length * rowHeight);
    const cases = visible.filter(item => item.keywords.length);
    const caseY = new Map(cases.map((item, index) => [
      item.id, 12 + index * (height - 24) / Math.max(1, cases.length - 1)
    ]));
    relationshipArcs.setAttribute('viewBox', `0 0 300 ${height}`);
    relationshipArcs.replaceChildren();
    arcsByWord.clear();
    relationshipWords.replaceChildren(...entries.map(([word, count], index) => {
      const y = (index + .5) * rowHeight;
      const arcs = svg('g', {});
      for (const item of cases) {
        if (!item.keywords.includes(word)) continue;
        const end = caseY.get(item.id);
        const bend = Math.min(100, 24 + Math.abs(end - y) * .12);
        arcs.append(svg('path', { d: `M${left},${y} C${left + bend},${y} ${right - 32},${end} ${right},${end}` }));
      }
      arcsByWord.set(word, arcs);
      relationshipArcs.append(arcs);
      const button = element('button', '', word);
      button.type = 'button';
      button.dataset.relationshipWord = word;
      button.setAttribute('aria-label', `${word}，关联 ${count} 件案例`);
      button.setAttribute('aria-controls', 'cloud-field');
      button.style.setProperty('--relation-size', `${8 + 17 * Math.sqrt(count / entries[0][1])}px`);
      return button;
    }));
    for (const y of caseY.values()) relationshipArcs.append(svg('circle', { cx: right, cy: y, r: 1.65 }));
  }

  function updateRelationships(counts, matches) {
    const changed = relationshipSource !== visible;
    relationship.hidden = !counts.length;
    if (changed) {
      drawRelationships(counts);
      relationshipSource = visible;
    }
    let selectedButton;
    for (const button of relationshipWords.children) {
      const selected = button.dataset.relationshipWord === topic;
      button.setAttribute('aria-pressed', String(selected));
      if (selected) selectedButton = button;
    }
    highlightRelationships(topic);
    if (changed || relationshipCases.dataset.topic !== topic) {
      relationshipCases.dataset.topic = topic;
      relationshipCases.hidden = !topic || !matches.length;
      relationshipCases.replaceChildren(...(topic ? matches : []).map(item => {
        const link = element('a', '', item.title);
        link.href = item.href;
        link.dataset.screenCase = item.id;
        link.setAttribute('aria-label', '放映' + item.title);
        link.setAttribute('aria-controls', 'case-viewer');
        link.setAttribute('aria-haspopup', 'dialog');
        return link;
      }));
    }
    if (selectedButton && relationshipScroll.clientHeight) {
      const top = selectedButton.offsetTop;
      const bottom = top + selectedButton.offsetHeight;
      const start = relationshipScroll.scrollTop;
      const end = start + relationshipScroll.clientHeight;
      if (top < start) relationshipScroll.scrollTop = top;
      else if (bottom > end) relationshipScroll.scrollTop += bottom - end;
    }
  }

  relationshipWords.addEventListener('click', event => {
    const word = event.target.closest('[data-relationship-word]')?.dataset.relationshipWord;
    if (word) selectWord(word === topic ? '' : word, false);
  });
  relationshipWords.addEventListener('pointerover', event => {
    if (event.pointerType === 'mouse') highlightRelationships(event.target.closest('[data-relationship-word]')?.dataset.relationshipWord || topic);
  });
  relationshipWords.addEventListener('pointerleave', () => highlightRelationships(topic));
  relationshipWords.addEventListener('focusin', event => highlightRelationships(event.target.dataset.relationshipWord || topic));
  relationshipWords.addEventListener('focusout', () => highlightRelationships(topic));

  function renderWords() {
    const query = search.value.trim().normalize('NFKC');
    const counts = keywordCounts();
    const maximum = counts[0]?.[1] || 1;
    const matches = counts.filter(([word]) => word.includes(query));
    words.replaceChildren(...matches.map(([word, count]) => {
      const button = element('button', 'cloud-word');
      button.type = 'button';
      button.dataset.cloudWord = word;
      button.style.setProperty('--keyword-size', Math.round(maximum > 1 ? 22 + 106 * (count - 1) / (maximum - 1) : 22) + 'px');
      button.style.setProperty('--word-length', [...word].length);
      button.setAttribute('aria-pressed', String(word === topic));
      button.setAttribute('aria-label', `${word}，${count} 件案例`);
      const evidence = element('span', 'cloud-word-evidence');
      const image = element('img', 'cloud-word-thumb');
      image.src = visible.find(item => item.keywords.includes(word)).src;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.width = 36;
      image.height = 34;
      evidence.append(element('small', '', `(${count})`), image);
      button.append(element('span', 'cloud-word-label', word), evidence);
      return button;
    }));
    if (!matches.length) words.append(element('p', 'cloud-no-word', '没有匹配的关键词'));
  }
  function place(item, x, y, scale, distant) {
    const node = nodes.get(item.id);
    node.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    node.classList.toggle('is-distant', distant);
    node.classList.toggle('is-near', Boolean(topic && !distant));
    positions.set(item.id, { x, y, scale });
  }
  function connect(layer, first, second, strength = 1) {
    const a = positions.get(first.id), b = positions.get(second.id);
    if (!a || !b) return;
    layer.append(svg('path', { d: `M${a.x},${a.y} Q${(a.x + b.x) / 2},${(a.y + b.y) / 2 - 35} ${b.x},${b.y}`, 'stroke-width': strength }));
  }
  function addGroupLabel(group, x, y, width) {
    const label = svg('text', { x, y: y + 36 });
    label.textContent = group.title;
    const count = svg('text', { x: x + width, y: y + 36, 'text-anchor': 'end', class: 'cloud-group-count' });
    count.textContent = group.items.length;
    const rule = svg('line', { x1: x, x2: x + width, y1: y + 48, y2: y + 48 });
    groupLabels.append(label, count, rule);
  }

  function arrangeGroups(matches) {
    const matched = new Map(matches.map(item => [item.id, item]));
    const groups = lenses[lens].map(group => ({
      title: group.title,
      items: group.ids.map(id => matched.get(id)).filter(Boolean)
    })).filter(group => group.items.length);
    groupLabels.replaceChildren();
    if (!groups.length) return { left: 0, top: 0, right: 2000, bottom: 1400 };

    const seen = new Set();
    const ordered = [...groups.flatMap(group => group.items), ...matches].filter(item => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    // A staggered lattice cropped by distance gives a filled circular silhouette.
    // Equal-sized slots keep photographs apart, while their own aspect ratios vary.
    const reach = Math.ceil(Math.sqrt(ordered.length)) + 1;
    const slots = [];
    for (let row = -reach; row <= reach; row++) {
      for (let column = -reach; column <= reach; column++) {
        const x = (column + (Math.abs(row) % 2) / 2) * 162;
        const y = row * 118;
        slots.push({ x, y, radius: Math.hypot(x, y), angle: Math.atan2(y, x) });
      }
    }
    const disk = slots.sort((a, b) => a.radius - b.radius || a.angle - b.angle).slice(0, ordered.length);
    const extent = Math.max(0, ...disk.map(slot => slot.radius)) + 90;
    // Each lens orders cases into adjacent sectors, keeping the same circular volume.
    disk.sort((a, b) => a.angle - b.angle || a.radius - b.radius);
    ordered.forEach((item, index) => {
      const { width, height } = item.atlasSize;
      const scale = Math.min(146 / width, 96 / height, 1.45);
      place(item, extent + disk[index].x, extent + disk[index].y, scale, false);
    });
    return { left: 0, top: 0, right: extent * 2, bottom: extent * 2 };
  }
  function layout() {
    clearInspection();
    links.replaceChildren();
    const ids = new Set(visible.map(item => item.id));
    nodes.forEach((node, id) => {
      node.style.display = ids.has(id) ? '' : 'none';
      node.setAttribute('aria-description', lensTitles[lens].get(id));
    });
    lensButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cloudLens === lens)));
    const matches = topic ? visible.filter(item => item.keywords.includes(topic)) : visible;
    root.querySelector('.cloud-heading h2').textContent = topic || '图像群 / Image Field';
    root.querySelector('.cloud-status').textContent = topic ? matches.length + ' matches / ' + visible.length + ' cases' : visible.length + ' cases / ' + visible.length + ' 件案例';
    play.hidden = !topic || !matches.length;
    play.dataset.keywordPlay = topic;
    play.dataset.programIds = matches.map(item => item.id).join(' ');
    words.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cloudWord === topic)));
    updateRelationships(keywordCounts(), matches);
    currentBounds = arrangeGroups(matches);
    if (topic) {
      const { right, bottom } = currentBounds;
      const centerX = right / 2, centerY = bottom / 2;
      const distant = visible.filter(item => !item.keywords.includes(topic));
      distant.forEach((item, index) => {
        const angle = index * 2.39996;
        const spacing = 1.45 + hash(item.id) % 6 * .075;
        place(item, centerX + Math.cos(angle) * (centerX + 150) * spacing,
          centerY + Math.sin(angle) * (centerY + 100) * spacing, .55, true);
      });
      matches.forEach(item => imageLayer.append(nodes.get(item.id)));
    }
    camera.fit(currentBounds);
  }
  function selectWord(word, reveal = true) {
    topic = word;
    preview.hidden = true;
    if (topic) setMode('images', false);
    else layout();
    updateURL();
    if (topic && reveal) {
      const heading = root.querySelector('.cloud-heading h2');
      heading.focus({ preventScroll: true });
      root.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  }
  function previewCase(id) {
    if (inspected === id || stage.classList.contains('is-panning')) return;
    clearInspection();
    inspected = id;
    const item = { id, ...data[id] };
    const link = preview.querySelector('.cloud-preview-link');
    link.href = item.href;
    link.dataset.screenCase = id;
    link.setAttribute('aria-haspopup', 'dialog');
    link.querySelector('strong').textContent = item.title;
    link.querySelector('img').src = item.src;
    link.querySelector('.cloud-preview-meta').textContent = [item.category, item.creator, item.date || item.year].filter(Boolean).join(' · ');
    link.querySelector('.cloud-preview-lenses').textContent = `${lensTitles.front.get(id)} ↔ ${lensTitles.back.get(id)}`;
    preview.querySelector('.cloud-details-link').href = item.href;
    preview.querySelector('.cloud-preview-words').replaceChildren(...item.keywords.map(word => {
      const button = element('button', '', word);
      button.type = 'button';
      button.dataset.cloudWord = word;
      return button;
    }));
    preview.hidden = false;
    stage.classList.add('is-inspecting');
    nodes.get(id).classList.add('is-current');
    const related = visible.filter(other => other.id !== id).map(other => ({ other, shared: other.keywords.filter(word => item.keywords.includes(word)).length })).filter(entry => entry.shared).sort((a, b) => b.shared - a.shared).slice(0, 12);
    related.forEach(({ other, shared }) => { nodes.get(other.id).classList.add('is-related'); connect(relations, item, other, .8 + shared * .4); });
    imageLayer.append(nodes.get(id));
  }
  function clearInspection() {
    inspected = undefined;
    preview.hidden = true;
    stage.classList.remove('is-inspecting');
    relations.replaceChildren();
    nodes.forEach(node => node.classList.remove('is-current', 'is-related'));
  }
  root.querySelector('.cloud-preview-close').addEventListener('click', clearInspection);
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-cloud-word]');
    if (!button) return;
    event.preventDefault();
    selectWord(button.dataset.cloudWord);
    if (preview.contains(button)) root.querySelector('.cloud-heading h2').focus({ preventScroll: true });
  });
  field.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const node = event.target.closest('.cloud-node');
    if (node) previewCase(node.dataset.screenCase);
  });
  field.addEventListener('focusin', event => {
    const node = event.target.closest('.cloud-node');
    if (node) previewCase(node.dataset.screenCase);
  });
  root.querySelector('.cloud-reset').addEventListener('click', () => {
    search.value = '';
    renderWords();
    selectWord('');
  });
  search.addEventListener('input', renderWords);
  document.addEventListener('archive:filters', event => {
    const ids = new Set(event.detail);
    visible = all.filter(item => ids.has(item.id));
    preview.hidden = true;
    renderWords();
    if (mode === 'images') layout();
  });
  const ids = new Set([...document.querySelectorAll('.record:not([hidden])')].map(record => record.dataset.caseId));
  visible = all.filter(item => ids.has(item.id));
  renderWords();
  setMode(mode, false);
})();
