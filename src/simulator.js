(function (window) {
  'use strict';
  const KC = window.KC;
  const { state, SCENARIOS, LAYER_MAP, defaultZoomForWidth } = KC;

  function setMode(mode, opts) {
    const valid = mode === 'LIVE' || Boolean(SCENARIOS[mode]);
    const next = valid ? mode : 'LIVE';
    state.mode = next;
    state.scenarioStep = 0;
    state.stepTimer = 0;
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      const m = btn.dataset.mode;
      btn.classList.toggle('is-active', m === next && m === 'LIVE');
      btn.classList.toggle('is-scenario', m === next && m !== 'LIVE');
    });
    updateScenarioBar();
    if ((!opts || !opts.silentMobile) && KC.mobile && typeof KC.mobile.onStateChange === 'function') {
      KC.mobile.onStateChange({ syncUrl: !(opts && opts.skipHistory) });
    }
  }

  function updateScenarioBar() {
    const bar = document.getElementById('scenario-bar');
    const step = KC.engine3d.getActiveScenarioStep();
    if (!step) {
      bar.classList.remove('is-visible');
      return;
    }
    const sc = SCENARIOS[state.mode];
    bar.classList.add('is-visible');
    document.getElementById('sc-step-badge').textContent = `${sc.code} · ${state.scenarioStep + 1}/${sc.steps.length}`;
    document.getElementById('sc-title').textContent = `${sc.title} — ${step.title}`;
    document.getElementById('sc-desc').textContent = step.desc;
    document.getElementById('btn-sc-play').textContent = state.playing ? '❚❚' : '▶';
    if (KC.mobile && typeof KC.mobile.renderFlows === 'function' && state.viewMode === 'mobile') {
      KC.mobile.renderFlows();
    }
  }

  function stepScenario(delta, opts) {
    if (state.mode === 'LIVE' || !SCENARIOS[state.mode]) return;
    const len = SCENARIOS[state.mode].steps.length;
    state.scenarioStep = (state.scenarioStep + delta + len) % len;
    state.stepTimer = 0;
    updateScenarioBar();
    if ((!opts || !opts.silentMobile) && KC.mobile && typeof KC.mobile.onStateChange === 'function') {
      const shouldSync = !(opts && opts.skipHistory);
      KC.mobile.onStateChange({ syncUrl: shouldSync, pushUrl: Boolean(opts && opts.pushUrl) });
    }
  }

  function setActiveLayer(layerId, opts) {
    const next = layerId === 'ALL' ? 'ALL' : (LAYER_MAP[layerId] ? layerId : 'ALL');
    state.activeLayer = next;
    document.querySelectorAll('[data-layer-filter]').forEach((btn) => {
      const active = btn.dataset.layerFilter === next;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (next === 'ALL') {
      applyPreset('WIDE');
    } else {
      const lo = LAYER_MAP[next];
      const { layerGap } = KC.engine3d.getLayoutScales();
      state.autoOrbit = false;
      state.targetPanX = 0;
      state.targetPanY = 0;
      state.targetFocusX = 0;
      state.targetFocusY = 0;
      state.targetFocusZ = lo.level * layerGap;
      state.targetPitch = lo.presetPitch;
      state.targetZoom = lo.presetZoom * (state.viewMode === 'mobile' ? 0.92 : (KC.engine3d.getViewW() <= 1366 ? 0.90 : 1.0));
    }
    if ((!opts || !opts.silentMobile) && KC.mobile && typeof KC.mobile.onStateChange === 'function') {
      KC.mobile.onStateChange({ syncUrl: !(opts && opts.skipHistory) });
    }
  }

  function applyPreset(name) {
    state.autoOrbit = false;
    state.targetPanX = 0;
    state.targetPanY = 0;
    state.targetFocusX = 0;
    state.targetFocusY = 0;
    if (name === 'WIDE') {
      state.targetYaw = 0.0;
      state.targetPitch = 0.28;
      state.targetZoom = defaultZoomForWidth(KC.engine3d.getViewW());
      state.targetFocusZ = 0;
      state.targetSpread = 0.60;
      document.getElementById('spread-slider').value = '60';
      document.getElementById('spread-val').textContent = '60%';
      return;
    }
    const key = String(name || '').toLowerCase();
    const lo = LAYER_MAP[key];
    if (lo) {
      const { layerGap } = KC.engine3d.getLayoutScales();
      state.targetPitch = lo.presetPitch;
      state.targetZoom = lo.presetZoom * (KC.engine3d.getViewW() <= 1366 ? 0.90 : 1.0);
      state.targetFocusZ = lo.level * layerGap;
    }
  }

  function updateSimUi() {
    const activeCount = [state.sim.pcOffline, state.sim.g1Attack, state.sim.rollbackDrill].filter(Boolean).length;
    const trigger = document.getElementById('btn-chaos-pop');
    trigger.classList.toggle('has-active', activeCount > 0);
    document.getElementById('chaos-count').textContent = activeCount > 0 ? `(${activeCount})` : '';

    document.getElementById('sim-pc').classList.toggle('is-on', state.sim.pcOffline);
    document.getElementById('sim-pc-state').textContent = state.sim.pcOffline ? 'ON' : 'OFF';

    document.getElementById('sim-g1').classList.toggle('is-on', state.sim.g1Attack);
    document.getElementById('sim-g1-state').textContent = state.sim.g1Attack ? 'ON' : 'OFF';

    document.getElementById('sim-rb').classList.toggle('is-on-amber', state.sim.rollbackDrill);
    document.getElementById('sim-rb-state').textContent = state.sim.rollbackDrill ? 'ON' : 'OFF';

    if (state.readerOpen) KC.reader.renderReadingStage({ preserveState: true });
    if (KC.mobile && typeof KC.mobile.renderFlows === 'function' && state.viewMode === 'mobile') {
      KC.mobile.renderFlows();
    }
  }

  KC.simulator = { setMode, updateScenarioBar, stepScenario, setActiveLayer, applyPreset, updateSimUi };
})(window);
