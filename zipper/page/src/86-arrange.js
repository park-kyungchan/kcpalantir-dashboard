// ARRANGE: the names under the zips. Pressed, a name opens its work. While the book of samples is open, a name moved to the side changes the order, a name pressed or moved onto the rolls is rolled.
function makeArrange(S) {
  const { el } = S;
  let names = [];
  const orderNow = () => S.M.open.concat(S.M.rolls).map((w) => keyCode(w.key));
  function put(w, rolled) {
    const o = Object.assign({}, S.wish.rolled, { [keyCode(w.key)]: rolled ? 1 : 0 });
    S.setWish({ rolled: o }, true);
  }
  S.unroll = (w) => put(w, false);
  function roll(w) {
    if (!w.pinned) return put(w, true);
    S.hint('여쭌 것이 있는 일은 말아 둘 수 없습니다');
  }
  function move(w, step) {
    const l = orderNow(),
      i = l.indexOf(keyCode(w.key)),
      j = clamp(i + step, 0, S.M.open.length - 1);
    if (i === j) return;
    l.splice(j, 0, l.splice(i, 1)[0]);
    S.setWish({ order: l }, true);
    const b = names.find((n) => n.w.key === w.key);
    b && b.b.focus({ preventScroll: true });
  }
  // the place of a name that was let go at x: before the first zip that stands to the right of it
  function dropAt(z, x) {
    const l = S.zs.filter((n) => n !== z && !n.leg),
      at = l.findIndex((n) => n.home.bx > x),
      keys = (at < 0 ? [...l, z] : [...l.slice(0, at), z, ...l.slice(at)]).map((n) => keyCode(n.w.key));
    S.setWish({ order: keys.concat(S.M.rolls.map((w) => keyCode(w.key))) }, true);
  }
  function hand(b, z) {
    let d = null;
    b.addEventListener('pointerdown', (e) => {
      if (!S.bookOpen || e.button) return;
      d = { x: e.clientX, far: 0 };
      b.setPointerCapture(e.pointerId);
      e.stopPropagation();
    });
    b.addEventListener('pointermove', (e) => {
      if (!d) return;
      const m = (e.clientX - d.x) / S.k;
      d.far = Math.max(d.far, Math.abs(m));
      if (d.far < 6) return;
      z.dragged = true;
      z.bx = z.home.bx + m;
      b.style.transform = 'translateX(' + m + 'px)';
      b.classList.add('moved');
      S.dirt(2);
    });
    const end = (e) => {
      if (!d) return;
      const far = d.far;
      d = null;
      z.dragged = false;
      b.style.transform = '';
      b.classList.remove('moved');
      if (far < 6 || e.type === 'pointercancel') return;
      b.dataset.moved = '1';
      if (z.bx > S.W / 2 - D.roll.col * S.zs.plan.u && !z.w.pinned) return roll(z.w);
      dropAt(z, z.bx);
    };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
    b.addEventListener('click', () => {
      if (b.dataset.moved) return delete b.dataset.moved;
      if (S.bookOpen) roll(z.w);
      else {
        S.tried('press');
        S.press(z);
      }
    });
    b.addEventListener('keydown', (e) => {
      const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!s || !S.bookOpen) return;
      e.preventDefault();
      e.stopPropagation();
      move(z.w, s);
    });
  }
  S.makeNames = () => {
    names.forEach((n) => n.b.remove());
    const P = S.zs.plan;
    names = S.zs.map((z) => {
      const b = document.createElement('button'),
        w = Math.max(96 * P.u, Math.min(z.room - 6, 190 * P.u));
      b.type = 'button';
      b.className = 'name';
      b.style.cssText =
        'left:' +
        (S.W / 2 + z.home.bx - w / 2) +
        'px;top:' +
        (S.H / 2 - P.by + 48 * P.k) +
        'px;width:' +
        w +
        'px;height:' +
        (P.by - P.band - 52 * P.k) +
        'px';
      b.innerHTML = '<span>' + esc(z.w.title) + '</span>';
      b.setAttribute('aria-label', [z.w.title, standOf(S.M, z.w).who, standOf(S.M, z.w).t].filter(Boolean).join('. '));
      hand(b, z);
      S.layer.appendChild(b);
      return { b, w: z.w };
    });
  };
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.setAttribute('role', 'status');
  el.appendChild(hint);
  let timer = 0;
  S.hint = (t) => {
    hint.textContent = t;
    clearTimeout(timer);
    timer = setTimeout(() => (hint.textContent = ''), 4200);
  };
  S.off.push(() => clearTimeout(timer));
}
