// HAND: drawing a zip, the click of its teeth, the dent of a finger, the keys.
function makeHand(S) {
  const { el } = S;
  let grab = null,
    au = null,
    noise = null,
    sound = false;
  const T = S.tick;
  const local = (e) => {
    const r = el.getBoundingClientRect();
    return [(e.clientX - r.left) / S.k - S.W / 2, S.H / 2 - (e.clientY - r.top) / S.k];
  };
  function click(v, up) {
    if (!sound || !au) return;
    const t = au.currentTime,
      s = au.createBufferSource(),
      f = au.createBiquadFilter(),
      g = au.createGain();
    s.buffer = noise;
    f.type = 'bandpass';
    f.frequency.value = (up ? 2700 : 2100) + Math.min(1, Math.abs(v) / 1600) * 2600;
    f.Q.value = 2.2;
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    s.connect(f);
    f.connect(g);
    g.connect(au.destination);
    s.start(t);
    s.stop(t + 0.04);
  }
  S.sound = (on) => {
    sound = on;
    if (on && !au) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      au = new A();
      noise = au.createBuffer(1, au.sampleRate * 0.05, au.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    }
    if (on && au.state === 'suspended') au.resume();
  };
  S.off.push(() => au && au.close());
  S.click = click;
  const project = (z, p) => (p[0] - z.bx) * Math.sin(z.a) + (p[1] - z.by) * Math.cos(z.a);
  const why = (z) => {
    if (z.w.stop) return '주인님의 답이 있어야 더 닫힙니다';
    return z.w.top > 10 ? '마지막 단계입니다' : STEP[z.w.top + 1] + ' 기록이 없어 더 닫히지 않습니다';
  };
  function want(z, v) {
    const lim = z.w.stop ? z.S0 : Math.min(z.top, z.L - 26),
      lo = 16;
    if (v > lim) {
      const o = v - lim;
      z.strain = clamp(o / 120, 0, 1);
      return lim + D.zip.strain * (1 - Math.exp(-o / 90));
    }
    z.strain = 0;
    return Math.max(lo, v);
  }
  // a zip that got another place on the cloth slides there
  function glide(z, dt) {
    if (S.reading || z.dragged || !z.home || z.bx === z.home.bx) return false;
    const d = z.home.bx - z.bx;
    z.bx = S.still || Math.abs(d) < 0.4 ? z.home.bx : z.bx + d * Math.min(1, dt * D.time.glide);
    S.dirt(2);
    return true;
  }
  function speak(z) {
    const i = rowAt(z);
    if (z.strain > 0.12) talk(z, i, why(z));
    else if (z.held != null || Math.abs(z.S - z.S0) > 14) talk(z, i);
    else hush(z);
  }
  // every zip hangs on a spring: held by the hand, or drawn home to where the record says it stands
  T.push((dt) => {
    let go = false;
    for (const z of S.zs) {
      if (z.leg || z.open > 0) continue;
      if (glide(z, dt)) go = true;
      const old = z.S;
      let aim = z.S0,
        k = 60,
        c = 15;
      if (z.held != null) {
        aim = want(z, z.held);
        k = 520;
        c = 42;
      } else if (z.strain) z.strain = Math.max(0, z.strain - dt * 5);
      if (S.still) {
        z.S = aim;
        z.vel = 0;
      } else {
        const n = 3,
          h = dt / n;
        for (let i = 0; i < n; i++) {
          z.vel += ((aim - z.S) * k - z.vel * c) * h;
          z.S += z.vel * h;
        }
      }
      const lim = z.L - 6;
      if (z.S > lim) {
        z.S = lim;
        z.vel = 0;
      }
      if (z.S < 12) {
        z.S = 12;
        z.vel = 0;
      }
      const p = z.L / D.zip.teeth;
      if (Math.floor(old / p) !== Math.floor(z.S / p)) {
        click(z.vel, z.vel > 0);
      }
      const ax = z.vel - (z.lv || 0);
      z.lv = z.vel;
      z.sv +=
        (-z.swing * D.doll.stiff - z.sv * D.doll.damp + (z.side || 0) * 30) * dt +
        clamp(ax, -400, 400) * 0.0016 * (z.i % 2 ? 1 : -1);
      z.swing = clamp(z.swing + z.sv * dt, -0.5, 0.5);
      z.side = 0;
      if (S.still) z.swing = z.sv = 0;
      if (Math.abs(aim - z.S) < 0.15 && Math.abs(z.vel) < 2 && z.held == null && !z.strain) {
        z.S = aim;
        z.vel = 0;
        if (z.said && !S.reading) hush(z);
        if (z.reprint) {
          z.reprint = false;
          S.print();
        }
      }
      if (Math.abs(old - z.S) > 0.02 || (z.strain && z.held == null)) {
        speak(z);
        S.dirt(2);
        go = true;
      }
      if ((z.held != null && Math.abs(aim - z.S) > 0.2) || Math.abs(z.swing) > 0.002 || Math.abs(z.sv) > 0.01) {
        S.dirt(4);
        go = true;
      }
    }
    return go;
  });
  const zipAt = (p) => {
    let b = null,
      bd = 1e9;
    for (const z of S.zs) {
      if (z.leg) continue;
      const v = project(z, p);
      if (v < -10 || v > z.L) continue;
      const c = spot(S.zs, z, v, 0),
        d = Math.abs(p[0] - c[0]),
        g = gapAt(z, v);
      if (d < Math.max(g, 16) && d < bd) {
        bd = d;
        b = { z, v, i: clamp(Math.floor(v / z.st), 0, 11) };
      }
    }
    return b;
  };
  const dollAt = (p) =>
    S.dolls.find(
      (o) =>
        o.worker == null &&
        !o.j &&
        Math.abs(p[0] - o.d.group.position.x) < o.h * 0.48 &&
        p[1] > o.d.group.position.y - 26 &&
        p[1] < o.d.group.position.y + o.h
    );
  function take(z, e, p) {
    grab = { z, off: project(z, p) - z.S, y: e.clientY, x: e.clientX, far: 0, id: e.pointerId };
  }
  // in a small window the mouse draws the picture through the frame; a finger does it by itself
  const moves = (e) =>
    S.pan && e.pointerType === 'mouse' && !el.classList.contains('arrange') && !S.bookOpen && !S.listShown();
  S.on(el, 'pointerdown', (e) => {
    if (S.reading || e.button) return;
    const p = local(e),
      t = e.target.closest && e.target.closest('.tag');
    const frame = {
      x: e.clientX,
      y: e.clientY,
      far: 0,
      id: e.pointerId,
      left: S.host0.scrollLeft,
      top: S.host0.scrollTop
    };
    if (e.target.closest && e.target.closest('button:not(.tag),a')) {
      // drawing the frame may begin on a button; the button is then not pressed
      if (moves(e)) grab = Object.assign(frame, { button: true });
      return;
    }
    const o = dollAt(p),
      z = t ? S.zs[+t.dataset.i] : o ? o.z : null;
    if (z) take(z, e, p);
    else grab = Object.assign(frame, { at: zipAt(p) });
  });
  S.on(window, 'pointermove', (e) => {
    if (!grab) return;
    grab.far = Math.max(grab.far, Math.hypot(e.clientX - grab.x, e.clientY - grab.y));
    if (!grab.z && moves(e)) {
      S.host0.scrollLeft = grab.left - (e.clientX - grab.x);
      S.host0.scrollTop = grab.top - (e.clientY - grab.y);
    }
    if (!grab.z || grab.far < 5) return;
    const z = grab.z,
      p = local(e);
    if (z.held == null) {
      z.reprint = true;
      S.print(true);
      S.tried('pull');
      el.classList.add('hold');
    }
    S.dolls.forEach((o) => o.z === z && S.wake(o, D.time.touch));
    z.side = clamp((p[0] - spot(S.zs, z, z.S, 0)[0]) / 60, -1, 1);
    z.held = project(z, p) - grab.off;
    S.dirt(4);
  });
  const up = (e) => {
    if (!grab) return;
    const g = grab;
    grab = null;
    el.classList.remove('hold');
    if (g.z && g.z.held != null) {
      g.z.held = null;
      S.dirt(4);
      return;
    }
    drawn = !!g.button && g.far > 6;
    if (g.button || e.type === 'pointercancel' || g.far > 6) return;
    const s = local(e),
      n = noteAt(s);
    if (n && n.only) return tell(s, n.t, 4200);
    if (g.z) S.press(g.z);
    else if (g.at && gapAt(g.at.z, g.at.v) > 3) S.read(g.at.z, g.at.i);
    else if (S.cord) {
      if (S.cord.held()) {
        S.cord.drop();
        S.dropped = true;
      } else {
        S.dropped = false;
        S.cord.grab(local(e));
      }
      S.dirt(4);
    }
  };
  let drawn = false;
  S.on(
    el,
    'click',
    (e) => {
      if (drawn && e.detail) {
        e.stopPropagation();
        e.preventDefault();
      }
      drawn = false;
    },
    true
  );
  S.on(window, 'pointerup', up);
  S.on(window, 'pointercancel', up);
  S.on(el, 'click', (e) => {
    const t = e.target.closest && e.target.closest('.tag');
    if (t && e.detail === 0 && !S.reading) S.press(S.zs[+t.dataset.i]);
  });
  S.press = (z) => (z.w.stop ? S.ask(z.w.stop, z) : S.read(z, rowAt(z)));
  // ---- a woven note beside the hand says what a thing is: a doll, its small helper, a balloon, a number on the lining. only: pressed, it says that and opens nothing
  const note = document.createElement('p');
  note.className = 'note';
  note.setAttribute('role', 'status');
  note.hidden = true;
  el.appendChild(note);
  let noteTimer = 0;
  S.off.push(() => clearTimeout(noteTimer));
  function tell(p, t, stays) {
    if (!t) {
      if (!noteTimer) note.hidden = true;
      return;
    }
    clearTimeout(noteTimer);
    noteTimer = stays
      ? setTimeout(() => {
          noteTimer = 0;
          note.hidden = true;
        }, stays)
      : 0;
    if (note.textContent !== t) note.textContent = t;
    note.hidden = false;
    const x = clamp(S.W / 2 + p[0] + 18, 8, S.W - note.offsetWidth - 8),
      y = clamp(S.H / 2 - p[1] - note.offsetHeight - 14, 8, S.H - note.offsetHeight - 8);
    note.style.transform = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px)';
  }
  const nearDoll = (p, o) => {
    const g = o.d.group.position;
    return Math.abs(p[0] - g.x) < o.h * 0.5 && p[1] > g.y - 8 && p[1] < g.y + o.h;
  };
  function noteAt(p) {
    const o = S.dolls.find((o) => (o.worker != null || o.j) && nearDoll(p, o)) || dollAt(p);
    if (o && o.worker != null)
      return { only: true, t: MODEL_KO[o.run.model] + ' worker가 ' + clock(o.run.at) + '부터 만드는 중' };
    if (o)
      return {
        only: !!o.j,
        t: (o.j ? '이 일을 함께 하는 Lead: ' : 'Lead: ') + callOf(o.lead) + ' · ' + standsKo(S.M, o.lead)
      };
    for (const z of S.zs)
      for (const c of z.counts || [])
        if (Math.abs(p[0] - c.x) < 26 && Math.abs(p[1] - c.y) < 12)
          return { t: STEP[c.i] + ' 단계에 남은 기록 ' + z.w.st[c.i].n + '건' };
    return null;
  }
  // a doll moves only when his hand comes near it: then it looks at the hand
  function lookUp(p) {
    const at = new S.THREE.Vector3(p[0], p[1], 340);
    S.dolls.forEach((o) => {
      const g = o.d.group.position;
      if (Math.hypot(p[0] - g.x, p[1] - g.y - o.h * 0.45) > o.h * 0.85) return;
      o.d.look(at);
      S.wake(o, D.time.touch);
    });
  }
  // a finger on the cloth: it gives way
  S.on(el, 'pointermove', (e) => {
    if (S.reading) return;
    const p = local(e),
      at = grab ? null : zipAt(p),
      on = dollAt(p);
    S.pointer = p;
    const n = grab ? null : noteAt(p);
    tell(p, n && n.t);
    el.style.cursor =
      on || (grab && grab.z) ? (grab ? 'grabbing' : 'grab') : at && gapAt(at.z, at.v) > 3 ? 'pointer' : '';
    if (S.cord && !S.cord.held() && !S.dropped) S.cord.grab(p);
    if (!S.still) S.cl.field.uDent.value.set(p[0], p[1], D.cloth.dent, D.cloth.dentR);
    S.dirt(2);
    lookUp(p);
  });
  S.on(el, 'pointerleave', () => {
    tell(null, '');
    S.cl.field.uDent.value.z = 0;
    S.dirt(2);
  });
  S.on(el, 'keydown', (e) => {
    const t = e.target.closest && e.target.closest('.tag');
    if (!t || S.reading) return;
    const z = S.zs[+t.dataset.i],
      d = { ArrowDown: -1, ArrowUp: 1 }[e.key];
    if (d) {
      e.preventDefault();
      if (z.held == null) {
        z.reprint = true;
        S.print(true);
        S.tried('pull');
      }
      z.held = clamp((z.held == null ? z.S0 : z.held) + d * z.st, 16, z.L + 40);
      S.dirt(4);
    } else if (e.key === 'Escape') {
      z.held = null;
      S.dirt(4);
    }
  });
  S.on(el, 'focusout', (e) => {
    const t = e.target.closest && e.target.closest('.tag');
    if (t && S.zs[+t.dataset.i] && !grab) {
      S.zs[+t.dataset.i].held = null;
      S.dirt(4);
    }
  });
}
