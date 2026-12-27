// TAG: the invisible button over the label of a slider (45-pull.js), and the voice beside it that speaks when a zip will not close further.
// Its two words are the step, in English and in Korean, with the time of the newest recorded act.
const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function pullWords(w, how, M) {
  const at = w.act ? w.act.at : w.st[w.cur].last;
  const ko =
    how ||
    (w.stop
      ? '답을 기다림'
      : M && M.blind.store_log
        ? '재지 못함'
        : [STEP_SHORT[w.cur], clock(at)].filter(Boolean).join(' · '));
  return { en: STEP[w.cur], ko };
}
function tagSays(M, w) {
  const s = standOf(M, w),
    o = [w.title, s.who, s.t, STEP[w.cur] + ' ' + STEP_SHORT[w.cur], actOfWork(w)];
  if (w.act) o.push(when(w.act.at));
  if (w.stop) o.push('답을 기다림: ' + w.stop.title);
  return o.filter(Boolean).join('. ') + '. 누르면 자세히';
}
function flagOf(S, z) {
  const f = document.createElement('button');
  f.className = 'flag' + (z.w.pinned ? '' : ' note');
  f.type = 'button';
  f.onclick = (e) => {
    e.stopPropagation();
    S.ask(z.w.waits.find((q) => q.kind !== 'reminder') || z.w.waits[0], z);
  };
  z.flag = f;
  S.layer.appendChild(f);
}
function flagWords(z, given) {
  const l = z.w.waits,
    c = l.some((q) => given[q.id]);
  z.flag.textContent = c
    ? '답 복사함 · 기록 전'
    : z.w.pinned
      ? '물음 ' + l.filter((q) => q.kind !== 'reminder').length
      : '알림 ' + l.length;
  z.flag.classList.toggle('given', c);
}
function tag(S, z) {
  const b = document.createElement('button');
  b.className = 'tag';
  b.type = 'button';
  b.dataset.i = z.i;
  b.innerHTML = '<span class="vo"><span class="b"></span></span>';
  b.setAttribute('aria-label', tagSays(S.M, z.w));
  z.pull = makePull(S, z);
  z.pull.rest();
  z.tag = b;
  S.layer.appendChild(b);
  if (z.w.waits.length && !z.w.stop) flagOf(S, z);
}
function talk(z, i, how) {
  const k = i + (how || '');
  if (z.said !== k) {
    z.said = k;
    const s = z.w.st[i],
      n = { recorded: ' · ' + s.n + '건', file: ' · 파일만', blind: ' · 재지 못함' }[s.grade] || '';
    z.pull.say(STEP[i], STEP_SHORT[i] + n);
    z.tag.querySelector('.b').innerHTML = esc(how || '');
  }
  z.tag.style.setProperty('--half', z.pull.half + 'px');
  z.tag.classList.toggle('talk', !!how);
}
function hush(z) {
  z.said = null;
  if (z.tag) {
    z.tag.classList.remove('talk');
    z.pull && z.pull.rest();
  }
}
