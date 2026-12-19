(function (window) {
  'use strict';
  const KC = window.KC;

  function makeShapes(ctx, state, project3D, getNodeWorldPos) {
  function drawOrbitalRing(layer, radius, label, col, palette) {
    const radialScale = 0.72 + state.spread * 0.78;
    const layerGap = 118 + state.spread * 144;
    const r = radius * radialScale;
    const z = layer * layerGap;
    const steps = 68;

    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const p = project3D(Math.cos(a) * r, Math.sin(a) * r, z);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.closePath();
    ctx.fillStyle = palette.ringFill;
    ctx.fill();
    ctx.strokeStyle = palette.ringStroke;
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Precision degree ticks on ring perimeter
    for (let t = 0; t < 12; t++) {
      const a = (t / 12) * Math.PI * 2;
      const p1 = project3D(Math.cos(a) * (r - 7), Math.sin(a) * (r - 7), z);
      const p2 = project3D(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7), z);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.strokeStyle = palette.gridTick;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Subtle elevation label at right-most perimeter
    const lp = project3D(r + 22, 0, z);
    ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = palette.layerText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, lp.sx + 6, lp.sy);
    ctx.restore();
  }

  function drawVerticalSpines(palette) {
    const layerGap = 118 + state.spread * 144;
    const top = project3D(0, 0, layerGap + 40);
    const bot = project3D(0, 0, -layerGap - 40);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(top.sx, top.sy);
    ctx.lineTo(bot.sx, bot.sy);
    ctx.strokeStyle = palette.gridTick;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 6]);
    ctx.stroke();
    ctx.restore();
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Distinct precision 3D-projected vector silhouettes for each subsystem
  function drawNodeGeometry(node, p, color, alpha, isFocused, isHovered, palette) {
    const r = Math.max(15, 22 * p.scale);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.sx, p.sy);

    // Subtle ground glow halo
    if (isFocused || isHovered) {
      const grad = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 2.1);
      grad.addColorStop(0, color + '44');
      grad.addColorStop(1, color + '00');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated precision focus reticle on hover or selection
    if (isHovered || isFocused) {
      const rot = REDUCED_MOTION ? 0 : state.time * (isHovered ? 0.9 : 0.35);
      const rr = r * 1.46;
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = color;
      ctx.lineWidth = isHovered ? 1.8 : 1.3;
      for (let i = 0; i < 4; i++) {
        const a0 = i * (Math.PI / 2) + 0.18;
        const a1 = a0 + 0.42;
        ctx.beginPath();
        ctx.arc(0, 0, rr, a0, a1);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.fillStyle = palette.nodeFill;
    ctx.strokeStyle = color;
    ctx.lineWidth = isFocused || isHovered ? 2.1 : 1.45;

    const g = node.geom;
    if (g === 'pgcluster') {
      // 6-Cylinder Relational Table Cluster (iconic PG17 core)
      const cr = r * 1.18;
      ctx.beginPath();
      ctx.ellipse(0, cr * 0.42, cr, cr * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.rect(-cr, -cr * 0.36, cr * 2, cr * 0.78);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-cr, -cr * 0.36); ctx.lineTo(-cr, cr * 0.42);
      ctx.moveTo(cr, -cr * 0.36); ctx.lineTo(cr, cr * 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -cr * 0.36, cr, cr * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 6 table indicator dots arranged cleanly on top face
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * cr * 0.52, -cr * 0.36 + Math.sin(a) * cr * 0.18, Math.max(1.8, r * 0.09), 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
    } else if (g === 'prism') {
      // Hexagonal Zero Trust Optical Gate
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
        const x = Math.cos(a) * r * 1.12;
        const y = Math.sin(a) * r * 1.05;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    } else if (g === 'console' || g === 'frame') {
      // Architectural Console / Tiered Execution Frame
      const w = r * 1.95;
      const h = r * 1.32;
      drawRoundedRect(-w / 2, -h / 2, w, h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, -h / 2 + h * 0.32);
      ctx.lineTo(w / 2 - 4, -h / 2 + h * 0.32);
      ctx.stroke();
      if (g === 'frame') {
        ctx.beginPath();
        ctx.moveTo(-w * 0.15, -h / 2 + h * 0.32);
        ctx.lineTo(-w * 0.15, h / 2 - 4);
        ctx.stroke();
      }
    } else if (g === 'dial') {
      // Tri-Pool Metering Dial
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const bars = [0.88, 0.27, 0.45];
      bars.forEach((v, idx) => {
        const bx = -r * 0.52 + idx * r * 0.42;
        const bh = r * 0.85 * v;
        ctx.fillStyle = color;
        ctx.fillRect(bx, r * 0.42 - bh, r * 0.22, bh);
      });
    } else if (g === 'hub') {
      // Multi-Spoke Distribution Hub
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const x1 = Math.cos(a) * r * 0.55;
        const y1 = Math.sin(a) * r * 0.55;
        const x2 = Math.cos(a) * r * 1.12;
        const y2 = Math.sin(a) * r * 1.12;
        ctx.beginPath();
        ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x2, y2, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (g === 'rack') {
      // VPS 2-vCPU Rack Chassis
      const w = r * 1.65;
      const h = r * 1.75;
      drawRoundedRect(-w / 2, -h / 2, w, h, 4);
      ctx.fill();
      ctx.stroke();
      for (let row = 0; row < 3; row++) {
        const ry = -h * 0.28 + row * (h * 0.28);
        ctx.beginPath();
        ctx.moveTo(-w * 0.34, ry); ctx.lineTo(w * 0.34, ry);
        ctx.stroke();
      }
    } else if (g === 'workstation') {
      // 22-CPU Multi-Core Workstation Block
      const s = r * 1.7;
      drawRoundedRect(-s / 2, -s / 2, s, s, 5);
      ctx.fill();
      ctx.stroke();
      const cell = s * 0.22;
      ctx.fillStyle = color;
      for (let ix = -1; ix <= 1; ix++) {
        for (let iy = -1; iy <= 1; iy++) {
          ctx.fillRect(ix * cell * 1.25 - cell * 0.35, iy * cell * 1.25 - cell * 0.35, cell * 0.7, cell * 0.7);
        }
      }
    } else if (g === 'socket') {
      // Concentric SO_PEERCRED Unix Socket Ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    } else if (g === 'gate') {
      // Dual-Bar submission_criteria Validator Gate
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 1.08, 0);
      ctx.lineTo(0, r * 1.15);
      ctx.lineTo(-r * 1.08, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, 0); ctx.lineTo(r * 0.45, 0);
      ctx.moveTo(0, -r * 0.45); ctx.lineTo(0, r * 0.45);
      ctx.stroke();
    } else if (g === 'bus') {
      // 7-Channel Event Bus Switch
      const w = r * 2.05;
      const h = r * 1.15;
      drawRoundedRect(-w / 2, -h / 2, w, h, h * 0.45);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * (w * 0.115), 0, Math.max(1.5, r * 0.08), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (g === 'scanner') {
      // Layered Scanner & Archive Unit
      for (let i = 1; i >= -1; i--) {
        const yOff = i * r * 0.42;
        ctx.beginPath();
        ctx.moveTo(0, yOff - r * 0.42);
        ctx.lineTo(r * 1.0, yOff);
        ctx.lineTo(0, yOff + r * 0.42);
        ctx.lineTo(-r * 1.0, yOff);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (g === 'diode') {
      // Unidirectional Optical Diode Triangle + Barrier Line
      ctx.beginPath();
      ctx.moveTo(-r * 0.95, -r * 0.85);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(-r * 0.95, r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.98, -r * 0.85);
      ctx.lineTo(r * 0.98, r * 0.85);
      ctx.lineWidth = 2.6;
      ctx.stroke();
    } else if (g === 'lockplate') {
      // Octagonal 48h DDL Lock Plate
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const x = Math.cos(a) * r * 1.08;
        const y = Math.sin(a) * r * 1.08;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeRect(-r * 0.36, -r * 0.15, r * 0.72, r * 0.56);
      ctx.beginPath();
      ctx.arc(0, -r * 0.15, r * 0.24, Math.PI, 0);
      ctx.stroke();
    } else if (g === 'standby') {
      // Dashed-Ring Standby SQLite Snapshot Cylinder
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.22, r * 0.56, r * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, r * 0.25, r * 0.56, r * 0.24, 0, 0, Math.PI);
      ctx.stroke();
    } else {
      // Dual-Tier Backup Dump Cylinders
      for (let s = -1; s <= 1; s += 2) {
        const ox = s * r * 0.48;
        ctx.beginPath();
        ctx.ellipse(ox, r * 0.36, r * 0.44, r * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(ox - r * 0.44, -r * 0.36, r * 0.88, r * 0.72);
        ctx.beginPath();
        ctx.moveTo(ox - r * 0.44, -r * 0.36); ctx.lineTo(ox - r * 0.44, r * 0.36);
        ctx.moveTo(ox + r * 0.44, -r * 0.36); ctx.lineTo(ox + r * 0.44, r * 0.36);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(ox, -r * 0.36, r * 0.44, r * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Subtle Status Beacon (shape + color redundancy: ✔ ▶ ✖ ◐)
    const st = KC.bindings.evalStatus(node, KC.snap, state.sim);
    const stCol = st.kind === 'err' ? palette.err : st.kind === 'warn' ? palette.warn : st.kind === 'active' ? palette.l3 : palette.ok;
    const bx = r * 0.92;
    const by = -r * 0.88;
    const br = Math.max(7.5, r * 0.36);
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = palette.nodeFill;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = stCol;
    ctx.stroke();
    ctx.fillStyle = stCol;
    ctx.font = `700 ${Math.round(br * 1.15)}px "JetBrains Mono", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(st.symbol, bx, by + 0.5);

    // Optional permanent label (ONLY when user toggles "이름 표시" ON, or node is selected/term-highlighted)
    const termNodes = state.highlightedTerm ? (TERM_TO_NODES[state.highlightedTerm] || []) : [];
    const showNamePill = state.showAllLabels || isFocused || termNodes.includes(node.id);
    if (showNamePill && !isHovered) {
      const txt = node.shortTitle;
      ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
      const tw = ctx.measureText(txt).width;
      const pw = tw + 14;
      const ph = 20;
      const py = r + 10;
      drawRoundedRect(-pw / 2, py, pw, ph, 6);
      ctx.fillStyle = palette.labelBg;
      ctx.fill();
      ctx.strokeStyle = isFocused || termNodes.includes(node.id) ? color : palette.labelBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = palette.labelText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, 0, py + ph / 2 + 0.5);
    }

    ctx.restore();
  }
    return { drawOrbitalRing, drawVerticalSpines, drawRoundedRect, drawNodeGeometry };
  }

  KC.makeShapes = makeShapes;
})(window);
