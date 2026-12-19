(function (window) {
  'use strict';
  const KC = window.KC;
  const { state, GLOSSARY, escHtml } = KC;

  const atlasModal = document.getElementById('modal-atlas');
  const atlasSearchInput = document.getElementById('atlas-search');
  const CATEGORIES = ['ALL', 'OS · 프로세스', '데이터베이스 · PG17', 'Ontology 엔진', '네트워크 · 보안', '에이전트 · CI/CD'];

  function openConceptAtlas(prefill) {
    atlasModal.classList.add('is-open');
    if (typeof prefill === 'string') {
      state.atlasQuery = prefill;
      atlasSearchInput.value = prefill;
      if (prefill) state.atlasCategory = 'ALL';
    }
    renderConceptAtlas();
    window.setTimeout(() => atlasSearchInput.focus(), 40);
  }

  function filterTerms(category, query) {
    const cat = category || 'ALL';
    const q = (query || '').trim().toLowerCase();
    return Object.keys(GLOSSARY).filter((term) => {
      const info = GLOSSARY[term];
      if (cat !== 'ALL' && info.category !== cat) return false;
      if (!q) return true;
      return term.toLowerCase().includes(q)
        || info.meaning.toLowerCase().includes(q)
        || info.example.toLowerCase().includes(q)
        || info.category.toLowerCase().includes(q);
    });
  }

  function renderConceptAtlas() {
    const total = Object.keys(GLOSSARY).length;
    document.getElementById('atlas-sub').textContent =
      `총 ${total}개 핵심 용어 중 ${state.learnedTerms.size}개 익힘 · 클릭한 용어의 3D 작동 노드로 바로 이동할 수 있습니다.`;

    document.getElementById('atlas-cats').innerHTML = CATEGORIES.map((c) => `
      <button type="button" class="cat-pill ${state.atlasCategory === c ? 'is-active' : ''}" data-cat="${escHtml(c)}">
        ${c === 'ALL' ? '전체' : escHtml(c)}
      </button>
    `).join('');

    const matched = filterTerms(state.atlasCategory, state.atlasQuery);

    const grid = document.getElementById('atlas-grid');
    grid.innerHTML = matched.length
      ? matched.map((t) => KC.reader.renderTermCardHtml(t)).join('')
      : '<p style="color:var(--reader-muted);font-size:14px;">일치하는 용어가 없습니다. 검색어나 분류 필터를 초기화해 보세요.</p>';
  }

  atlasModal.addEventListener('click', (e) => {
    if (e.target === atlasModal) { atlasModal.classList.remove('is-open'); return; }
    const catBtn = e.target.closest('[data-cat]');
    if (catBtn) {
      state.atlasCategory = catBtn.dataset.cat;
      renderConceptAtlas();
      return;
    }
    const learnBtn = e.target.closest('[data-toggle-learn]');
    if (learnBtn) {
      KC.reader.toggleTermLearned(learnBtn.dataset.toggleLearn);
      return;
    }
    const jumpBtn = e.target.closest('[data-jump-node]');
    if (jumpBtn) {
      const nid = KC.resolveNodeId(jumpBtn.dataset.jumpNode);
      const hl = jumpBtn.dataset.hlTerm;
      atlasModal.classList.remove('is-open');
      if (hl) KC.reader.setHighlightedTerm(hl);
      KC.reader.openNodeReader(nid, 1);
      return;
    }
    const relBtn = e.target.closest('[data-atlas-focus]');
    if (relBtn) {
      state.atlasCategory = 'ALL';
      state.atlasQuery = relBtn.dataset.atlasFocus;
      atlasSearchInput.value = state.atlasQuery;
      renderConceptAtlas();
    }
  });
  atlasSearchInput.addEventListener('input', (e) => {
    state.atlasQuery = e.target.value;
    renderConceptAtlas();
  });

  KC.atlas = { atlasModal, openConceptAtlas, renderConceptAtlas, CATEGORIES, filterTerms };
})(window);
