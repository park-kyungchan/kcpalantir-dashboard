(function (window) {
  'use strict';
  const KC = window.KC;
  const { state, NODES, NODE_MAP, TOUR_ORDER, REDUCED_MOTION, escHtml, applyTheme, getLayerForNode, resolveNodeId } = KC;
  const { canvas, pickFrontMostNode, updateHoverNameplate, drawScene, getActiveScenarioStep, getViewW, getCanvasRect } = KC.engine3d;
  const { openNodeReader, closeNodeReader, renderReadingStage, setHighlightedTerm, updateMasteryCounters } = KC.reader;
  const { atlasModal, openConceptAtlas } = KC.atlas;
  const { setMode, updateScenarioBar, stepScenario, setActiveLayer, applyPreset, updateSimUi } = KC.simulator;
  const { renderMaturityModal } = KC.maturity;

  const hoverPlateEl = document.getElementById('hover-plate');
  const matModal = document.getElementById('modal-maturity');
  const errBannerEl = document.getElementById('render-error-banner');
  const errMsgEl = document.getElementById('render-error-msg');
  const kbdList = document.getElementById('kbd-node-list');

  let rafId = null;
  let loopHalted = false;
  let lastTs = 0;
  let lastIdleDrawTs = 0;
  let scenarioIntervalId = null;

  // Multi-touch pointer state (KM-7)
  const activePointers = new Map();
  let pinchState = null;
  let suppressTapUntilMs = 0;
  let totalDragDist = 0;
  let pinchOccurredInGesture = false;

  function toCanvasCoords(clientX, clientY) {
    const r = getCanvasRect();
    return { x: clientX - r.left, y: clientY - r.top };
  }

  function shouldRunRaf() {
    if (loopHalted || document.hidden) return false;
    return state.viewMode !== 'mobile' || state.mobileTab === 'orbit';
  }

  function stopRaf() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function ensureRafRunning() {
    if (!shouldRunRaf()) {
      stopRaf();
      return;
    }
    if (rafId === null) {
      lastTs = 0;
      rafId = requestAnimationFrame(frame);
    }
  }

  function showRenderError(err) {
    const msg = err && err.message ? err.message : String(err);
    state.renderError = msg;
    loopHalted = true;
    stopRaf();
    if (scenarioIntervalId !== null) {
      clearInterval(scenarioIntervalId);
      scenarioIntervalId = null;
    }
    if (errBannerEl) {
      errBannerEl.setAttribute('data-render-error', '1');
      errBannerEl.classList.add('is-visible');
      if (errMsgEl) errMsgEl.textContent = msg;
    }
    document.body.setAttribute('data-render-error', '1');
  }

  function updateKbdNodeList() {
    if (!kbdList) return;
    kbdList.innerHTML = TOUR_ORDER.map((id) => {
      const n = NODE_MAP[id];
      const lTag = getLayerForNode(n).code;
      const title = KC.bindings.renderTemplate(n.shortTitle, KC.snap);
      return '<button type="button" class="kbd-node-btn" data-kbd-jump="' + escHtml(id) + '"><strong>' + escHtml(lTag) + '</strong> · ' + escHtml(title) + '</button>';
    }).join('');
  }

  function updateOntologySubStrip() {
    const snap = KC.snap || {};
    const os = snap.ontology_schema || {};
    const lm = snap.live_metrics || {};
    const ck = snap.counter_kpis || {};
    const a1h = lm.action_log_1h || {};
    const owing = ck.units_owing_use || {};
    const ver = os.live_version != null ? os.live_version : 54;
    const actionTotal = Number(os.action_type_count || 0);
    const actionCrit = Number(os.actions_with_criteria || 0);
    const critPct = actionTotal > 0 ? ((actionCrit / actionTotal) * 100).toFixed(1) + '%' : '미측정';

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('ont-strip-schema', 'work@' + ver);
    setTxt('ont-strip-semantic', `${os.object_type_count ?? '-'} Obj · ${os.link_type_count ?? '-'} Link · ${os.view_count ?? '-'} View`);
    setTxt('ont-strip-criteria', `${actionCrit}/${actionTotal} (${critPct})`);
    setTxt('ont-strip-fns', String(os.function_count ?? '-'));
    setTxt('ont-strip-owing', String(owing.canonical_count ?? 0));
    setTxt('ont-strip-refused', String(a1h.refused ?? 0));
  }

  function updateHudClock() {
    const chip = document.getElementById('hud-live-chip');
    const lbl = document.getElementById('hud-live-label');
    const clk = document.getElementById('hud-clock');
    const snap = KC.snap || {};
    const aState = window.KC_DASHBOARD_ADAPTER.getState();
    const ver = (snap.ontology_schema && snap.ontology_schema.live_version) || 54;

    chip.classList.remove('is-stale', 'is-auth-expired', 'is-fetch-error', 'is-offline');
    if (aState.authExpired) {
      chip.classList.add('is-auth-expired');
      lbl.textContent = 'AUTH EXPIRED — RELOAD TO SIGN IN';
    } else if (aState.fetchError) {
      chip.classList.add('is-fetch-error');
      lbl.textContent = 'REFRESH ERROR · work@' + ver;
    } else if (aState.stale && aState.mode === 'live') {
      chip.classList.add('is-stale');
      lbl.textContent = 'STALE · work@' + ver;
    } else if (aState.mode === 'live') {
      lbl.textContent = 'LIVE KV · work@' + ver;
    } else {
      // MF-10: never label embedded fallback snapshot as live
      chip.classList.add('is-offline');
      lbl.textContent = 'OFFLINE FALLBACK · work@' + ver;
    }
    const ts = (typeof snap.generated_at === 'string' ? snap.generated_at : '').replace('T', ' ').replace('Z', ' UTC');
    clk.textContent = (aState.mode === 'live' ? 'SNAPSHOT · ' : 'BASELINE · ') + (ts || '-');
    updateOntologySubStrip();
    updateKbdNodeList();
  }

  // Expose deterministic runtime diagnostics for Gate 7A + 7B verification (MF-02, MF-04, KM-10)
  function updateDebugHandle() {
    const counts = {};
    NODES.forEach((n) => {
      const code = getLayerForNode(n).id;
      counts[code] = (counts[code] || 0) + 1;
    });
    const aState = window.KC_DASHBOARD_ADAPTER.getState();
    const os = (KC.snap && KC.snap.ontology_schema) || {};
    window.__KC_DEBUG__ = {
      projectedCount: state.projected.size,
      renderedNodeCount: state.renderedNodeCount,
      renderedEdgeCount: state.renderedEdgeCount,
      completedFrames: state.completedFrames,
      lastError: state.renderError,
      activeLayer: state.activeLayer,
      layerCounts: counts,
      theme: state.theme,
      mode: state.mode,
      scenarioStep: state.scenarioStep,
      readerOpen: state.readerOpen,
      selectedNodeId: state.selectedNodeId,
      hoveredNodeId: state.hoveredNodeId,
      sim: Object.assign({}, state.sim),
      adapterMode: aState.mode,
      adapterStale: aState.stale,
      adapterFetchError: aState.fetchError,
      adapterAuthExpired: aState.authExpired,
      viewMode: state.viewMode,
      mobileTab: state.mobileTab,
      sheetDetent: state.sheetDetent,
      hitRadiusPx: state.hitRadiusPx,
      lastPointerType: state.lastPointerType,
      rafActive: rafId !== null,
      zoom: state.zoom,
      targetZoom: state.targetZoom,
      canvasWidth: KC.engine3d.getViewW(),
      canvasHeight: KC.engine3d.getViewH(),
      liveVersion: os.live_version != null ? os.live_version : null,
      snapshotRev: KC.snap && KC.snap.snapshot_rev != null ? KC.snap.snapshot_rev : null
    };
  }

  KC.appHooks = {
    updateDebugHandle: updateDebugHandle,
    onViewOrTabChange: function () {
      ensureRafRunning();
      updateDebugHandle();
    }
  };

  // Register primary 3D orbital view plugin
  KC.registerView('orbital-3d', {
    id: 'orbital-3d',
    label: '3D Orbital Diorama',
    render: drawScene,
    onSnapshot: function () {
      updateHudClock();
      if (state.readerOpen) renderReadingStage({ preserveState: true });
      if (atlasModal && atlasModal.classList.contains('is-open')) KC.atlas.renderConceptAtlas();
      if (matModal && matModal.classList.contains('is-open')) renderMaturityModal();
      if (state.hoveredNodeId) updateHoverNameplate();
      if (KC.mobile && typeof KC.mobile.onSnapshot === 'function') KC.mobile.onSnapshot();
      updateDebugHandle();
    }
  });

  // Pointer & Multi-Touch controls (KM-6, KM-7)
  function initPinchFromActivePointers() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) {
      pinchState = null;
      return;
    }
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    pinchState = {
      startDist: Math.max(12, Math.hypot(dx, dy)),
      startZoom: state.targetZoom,
      midX: (pts[0].x + pts[1].x) * 0.5,
      midY: (pts[0].y + pts[1].y) * 0.5
    };
    pinchOccurredInGesture = true;
    state.dragMoved = true;
  }

  function clearPointer(pointerId, isCancel) {
    activePointers.delete(pointerId);
    if (activePointers.size < 2 && pinchState) {
      pinchState = null;
      suppressTapUntilMs = Date.now() + 260;
      if (activePointers.size === 1) {
        const rem = activePointers.values().next().value;
        state.dragStartX = rem.x;
        state.dragStartY = rem.y;
        state.dragMoved = true;
      }
    }
    if (activePointers.size === 0) {
      state.dragging = false;
      if (isCancel) {
        totalDragDist = 999;
        state.dragMoved = true;
      }
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    state.lastPointerType = e.pointerType || 'mouse';
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const loc = toCanvasCoords(e.clientX, e.clientY);
    activePointers.set(e.pointerId, { x: loc.x, y: loc.y });
    state.autoOrbit = false;
    if (activePointers.size === 1) {
      state.dragging = true;
      state.dragShift = e.shiftKey;
      state.dragStartX = loc.x;
      state.dragStartY = loc.y;
      state.dragMoved = false;
      totalDragDist = 0;
      pinchOccurredInGesture = false;
      pinchState = null;
    } else if (activePointers.size >= 2) {
      initPinchFromActivePointers();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const loc = toCanvasCoords(e.clientX, e.clientY);
    state.pointerX = loc.x;
    state.pointerY = loc.y;
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: loc.x, y: loc.y });
    }
    if (activePointers.size >= 2) {
      if (!pinchState) initPinchFromActivePointers();
      const pts = Array.from(activePointers.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const ratio = dist / pinchState.startDist;
      state.targetZoom = Math.max(0.55, Math.min(2.15, pinchState.startZoom * ratio));
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      state.targetPanX = Math.max(-320, Math.min(320, state.targetPanX + (midX - pinchState.midX)));
      state.targetPanY = Math.max(-240, Math.min(240, state.targetPanY + (midY - pinchState.midY)));
      pinchState.midX = midX;
      pinchState.midY = midY;
      hoverPlateEl.classList.remove('is-visible');
      hoverPlateEl.setAttribute('aria-hidden', 'true');
      return;
    }
    if (state.dragging && activePointers.size === 1) {
      const dx = loc.x - state.dragStartX;
      const dy = loc.y - state.dragStartY;
      totalDragDist += Math.hypot(dx, dy);
      const tapSlop = (e.pointerType === 'touch' || state.viewMode === 'mobile') ? 6 : 4;
      if (totalDragDist > tapSlop) state.dragMoved = true;
      state.dragStartX = loc.x;
      state.dragStartY = loc.y;
      if (state.dragShift || e.shiftKey) {
        state.targetPanX = Math.max(-320, Math.min(320, state.targetPanX + dx));
        state.targetPanY = Math.max(-240, Math.min(240, state.targetPanY + dy));
      } else {
        state.targetYaw += dx * 0.0068;
        state.targetPitch = Math.max(-0.22, Math.min(1.28, state.targetPitch + dy * 0.0058));
      }
      hoverPlateEl.classList.remove('is-visible');
      hoverPlateEl.setAttribute('aria-hidden', 'true');
      return;
    }
    if (state.viewMode !== 'mobile') {
      const hit = pickFrontMostNode(loc.x, loc.y);
      state.hoveredNodeId = hit ? hit.id : null;
      canvas.classList.toggle('is-hovering', Boolean(hit));
      updateHoverNameplate();
      updateDebugHandle();
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    const loc = toCanvasCoords(e.clientX, e.clientY);
    const wasTouch = e.pointerType === 'touch' || state.viewMode === 'mobile';
    const wasSingleGesture = activePointers.size === 1 && !pinchOccurredInGesture && Date.now() > suppressTapUntilMs;
    const wasClick = state.dragging && !state.dragMoved && wasSingleGesture;
    clearPointer(e.pointerId, false);
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    if (wasClick) {
      const hit = pickFrontMostNode(loc.x, loc.y, { isTouch: wasTouch, minHitRadius: wasTouch ? 32 : 0 });
      if (hit) openNodeReader(hit.id, 1, { detent: 'half' });
      else if (state.readerOpen) closeNodeReader();
      updateDebugHandle();
    }
  });

  canvas.addEventListener('pointercancel', (e) => {
    clearPointer(e.pointerId, true);
    updateDebugHandle();
  });

  canvas.addEventListener('lostpointercapture', (e) => {
    clearPointer(e.pointerId, true);
    updateDebugHandle();
  });

  canvas.addEventListener('pointerleave', () => {
    if (state.viewMode === 'mobile') return;
    state.hoveredNodeId = null;
    canvas.classList.remove('is-hovering');
    hoverPlateEl.classList.remove('is-visible');
    hoverPlateEl.setAttribute('aria-hidden', 'true');
    updateDebugHandle();
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.91 : 1.09;
    state.targetZoom = Math.max(0.55, Math.min(2.15, state.targetZoom * factor));
  }, { passive: false });

  canvas.addEventListener('dblclick', (e) => {
    const loc = toCanvasCoords(e.clientX, e.clientY);
    if (!pickFrontMostNode(loc.x, loc.y)) setActiveLayer('ALL');
  });

  // UI controls
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => { setMode(btn.dataset.mode); updateDebugHandle(); });
  });
  document.querySelectorAll('[data-layer-filter]').forEach((btn) => {
    btn.addEventListener('click', () => { setActiveLayer(btn.dataset.layerFilter); updateDebugHandle(); });
  });
  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => { applyPreset(btn.dataset.preset); updateDebugHandle(); });
  });
  document.getElementById('spread-slider').addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    state.targetSpread = pct / 100;
    document.getElementById('spread-val').textContent = pct + '%';
  });

  document.getElementById('btn-sc-prev').addEventListener('click', () => { stepScenario(-1); updateDebugHandle(); });
  document.getElementById('btn-sc-next').addEventListener('click', () => { stepScenario(1); updateDebugHandle(); });
  document.getElementById('btn-sc-play').addEventListener('click', () => {
    state.playing = !state.playing;
    updateScenarioBar();
    updateDebugHandle();
  });
  document.getElementById('btn-sc-open').addEventListener('click', () => {
    const step = getActiveScenarioStep();
    if (step && step.node) openNodeReader(resolveNodeId(step.node), 1);
    updateDebugHandle();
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
    updateDebugHandle();
  });

  document.getElementById('tb-clear').addEventListener('click', () => setHighlightedTerm(null));
  document.getElementById('btn-rs-close').addEventListener('click', () => { closeNodeReader(); updateDebugHandle(); });
  document.getElementById('btn-rs-wide').addEventListener('click', (e) => {
    state.readerWide = !state.readerWide;
    document.body.classList.toggle('reader-wide', state.readerWide);
    e.currentTarget.classList.toggle('is-active', state.readerWide);
    e.currentTarget.setAttribute('aria-pressed', String(state.readerWide));
    if (state.readerOpen && getViewW() > 960) {
      state.targetStageShiftRatio = state.readerWide ? 0.29 : 0.24;
      state.targetZoom = getViewW() <= 1440 ? (state.readerWide ? 0.54 : 0.62) : (state.readerWide ? 0.72 : 0.80);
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
  document.getElementById('sim-pc').addEventListener('click', () => { state.sim.pcOffline = !state.sim.pcOffline; updateSimUi(); updateDebugHandle(); });
  document.getElementById('sim-g1').addEventListener('click', () => { state.sim.g1Attack = !state.sim.g1Attack; updateSimUi(); updateDebugHandle(); });
  document.getElementById('sim-rb').addEventListener('click', () => {
    state.sim.rollbackDrill = !state.sim.rollbackDrill;
    if (state.sim.rollbackDrill) applyPreset('L1');
    updateSimUi();
    updateDebugHandle();
  });

  // Keyboard modal
  const kbdModal = document.getElementById('modal-kbd');
  document.getElementById('btn-kbd').addEventListener('click', () => { updateKbdNodeList(); kbdModal.classList.add('is-open'); });
  document.getElementById('btn-kbd-close').addEventListener('click', () => kbdModal.classList.remove('is-open'));
  kbdModal.addEventListener('click', (e) => { if (e.target === kbdModal) kbdModal.classList.remove('is-open'); });
  kbdList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-kbd-jump]');
    if (!b) return;
    kbdModal.classList.remove('is-open');
    openNodeReader(resolveNodeId(b.dataset.kbdJump), 1);
    updateDebugHandle();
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
      updateDebugHandle();
      return;
    }
    if (inInput) return;
    if (e.key === '/') { e.preventDefault(); openConceptAtlas(''); }
    else if (e.key === '?') { updateKbdNodeList(); kbdModal.classList.toggle('is-open'); }
    else if (e.key === '0') { setActiveLayer('ALL'); }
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

  // Animation loop — MF-02: execute draw BEFORE scheduling next frame; halt & surface on error
  // KM-7: decoupled scenario playback interval keeps Flows advancing when Orbit RAF pauses off-tab
  function stepSpring(cur, target, factor) {
    if (REDUCED_MOTION) return target;
    return cur + (target - cur) * factor;
  }

  function hasMotionDelta() {
    if (state.dragging || state.hoveredNodeId || state.autoOrbit || (state.mode !== 'LIVE' && state.playing)) {
      return true;
    }
    return Math.abs(state.yaw - state.targetYaw) > 0.001
      || Math.abs(state.pitch - state.targetPitch) > 0.001
      || Math.abs(state.zoom - state.targetZoom) > 0.001
      || Math.abs(state.panX - state.targetPanX) > 0.3
      || Math.abs(state.panY - state.targetPanY) > 0.3
      || Math.abs(state.spread - state.targetSpread) > 0.002
      || Math.abs(state.focusZ - state.targetFocusZ) > 0.3
      || Math.abs(state.stageShiftRatio - state.targetStageShiftRatio) > 0.001;
  }

  function frame(ts) {
    rafId = null;
    if (loopHalted) return;
    if (!shouldRunRaf()) {
      updateDebugHandle();
      return;
    }
    try {
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      // Throttle idle mobile Orbit rendering to ~15fps when settled to save battery
      const mobileIdle = state.viewMode === 'mobile' && !hasMotionDelta() && state.completedFrames >= 3;
      if (mobileIdle && ts - lastIdleDrawTs < 66) {
        rafId = requestAnimationFrame(frame);
        return;
      }
      lastIdleDrawTs = ts;

      state.time += dt;
      // Bounded gentle sway (±0.032 rad) keeps all 21 nodes collision-free at rest (MF-12)
      if (state.autoOrbit && !state.dragging && !state.hoveredNodeId && !state.readerOpen) {
        state.targetYaw = Math.sin(state.time * 0.22) * 0.032;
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
      state.completedFrames += 1;
      if (state.hoveredNodeId) updateHoverNameplate();
      if (shouldRunRaf()) {
        rafId = requestAnimationFrame(frame);
      }
      updateDebugHandle();
    } catch (err) {
      showRenderError(err);
      updateDebugHandle();
      throw err;
    }
  }

  // Decoupled scenario playback timer (KM-7): advances S1-S7 even when Orbit RAF is paused
  let lastScenarioTickMs = Date.now();
  scenarioIntervalId = window.setInterval(() => {
    const nowMs = Date.now();
    const elapsed = Math.min(1.0, (nowMs - lastScenarioTickMs) / 1000);
    lastScenarioTickMs = nowMs;
    if (loopHalted || document.hidden) return;
    if (state.mode !== 'LIVE' && state.playing && !state.readerOpen) {
      state.stepTimer += elapsed;
      if (state.stepTimer >= 5.2) {
        stepScenario(1, { skipHistory: true });
        if (state.viewMode === 'mobile' && KC.mobile && state.mobileTab === 'orbit') {
          KC.mobile.renderOrbitChrome();
        }
        updateDebugHandle();
      }
    }
  }, 200);

  window.KC_DASHBOARD_ADAPTER.onUpdate(() => {
    Object.keys(KC.views).forEach((k) => {
      if (typeof KC.views[k].onSnapshot === 'function') KC.views[k].onSnapshot();
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      lastScenarioTickMs = Date.now();
      if (window.KC_DASHBOARD_ADAPTER.isLiveHost()) {
        window.KC_DASHBOARD_ADAPTER.connect();
      }
      ensureRafRunning();
    } else {
      window.KC_DASHBOARD_ADAPTER.disconnect();
      stopRaf();
    }
    updateDebugHandle();
  });

  // Boot
  updateHudClock();
  updateMasteryCounters();
  updateSimUi();
  if (KC.mobile && typeof KC.mobile.init === 'function') {
    KC.mobile.init();
  }
  updateDebugHandle();
  if (window.KC_DASHBOARD_ADAPTER.isLiveHost()) {
    window.KC_DASHBOARD_ADAPTER.connect();
  }
  ensureRafRunning();
})(window);
