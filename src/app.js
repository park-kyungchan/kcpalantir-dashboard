(function (window) {
  'use strict';
  const KC = window.KC;
  const { state, NODE_MAP, TOUR_ORDER, REDUCED_MOTION, escHtml, applyTheme } = KC;
  const { canvas, pickFrontMostNode, updateHoverNameplate, drawScene, getActiveScenarioStep, getViewW } = KC.engine3d;
  const { openNodeReader, closeNodeReader, renderReadingStage, setHighlightedTerm, updateMasteryCounters } = KC.reader;
  const { atlasModal, openConceptAtlas } = KC.atlas;
  const { setMode, updateScenarioBar, stepScenario, applyPreset, updateSimUi } = KC.simulator;
  const { renderMaturityModal } = KC.maturity;

  const hoverPlateEl = document.getElementById('hover-plate');
  const matModal = document.getElementById('modal-maturity');

  function updateHudClock() {
    const chip = document.getElementById('hud-live-chip');
    const lbl = document.getElementById('hud-live-label');
    const clk = document.getElementById('hud-clock');
    const snap = KC.snap || {};
    const aState = window.KC_DASHBOARD_ADAPTER.getState();
    const ver = (snap.ontology_schema && snap.ontology_schema.live_version) || 54;

    chip.classList.remove('is-stale', 'is-auth-expired');
    if (aState.authExpired) {
      // Carbon SF-01: clear re-authentication prompt when Cloudflare Access cookie expires
      chip.classList.add('is-auth-expired');
      lbl.textContent = 'AUTH EXPIRED — RELOAD TO SIGN IN';
    } else if (aState.stale) {
      chip.classList.add('is-stale');
      lbl.textContent = 'STALE >90s · work@' + ver;
    } else {
      const modeTag = aState.mode === 'live' ? 'LIVE KV' : 'PG17 LIVE';
      lbl.textContent = modeTag + ' · work@' + ver;
    }
    const ts = (snap.generated_at || '').replace('T', ' ').replace('Z', ' UTC');
    clk.textContent = 'MEASURED · ' + (ts || '-');
  }

  // Register primary 3D orbital view plugin
  KC.registerView('orbital-3d', {
    id: 'orbital-3d',
    label: '3D Orbital Diorama',
    render: drawScene,
    onSnapshot: function () {
      updateHudClock();
      if (state.readerOpen) renderReadingStage();
      if (matModal && matModal.classList.contains('is-open')) renderMaturityModal();
      if (state.hoveredNodeId) updateHoverNameplate();
    }
  });

  // Pointer controls
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.dragging = true;
    state.dragShift = e.shiftKey;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    state.dragMoved = false;
    state.autoOrbit = false;
  });

  canvas.addEventListener('pointermove', (e) => {
    state.pointerX = e.clientX;
    state.pointerY = e.clientY;
    if (state.dragging) {
      const dx = e.clientX - state.dragStartX;
      const dy = e.clientY - state.dragStartY;
      if (Math.hypot(dx, dy) > 4) state.dragMoved = true;
      state.dragStartX = e.clientX;
      state.dragStartY = e.clientY;
      if (state.dragShift || e.shiftKey) {
        state.targetPanX = Math.max(-320, Math.min(320, state.targetPanX + dx));
        state.targetPanY = Math.max(-240, Math.min(240, state.targetPanY + dy));
      } else {
        state.targetYaw += dx * 0.0068;
        state.targetPitch = Math.max(-0.22, Math.min(1.28, state.targetPitch + dy * 0.0058));
      }
      hoverPlateEl.classList.remove('is-visible');
      return;
    }
    const hit = pickFrontMostNode(e.clientX, e.clientY);
    state.hoveredNodeId = hit ? hit.id : null;
    canvas.classList.toggle('is-hovering', Boolean(hit));
    updateHoverNameplate();
  });

  canvas.addEventListener('pointerup', (e) => {
    const wasClick = state.dragging && !state.dragMoved;
    state.dragging = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    if (wasClick) {
      const hit = pickFrontMostNode(e.clientX, e.clientY);
      if (hit) openNodeReader(hit.id);
      else if (state.readerOpen) closeNodeReader();
    }
  });

  canvas.addEventListener('pointerleave', () => {
    state.hoveredNodeId = null;
    canvas.classList.remove('is-hovering');
    hoverPlateEl.classList.remove('is-visible');
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.91 : 1.09;
    state.targetZoom = Math.max(0.55, Math.min(2.15, state.targetZoom * factor));
  }, { passive: false });

  canvas.addEventListener('dblclick', (e) => {
    if (!pickFrontMostNode(e.clientX, e.clientY)) applyPreset('WIDE');
  });

  // UI controls
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });
  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });
  document.getElementById('spread-slider').addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    state.targetSpread = pct / 100;
    document.getElementById('spread-val').textContent = pct + '%';
  });

  document.getElementById('btn-sc-prev').addEventListener('click', () => stepScenario(-1));
  document.getElementById('btn-sc-next').addEventListener('click', () => stepScenario(1));
  document.getElementById('btn-sc-play').addEventListener('click', () => {
    state.playing = !state.playing;
    updateScenarioBar();
  });
  document.getElementById('btn-sc-open').addEventListener('click', () => {
    const step = getActiveScenarioStep();
    if (step && step.node) openNodeReader(step.node, 1);
  });

  document.getElementById('btn-atlas').addEventListener('click', () => openConceptAtlas(''));
  document.getElementById('btn-atlas-close').addEventListener('click', () => atlasModal.classList.remove('is-open'));

  document.getElementById('btn-maturity').addEventListener('click', () => {
    renderMaturityModal();
    matModal.classList.add('is-open');
  });
  document.getElementById('btn-mat-close').addEventListener('click', () => matModal.classList.remove('is-open'));
  matModal.addEventListener('click', (e) => { if (e.target === matModal) matModal.classList.remove('is-open'); });

  document.getElementById('btn-labels').addEventListener('click', (e) => {
    state.showAllLabels = !state.showAllLabels;
    const btn = e.currentTarget;
    btn.classList.toggle('is-active', state.showAllLabels);
    btn.setAttribute('aria-pressed', String(state.showAllLabels));
  });

  document.getElementById('btn-theme').addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  document.getElementById('tb-clear').addEventListener('click', () => setHighlightedTerm(null));
  document.getElementById('btn-rs-close').addEventListener('click', closeNodeReader);
  document.getElementById('btn-rs-wide').addEventListener('click', (e) => {
    state.readerWide = !state.readerWide;
    document.body.classList.toggle('reader-wide', state.readerWide);
    e.currentTarget.classList.toggle('is-active', state.readerWide);
    e.currentTarget.setAttribute('aria-pressed', String(state.readerWide));
    if (state.readerOpen && getViewW() > 960) {
      state.targetStageShiftRatio = state.readerWide ? 0.29 : 0.23;
    }
  });

  document.querySelectorAll('.rs-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.readerTab = Number(btn.dataset.rtab);
      state.activeInlineTerm = null;
      renderReadingStage();
    });
  });

  // Chaos popover
  const chaosPop = document.getElementById('chaos-popover');
  const chaosTrigger = document.getElementById('btn-chaos-pop');
  chaosTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = chaosPop.classList.toggle('is-open');
    chaosTrigger.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.chaos-wrap')) {
      chaosPop.classList.remove('is-open');
      chaosTrigger.setAttribute('aria-expanded', 'false');
    }
  });
  document.getElementById('sim-pc').addEventListener('click', () => { state.sim.pcOffline = !state.sim.pcOffline; updateSimUi(); });
  document.getElementById('sim-g1').addEventListener('click', () => { state.sim.g1Attack = !state.sim.g1Attack; updateSimUi(); });
  document.getElementById('sim-rb').addEventListener('click', () => {
    state.sim.rollbackDrill = !state.sim.rollbackDrill;
    if (state.sim.rollbackDrill) applyPreset('L1');
    updateSimUi();
  });

  // Keyboard modal
  const kbdModal = document.getElementById('modal-kbd');
  document.getElementById('btn-kbd').addEventListener('click', () => kbdModal.classList.add('is-open'));
  document.getElementById('btn-kbd-close').addEventListener('click', () => kbdModal.classList.remove('is-open'));
  kbdModal.addEventListener('click', (e) => { if (e.target === kbdModal) kbdModal.classList.remove('is-open'); });

  const kbdList = document.getElementById('kbd-node-list');
  kbdList.innerHTML = TOUR_ORDER.map((id) => {
    const n = NODE_MAP[id];
    const lTag = n.layer === 1 ? 'L3' : n.layer === 0 ? 'L2' : 'L1';
    return '<button type="button" class="kbd-node-btn" data-kbd-jump="' + escHtml(id) + '"><strong>' + escHtml(lTag) + '</strong> · ' + escHtml(n.shortTitle) + '</button>';
  }).join('');
  kbdList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-kbd-jump]');
    if (!b) return;
    kbdModal.classList.remove('is-open');
    openNodeReader(b.dataset.kbdJump, 1);
  });

  window.addEventListener('keydown', (e) => {
    const inInput = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (e.key === 'Escape') {
      if (atlasModal.classList.contains('is-open')) atlasModal.classList.remove('is-open');
      else if (matModal.classList.contains('is-open')) matModal.classList.remove('is-open');
      else if (kbdModal.classList.contains('is-open')) kbdModal.classList.remove('is-open');
      else if (chaosPop.classList.contains('is-open')) chaosPop.classList.remove('is-open');
      else if (state.readerOpen) closeNodeReader();
      else if (state.highlightedTerm) setHighlightedTerm(null);
      return;
    }
    if (inInput) return;
    if (e.key === '/') { e.preventDefault(); openConceptAtlas(''); }
    else if (e.key === '?') { kbdModal.classList.toggle('is-open'); }
    else if (e.key === '0') { applyPreset('WIDE'); }
    else if (e.key === '1' || e.key === '2' || e.key === '3') {
      if (state.readerOpen) { state.readerTab = Number(e.key); state.activeInlineTerm = null; renderReadingStage(); }
    } else if (e.key === 'ArrowLeft') {
      if (state.mode !== 'LIVE') stepScenario(-1);
      else { state.autoOrbit = false; state.targetYaw -= 0.16; }
    } else if (e.key === 'ArrowRight') {
      if (state.mode !== 'LIVE') stepScenario(1);
      else { state.autoOrbit = false; state.targetYaw += 0.16; }
    } else if (e.key === 'ArrowUp') { state.targetPitch = Math.min(1.28, state.targetPitch + 0.1); }
    else if (e.key === 'ArrowDown') { state.targetPitch = Math.max(-0.22, state.targetPitch - 0.1); }
    else if (e.key === ' ') {
      if (state.mode !== 'LIVE') { e.preventDefault(); state.playing = !state.playing; updateScenarioBar(); }
    }
  });

  // Animation loop
  let lastTs = 0;
  function stepSpring(cur, target, factor) {
    if (REDUCED_MOTION) return target;
    return cur + (target - cur) * factor;
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    if (document.hidden) { lastTs = ts; return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    state.time += dt;
    if (state.autoOrbit && !state.dragging && !state.hoveredNodeId && !state.readerOpen) {
      state.targetYaw += dt * 0.055;
    }
    if (state.mode !== 'LIVE' && state.playing && !state.readerOpen) {
      state.stepTimer += dt;
      if (state.stepTimer >= 5.2) stepScenario(1);
    }
    const k = Math.min(1, dt * 8.5);
    state.yaw = stepSpring(state.yaw, state.targetYaw, k);
    state.pitch = stepSpring(state.pitch, state.targetPitch, k);
    state.zoom = stepSpring(state.zoom, state.targetZoom, k);
    state.panX = stepSpring(state.panX, state.targetPanX, k);
    state.panY = stepSpring(state.panY, state.targetPanY, k);
    state.spread = stepSpring(state.spread, state.targetSpread, k);
    state.focusX = stepSpring(state.focusX, state.targetFocusX, k);
    state.focusY = stepSpring(state.focusY, state.targetFocusY, k);
    state.focusZ = stepSpring(state.focusZ, state.targetFocusZ, k);
    state.stageShiftRatio = stepSpring(state.stageShiftRatio, state.targetStageShiftRatio, Math.min(1, dt * 6.5));
    drawScene();
    if (state.hoveredNodeId) updateHoverNameplate();
  }

  window.KC_DASHBOARD_ADAPTER.onUpdate(() => {
    Object.keys(KC.views).forEach((k) => {
      if (typeof KC.views[k].onSnapshot === 'function') KC.views[k].onSnapshot();
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && window.KC_DASHBOARD_ADAPTER.isLiveHost()) {
      window.KC_DASHBOARD_ADAPTER.connect();
    } else if (document.hidden) {
      window.KC_DASHBOARD_ADAPTER.disconnect();
    }
  });

  // Boot
  updateHudClock();
  updateMasteryCounters();
  updateSimUi();
  if (window.KC_DASHBOARD_ADAPTER.isLiveHost()) {
    window.KC_DASHBOARD_ADAPTER.connect();
  }
  requestAnimationFrame(frame);
})(window);
