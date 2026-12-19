(function (window) {
  'use strict';
  const KC = window.KC;
  const { state, NODES, NODE_MAP, EDGES, SCENARIOS, TERM_TO_NODES, escHtml } = KC;

  const canvas = document.getElementById('orbital-canvas');
  const ctx = canvas.getContext('2d');
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resizeCanvas() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // Dual-axis spatial breathing room: expands BOTH horizontal radius & vertical altitude
  function getNodeWorldPos(node) {
    const radialScale = 0.72 + state.spread * 0.78; // at 60% -> 1.188x (~2x wider than v1)
    const layerGap = 118 + state.spread * 144;      // at 60% -> 204.4 units between layers
    return {
      x: node.x * radialScale,
      y: node.y * radialScale,
      z: node.layer * layerGap
    };
  }

  function project3D(wx, wy, wz) {
    const cx = wx - state.focusX;
    const cy = wy - state.focusY;
    const cz = wz - state.focusZ;

    const cosY = Math.cos(state.yaw);
    const sinY = Math.sin(state.yaw);
    const x1 = cx * cosY - cy * sinY;
    const y1 = cx * sinY + cy * cosY;

    const cosP = Math.cos(state.pitch);
    const sinP = Math.sin(state.pitch);
    const y2 = y1 * cosP - cz * sinP;
    const z2 = y1 * sinP + cz * cosP;

    const camDist = 1180;
    const persp = camDist / Math.max(240, camDist + y2);
    const baseScale = Math.min(viewW, viewH) / 900;
    const scale = persp * state.zoom * baseScale;

    const centerX = viewW * (0.5 - state.stageShiftRatio) + state.panX;
    const centerY = viewH * 0.49 + state.panY;

    return {
      sx: centerX + x1 * scale,
      sy: centerY - z2 * scale,
      depth: y2,
      scale: scale
    };
  }

  function themeColors() {
    if (state.theme === 'light') {
      return {
        l3: '#0369a1',
        l2: '#0f766e',
        l1: '#b45309',
        ok: '#15803d',
        warn: '#b45309',
        err: '#be123c',
        violet: '#6d28d9',
        ringStroke: 'rgba(22, 33, 48, 0.14)',
        ringFill: 'rgba(22, 33, 48, 0.025)',
        gridTick: 'rgba(22, 33, 48, 0.12)',
        edgeBase: 'rgba(22, 33, 48, 0.15)',
        edgeHighlight: 'rgba(3, 105, 161, 0.78)',
        nodeFill: 'rgba(255, 254, 250, 0.94)',
        nodeShadow: 'rgba(22, 33, 48, 0.16)',
        labelBg: 'rgba(255, 254, 250, 0.92)',
        labelText: '#14202e',
        labelBorder: 'rgba(22, 33, 48, 0.22)',
        layerText: 'rgba(22, 33, 48, 0.45)',
        protoBg: 'rgba(255, 254, 250, 0.94)',
        protoText: '#0f5f7a'
      };
    }
    return {
      l3: '#38bdf8',
      l2: '#2dd4bf',
      l1: '#e5b869',
      ok: '#34d399',
      warn: '#f59e0b',
      err: '#fb7185',
      violet: '#a78bfa',
      ringStroke: 'rgba(148, 184, 224, 0.16)',
      ringFill: 'rgba(148, 184, 224, 0.02)',
      gridTick: 'rgba(148, 184, 224, 0.10)',
      edgeBase: 'rgba(148, 184, 224, 0.14)',
      edgeHighlight: 'rgba(56, 189, 248, 0.85)',
      nodeFill: 'rgba(11, 19, 34, 0.92)',
      nodeShadow: 'rgba(0, 0, 0, 0.48)',
      labelBg: 'rgba(10, 17, 30, 0.88)',
      labelText: '#eef4fc',
      labelBorder: 'rgba(148, 184, 224, 0.28)',
      layerText: 'rgba(166, 188, 214, 0.48)',
      protoBg: 'rgba(9, 16, 29, 0.92)',
      protoText: '#7dd3fc'
    };
  }

  function getConnectedSet(nodeId) {
    const set = new Set();
    if (!nodeId) return set;
    set.add(nodeId);
    EDGES.forEach((e) => {
      if (e.from === nodeId) set.add(e.to);
      if (e.to === nodeId) set.add(e.from);
    });
    return set;
  }

  function getActiveScenarioStep() {
    if (state.mode === 'LIVE' || !SCENARIOS[state.mode]) return null;
    const sc = SCENARIOS[state.mode];
    return sc.steps[state.scenarioStep % sc.steps.length];
  }
  const { drawOrbitalRing, drawVerticalSpines, drawRoundedRect, drawNodeGeometry } = KC.makeShapes(ctx, state, project3D, getNodeWorldPos);
  function drawScene() {
    const palette = themeColors();
    ctx.clearRect(0, 0, viewW, viewH);

    // Subtle spatial coordinate backdrop
    drawVerticalSpines(palette);
    drawOrbitalRing(1, 268, 'L3 · CONTROL & INTERFACE', palette.l3, palette);
    drawOrbitalRing(0, 326, 'L2 · COMPUTE, GUARD & DIODE', palette.l2, palette);
    drawOrbitalRing(-1, 260, 'L1 · STORAGE, FREEZE & BACKUP', palette.l1, palette);

    // Project all 16 nodes
    state.projected.clear();
    const renderItems = NODES.map((node) => {
      const w = getNodeWorldPos(node);
      const p = project3D(w.x, w.y, w.z);
      const hitRadius = Math.max(30, 28 * p.scale);
      const item = { node, world: w, p, hitRadius };
      state.projected.set(node.id, { sx: p.sx, sy: p.sy, depth: p.depth, scale: p.scale, hitRadius });
      return item;
    });

    // Determine focus & highlight sets
    const activeFocusId = state.hoveredNodeId || state.selectedNodeId;
    const connectedSet = activeFocusId ? getConnectedSet(activeFocusId) : null;
    const scStep = getActiveScenarioStep();
    const termNodes = state.highlightedTerm ? new Set(TERM_TO_NODES[state.highlightedTerm] || []) : null;

    // Draw 3D Curved Bezier Edges
    const protoLabelsToDraw = [];
    EDGES.forEach((edge, idx) => {
      const pA = state.projected.get(edge.from);
      const pB = state.projected.get(edge.to);
      if (!pA || !pB) return;

      const nA = NODE_MAP[edge.from];
      const nB = NODE_MAP[edge.to];
      const wA = getNodeWorldPos(nA);
      const wB = getNodeWorldPos(nB);

      // Compute elevated Bezier midpoint in 3D for crisp architectural curves
      const midW = {
        x: (wA.x + wB.x) * 0.5 * 0.88,
        y: (wA.y + wB.y) * 0.5 * 0.88,
        z: (wA.z + wB.z) * 0.5 + (nA.layer === nB.layer ? 28 : 10)
      };
      const pM = project3D(midW.x, midW.y, midW.z);

      const isHoverEdge = state.hoveredNodeId && (edge.from === state.hoveredNodeId || edge.to === state.hoveredNodeId);
      const isSelectEdge = state.selectedNodeId && (edge.from === state.selectedNodeId || edge.to === state.selectedNodeId);
      const isScenarioEdge = scStep && scStep.edges.some(([a, b]) => a === edge.from && b === edge.to);

      // What-if simulation edge highlights
      const isRollbackEdge = state.sim.rollbackDrill && edge.kind === 'rollback';
      const isPcOfflineEdge = state.sim.pcOffline && (edge.to === 'local-pc-workers' || edge.from === 'local-pc-workers');
      const isG1AttackEdge = state.sim.g1Attack && edge.to === 'work54-criteria';

      let strokeColor = palette.edgeBase;
      let lineW = 1.1;
      let dashed = edge.kind === 'rollback';
      let alpha = 1;

      if (isPcOfflineEdge) {
        strokeColor = palette.err;
        lineW = 2;
        dashed = true;
      } else if (isRollbackEdge) {
        strokeColor = palette.warn;
        lineW = 2.6;
        dashed = false;
      } else if (isG1AttackEdge) {
        strokeColor = palette.err;
        lineW = 2.4;
      } else if (isScenarioEdge) {
        strokeColor = scStep.color;
        lineW = 2.5;
      } else if (isHoverEdge || isSelectEdge) {
        strokeColor = edge.kind === 'diode' ? palette.l3 : edge.kind === 'security' ? palette.l2 : edge.kind === 'guard' ? palette.warn : palette.edgeHighlight;
        lineW = isHoverEdge ? 2.3 : 1.9;
      } else if (activeFocusId || termNodes || scStep) {
        alpha = 0.16;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(pA.sx, pA.sy);
      ctx.quadraticCurveTo(pM.sx, pM.sy, pB.sx, pB.sy);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineW;
      if (dashed) ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional flow pulse along highlighted or ambient edges
      const shouldPulse = !REDUCED_MOTION && (isHoverEdge || isSelectEdge || isScenarioEdge || isRollbackEdge || isG1AttackEdge || (!activeFocusId && !scStep && idx % 2 === 0));
      if (shouldPulse && !isPcOfflineEdge) {
        let t = ((state.time * (isScenarioEdge || isHoverEdge ? 0.55 : 0.24)) + idx * 0.19) % 1;
        // Bounce animation for Fail-Closed refusal (S2 or G1 simulation)
        if ((isScenarioEdge && scStep.bounce) || isG1AttackEdge) {
          t = t < 0.65 ? (t / 0.65) * 0.85 : 0.85 - ((t - 0.65) / 0.35) * 0.65;
        }
        const inv = 1 - t;
        const px = inv * inv * pA.sx + 2 * inv * t * pM.sx + t * t * pB.sx;
        const py = inv * inv * pA.sy + 2 * inv * t * pM.sy + t * t * pB.sy;
        ctx.beginPath();
        ctx.arc(px, py, isHoverEdge || isScenarioEdge || isG1AttackEdge ? 3.8 : 2.3, 0, Math.PI * 2);
        ctx.fillStyle = isScenarioEdge ? scStep.color : (isG1AttackEdge ? palette.err : (isRollbackEdge ? palette.warn : palette.l3));
        ctx.fill();
      }
      ctx.restore();

      // Queue inline protocol pill for directly hovered edges
      if (isHoverEdge || (isScenarioEdge && scStep.edges.length <= 3)) {
        const mx = 0.25 * pA.sx + 0.5 * pM.sx + 0.25 * pB.sx;
        const my = 0.25 * pA.sy + 0.5 * pM.sy + 0.25 * pB.sy;
        protoLabelsToDraw.push({ x: mx, y: my, text: edge.proto, color: strokeColor });
      }
    });

    // Sort nodes back-to-front by depth (painter's algorithm)
    renderItems.sort((a, b) => b.p.depth - a.p.depth);

    renderItems.forEach(({ node, p }) => {
      const color = palette[node.accent] || palette.l3;
      const isHovered = state.hoveredNodeId === node.id;
      const isSelected = state.selectedNodeId === node.id;
      const isInTerm = termNodes ? termNodes.has(node.id) : false;
      const isInScenario = scStep ? scStep.nodes.includes(node.id) : false;

      let alpha = 1.0;
      if (termNodes) {
        alpha = isInTerm || isHovered || isSelected ? 1.0 : 0.20;
      } else if (scStep && !state.hoveredNodeId && !state.selectedNodeId) {
        alpha = isInScenario ? 1.0 : 0.22;
      } else if (connectedSet) {
        alpha = connectedSet.has(node.id) ? 1.0 : 0.20;
      }

      drawNodeGeometry(node, p, isInTerm ? palette.violet : color, alpha, isSelected || isInScenario || isInTerm, isHovered, palette);
    });

    // Render crisp inline protocol tags on top of edges
    if (protoLabelsToDraw.length > 0) {
      ctx.save();
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      protoLabelsToDraw.forEach((lbl) => {
        const w = ctx.measureText(lbl.text).width + 12;
        const h = 18;
        drawRoundedRect(lbl.x - w / 2, lbl.y - h / 2, w, h, 5);
        ctx.fillStyle = palette.protoBg;
        ctx.fill();
        ctx.strokeStyle = lbl.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = palette.protoText;
        ctx.fillText(lbl.text, lbl.x, lbl.y + 0.5);
      });
      ctx.restore();
    }
  }

  /* =========================================================================
   * 8. MAGNETIC HOVER HIT-TESTING & COLLISION-SAFE NAMEPLATE
   * ========================================================================= */
  const hoverPlateEl = document.getElementById('hover-plate');

  function pickFrontMostNode(mx, my) {
    let best = null;
    let bestDepth = Infinity;
    for (const node of NODES) {
      const p = state.projected.get(node.id);
      if (!p) continue;
      const dx = mx - p.sx;
      const dy = my - p.sy;
      const dist = Math.hypot(dx, dy);
      if (dist <= p.hitRadius && p.depth < bestDepth) {
        bestDepth = p.depth;
        best = node;
      }
    }
    return best;
  }

  function updateHoverNameplate() {
    if (!state.hoveredNodeId || state.dragging) {
      hoverPlateEl.classList.remove('is-visible');
      hoverPlateEl.setAttribute('aria-hidden', 'true');
      return;
    }
    const node = NODE_MAP[state.hoveredNodeId];
    const p = state.projected.get(state.hoveredNodeId);
    if (!node || !p) {
      hoverPlateEl.classList.remove('is-visible');
      return;
    }

    const layerEl = document.getElementById('hp-layer');
    layerEl.textContent = node.layer === 1 ? 'L3 제어 · 인터페이스' : node.layer === 0 ? 'L2 실행 · 검증 · 정책' : 'L1 저장 · 잠금 · 백업';
    layerEl.className = 'hp-layer ' + (node.layer === 1 ? 'l3' : node.layer === 0 ? 'l2' : 'l1');

    const st = KC.bindings.evalStatus(node, KC.snap, state.sim);
    const stEl = document.getElementById('hp-status');
    stEl.textContent = `${st.symbol} ${st.label}`;
    stEl.className = 'hp-status ' + (st.kind === 'err' ? 'err' : st.kind === 'warn' ? 'warn' : '');

    document.getElementById('hp-name').textContent = node.name;
    document.getElementById('hp-role').textContent = node.role;
    document.getElementById('hp-metric-val').textContent = KC.bindings.renderTemplate(node.liveMetric, KC.snap);

    // Clamp cleanly inside viewport bounds AND never overlap open Reading Stage
    const pw = 316;
    const ph = 186;
    const pad = 16;
    const maxRight = state.readerOpen && viewW > 960
      ? Math.max(pw + pad * 2, viewW - document.getElementById('reading-stage').offsetWidth - 28)
      : viewW - pad;

    let left = p.sx + 28;
    if (left + pw > maxRight) left = p.sx - pw - 28;
    left = Math.max(pad, Math.min(maxRight - pw, left));

    let top = p.sy - ph * 0.45;
    top = Math.max(76, Math.min(viewH - ph - 96, top));

    hoverPlateEl.style.left = Math.round(left) + 'px';
    hoverPlateEl.style.top = Math.round(top) + 'px';
    hoverPlateEl.classList.add('is-visible');
    hoverPlateEl.setAttribute('aria-hidden', 'false');
  }

  KC.engine3d = {
    canvas,
    resizeCanvas,
    getNodeWorldPos,
    project3D,
    themeColors,
    getConnectedSet,
    getActiveScenarioStep,
    drawScene,
    pickFrontMostNode,
    updateHoverNameplate,
    getViewW: () => viewW
  };
})(window);
