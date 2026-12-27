// LIST: everything that the scene says, as plain text and in the same order: the sentence, what waits, the works, the rolls, Ontology, the machines. For screen readers, and for one who only wants to read. It never opens by itself.
const li = (t) => '<li>' + t + '</li>';
const strong = (t) => '<b>' + esc(t) + '</b>';
const bare = (t) =>
  esc(
    arr(t)
      .join(' ')
      .replace(/\[\[([^\]]+)\]\](\([^)]*\))?/g, '$1')
  );
function listWait(S, q, now) {
  const t = q.text,
    ans = answersOf(S, q),
    due = standsFor(q) + ' ';
  let h =
    strong(q.title) +
    '<br>' +
    [KIND_KO[q.kind], q.lead ? q.lead.name : '누가 여쭈었는지 기록에 없음', till(q, now)].map(esc).join(' · ') +
    '. ' +
    due;
  if (!t)
    return li(h + '이 물음의 글은 여기에 없고, ' + esc(q.lead ? q.lead.name + ' 터미널' : 'store') + '에 있습니다.');
  h += '<br>' + bare(t.what) + '<br>답이 없으면: ' + bare(t.silent);
  return li(
    h +
      (ans.length
        ? '<br>복사할 답 (' +
          esc(toWhom(S, q)) +
          ' 터미널로): ' +
          ans
            .map(
              (a) =>
                '<button type="button" class="pick" data-copy="' +
                esc(a.copy || a.link) +
                '">' +
                esc(a.label) +
                '</button>'
            )
            .join(' ')
        : '')
  );
}
function listWaits(S, now) {
  const M = S.M;
  let h = '';
  const part = (title, l) =>
    l.length ? '<h2>' + title + '</h2><ul>' + l.map((q) => listWait(S, q, now)).join('') + '</ul>' : '';
  h +=
    part('멈춘 채로 주인님을 기다리는 것', M.stops) +
    part(M.holding.length ? '여쭌 것' : '여쭌 것. 답이 없어서 멈춘 일은 없습니다', M.asks);
  if (M.blocked.length)
    h +=
      '<h2>터미널에서 묻고 있을 수 있는 Lead</h2><ul>' +
      M.blocked.map((l) => li(strong(l.name) + '<br>무엇을 묻는지 이 화면은 볼 수 없습니다.')).join('') +
      '</ul>';
  return h + part('알림', M.reminders);
}
function listStep(M, s, i) {
  const last = s.last ? ', 마지막 ' + when(s.last) : '',
    t = {
      recorded: '확인된 기록 ' + s.n + '건' + last,
      file: '파일만 ' + s.n + '개 있음, 끝났는지 모름' + last,
      blind: NOT,
      none: '기록 없음'
    }[s.grade];
  return (
    '<tr class="' +
    s.grade +
    '"><th scope="row">' +
    esc(STEP[i]) +
    ' <small>' +
    STEP_KO[i] +
    '</small></th><td>' +
    t +
    '</td></tr>'
  );
}
function listWork(M, w) {
  const act = w.act ? actLine(w.act) + ', ' + when(w.act.at) : actOfWork(w);
  return (
    '<h2>' +
    esc(w.title) +
    '</h2><p>' +
    (w.one ? bare(w.one) + '<br>' : '') +
    [
      w.leads.map((l) => l.name).join(', '),
      standOf(M, w).t,
      STEP[w.cur] + ' ' + STEP_KO[w.cur],
      act,
      STATUS_KO[w.status] || '',
      w.rolled ? '말아 둠: ' + rollLine(w, M) : ''
    ]
      .filter(Boolean)
      .map(esc)
      .join(' · ') +
    '</p><p>' +
    workFacts(M, w).map(esc).join('<br>') +
    '</p><table>' +
    w.st.map((s, i) => listStep(M, s, i)).join('') +
    '</table>'
  );
}
function listHosts(S) {
  const one = (x) =>
    li(
      strong(x.ko) +
        ' · ' +
        x.lines
          .concat(x.side)
          .map((l) => (l.loud ? strong(l.t) : esc(l.long || l.t)))
          .join(' · ') +
        (x.more.length ? '<br>경고: ' + x.more.map(esc).join(' / ') : '')
    );
  return (
    '<h2>Ontology</h2><p>' +
    esc(S.hosts.band.r) +
    '</p><h2>서버, PC, cloud, GitHub</h2><ul>' +
    S.hosts.map(one).join('') +
    '</ul>'
  );
}
function listAll(S) {
  const M = S.M,
    h = S.head(),
    now = CLOCK();
  let t =
    '<h1>' +
    esc(h.big) +
    '</h1><p>' +
    esc(h.sub) +
    '</p><p>' +
    h.facts.map((f) => esc(f.t)).join('<br>') +
    '</p><p>' +
    (h.old ? strong(h.time) : esc(h.time)) +
    ' · ' +
    esc(h.time2) +
    '</p><button type="button" class="back">천으로 돌아가기</button>';
  if (M.refused) return t;
  t += listWaits(S, now) + M.open.map((w) => listWork(M, w)).join('');
  if (M.rolls.length) t += '<h2 class="part">말아 둔 일</h2>' + M.rolls.map((w) => listWork(M, w)).join('');
  return t + listHosts(S);
}
function makeList(S) {
  const { el } = S,
    d = document.createElement('div');
  d.className = 'list';
  d.hidden = true;
  d.tabIndex = -1;
  el.appendChild(d);
  let want = false;
  function fill() {
    d.innerHTML = '<div class="col">' + listAll(S) + '</div>';
    d.querySelector('.back').onclick = () => S.list(false);
  }
  d.addEventListener('click', async (e) => {
    const b = e.target.closest('.pick');
    if (b) b.dataset.done = (await copy(b.dataset.copy)) ? '복사함' : '복사 못 함';
  });
  function show() {
    const v = want;
    if (v === !d.hidden) return;
    if (v) {
      fill();
      S.closeBook();
      S.reading && S.dropRead();
    }
    d.hidden = !v;
    el.classList.toggle('listed', v);
    S.toMiddle(v);
    v && d.focus({ preventScroll: true });
    S.dirt(7);
  }
  S.list = (v) => {
    want = v == null ? !want : v;
    show();
  };
  S.refill = () => !d.hidden && fill();
  S.listShown = () => !d.hidden;
  makeKeys(S);
}
// the keys, and the one button for the list on the cloth
function makeKeys(S) {
  const { el } = S,
    hem = document.createElement('div');
  hem.className = 'hem';
  hem.innerHTML = '<button type="button">글로 보기 <kbd>L</kbd></button>';
  hem.firstChild.onclick = () => S.list();
  el.appendChild(hem);
  // the button lies over its printed words: k = right end and baseline, as printHead returns them
  S.placeKey = (k) => {
    hem.style.left = S.W / 2 + k.x + 'px';
    hem.style.top = S.H / 2 - k.y - 15 * S.zs.plan.k + 'px';
  };
  S.flipSound = () => {
    S.setWish({ sound: S.wish.sound ? 0 : 1 });
    S.sound(!!S.wish.sound);
    S.click(900, true);
  };
  // a browser lets a page sound only after his first touch
  S.on(el, 'pointerdown', () => S.wish.sound && S.sound(true));
  S.on(window, 'keydown', (e) => {
    if (
      !el.isConnected ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')
    )
      return;
    const k = e.key.toLowerCase();
    if (k === 'l' || k === 'ㅣ') S.list();
    else if (k === 's' || k === 'ㄴ') S.flipSound();
    else if (k === 'c' || k === 'ㅊ') !S.listShown() && S.openBook(!S.bookOpen);
    else if (e.key === 'Escape' && S.listShown()) S.list(false);
    else if (e.key === 'Escape' && S.bookOpen) S.openBook(false);
  });
}
