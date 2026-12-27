// HOSTS: the machines, from hosts, alerts and gate of the record. Nothing is typed here that was measured; what nobody watches is said as not known.
const mb = (n) => n.toLocaleString('en-US') + 'MB',
  gb = (n) => n + 'GB',
  NOT = '재지 못함';
// air: how full its piece of the cloth is (0 stopped, .3 near a line, 1 no known fault). known: false = drawn with chalk only.
// lines, side: loud ones are printed large. torn: names of services that have failed. more: said only in the opened text and in the list
const pieceOf = (d) => ({
  id: d.id,
  ko: d.ko,
  en: d.en,
  share: d.share,
  air: 1,
  known: true,
  lines: [],
  side: [],
  torn: [],
  more: []
});
const isNear = (v, line) => v != null && line != null && v < line * D.near;
const alertShort = (a) => (ALERT_SHORT[a.code] || ALERT_SHORT.other) + (a.unit ? ' ' + a.unit : '') + ' ' + a.n + '건';
const alertLine = (a) =>
  (ALERT_KO[a.code] || ALERT_KO.other) + (a.unit ? ' ' + a.unit : '') + ' ' + a.n + '건 · ' + dayOf(a.since) + '부터';
function unread(x, b) {
  x.known = false;
  x.air = 0.5;
  x.lines.push(
    { t: NOT, loud: true },
    b.at
      ? { t: '마지막 ' + when(b.at), long: '마지막으로 잰 때는 ' + when(b.at) + '입니다.' }
      : { t: '한 번도 재지 못함' }
  );
}
function alertsOn(x, list, b, where) {
  if (b || !list)
    return where.push({
      t: '경고를 ' + NOT,
      long: '열린 경고를 재지 못했습니다.' + (b && b.at ? ' ' + when(b.at) + '까지만 압니다.' : '')
    });
  const n = list.reduce((s, a) => s + a.n, 0);
  if (!n) return where.push({ t: '열린 경고 없음' });
  where.push({ t: '열린 경고 ' + n + '건', loud: true });
  const gone = list.filter((a) => a.code === 'services'),
    rest = list.filter((a) => a.code !== 'services');
  gone.forEach((a) => {
    x.torn.push(a.unit || '이름이 적히지 않은 service');
    where.push({
      t: '멈춤: ' + (a.unit || 'service'),
      long: '멈춤: ' + (a.unit || 'service') + ' · ' + dayOf(a.since) + '부터'
    });
  });
  const room = gone.length ? Math.max(0, 2 - gone.length) : 3;
  rest.slice(0, room).forEach((a) => where.push({ t: alertShort(a), long: alertLine(a), one: true }));
  if (rest.length > room)
    where.push({ t: '그 밖의 경고 ' + rest.slice(room).reduce((s, a) => s + a.n, 0) + '건', one: true });
  x.more = list.map(alertLine);
}
function serverOn(x, M) {
  const s = M.r.hosts.server;
  if (M.blind.server) unread(x, M.blind.server);
  else {
    const low = isNear(s.disk_free_gb, s.disk_line_gb);
    if (low) x.air = 0.3;
    x.lines.push({ t: '디스크 ' + (s.disk_free_gb == null ? NOT : gb(s.disk_free_gb) + ' 남음'), loud: low });
    if (s.disk_line_gb != null) x.lines.push({ t: gb(s.disk_line_gb) + '보다 적으면 경고' });
    x.lines.push({ t: '메모리 ' + (s.memory_free_mb == null ? NOT : mb(s.memory_free_mb) + ' 남음') });
  }
  alertsOn(x, M.r.alerts.server, M.blind.alerts, x.side);
}
function pcOn(x, M) {
  const p = M.r.hosts.pc;
  if (M.blind.pc || p.memory_free_mb == null) unread(x, M.blind.pc || { at: ms(p.measured_at) });
  else {
    const low = isNear(p.memory_free_mb, p.memory_line_mb);
    if (low) x.air = 0.3;
    x.lines.push({ t: '빈 메모리 ' + mb(p.memory_free_mb), loud: low });
    if (p.memory_line_mb != null) x.lines.push({ t: mb(p.memory_line_mb) + '보다 적으면 새 일을 멈춤' });
    if (p.measured_at) x.lines.push({ t: clock(p.measured_at) + '에 잼' });
  }
}
function gateLine(M) {
  const g = M.r.gate;
  if (M.blind.gate || g.used_pct == null)
    return '비용의 문: ' + NOT + (g.measured_at ? ' · 마지막 ' + when(g.measured_at) : '');
  const state = { open: '열림', closed: '닫힘', unknown: '모름' }[g.state] || '모름';
  return (
    '비용의 문 ' +
    state +
    ' · ' +
    g.used_pct +
    '% 씀 · ' +
    clock(g.measured_at) +
    '에 잼' +
    (g.stale ? ', 그 뒤로 ' + NOT : '')
  );
}
function cloudOn(x, M, now) {
  const c = M.r.hosts.cloud;
  if (M.blind.cloud || c.on == null) unread(x, M.blind.cloud || { at: null });
  else {
    x.lines.push({
      t:
        (c.on ? '켜져' : '꺼져') +
        (isOld(M, now) ? ' 있었음' : ' 있음') +
        (c.on && c.since ? ' · ' + when(c.since) + '부터' : ''),
      loud: true
    });
    if (c.hours_month != null)
      x.lines.push({
        t: '이달 ' + c.hours_month + '시간 씀' + (c.hours_line == null ? '' : ' · 한도 ' + c.hours_line + '시간')
      });
    if (c.hours_line != null && c.hours_month != null && c.hours_month * D.near > c.hours_line) x.air = 0.3;
  }
  x.lines.push({ t: gateLine(M), loud: M.r.gate.state === 'closed' });
  if (M.r.gate.state === 'closed') x.air = 0;
  if (M.r.gate.service === 'failed') x.lines.push({ t: '비용을 재는 service가 실패함' });
}
function githubOn(x, M) {
  x.lines.push({
    t: M.blind.store_log ? '합친 것: ' + NOT : '합친 변경 ' + M.r.totals.merges + '건',
    long: M.blind.store_log ? '' : dayOf(M.start) + ' 뒤로 원본에 합친 변경 ' + M.r.totals.merges + '건'
  });
  alertsOn(x, M.r.alerts.github, M.blind.alerts, x.lines);
}
function hostFacts(M, now) {
  const o = D.hosts.map(pieceOf),
    put = { server: serverOn, pc: pcOn, cloud: cloudOn, github: githubOn };
  o.forEach((x) => {
    if (M.r) put[x.id](x, M, now);
    // the record holds no list at all for a machine that nobody watches (contract R19)
    if (M.r && M.r.alerts[x.id] === null && !M.blind.alerts) {
      x.known = false;
      x.air = Math.min(x.air, 0.5);
      x.lines.push({ t: '고장은 지켜보는 것이 없어 모름', chalk: true });
    }
  });
  const log = M.blind.store_log;
  o.band = {
    id: 'ontology',
    ko: 'Ontology',
    t: '일을 적는 말의 틀 · 네 곳의 일이 여기에 적힙니다',
    r: log ? blindLine(log) : M.r ? '규칙에 맞지 않아 거절된 것 ' + M.r.totals.refused + '번' : ''
  };
  return o;
}
// where each piece lies; the seams between them lean, as in the shader
function layHosts(hs, W, P) {
  let x = -W / 2;
  const sum = hs.reduce((s, h) => s + h.share, 0);
  hs.forEach((h) => {
    h.x0 = x;
    x += (W * h.share) / sum;
    h.x1 = x;
    h.tear = h.torn.length ? [h.x0 + 268 * P.u, P.hem - 29 * P.u, 56 * P.u, 15 * P.u] : null;
  });
  return hs;
}
function setHem(cl, hs, W, P, on) {
  const h = cl.hem;
  h.uRow.value.set(P.by, P.st, on ? D.cloth.quilt : 0, on);
  h.uHem.value.set(P.hem, P.band, D.cloth.pillow, on);
  hs.forEach((x, i) => {
    h.uPan.value[i].set(i ? x.x0 : -W, i < hs.length - 1 ? x.x1 : W, x.air, 0);
    cl.tears[i].set(...(x.tear || [0, 0, 0, 0]));
  });
}
// the disk over the time of the record, as one sentence
function diskLine(M) {
  const l = M.r.hosts.server.disk_series || [];
  if (M.blind.server || l.length < 2) return '';
  return (
    '디스크를 잰 기록: ' +
    l
      .slice(-6)
      .map((x) => when(x.at) + ' ' + gb(x.free_gb))
      .join(', ') +
    '.'
  );
}
function gateWords(S) {
  const g = S.M.r.gate,
    t = S.M.texts.gate || {},
    now = [gateLine(S.M) + '.', g.closes_at_pct + '%를 쓰면 닫히게 정해져 있습니다.'];
  if (g.service === 'failed') now.push('비용을 재는 service의 마지막 실행은 실패했습니다.');
  return sec(
    '<i>비용의 문</i>',
    stampOf(S.M),
    '<h3>' +
      esc(t.title || '비용의 문') +
      '</h3>' +
      now.map((x) => '<p>' + esc(x) + '</p>').join('') +
      withSource(S, 'gate', P(S, t.t) + P(S, t.note))
  );
}
// how fast and how smooth the road to the original is: measured outside this record, so it may be missing
function roadWords(M) {
  const r = M.r.road,
    l = [];
  if (r && r.check_s != null)
    l.push(
      '검사에서 가장 오래 걸리는 부분이 보통 ' +
        (r.check_s < 90 ? r.check_s + '초' : Math.round(r.check_s / 60) + '분') +
        ' 걸립니다.' +
        (r.check_since ? ' ' + dayOf(ms(r.check_since)) + '부터 이 빠르기입니다.' : '')
    );
  else l.push('검사가 얼마나 걸리는지는 재지 않았습니다.');
  if (r && r.looks) l.push('처음 받은 검토 ' + r.looks + '건 가운데 ' + r.repairs + '건은 고쳐서 다시 내야 했습니다.');
  return sec('<i>합치는 길</i>', stampOf(M), l.map((x) => '<p>' + esc(x) + '</p>').join(''));
}
// what came to this host after the texts were written: counted, never guessed at
function strangers(M) {
  const u = M.r.unexplained;
  if (!u) return '';
  const l = [
    [u.units, 'service와 timer'],
    [u.workflows, 'GitHub의 workflow']
  ].filter((x) => x[0] > 0);
  return l.length
    ? sec(
        '<i>설명이 없는 것</i>',
        stampOf(M),
        l
          .map(
            (x) =>
              '<p>이 화면의 글을 쓴 뒤에 생긴 ' +
              x[1] +
              '가 ' +
              x[0] +
              '개 있습니다. 무엇인지는 아직 적지 않았습니다.</p>'
          )
          .join('')
      )
    : '';
}
// what stands in an opened machine: first what was measured, then what stays true of it
function hostWords(S, id) {
  seen = new Set();
  const M = S.M,
    tx = M.texts.hosts || {},
    t = tx[id] || {},
    h = S.hosts.find((x) => x.id === id),
    facts = h
      ? h.lines.concat(h.side).filter((l) => !l.chalk && !(l.one && h.more.length > 1))
      : [{ t: S.hosts.band.r }],
    big = facts.map((l) => '<p class="big' + (l.loud ? ' loud' : '') + '">' + esc(l.long || l.t) + '</p>').join('');
  let o = sec(
    '<i>' + (h ? '컴퓨터와 서비스' : '모두가 만나는 곳') + '</i>',
    stampOf(M),
    '<h1>' + esc(h ? h.ko : 'Ontology') + '<small>' + esc((t.title || '').split(' · ')[1] || '') + '</small></h1>' + big
  );
  if (h && h.more.length > 1) o += sec('<i>열린 경고</i>', '', h.more.map((x) => '<p>' + esc(x) + '</p>').join(''));
  if (id === 'server' && diskLine(M)) o += sec('<i>지나온 값</i>', '', '<p>' + esc(diskLine(M)) + '</p>');
  if (id === 'cloud') o += gateWords(S);
  if (id === 'server') o += strangers(M);
  if (id === 'github') o += roadWords(M);
  const e = explainedPart(S, 'host-' + id);
  if (e.first) o += e.html;
  [
    ['unwatched', '모르는 것'],
    ['what', '무엇인가'],
    ['runs', '무엇을 하나']
  ].forEach(([k, l]) => {
    if (t[k]) o += sec('<i>' + l + '</i>', '', P(S, t[k]));
  });
  if (!e.first && t.what) o += e.html;
  if (!t.what) o += sec('', '', '<p>이 곳을 설명하는 글이 아직 없습니다.</p>');
  if (id === 'ontology' && tx.corpus) {
    const [name, one] = tx.corpus.title.split(' · ');
    o += sec(
      '<i>' + esc(name) + '</i>' + esc(one || ''),
      '',
      '<h2>corpus</h2>' +
        withSource(S, 'host-corpus', P(S, tx.corpus.what) + P(S, tx.corpus.runs) + P(S, tx.corpus.unwatched))
    );
  }
  const all = S.hosts.map((x) => [x.id, x.ko]).concat([['ontology', 'Ontology']]);
  const go = (x) => '<button type="button" data-host="' + x[0] + '">' + esc(x[1]) + '</button>';
  return (
    o +
    '<nav class="hosts">' +
    all
      .filter((x) => x[0] !== id)
      .map(go)
      .join('') +
    '</nav>'
  );
}
