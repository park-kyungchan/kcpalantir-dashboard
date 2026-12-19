(function (window) {
  'use strict';
  const KC = window.KC;
  const { state, GLOSSARY, NODES, NODE_MAP, TOUR_ORDER, TERM_TO_NODES, escHtml, fmtNum, saveLearnedSet, copyTextSafe } = KC;

  const readerEl = document.getElementById('reading-stage');
  const readerBodyEl = document.getElementById('rs-body');
  const progressFillEl = document.getElementById('rs-progress-fill');
  const termTooltipEl = document.getElementById('term-tooltip');

  // Sort glossary keys longest-first for clean non-overlapping inline tokenization
  const SORTED_TERMS = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
  const TERM_REGEX = new RegExp(
    '(' + SORTED_TERMS.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')',
    'g'
  );

  function linkifyTerms(plainText) {
    const safe = escHtml(plainText);
    return safe.replace(TERM_REGEX, (match) => {
      if (!GLOSSARY[match]) return match;
      const isOpen = state.activeInlineTerm === match ? ' is-open' : '';
      return `<button type="button" class="term-chip${isOpen}" data-term="${escHtml(match)}">${escHtml(match)}</button>`;
    });
  }

  function renderInlineConceptHtml(term) {
    const info = GLOSSARY[term];
    if (!info) return '';
    const learned = state.learnedTerms.has(term);
    const nodesUsing = TERM_TO_NODES[term] || [];
    return `
      <div class="inline-concept-card" role="region" aria-label="${escHtml(term)} 용어 설명">
        <div class="ic-top">
          <span class="ic-term">${escHtml(term)}</span>
          <span class="ic-cat">${escHtml(info.category)}</span>
        </div>
        <p class="ic-def">${escHtml(info.meaning)}</p>
        <div class="ic-example">호스트 예시: ${escHtml(info.example)}</div>
        <div class="ic-foot">
          <span>3D 캔버스에서 이 용어가 작동하는 노드 ${nodesUsing.length}곳 강조 중</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="learn-toggle ${learned ? 'is-learned' : ''}" data-toggle-learn="${escHtml(term)}">${learned ? '✔ 이해함' : '이해함 표시'}</button>
            <button type="button" class="rs-btn" data-close-inline>접기</button>
          </div>
        </div>
      </div>
    `;
  }

  function setHighlightedTerm(term) {
    state.highlightedTerm = term || null;
    const banner = document.getElementById('term-banner');
    if (state.highlightedTerm && GLOSSARY[state.highlightedTerm]) {
      const cnt = (TERM_TO_NODES[state.highlightedTerm] || []).length;
      document.getElementById('tb-term').textContent = state.highlightedTerm;
      document.getElementById('tb-count').textContent = String(cnt);
      banner.classList.add('is-visible');
    } else {
      banner.classList.remove('is-visible');
    }
  }

  function updateMasteryCounters() {
    const total = Object.keys(GLOSSARY).length;
    const learned = state.learnedTerms.size;
    const hudEl = document.getElementById('hud-mastery-count');
    if (hudEl) hudEl.textContent = `${learned}/${total}`;
  }

  function openNodeReader(nodeId, switchToTab) {
    const node = NODE_MAP[nodeId];
    if (!node) return;
    state.selectedNodeId = nodeId;
    state.readerOpen = true;
    state.activeInlineTerm = null;
    if (switchToTab) state.readerTab = switchToTab;
    state.autoOrbit = false;

    // Smoothly shift 3D projection leftward & gently focus toward node
    const w = getNodeWorldPos(node);
    state.targetFocusX = w.x * 0.24;
    state.targetFocusY = w.y * 0.24;
    state.targetFocusZ = w.z * 0.42;
    state.targetStageShiftRatio = KC.engine3d.getViewW() > 960 ? (state.readerWide ? 0.29 : 0.23) : 0;

    document.body.classList.add('reader-open');
    readerEl.classList.add('is-open');
    readerEl.setAttribute('aria-hidden', 'false');
    const _hp = document.getElementById('hover-plate'); if (_hp) _hp.classList.remove('is-visible');

    renderReadingStage();
  }

  function closeNodeReader() {
    state.readerOpen = false;
    state.selectedNodeId = null;
    state.activeInlineTerm = null;
    state.targetStageShiftRatio = 0;
    state.targetFocusX = 0;
    state.targetFocusY = 0;
    state.targetFocusZ = 0;
    document.body.classList.remove('reader-open');
    readerEl.classList.remove('is-open');
    readerEl.setAttribute('aria-hidden', 'true');
  }

  function renderReadingStage() {
    const node = NODE_MAP[state.selectedNodeId];
    if (!node) return;

    const layerTxt = node.layer === 1 ? 'L3 · 제어/인터페이스' : node.layer === 0 ? 'L2 · 실행/검증/정책' : 'L1 · 저장/잠금/백업';
    const st = KC.bindings.evalStatus(node, KC.snap, state.sim);
    const stCls = st.kind === 'err' ? 'err' : st.kind === 'warn' ? 'warn' : 'ok';

    document.getElementById('rs-badges').innerHTML = `
      <span class="rs-pill">${escHtml(layerTxt)}</span>
      <span class="rs-pill ${stCls}">${escHtml(st.symbol)} ${escHtml(st.label)}</span>
    `;
    document.getElementById('rs-title').textContent = node.name;
    document.getElementById('rs-subtitle').textContent = node.role;

    const kpis = KC.bindings.evalKpis(node, KC.snap);
    document.getElementById('rs-kpis').innerHTML = kpis.map((k) => `
      <span class="rs-kpi"><span class="rs-kpi-label">${escHtml(k.label)}</span><span class="rs-kpi-val">${escHtml(k.val)}</span></span>
    `).join('');

    const nodeTerms = node.terms || [];
    const learnedHere = nodeTerms.filter((t) => state.learnedTerms.has(t)).length;
    document.getElementById('rs-tab3-label').textContent = `핵심 용어 (${learnedHere}/${nodeTerms.length})`;

    document.querySelectorAll('.rs-tab').forEach((btn) => {
      const active = Number(btn.dataset.rtab) === state.readerTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (state.readerTab === 1) {
      const upstreams = EDGES.filter((e) => e.to === node.id);
      const downstreams = EDGES.filter((e) => e.from === node.id);

      readerBodyEl.innerHTML = `
        <section class="prose-block" data-para="what">
          <div class="prose-kicker">01 · 구성요소 정의 (비유 없음)</div>
          <h3 class="prose-h">이 구성요소가 정확히 무엇인가</h3>
          <p class="prose-p">${linkifyTerms(node.plain.what)}</p>
          <div class="inline-concept-slot" data-slot="what"></div>
        </section>

        <section class="prose-block" data-para="why">
          <div class="prose-kicker">02 · 존재 이유와 장애 예방</div>
          <h3 class="prose-h">왜 필요한가 (없을 때 발생하는 문제)</h3>
          <p class="prose-p">${linkifyTerms(node.plain.why)}</p>
          <div class="inline-concept-slot" data-slot="why"></div>
        </section>

        <section class="prose-block">
          <div class="prose-kicker">03 · 직접 연결 그래프 (클릭하여 이동)</div>
          <h3 class="prose-h">어디에 연결되어 있는가</h3>
          <div class="neighbor-grid">
            <div class="neighbor-col">
              <div class="neighbor-col-title">← 호출 / 입력 (Upstream · ${upstreams.length})</div>
              <div class="neighbor-list">
                ${upstreams.length ? upstreams.map((e) => `
                  <button type="button" class="neighbor-chip" data-jump-node="${escHtml(e.from)}">
                    <span class="nc-name">${escHtml(NODE_MAP[e.from]?.shortTitle || e.from)}</span>
                    <span class="nc-proto">${escHtml(e.proto)}</span>
                  </button>
                `).join('') : '<span style="font-size:12.5px;color:var(--reader-muted);">최상위 외부 진입 노드입니다.</span>'}
              </div>
            </div>
            <div class="neighbor-col">
              <div class="neighbor-col-title">→ 전달 / 저장 (Downstream · ${downstreams.length})</div>
              <div class="neighbor-list">
                ${downstreams.length ? downstreams.map((e) => `
                  <button type="button" class="neighbor-chip" data-jump-node="${escHtml(e.to)}">
                    <span class="nc-name">${escHtml(NODE_MAP[e.to]?.shortTitle || e.to)}</span>
                    <span class="nc-proto">${escHtml(e.proto)}</span>
                  </button>
                `).join('') : '<span style="font-size:12.5px;color:var(--reader-muted);">최종 저장·백업 종단 노드입니다.</span>'}
              </div>
            </div>
          </div>
        </section>
      `;
    } else if (state.readerTab === 2) {
      const ev = KC.bindings.evalEvidence(node, KC.snap);
      readerBodyEl.innerHTML = `
        <section class="prose-block">
          <div class="prose-kicker">EXECUTION TRACE · 4단계 실행 흐름</div>
          <h3 class="prose-h">입력부터 결과 저장까지의 실제 작동 순서</h3>
          <div class="trace-list">
            ${node.trace.map((step, i) => `
              <div class="trace-step" data-para="tr-${i}">
                <span class="trace-dot">${i + 1}</span>
                <div class="trace-stage">${escHtml(step.stage)}</div>
                <p class="trace-text">${linkifyTerms(step.text)}</p>
                <div class="inline-concept-slot" data-slot="tr-${i}"></div>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="prose-block">
          <div class="prose-kicker">EVIDENCE · 실측 vs 계획 구분</div>
          <div class="evidence-strip">
            <div class="ev-card">
              <span class="ev-tag measured">MEASURED (라이브 실측)</span>
              <p class="ev-body">${escHtml(ev.measured)}</p>
            </div>
            <div class="ev-card">
              <span class="ev-tag projected">PROJECTED (Wave 2b 계획)</span>
              <p class="ev-body">${escHtml(ev.projected)}</p>
            </div>
          </div>
        </section>

        <section class="prose-block">
          <div class="prose-kicker">READ-ONLY CLI · 터미널 검증 명령 복사</div>
          <h3 class="prose-h">상태를 변경하지 않고 직접 확인하는 명령어</h3>
          <div class="cli-box">
            ${(node.cli || []).map((c, idx) => `
              <div class="cli-item">
                <div class="cli-cmd-wrap">
                  <div class="cli-desc">${escHtml(c.desc)}</div>
                  <div class="cli-cmd">${escHtml(c.cmd)}</div>
                </div>
                <button type="button" class="copy-btn" data-copy-cmd="${escHtml(c.cmd)}" data-copy-idx="${idx}">복사</button>
              </div>
            `).join('')}
          </div>
        </section>
      `;
    } else {
      readerBodyEl.innerHTML = `
        <div class="deck-summary">
          <span>이 노드의 핵심 프로그래밍 용어 <strong>${nodeTerms.length}개</strong> 중 <strong>${learnedHere}개</strong> 익힘</span>
          <button type="button" class="rs-btn" id="btn-open-atlas-from-tab">전체 43개 용어 지도 열기</button>
        </div>
        ${nodeTerms.map((term) => renderTermCardHtml(term)).join('')}
      `;
    }

    // Render Guided Architecture Tour footer
    const idx = TOUR_ORDER.indexOf(node.id);
    const prevId = TOUR_ORDER[(idx - 1 + TOUR_ORDER.length) % TOUR_ORDER.length];
    const nextId = TOUR_ORDER[(idx + 1) % TOUR_ORDER.length];
    document.getElementById('rs-tour-foot').innerHTML = `
      <button type="button" class="tour-btn prev" data-jump-node="${escHtml(prevId)}">
        <span class="tour-dir">← 이전 흐름 (${idx === 0 ? TOUR_ORDER.length : idx}/${TOUR_ORDER.length})</span>
        <span class="tour-name">${escHtml(NODE_MAP[prevId].shortTitle)}</span>
      </button>
      <button type="button" class="tour-btn next" data-jump-node="${escHtml(nextId)}">
        <span class="tour-dir">다음 연결 노드 (${((idx + 1) % TOUR_ORDER.length) + 1}/${TOUR_ORDER.length}) →</span>
        <span class="tour-name">${escHtml(NODE_MAP[nextId].shortTitle)}</span>
      </button>
    `;

    readerBodyEl.scrollTop = 0;
    progressFillEl.style.width = '0%';
  }

  function renderTermCardHtml(term) {
    const info = GLOSSARY[term];
    if (!info) return '';
    const learned = state.learnedTerms.has(term);
    const nodesUsing = TERM_TO_NODES[term] || [];
    return `
      <article class="term-card ${learned ? 'is-learned' : ''}">
        <div class="tc-head">
          <div class="tc-title-wrap">
            <span class="tc-term">${escHtml(term)}</span>
            <span class="tc-cat">${escHtml(info.category)}</span>
          </div>
          <button type="button" class="learn-toggle ${learned ? 'is-learned' : ''}" data-toggle-learn="${escHtml(term)}">${learned ? '✔ 이해함' : '이해함'}</button>
        </div>
        <div class="tc-label">문자 그대로의 뜻 (비유 없음)</div>
        <p class="tc-meaning">${escHtml(info.meaning)}</p>
        <div class="tc-label">이 호스트의 실제 예시</div>
        <div class="tc-host-ex">${escHtml(info.example)}</div>
        <div class="tc-links">
          <span style="font-size:11px;color:var(--reader-muted);margin-right:2px;">3D 노드:</span>
          ${nodesUsing.map((nid) => `
            <button type="button" class="tc-jump-btn" data-jump-node="${escHtml(nid)}" data-hl-term="${escHtml(term)}">${escHtml(NODE_MAP[nid]?.shortTitle || nid)}</button>
          `).join('')}
          ${(info.related || []).map((rt) => `
            <button type="button" class="tc-rel-btn" data-atlas-focus="${escHtml(rt)}">연관: ${escHtml(rt)}</button>
          `).join('')}
        </div>
      </article>
    `;
  }

  // Delegate clicks inside Reading Stage
  readerEl.addEventListener('click', (e) => {
    const jumpBtn = e.target.closest('[data-jump-node]');
    if (jumpBtn) {
      const targetId = jumpBtn.dataset.jumpNode;
      if (jumpBtn.dataset.hlTerm) setHighlightedTerm(jumpBtn.dataset.hlTerm);
      openNodeReader(targetId, 1);
      return;
    }

    const chip = e.target.closest('.term-chip');
    if (chip) {
      const term = chip.dataset.term;
      const container = chip.closest('[data-para]');
      const slot = container ? container.querySelector('.inline-concept-slot') : null;
      // Clear other inline slots
      readerBodyEl.querySelectorAll('.inline-concept-slot').forEach((s) => { s.innerHTML = ''; });
      readerBodyEl.querySelectorAll('.term-chip').forEach((c) => c.classList.remove('is-open'));

      if (state.activeInlineTerm === term) {
        state.activeInlineTerm = null;
        setHighlightedTerm(null);
      } else {
        state.activeInlineTerm = term;
        chip.classList.add('is-open');
        if (slot) slot.innerHTML = renderInlineConceptHtml(term);
        setHighlightedTerm(term);
      }
      return;
    }

    if (e.target.closest('[data-close-inline]')) {
      state.activeInlineTerm = null;
      readerBodyEl.querySelectorAll('.inline-concept-slot').forEach((s) => { s.innerHTML = ''; });
      readerBodyEl.querySelectorAll('.term-chip').forEach((c) => c.classList.remove('is-open'));
      setHighlightedTerm(null);
      return;
    }

    const learnBtn = e.target.closest('[data-toggle-learn]');
    if (learnBtn) {
      const term = learnBtn.dataset.toggleLearn;
      toggleTermLearned(term);
      return;
    }

    const copyBtn = e.target.closest('[data-copy-cmd]');
    if (copyBtn) {
      const cmd = copyBtn.dataset.copyCmd;
      copyTextSafe(cmd, copyBtn);
      return;
    }

    const relBtn = e.target.closest('[data-atlas-focus]');
    if (relBtn) {
      KC.atlas.openConceptAtlas(relBtn.dataset.atlasFocus);
      return;
    }

    if (e.target.closest('#btn-open-atlas-from-tab')) {
      KC.atlas.openConceptAtlas('');
    }
  });

  // Hover tooltip for inline term chips
  readerBodyEl.addEventListener('mouseover', (e) => {
    const chip = e.target.closest('.term-chip');
    if (!chip) return;
    const info = GLOSSARY[chip.dataset.term];
    if (!info) return;
    termTooltipEl.textContent = `${chip.dataset.term}: ${info.short}`;
    const rect = chip.getBoundingClientRect();
    const left = Math.max(12, Math.min(KC.engine3d.getViewW() - 332, rect.left));
    const top = Math.max(12, rect.top - 56);
    termTooltipEl.style.left = Math.round(left) + 'px';
    termTooltipEl.style.top = Math.round(top) + 'px';
    termTooltipEl.classList.add('is-visible');
  });
  readerBodyEl.addEventListener('mouseout', (e) => {
    if (e.target.closest('.term-chip')) {
      termTooltipEl.classList.remove('is-visible');
    }
  });

  // Reading scroll progress hairline
  readerBodyEl.addEventListener('scroll', () => {
    const max = readerBodyEl.scrollHeight - readerBodyEl.clientHeight;
    const pct = max > 0 ? Math.min(100, Math.max(0, (readerBodyEl.scrollTop / max) * 100)) : 0;
    progressFillEl.style.width = pct.toFixed(1) + '%';
  });

  function toggleTermLearned(term) {
    if (!GLOSSARY[term]) return;
    if (state.learnedTerms.has(term)) state.learnedTerms.delete(term);
    else state.learnedTerms.add(term);
    saveLearnedSet();
    updateMasteryCounters();
    if (state.readerOpen) {
      const prevScroll = readerBodyEl.scrollTop;
      const openTerm = state.activeInlineTerm;
      renderReadingStage();
      readerBodyEl.scrollTop = prevScroll;
      if (openTerm) {
        const btn = readerBodyEl.querySelector(`.term-chip[data-term="${CSS.escape(openTerm)}"]`);
        if (btn) btn.click();
      }
    }
    if (document.getElementById('modal-atlas').classList.contains('is-open')) {
      KC.atlas.renderConceptAtlas();
    }
  }


  KC.reader = {
    linkifyTerms,
    renderInlineConceptHtml,
    setHighlightedTerm,
    updateMasteryCounters,
    openNodeReader,
    closeNodeReader,
    renderReadingStage,
    renderTermCardHtml,
    toggleTermLearned,
    readerEl
  };
})(window);
