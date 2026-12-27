// WORDS: what stands in an opened step. Sentences about how things stand come from 12-say.js; what stays true comes from texts.json.
const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const PATH = /((?:palantir|anthropic|youtube|xberry|lifecycle)[\w./-]*\.(?:md|txt|json):[\d,-]+)/g;
// [[term]](short Korean): the term stays English; the short Korean stands beside it only at its first use in the text that is open. Every term can be pressed.
let seen = new Set();
function rich(S, s) {
  const terms = S.M.texts.terms || {};
  let o = esc(s);
  o = o.replace(/\[\[([^\]]+)\]\](?:\(([^)]*)\))?/g, (m, t, x) => {
    const d = terms[t],
      first = !seen.has(t);
    seen.add(t);
    const ko = first ? x || (d && d.ko) || '' : '',
      body = d ? d.say || d : '';
    return (
      (body
        ? '<button type="button" class="snap' +
          (first ? '' : ' again') +
          '" aria-expanded="false" data-say="' +
          esc(typeof body === 'string' ? body : '') +
          '">' +
          t +
          '</button>'
        : t) + (ko ? '<span class="ko">(' + ko + ')</span>' : '')
    );
  });
  return o.replace(PATH, '<code>$1</code>');
}
const grouped = (t) => {
  const a = String(t).split(/(?<=[다까요]\.)\s+/),
    o = [];
  for (let i = 0; i < a.length;) {
    let s = a[i++];
    while (i < a.length && s.length < 130) s += ' ' + a[i++];
    o.push(s);
  }
  return o;
};
const sec = (l, r, html, cls) =>
  '<section class="' +
  (cls || '') +
  '"' +
  (r ? ' data-r="1"' : '') +
  (l ? ' data-l="1"' : '') +
  '>' +
  (l ? '<aside class="l">' + l + '</aside>' : '') +
  (r ? '<aside class="r">' + r + '</aside>' : '') +
  html +
  '</section>';
const P = (S, t) =>
  arr(t)
    .map((x) =>
      grouped(typeof x === 'string' ? x : x.t || '')
        .map((y) => '<p>' + rich(S, y) + '</p>')
        .join('')
    )
    .join('');
function proofOf(t) {
  const m = String(t).match(PATH);
  return m
    ? '<i>근거 문서</i>' +
        m
          .map((x) => {
            const k = x.split('/');
            return esc(k[0] + ' … ' + k[k.length - 1]);
          })
          .join('<br>')
    : '';
}
const lines = (list, cls) =>
  list.map((t) => '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(t) + '</p>').join('');
const PROOF_KO = { recorded: '<i>확인된 기록</i>store 또는 Git<br>', blind: '', file: '', none: '' };
// the step in this work: what the record says of it
function factsPart(S, w, i, ts) {
  const s = w.st[i],
    M = S.M,
    who = w.leads.map((l) => esc(l.name)).join('<br>') || '맡은 Lead 없음',
    here =
      i === w.cur && w.act
        ? '이 일의 가장 새 기록이 여기에 있습니다: ' + actLine(w.act) + ', ' + when(w.act.at) + '.'
        : '';
  return sec(
    '<i>' + esc(w.title) + '</i>' + who,
    s.grade === 'recorded' ? PROOF_KO.recorded + s.n + '건' : '',
    '<h1>' +
      esc(STEP[i]) +
      '<small>' +
      esc((ts && ts.ko) || STEP_KO[i]) +
      '</small></h1>' +
      lines(stepFacts(M, w, i), 'big') +
      (here ? lines([here]) : '')
  );
}
function actsPart(S, w, i) {
  const l = S.M.blind.store_log ? [] : lastActs(w, i);
  return l
    .map((a, n) =>
      sec(
        '<b>' + clock(a.at) + '</b>' + (n && dayOf(l[n - 1].at) === dayOf(a.at) ? '' : dayOf(a.at)),
        n ? '' : '<i>새 것부터</i>store의 기록',
        '<p>' + esc(a.line) + '</p>',
        'ln'
      )
    )
    .join('');
}
function workPart(S, w) {
  const status =
    {
      draft: '초안, 확정 전',
      assumed: '그렇다고 치고 진행',
      confirmed: '확정된 목적',
      met: '이루고 닫음',
      retired: '거두고 닫음'
    }[w.status] || '상태 기록 없음';
  return sec(
    '<i>이 일은</i>' + status,
    stampOf(S.M),
    '<h2>' + esc(w.title) + '</h2>' + P(S, w.one) + lines(workFacts(S.M, w))
  );
}
// past cases and decisions stay for learning; each says of which day it is
function pastPart(S, w, i) {
  const tx = S.M.texts,
    cs = Object.values(tx.cases || {}).find((c) => c.work === w.key && i >= 6 && i <= 10),
    all = Object.values(tx.decisions || {})
      .filter((d) => d.step === STEP[i])
      .map((d) => Object.assign({ of: S.M.works.find((x) => x.key === d.work) || null }, d)),
    own = all.filter((d) => d.work === w.key);
  return (cs ? caseWords(S, cs) : '') + (own.length ? own : all.slice(0, 1)).map((d) => decisionWords(S, d)).join('');
}
function alwaysPart(S, i, ts) {
  const whole = sec(
    '<i>모든 일을 합치면</i>' + when(S.M.start) + '부터',
    stampOf(S.M),
    lines([S.M.blind.store_log ? blindLine(S.M.blind.store_log) + '.' : wholeOf(S.M, i)])
  );
  const parts = arr(ts && ts.parts).map((p, n) =>
    sec(n ? '' : '<i>이 단계는</i>어느 일에서나 같습니다', proofOf(p.t), '<h3>' + rich(S, p.h) + '</h3>' + P(S, p.t))
  );
  const e = explainedPart(S, 'step-' + STEP[i].toLowerCase().replace(/[^a-z]+/g, '-'));
  return whole + (e.first ? e.html : '') + parts.join('') + (e.first ? '' : e.html);
}
// whether the sources of an explanation (text/sources.json) have changed since somebody compared the two. The record tells it; without it nothing was compared
function explained(S, id) {
  const x = arr(S.M.r && S.M.r.explained).find((e) => e.id === id),
    say = {
      same: '이 설명이 기대는 원본은 설명을 확인한 뒤로 그대로입니다.',
      kept: '이 설명이 기대는 원본이 고쳐졌지만, 근거로 삼은 문장은 그대로 있습니다.',
      changed: '이 설명이 기대는 원본이 바뀌었습니다. 설명은 아직 다시 확인하지 않았으니, 지금과 다를 수 있습니다.',
      missing: '이 설명이 기대던 원본이 그 자리에 없습니다. 지금도 맞는지 모릅니다.'
    }[x && x.state],
    since = x && x.since && x.state !== 'same' ? '<p class="when">' + when(ms(x.since)) + '에 바뀜</p>' : '';
  return {
    first: !!x && (x.state === 'changed' || x.state === 'missing'), // a doubt is read before the text it is about
    html: '<p>' + (say || '지금의 원본과 맞는지 대조하지 않았습니다.') + '</p>' + since
  };
}
// the same, as a part of its own beside the text
function explainedPart(S, id) {
  const e = explained(S, id);
  return { first: e.first, html: sec('<i>이 설명은</i>', '', e.html, 'aged') };
}
// a short text inside another part: the doubt stands before it, the assurance after it
function withSource(S, id, text) {
  const e = explained(S, id);
  return e.first ? e.html + text : text + e.html;
}
function stepNav(i) {
  const b = (k, t) => '<button type="button" data-go="' + k + '">' + esc(STEP[k]) + '<small>' + t + '</small></button>';
  return '<nav>' + (i > 0 ? b(i - 1, '앞 단계') : '<span></span>') + (i < 11 ? b(i + 1, '다음 단계') : '') + '</nav>';
}
function stepWords(S, w, i) {
  seen = new Set();
  const ts = (S.M.texts.steps || {})[STEP[i]] || null;
  return (
    factsPart(S, w, i, ts) + actsPart(S, w, i) + workPart(S, w) + alwaysPart(S, i, ts) + pastPart(S, w, i) + stepNav(i)
  );
}
function dayOfCase(c) {
  const m = /(\d+)\/(\d+)/.exec((c.lines[0] || {}).at || '');
  return m ? +m[1] + '월 ' + +m[2] + '일' : '지난날';
}
function caseWords(S, c) {
  let h = sec(
    '<i>지난 사례</i>' + esc(dayOfCase(c)) + '의 일',
    '',
    '<h2>' + rich(S, c.title) + '</h2>' + P(S, c.lesson),
    'case'
  );
  c.lines.forEach((l) => {
    const no = /repair|conflict|돌아왔|거절/.test(l.t),
      clk = /(\d\d:\d\d)/.exec(l.at);
    h += sec(
      '<b>' + esc(clk ? clk[1] : l.at.replace(/^\d+\/\d+\s*/, '')) + '</b>' + esc(l.host || ''),
      clk ? '<span class="q">시각이 기록됨</span>' : '',
      '<p>' + rich(S, l.t) + '</p>',
      'ln' + (no ? ' no' : '')
    );
  });
  return h;
}
// a decision is told in the order in which it could be known: first what lay before the agent, then, behind a closed zip, what it could not see
function decisionWords(S, d) {
  let h = sec(
    '<i>지난 결정</i>' + (d.of ? esc(d.of.title) : ''),
    '<i>어디에 적혔나</i>' + (d.source === 'store' ? 'store의 decision' : '기록된 사건들'),
    '<h2>' + rich(S, d.title) + '</h2><p class="when">' + esc(d.at) + ' · ' + esc(d.who) + '</p>',
    'dec'
  );
  arr(d.before).forEach((t, n) => {
    h += sec(n ? '' : '<i>그때 앞에 있던 것</i>', n ? '' : 'store와 GitHub', P(S, t));
  });
  let inn = '';
  [
    ['unseen', '그때는 보이지 않던 것'],
    ['became', '그래서 이렇게 정했습니다'],
    ['why', '까닭'],
    ['rejected', '고르지 않은 쪽'],
    ['forecast', '맞았는지 무엇으로 아는가'],
    ['outcome', '그 뒤']
  ].forEach(([k, t]) => {
    if (arr(d[k]).length) inn += '<div class="' + k + '"><h3>' + t + '</h3>' + P(S, d[k]) + '</div>';
  });
  return h + '<div class="hz" data-label="그때는 보이지 않던 것"><div class="in">' + inn + '</div></div>';
}
