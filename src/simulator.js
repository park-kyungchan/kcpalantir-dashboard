(function (window) {
  'use strict';
  const KC = window.KC;
  const { state, SCENARIOS } = KC;

  function setMode(mode) {
    state.mode = mode;
    state.scenarioStep = 0;
    state.stepTimer = 0;
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      const m = btn.dataset.mode;
      btn.classList.toggle('is-active', m === mode && m === 'LIVE');
      btn.classList.toggle('is-scenario', m === mode && m !== 'LIVE');
    });
    updateScenarioBar();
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
  }

  function stepScenario(delta) {
    if (state.mode === 'LIVE' || !SCENARIOS[state.mode]) return;
    const len = SCENARIOS[state.mode].steps.length;
    state.scenarioStep = (state.scenarioStep + delta + len) % len;
    state.stepTimer = 0;
    updateScenarioBar();
  }

  function applyPreset(name) {
    state.autoOrbit = false;
    state.targetPanX = 0;
    state.targetPanY = 0;
    state.targetFocusX = 0;
    state.targetFocusY = 0;
    if (name === 'WIDE') {
      state.targetYaw = -0.44;
      state.targetPitch = 0.42;
      state.targetZoom = 0.94;
      state.targetFocusZ = 0;
      state.targetSpread = 0.60;
      document.getElementById('spread-slider').value = '60';
      document.getElementById('spread-val').textContent = '60%';
    } else if (name === 'L3') {
      state.targetPitch = 0.56;
      state.targetZoom = 1.06;
      state.targetFocusZ = 118 + state.targetSpread * 144;
    } else if (name === 'L2') {
      state.targetPitch = 0.36;
      state.targetZoom = 1.02;
      state.targetFocusZ = 0;
    } else if (name === 'L1') {
      state.targetPitch = 0.52;
      state.targetZoom = 1.12;
      state.targetFocusZ = -(118 + state.targetSpread * 144);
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

    if (state.readerOpen) KC.reader.renderReadingStage();
  }

  KC.simulator = { setMode, updateScenarioBar, stepScenario, applyPreset, updateSimUi };
})(window);
