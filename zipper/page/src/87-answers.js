// ANSWERS: a wait opened: what is asked, what happens without an answer, the sentences he can copy (text/waits.json, by id).
// A wait finds its words by its id and by nothing else: a sentence that belongs to another question would be a permission he did not give.
// the terminal to which an answer goes: the living Lead of that role, by its present name
function toWhom(S, q) {
  const role = q.text && q.text.to,
    l = role && S.M.leads.find((x) => roleOf(x.name) === role);
  return l ? l.name : q.lead ? q.lead.name : '전체를 이끄는 Lead';
}
function answersOf(S, q) {
  if (!q.text) return [];
  const where = toWhom(S, q) + ' 터미널에 붙이시면 전해집니다.';
  if (q.text.link)
    return [
      {
        label: '인터뷰 페이지로 가기',
        hint: '위로 당기면 새 창에서 열립니다',
        then: '이 물음은 그 페이지에서 답하십니다.',
        link: q.text.link,
        where: '이 물음은 그 페이지에서만 답하실 수 있습니다. 나온 글은 ' + where
      }
    ];
  return arr(q.text.answers)
    .filter((a) => a.label && a.paste)
    .slice(0, 3)
    .map((a) => ({ label: a.label, hint: '위로 당기면 그 답이 복사됩니다', copy: a.paste, where, then: a.then }));
}
// what waits for this answer: the record knows whether a work stands still for it, the words may name something smaller (holds)
function standsFor(q) {
  if (q.stops) return '이 답이 없어서 멈춰 있는 것이 있습니다.';
  if (q.text && q.text.holds) return '다른 일은 이어지지만, 이 답을 기다리는 것이 있습니다. ' + q.text.holds;
  return (
    { reminder: '잊지 않으려고 적어 둔 알림입니다. ', act: '주인님이 직접 하실 일로 적혀 있습니다. ' }[q.kind] || ''
  ).concat('이 답이 없어서 멈춘 일은 없습니다.');
}
function waitHead(S, q, now, of) {
  const who = q.lead ? esc(q.lead.name) : '누가 여쭈었는지 기록에 없음',
    due = q.due
      ? ' ' +
        (q.due < now
          ? '기한은 ' + when(q.due) + '이었고, ' + ageOf(q.due, now) + ' 지났습니다.'
          : '기한은 ' + when(q.due) + '입니다.')
      : ' 정해진 기한은 없습니다.';
  return sec(
    '<i>' + KIND_KO[q.kind] + '</i>' + (q.work ? esc(q.work.title) + '<br>' : '') + who,
    stampOf(S.M),
    (of ? '<button type="button" class="up" data-all>' + esc(kinds(of)) + ' 모두 보기</button>' : '') +
      '<h1 class="q">' +
      esc(q.title) +
      '</h1><p class="big">' +
      when(q.since) +
      '부터 기다립니다. ' +
      standsFor(q) +
      due +
      '</p>'
  );
}
// without words of its own: only what the record knows, and where the words are
function wordless(S, q) {
  const where = q.lead
    ? q.lead.name + ' 터미널'
    : q.work && q.work.leads[0]
      ? q.work.leads[0].name + ' 터미널'
      : 'store';
  return (
    sec(
      '<i>글</i>',
      '',
      '<p>이 물음의 글은 이 화면에 없습니다. ' +
        esc(where) +
        '에 있습니다. 기록에는 종류와 시각과 이름만 담기기 때문입니다.</p><p>그래서 무엇을 여쭙는지 짐작해서 적지 않고, 복사하실 답도 만들어 드리지 않습니다.</p>',
      'know'
    ) +
    sec('<i>기록의 이름</i>', '', '<p><code>' + esc(q.id) + '</code></p>') +
    sec(
      '<i>답이 없으면</i>',
      '',
      '<p>' +
        (q.stops
          ? '답이 올 때까지 멈춘 채로 있습니다.'
          : '적어 둔 기본값대로 갑니다. 그 기본값이 무엇인지도 글과 함께 그곳에 있습니다.') +
        '</p>'
    )
  );
}
// the order of a wait: what is asked, what has already happened, why, how old these words are, and last what silence means.
// That last section, "know", has to be read before the answers come out below it (85-read.js); what an answer causes stands with the answer.
function askWords(S, q, ans, of) {
  seen = new Set();
  const t = q.text;
  let h = waitHead(S, q, CLOCK(), of);
  if (!t) return h + wordless(S, q);
  const part = (l, body, cls) => sec('<i>' + l + '</i>', '', body, cls);
  [
    ['what', '무엇을 여쭙나'],
    ['happened', '이미 있었던 일'],
    ['why', '왜 여쭙나'],
    ['how', '어떻게 답하나']
  ].forEach(([k, l]) => {
    if (t[k]) h += part(l, P(S, t[k]));
  });
  ans
    .filter((a) => a.link)
    .forEach((a) => {
      h += part(
        '페이지 주소',
        '<p><a href="' + esc(a.link) + '" target="_blank" rel="noopener">' + esc(a.link) + '</a></p>'
      );
    });
  return (
    h +
    part(
      '이 글은',
      '<p>' +
        (t.at
          ? when(ms(t.at)) + '에 이 물음을 낸 Lead가 적은 것입니다.'
          : when(S.M.wordsAt) + '에 store를 읽고 손으로 적은 것입니다.') +
        ' 그 뒤에 바뀐 것은 여기에 없습니다.</p>'
    ) +
    part('답이 없으면', P(S, t.silent), 'know')
  );
}
// questions of one kind, each by its subject; pressed, one opens in the same place
function groupWords(S, id, list) {
  seen = new Set();
  const g = groupKo(S.M, id);
  return (
    sec(
      '<i>물음</i>' + kinds(list.length),
      stampOf(S.M),
      '<h1 class="q">' + esc(g.title) + '</h1>' + (g.what ? P(S, g.what) : '')
    ) +
    list
      .map((q) =>
        sec(
          (q.work ? esc(q.work.title) : '일에 이어지지 않음') + '<br>' + when(q.since),
          '',
          '<button type="button" class="one" data-ask="' +
            esc(q.id) +
            '">' +
            esc(q.short) +
            '<small>' +
            esc((q.text && q.text.mark) || q.id) +
            '</small></button>'
        )
      )
      .join('') +
    (g.silent ? sec('<i>답이 없으면</i>', '', P(S, g.silent)) : '')
  );
}
// a Lead that may be asking something in its terminal: more than that the page cannot know
function blockedWords(S, l) {
  seen = new Set();
  const w = S.M.works.filter((w) => w.leads.includes(l));
  return (
    sec(
      '<i>Lead</i>' + esc(l.name),
      stampOf(S.M),
      '<h1 class="q">터미널에서 무언가 묻고 있을 수 있습니다</h1><p class="big">' +
        esc(l.name) +
        '의 터미널이 멈춰 서서 입력을 기다리는 상태로 읽혔습니다.</p>'
    ) +
    sec(
      '<i>모르는 것</i>',
      '',
      '<p>무엇을 묻는지, 정말 묻고 있는지 이 화면은 볼 수 없습니다. 터미널의 내용은 기록에 담지 않기 때문입니다. 그 터미널을 직접 보셔야 합니다.</p>',
      'know'
    ) +
    (w.length ? sec('<i>맡은 일</i>', '', '<p>' + w.map((x) => esc(x.title)).join(', ') + '</p>') : '')
  );
}
