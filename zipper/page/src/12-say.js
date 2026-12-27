// SAY: every sentence about how something stands, built from the record at the moment of drawing. A sentence that would grow old has no other place than here.
const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const kinds = (n) => (COUNT[n] ? COUNT[n] + ' 가지' : n + '가지');
const MAKER_KO = { helium: 'Helium이 ', neon: 'Neon이 ', opus: 'Opus가 ', sonnet: 'Sonnet이 ', other: '다른 AI가 ' };
const MODEL_KO = { helium: 'Helium', neon: 'Neon', opus: 'Opus', sonnet: 'Sonnet', other: '다른 AI' };
const VERDICT_KO = { accept: '받아들임', repair: '고쳐서 다시', abandoned: '그만둠' };
const OUTCOME_KO = {
  landed: '합쳐짐',
  needs_approval: '승인이 필요해 돌아옴',
  conflict: '원본과 부딪혀 돌아옴',
  withdrawn: '거둠',
  check_failed: '검사에 떨어짐',
  other: '합쳐지지 않음'
};
const STATUS_KO = {
  draft: '목적은 초안',
  assumed: '목적은 가정',
  confirmed: '확정된 목적',
  met: '이루고 닫음',
  retired: '거두고 닫음'
};
const KIND_KO = { question: '물음', act: '직접 하실 일', interview: '인터뷰', reminder: '알림' };
const ALERT_KO = {
  storage: '저장소의 크기',
  host: '서버의 상태',
  services: '멈춘 service',
  holds: '오래된 멈춰 세움',
  transcripts: '열쇠처럼 생긴 글의 경고',
  bypass: '규칙을 건너뛴 변경',
  checks: '떨어진 검사',
  accounts: '계정',
  other: '그 밖의 경고'
};
// the same on the hem, where there is little room
const ALERT_SHORT = Object.assign({}, ALERT_KO, { bypass: '규칙을 건너뜀' });
const SOURCE_KO = {
  store_log: '일의 기록',
  store_heads: '물음',
  panes: 'Lead의 터미널',
  files: '일 폴더의 파일',
  server: '서버',
  pc: 'PC',
  cloud: 'cloud',
  gate: '비용의 문'
};
function ageOf(t, now) {
  const m = Math.max(0, Math.floor((now - t) / 6e4));
  return m < 60 ? m + '분' : m < 48 * 60 ? Math.floor(m / 60) + '시간' : Math.floor(m / 1440) + '일';
}
// the name of a Lead without the word that all of them share
const callOf = (l) => l.name.replace(/^lead-/, '');
const isOld = (M, now) => M.end != null && now - M.end > D.fresh.old * 6e4;
const bleach = (M, now) => (isOld(M, now) ? clamp((now - M.end) / 6e4 / D.fresh.fade[1], 0.3, 0.85) : 0);
const nr = (pr) => (pr == null ? '' : '#' + pr + ' ');
// one recorded act as a line. e: an act of the model or an event of the record
function actLine(e) {
  switch (e.what) {
    case 'run':
      return (MAKER_KO[e.model] || '') + (e.open ? '만드는 중' : '만듦');
    case 'review':
      return nr(e.pr) + (e.verdict ? '검토: ' + VERDICT_KO[e.verdict] : e.open ? '검토하는 중' : '검토함');
    case 'merge_asked':
      return nr(e.pr) + '합치기 신청';
    case 'merge_closed':
      return nr(e.pr) + (OUTCOME_KO[e.outcome] || '합치기 끝남');
    case 'installed':
      return nr(e.pr) + '설치됨';
    case 'file':
      return STEP_SHORT[e.station] + ' 파일이 바뀜';
  }
  const own = {
    words: '말씀이 들어옴',
    question_asked: '여쭘',
    question_answered: '답을 받음',
    criterion: '기준을 적음',
    intent_written: '목적을 적음',
    design_named: '설계를 정함',
    decision: '결정을 적음',
    used: '써 봄',
    closed: '닫음'
  };
  return own[e.what] || STEP_SHORT[e.station] + ' 기록';
}
const actOfWork = (w) => (w.act ? actLine(w.act) : w.st[0].last ? '말씀만 들어옴' : '기록 없음');
const STATE_KO = {
  working: '터미널에서 일하는 중',
  idle: '터미널에서 쉬는 중',
  blocked: '터미널에서 무언가 묻고 있을 수 있음',
  done: '차례를 마침',
  gone: '터미널이 없음',
  unknown: '터미널의 상태를 모름'
};
const stateLine = (M, l) =>
  M.blind.panes ? '터미널을 재지 못함' : (isOld(M, CLOCK()) ? '그때는 ' : '') + (STATE_KO[l.state] || STATE_KO.unknown);
// how a work stands, in the one or two words under its name: what the terminal of its Lead says, never the age of an act
const STANDS_KO = {
  working: '일하는 중',
  idle: '쉬는 중',
  blocked: '물음 앞에 섬',
  done: '차례를 마침',
  gone: '세션이 없음'
};
function standsKo(M, l) {
  if (M.blind.panes || !STANDS_KO[l.state]) return '읽지 못함';
  return (isOld(M, CLOCK()) ? '그때 ' : '') + STANDS_KO[l.state];
}
function standOf(M, w) {
  if (w.closed) return { who: '', t: STATUS_KO[w.status] || '닫힘', more: '' };
  const l = standsAt(M, w);
  return {
    who: l ? callOf(l) : '',
    t: !l ? '맡은 Lead 없음' : M.home.get(l) === w ? standsKo(M, l) : '다른 일에 있음',
    more: w.changed ? clock(w.changed.last) + ' 파일 바뀜' : ''
  };
}
// beside every opened text: when the record was made and, once it is old, how old it is
const stampOf = (M) =>
  '<i>기록의 시각</i>' + when(M.end) + (isOld(M, CLOCK()) ? '<em>' + ageOf(M.end, CLOCK()) + ' 전</em>' : '');

// how much time a wait still has
function till(q, now) {
  if (!q.due) return '기한 없음 · ' + when(q.since) + '부터';
  const d = Math.floor((q.due - now) / 864e5);
  return (
    (d < 0 ? '기한이 ' + ageOf(q.due, now) + ' 지남' : d ? d + '일 남음' : '하루가 남지 않음') +
    ' · ' +
    when(q.due) +
    '까지'
  );
}
const blindLine = (b) => '재지 못함' + (b.at ? ' · 마지막으로 잰 때 ' + when(b.at) : ' · 잰 적이 없음');

// who has asked: names from the record; where it holds none, that is said
function askedBy(list) {
  const m = new Map();
  list.forEach((q) => m.set(q.lead ? q.lead.name : '', (m.get(q.lead ? q.lead.name : '') || 0) + 1));
  const none = m.get('') || 0;
  m.delete('');
  const o = [...m].map(([k, n]) => k + ' ' + kinds(n));
  if (none) o.push((o.length ? '나머지 ' : '') + kinds(none) + '는 누가 여쭈었는지 기록에 없음');
  return o.join(' · ');
}
// the sentence on top. The record knows whether a question stops a work, and nothing about any other standstill: only that is said (DESIGN 4).
// An old record or an unread source speaks no present tense (DESIGN 5)
// unread: newer records came and this page could not read them; then the sentence says of when the scene is, and nothing of now
function bigOf(M, now, unread) {
  if (isOld(M, now)) return ageOf(M.end, now) + ' 전의 모습입니다';
  if (unread) return when(M.end) + '의 모습입니다';
  if (M.blind.store_heads) return '무엇이 기다리는지 재지 못했습니다';
  if (M.stops.length) return '주인님의 답이 없어 ' + kinds(M.stops.length) + '가 멈춰 있습니다';
  if (M.holding.length) return '주인님의 답을 기다리는 것이 ' + kinds(M.holding.length) + ' 있습니다';
  if (M.asks.length) return '주인님의 답이 없어서 멈춘 일은 없습니다';
  if (M.blocked.length) return '올라온 물음은 없지만, 묻고 있을 수 있는 Lead가 있습니다';
  if (M.reminders.length) return '여쭌 것은 없고, 적어 둔 알림이 있습니다';
  return '주인님을 기다리는 것이 없습니다';
}
function countLine(M) {
  const o = [
    M.stops.length ? '답을 기다려 멈춘 것 ' + M.stops.length : '답을 기다려 멈춘 것 없음',
    '여쭌 것 ' + M.asks.length
  ];
  if (M.reminders.length) o.push('알림 ' + M.reminders.length);
  return o.join(' · ');
}
function subOf(M, now) {
  if (isOld(M, now)) return '마지막 기록은 ' + when(M.end) + '입니다. 지금은 다를 수 있습니다. 그때: ' + countLine(M);
  if (M.blind.store_heads) return blindLine(M.blind.store_heads) + '. 아래는 그때의 것입니다: ' + countLine(M);
  const o = [];
  if (M.asks.length) o.push(M.stops.length ? '멈추지 않은 물음 ' + kinds(M.asks.length) : askedBy(M.asks));
  if (M.reminders.length) o.push((M.stops.length ? '' : '물음이 아닌 ') + '알림 ' + kinds(M.reminders.length));
  return o.join(' · ');
}
// ---- the line under the sentence: what else he has to know in the first seconds. Each part can be pressed
const lateOf = (M, at) => M.asks.concat(M.reminders).filter((q) => q.due != null && q.due < at);
// all open alerts together, and by name the one that comes first in D.grave. A list that was not read is said, never counted as quiet
function alertFact(M) {
  const of = { server: '서버', github: 'GitHub' },
    ids = Object.keys(of),
    un = ids.filter((id) => M.blind.alerts || !M.r.alerts[id]),
    ok = ids.filter((id) => !un.includes(id)),
    names = (l) => l.map((id) => of[id]).join('와 '),
    all = ok.flatMap((host) =>
      M.r.alerts[host].map((a) => ({ host, code: ALERT_KO[a.code] ? a.code : 'other', n: a.n }))
    ),
    n = all.reduce((s, a) => s + a.n, 0),
    not = un.length ? names(un) + '의 경고는 재지 못함' : '';
  if (!ok.length) return { host: 'server', t: not };
  const tail = not ? ' · ' + not : '';
  if (!n) return { host: un[0] || 'server', t: names(ok) + '에 열린 경고 없음' + tail };
  const first = all.filter((a) => a.n).sort((a, b) => D.grave.indexOf(a.code) - D.grave.indexOf(b.code))[0];
  return {
    host: first.host,
    t: names(ok) + '의 열린 경고 ' + n + '건, 먼저 보실 것은 ' + ALERT_KO[first.code] + ' ' + first.n + '건' + tail
  };
}
function factsOf(M, now, given) {
  const old = isOld(M, now),
    at = old ? M.end : now,
    late = lateOf(M, at)[0],
    o = [];
  if (late)
    o.push({
      q: late,
      late: true,
      t:
        late.short +
        ' · ' +
        (given[late.id] ? '답을 복사하심, 아직 기록 전' : '기한이 ' + ageOf(late.due, at) + ' 지남')
    });
  const a = alertFact(M);
  o.push(old ? Object.assign(a, { t: '그때 ' + a.t }) : a);
  const un = Object.keys(SOURCE_KO).filter((k) => M.blind[k]);
  if (un.length)
    o.push({
      more: true,
      t:
        '재지 못한 곳: ' +
        un
          .slice(0, 4)
          .map((k) => SOURCE_KO[k])
          .join(', ') +
        (un.length > 4 ? ' 밖에 ' + (un.length - 4) + '곳' : '')
    });
  return o;
}
// the small ribbons below: everything else that can be opened there, in the order of its weight. Questions of one kind are one ribbon
function tabsOf(M, at, first, hint) {
  const over = (q) => (q.due != null && q.due < at ? ' · 기한이 ' + ageOf(q.due, at) + ' 지남' : ''),
    tab = (mark) => (q) => ({ q, mark, t: q.short + over(q) }),
    asks = M.asks.filter((q) => q !== first),
    kind = (q) => (q.group && asks.filter((x) => x.group === q.group).length > 1 ? q.group : null),
    groups = [...new Set(asks.map(kind).filter(Boolean))].map((g) => {
      const list = asks.filter((q) => q.group === g);
      return { group: g, list, mark: 'ask', t: groupKo(M, g).short + ' ' + kinds(list.length) };
    });
  return asks
    .filter((q) => !kind(q))
    .map(tab('ask'))
    .concat(M.blocked.map((l) => ({ lead: l, mark: 'chalk', t: callOf(l) + ' 터미널' })))
    .concat(groups)
    .concat(M.reminders.filter((q) => q !== first).map(tab('note')))
    .concat(hint ? [{ hint: true, t: hint }] : []);
}
const groupKo = (M, g) => (M.texts.groups || {})[g] || { short: '같은 종류의 물음', title: '같은 종류의 물음' };
// what he has not tried yet; each half goes after he has done it once
const hintOf = (did) =>
  did.pull && did.press
    ? ''
    : did.pull
      ? '일의 이름을 눌러 보세요'
      : did.press
        ? '이름표를 당겨 보세요'
        : '이름표는 당기고, 일의 이름은 눌러 보세요';
// a new record is being written because this page asked for it, or none is written for a while
function livingLine(M, now, o) {
  if (o.writing) return '새 기록을 적는 중, 20초쯤 걸립니다';
  if (o.rests)
    return ms(o.rests) > now ? when(ms(o.rests)) + '까지 새로 적지 않습니다' : '지금은 새로 적지 않는 시간입니다';
  return '';
}
// writing: a new record is on its way; rests: until when none is written
// o: given = answers that he has copied, did = what he has tried, trouble = why no new record came, unread = why the newer one could not be read, snapshot = this page never renews itself
function headOf(M, now, o) {
  const old = isOld(M, now),
    at = old ? M.end : now,
    given = o.given || {},
    facts = factsOf(M, now, given);
  return {
    old,
    big: bigOf(M, now, o.unread),
    sub: o.unread ? UNREAD[o.unread] + ' 그때: ' + countLine(M) : subOf(M, now),
    says: old || !!o.unread || !!M.blind.store_heads, // the small line under the sentence is printed only when it has to take something back
    asks: M.stops.map((q, i) => ({
      q,
      word: M.stops.length > 1 ? ['먼저', '그다음', '그리고'][i] || '또' : '',
      title: q.title,
      till: given[q.id] ? '답을 복사하심, 아직 기록 전' : till(q, at)
    })),
    facts,
    tabs: tabsOf(M, at, facts[0].late ? facts[0].q : null, hintOf(o.did || {})),
    time: o.snapshot ? when(M.end) + '의 기록' : when(M.end) + '까지의 기록',
    time2: o.snapshot
      ? '이 화면은 스스로 새로워지지 않습니다'
      : o.trouble ||
        livingLine(M, now, o) ||
        (old
          ? '새 기록이 오지 않았습니다'
          : ageOf(M.end, now) === '0분'
            ? '방금 적혔습니다'
            : ageOf(M.end, now) + ' 전에 적혔습니다')
  };
}
const UNREAD = {
  form: '그 뒤의 기록은 이 화면이 모르는 형식이라 읽지 못합니다. 화면을 고쳐야 합니다.',
  broken: '그 뒤에 온 기록은 깨져 있어 읽지 못했습니다. 다음 기록이 오면 다시 읽습니다.'
};
const REFUSAL = {
  none: () => '아직 첫 기록을 받지 못했습니다. 받으면 스스로 그립니다.',
  form: (d) => '이 화면이 모르는 형식으로 적힌 기록입니다 (' + d + '). 화면을 새 형식에 맞추어 고쳐야 합니다.',
  broken: (d) => '기록이 온전하지 않습니다 (깨진 곳: ' + d + '). 다음 기록이 오면 다시 읽습니다.'
};
const refusedHead = (no) => ({
  old: false,
  big: '기록을 읽지 못했습니다',
  sub: REFUSAL[no.why](no.detail),
  says: true,
  asks: [],
  facts: [],
  tabs: [],
  time: '아무것도 그리지 않았습니다',
  time2: '건강하다는 뜻이 아니라 모른다는 뜻입니다'
});

// a width that no text of this page goes beyond, before anything is measured
const HANGUL = String.fromCharCode(0x1100);
const about = (s, px) =>
  [...s].reduce((n, c) => n + (c > HANGUL ? 0.99 : /[ ·.,:]/.test(c) ? 0.3 : /[A-Z]/.test(c) ? 0.72 : 0.58), 0) * px;
// the words of s in as few lines as fit into room, and these as even as they can be
function foldLines(s, px, room) {
  // a name longer than the room is parted after its hyphens, nothing else is
  const words = s
    .split(' ')
    .flatMap((w) => (about(w, px) > room ? w.split(/(?<=-)/) : [w]).map((t, i) => [t, i ? '' : ' ']));
  const into = (r) =>
    words.reduce(
      (o, [w, gap]) => {
        const t = o[o.length - 1] ? o[o.length - 1] + gap + w : w;
        if (o[o.length - 1] && about(t, px) > r) o.push(w);
        else o[o.length - 1] = t;
        return o;
      },
      ['']
    );
  let best = into(room);
  const n = best.length;
  for (let r = room - px / 2; r > px * 3; r -= px / 2) {
    const o = into(r);
    if (o.length > n || o.some((l) => about(l, px) > r)) break;
    best = o;
  }
  return best;
}
// see: how much of the picture the window shows at once, in px of the picture; fu: what a size of type is multiplied with.
// In a narrow window every sentence of the head is folded, so that it is read without moving the frame. The words stay the same
function foldHead(h, see, fu) {
  h.see = see;
  h.slim = see < D.pan.slim;
  if (!h.slim) return h;
  const Z = D.type.size,
    room = see - D.plan.edge - 22,
    fold = (s, px) => foldLines(s, px * fu, room);
  h.bigs = fold(h.big, h.old ? HEAD.oldSlim : Z.head);
  h.subs = h.says && h.sub ? fold(h.sub, Z.note) : [];
  h.asks.forEach((a, i) => (a.ls = fold([a.word, a.title].filter(Boolean).join(' '), i ? Z.next : Z.first)));
  h.facts.forEach((f) => (f.ls = fold(f.t, Z.know)));
  return h;
}
// how high the sentence and everything under it stands, in px of a 1440 window (70-print.js prints it in the same steps)
// the button for the list stands at the right edge: so much of the first line stays free for it
const HEAD_FREE = 130;
// slim: the folded head. time = the age of the record, two rows; gap = air between what can be pressed; tab = one row of ribbons, high enough for a finger
const HEAD = {
  big: 50,
  age: 66,
  sub: 25,
  first: 36,
  line: 29,
  row: 27,
  rest: 20,
  oldSlim: 50,
  time: 21,
  gap: 13,
  tab: 42,
  tabs: 4
};
const slimHeight = (h, u) => {
  const row = tabRows(h, u);
  return (
    h.bigs.length * HEAD.big +
    h.subs.length * HEAD.time +
    2 * HEAD.time +
    HEAD.gap +
    h.asks.slice(0, 3).reduce((s, a) => s + (a.ls.length + 1) * HEAD.line + HEAD.gap, 0) +
    h.facts.reduce((s, f) => s + f.ls.length * HEAD.line + HEAD.gap, 0) +
    row * HEAD.tab +
    HEAD.rest
  );
};
const tabRows = (h, u) => {
  let n = h.tabs.length ? 1 : 0,
    x = 0;
  h.tabs.forEach((t) => {
    const w = about(t.t, D.type.size.tab * u) + 38 * u;
    if (x && x + w > h.see - D.plan.edge - 22) {
      n++;
      x = 0;
    }
    x += w;
  });
  return Math.min(HEAD.tabs, n);
};
function headHeight(h, W, u) {
  if (h.slim) return slimHeight(h, u);
  W = h.see || W;
  const rows = (l, px, pad, free) => {
    let n = l.length ? 1 : 0,
      x = 0;
    l.forEach((t) => {
      const w = about(t.t, px * u) + pad * u;
      if (x && x + w > W - 68 - free * u) {
        n++;
        x = 0;
      }
      x += w;
    });
    return n;
  };
  return (
    (h.old ? HEAD.age : HEAD.big) +
    (h.says ? HEAD.sub : 0) +
    (h.asks.length || h.facts.length ? HEAD.first : 0) +
    Math.max(0, Math.min(3, h.asks.length) + rows(h.facts, D.type.size.know, 40, HEAD_FREE) - 1) * HEAD.line +
    Math.min(2, rows(h.tabs, D.type.size.tab, 38, 0)) * HEAD.row +
    HEAD.rest
  );
}

// what the record says of one step of one work
function countsOf(list, f, names) {
  const m = {};
  list.forEach((e) => {
    const k = f(e);
    if (k != null) m[k] = (m[k] || 0) + 1;
  });
  return Object.entries(m)
    .sort((x, y) => y[1] - x[1])
    .map(([k, n]) => (names[k] || k) + ' ' + n + '번')
    .join(', ');
}
function gradeFacts(M, w, i) {
  const s = w.st[i],
    since = when(M.start);
  if (s.grade === 'blind') {
    const b =
      M.blind.store_log && BY_FILE.includes(i) === false ? M.blind.store_log : M.blind.files || M.blind.store_log;
    const kept = s.n ? ' 그때까지 남아 있던 것은 ' + s.n + '건입니다.' : '';
    return [blindLine(b) + '. 이 단계가 지금 어떤지 이 화면은 모릅니다.' + kept];
  }
  if (s.grade === 'none')
    return [
      since +
        ' 뒤로 이 단계의 기록을 찾지 못했습니다. 아직 하지 않았거나, 건너뛰었거나, 적지 않은 것입니다. 어느 쪽인지는 기록만으로 알 수 없습니다.'
    ];
  if (s.grade === 'file')
    return [
      '일 폴더에 파일이 ' +
        s.n +
        '개 있고, 마지막 파일은 ' +
        when(s.last) +
        '에 바뀌었습니다. 파일이 있다는 것만 알 수 있습니다. 이 단계가 끝났는지는 알 수 없습니다.'
    ];
  const o = [since + ' 뒤로 이 단계에 남은 기록은 ' + s.n + '건이고, 마지막은 ' + when(s.last) + '입니다.'];
  if (s.running) o.push('그 가운데 ' + s.running + '건은 끝났다는 기록이 아직 없습니다.');
  return o;
}
// counts of the kinds come from events, which hold only the newest acts: the span they cover is said
function eventFacts(M, w, i) {
  const ev = w.ev.filter((e) => e.station === STATIONS[i]);
  if (!ev.length || M.blind.store_log) return [];
  const all = ev.length === w.st[i].n,
    from = all ? '' : when(M.span) + ' 뒤의 ' + ev.length + '건만 보면, ';
  const say = (t) => (t ? [from + t + '입니다.'] : []);
  if (i === 6) return say(countsOf(ev, (e) => e.model, MODEL_KO).replace(/^/, '맡은 AI는 '));
  if (i === 7)
    return say(
      countsOf(ev, (e) => e.verdict || 'open', Object.assign({ open: '판정 전' }, VERDICT_KO)).replace(/^/, '판정은 ')
    );
  if (i === 8)
    return say(
      countsOf(
        ev.filter((e) => e.what === 'merge_closed'),
        (e) => e.outcome,
        OUTCOME_KO
      ).replace(/^(?=.)/, '결과는 ')
    );
  return [];
}
const stepFacts = (M, w, i) => gradeFacts(M, w, i).concat(eventFacts(M, w, i));
// the last acts of a work at a step, the newest first
const lastActs = (w, i) =>
  w.ev
    .filter((e) => e.station === STATIONS[i])
    .slice(-6)
    .reverse()
    .map((e) => ({
      at: ms(e.end_at || e.at),
      line: actLine(
        Object.assign({}, e, { station: i, open: e.what === 'run' || e.what === 'review' ? !e.end_at : false })
      )
    }));
// the whole of the record at a step, over all works: from totals and stations, never from events
function wholeOf(M, i) {
  const T = M.r.totals,
    n = M.works.length,
    has = M.works.filter((w) => w.st[i].was === 'recorded').length,
    files = M.works.filter((w) => w.st[i].was === 'file').length;
  const own = {
    0:
      '기록된 말씀은 모두 ' +
      T.words +
      '건이고, 그 가운데 ' +
      T.words_without_work +
      '건은 아직 어느 일에도 이어지지 않았습니다. 버려졌다는 뜻이 아니라, 어느 일의 말씀인지 적히지 않았다는 뜻입니다.',
    3:
      '결정으로 적힌 것은 모두 ' +
      T.decisions +
      '건입니다. 정한 일이 그만큼뿐이라는 뜻이 아니라, 기록으로 남긴 것이 그만큼이라는 뜻입니다.',
    6: 'worker의 실행은 모두 ' + T.runs + '번입니다. Lead가 자기 세션 안에서 직접 만든 것은 여기에 세지 않습니다.',
    7: '검토는 모두 ' + T.reviews + '번 시작되었습니다.',
    8: '원본에 합쳐진 변경은 모두 ' + T.merges + '건입니다.',
    9: '설치는 모두 ' + T.installs + '번 끝났습니다. 한 변경이 여러 곳에 놓이면 여러 번으로 셉니다.',
    11: '닫힌 일은 모두 ' + T.closed + '가지입니다.'
  }[i];
  return (
    '일 ' +
    n +
    '가지 가운데 ' +
    has +
    '가지에 이 단계의 확인된 기록이 있습니다.' +
    (files ? ' ' + files + '가지에는 파일만 있습니다.' : '') +
    (own ? ' ' + own : '')
  );
}
function workFacts(M, w) {
  const o = [],
    c = w.criteria;
  if (w.act) o.push('가장 새 기록: ' + STEP[w.act.station] + ', ' + actLine(w.act) + ', ' + when(w.act.at) + '.');
  if (w.changed)
    o.push(
      '그 뒤 ' +
        when(w.changed.last) +
        '에 일 폴더의 ' +
        STEP[w.changed.i] +
        ' 파일이 바뀌었습니다. 파일이 바뀐 것만 알 수 있고, 무엇을 했는지는 기록에 없습니다.'
    );
  if (c.added) o.push('이 기간에 기준 ' + c.added + '개가 적혔습니다.');
  if (c.waived) o.push('이 기간에 기준 ' + c.waived + '개가 면제되었습니다.');
  if (w.held) o.push('이 일에는 hold(멈춰 세움)가 걸려 있습니다.');
  w.leads.forEach((l) =>
    o.push(
      l.name +
        ': ' +
        stateLine(M, l) +
        '. ' +
        (l.last_at ? '마지막 기록은 ' + when(l.last_at) + '입니다.' : '남긴 기록이 없습니다.') +
        (M.home.get(l) && M.home.get(l) !== w
          ? ' 가장 새 기록이 ‘' + M.home.get(l).title + '’에 있어서 그 지퍼에 서 있습니다.'
          : '')
    )
  );
  if (w.waits.length)
    o.push(
      '이 일에서 주인님을 기다리는 것: ' + w.waits.map((q) => q.title + ' (' + KIND_KO[q.kind] + ')').join(', ') + '.'
    );
  return o;
}
const ROLL_KO = {
  chosen: () => '말아 두심',
  closed: (w) => '닫힘 · ' + dayOf(w.newest),
  quiet: (w, M) => ageOf(w.newest, M.end) + '째 조용함',
  full: () => '자리가 모자라 맒'
};
const rollLine = (w, M) =>
  (w.waits.length ? KIND_KO[w.waits[0].kind] + ' ' + w.waits.length + ' · ' : '') + ROLL_KO[w.rolled](w, M);
// the same on the small label of a roll, where a wait says more than a date
const ROLL_SHORT = { chosen: '말아 두심', closed: '닫힘', quiet: '조용함', full: '자리 없음' };
const rollLabel = (w, M) =>
  w.waits.length ? KIND_KO[w.waits[0].kind] + ' ' + w.waits.length + ' · ' + ROLL_SHORT[w.rolled] : rollLine(w, M);
