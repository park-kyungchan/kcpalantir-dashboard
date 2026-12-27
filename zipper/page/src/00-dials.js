// DIALS: every colour, size and time of the form stands here and nowhere else.
const D = {
  stage: [1440, 800], // smaller windows show the same picture scaled down, but not below D.pan
  pan: { scale: 0.7, small: 0.8, phone: 700, tall: 1180, slim: 930 }, // the picture is never drawn smaller than scale. In a window narrower than phone (px) it is drawn at small and is tall (px) high, so that a finger finds what it presses; where less than slim (px of the picture) can be seen at once, sentences are folded and side notes stand above their text
  // the samples of the book. cloth = outside, lining = inside; signal and print only where the first choice of 05-colour.js is not wanted.
  // Everything else (type, ink, signal, type on the signal) is computed there, so that each text can be read on each cloth.
  samples: [
    { id: 'blue', ko: '파랑', cloth: '#2433d6', lining: '#f1f1ec', print: '#f4f4ff', signal: '#ff4a1c' },
    { id: 'navy', ko: '남색', cloth: '#14235f', lining: '#e9eefb' },
    { id: 'sea', ko: '바다', cloth: '#0a64b4', lining: '#f8f2e2' },
    { id: 'denim', ko: '데님', cloth: '#51677f', lining: '#f5ecda', metal: '#e2ab4c' },
    { id: 'sky', ko: '하늘', cloth: '#9ccbf0', lining: '#fffdf6' },
    { id: 'pine', ko: '솔잎', cloth: '#0c5a47', lining: '#ffdfe3', print: '#eafff4', metal: '#e6b65a' },
    { id: 'yellow', ko: '노랑', cloth: '#f2b600', lining: '#fbfaf4', signal: '#d3134f' },
    { id: 'silver', ko: '은빛', cloth: '#aeb4bf', lining: '#ddff5c' },
    { id: 'coal', ko: '먹색', cloth: '#26272d', lining: '#cfe6ff' }
  ],
  // what every computed colour has to keep: text = contrast of any text with what lies under it; aim = what the strongest text gets, so that quieter text still has room;
  // quiet, dark = the least contrast that a quieter line gets in light and in dark type (the edges of small letters take some of it away in the picture); apart = contrast, and distance = difference in OKLab, of the signal from the cloth
  keep: { text: 4.5, quiet: 5.6, dark: 8, aim: 5.05, apart: 2.2, distance: 0.24 },
  // the signal, first choice first. Which one it is may change with the cloth; what it means never does
  signals: ['#ff4a1c', '#ff8a00', '#ffd400', '#ff2e88', '#c8102e', '#7a1fe0', '#0b2a8f'],
  // the sample that he dyes himself: across = colour (the blues take the first half), down = how long it lay in the dye
  dye: { blues: [205, 292], rest: [292, 565], light: 0.94, dark: 0.22, chroma: 0.2 },
  // size of the writing: on the cloth, in the opened texts
  sizes: [
    { ko: '보통', cloth: 1, read: 1 },
    { ko: '크게', cloth: 1.08, read: 1.15 },
    { ko: '아주 크게', cloth: 1.16, read: 1.3 }
  ],
  metal: { light: '#dedede', dark: '#4a5160', from: 0.74 }, // the zips: steel, on a cloth lighter than `from` (OKLab) dark steel; a sample may name its own
  // where things lie, in px of a 1440 x 844 window; larger windows let it grow up to `grow` times. Every zip stands on one line and has one length, so a step lies at the same height in all of them.
  plan: { head: 126, foot: 152, band: 27, hem: 127, edge: 34, axis: 112, right: 26, corner: 134, grow: 1.25 }, // head: least room for the sentence on top; foot: names below the zips; band: Ontology; hem: the machines; axis: names of the steps
  zip: {
    hole: 10,
    slit: 1.6,
    tape: 11,
    teeth: 92,
    strain: 30,
    gape: 56,
    lapel: 36,
    second: 0.72,
    blunt: 30,
    taper: 95,
    sit: 23,
    word: 38,
    top: 46,
    bow: 5
  }, // sit: how far above its row a slider stops, so that the word on its label stands in the row; word: how far below the slider that word stands; top: cloth above the last row; bow: how much more each seam bends than the one beside it; second: width of the lapel of what is less urgent
  pull: { min: 80, max: 118, h: 56, hang: 15 }, // the label that hangs from a slider
  // the machines are the hem of the cloth: four pieces and, above them, the band. share: part of the width
  hosts: [
    { id: 'server', ko: '서버', en: 'server', share: 0.33 },
    { id: 'pc', ko: 'PC', en: 'local', share: 0.2 },
    { id: 'cloud', ko: 'cloud', en: 'Google', share: 0.26 },
    { id: 'github', ko: 'GitHub', en: '원본', share: 0.21 }
  ],
  near: 1.3, // a remaining amount below line x near is called near its line
  lining: { depth: 30 },
  light: { dir: [-0.6, 0.62, 0.5] },
  cloth: {
    quilt: 12,
    pillow: 13,
    calm: 0.4,
    drape: 32,
    crinkle: 7,
    fine: 1.1,
    fan: 17,
    pucker: 2.4,
    lift: 10,
    dent: 16,
    dentR: 74
  },
  doll: { lead: 112, least: [108, 97, 86], second: 70, worker: 34, sack: 0.74, z: 26, stiff: 90, damp: 9 },
  cord: { points: 26, slack: 1.16, grav: 900, width: 3.2 },
  eye: { half: 0.345, max: 500, foot: 176, ask: 0.455, base: 206, blunt: 72, column: 640 },
  // text in the DOM (the opened zip, the band, the legs): form.css reads these as --t-<name>
  text: {
    read: '20px',
    readline: '1.8',
    big: '23px',
    h1: '104px',
    h1ko: '25px',
    ask: '40px',
    h2: '33px',
    h3: '21px',
    aside: '13px',
    flap: '17px',
    tape: '21px',
    leg: '23px'
  },
  time: { open: 0.46, close: 0.38, back: 0.5, legs: 0.55, turn: 0.95, glide: 7, touch: 1.8, act: 4.5 },
  // legs: how long the answers take to come out; turn: the cloth covered by another; glide: how fast a zip slides to a new place;
  // touch, act: seconds that a doll moves after his hand, after a new act
  fresh: { old: 10, load: 60, writing: 3, look: 20, fade: [10, 720] }, // old: minutes after which the age is the largest thing; load, look: seconds between two loads, two looks at the clock; fade: minutes at which the cloth begins to bleach and is bleached
  open: 10, // most zips on the cloth
  // which open alert is named first on top. The record holds no severity, only codes: this order is a choice of the page
  grave: ['services', 'transcripts', 'bypass', 'storage', 'host', 'checks', 'holds', 'accounts', 'other'],
  quiet: 48, // hours without an act after which a work is rolled
  roll: { col: 136, w: 126, r: 19, pitch: 102, label: [122, 60], low: 92, line: 27 }, // the rolls at the right edge: width of their strip, one roll; low: pitch below which only the label is left; line: height of a label with one line
  book: { w: 78, h: 112, gap: 4, mix: 150, shut: 106 }, // the samples when the book is open, in px of a 1440 window
  cam: { fov: 28, sway: 30 },
  type: {
    cloth: '"Gothic A1"',
    latin: '"Sofia Sans Extra Condensed"',
    read: '"Hahmlet"',
    size: {
      head: 43,
      first: 21,
      next: 17,
      note: 14.5,
      old: 19,
      title: 17,
      name: 13.5,
      state: 14.5,
      axis: 19,
      axisko: 13.5,
      count: 13.5,
      pull: 25.5,
      pullko: 13.5,
      host: 23,
      tab: 14.5,
      know: 19,
      age: 62,
      loud: 16.5,
      fact: 13.8
    }
  }
};
const STEP = [
  'Request',
  'Interview',
  'Intent',
  'Design',
  'Spec',
  'Plan·Order',
  'Build',
  'Check·Review',
  'Merge',
  'Install',
  'First use',
  'Close'
];
const STEP_SHORT = [
  '요청',
  '문답',
  '목적',
  '설계',
  '규칙',
  '지시',
  '만들기',
  '검토',
  '합침',
  '설치',
  '첫 사용',
  '닫기'
];
const STEP_KO = [
  '요청',
  '묻고 답하기',
  '목적과 기준',
  '설계',
  '규칙',
  '순서와 지시',
  '만들기',
  '검사와 검토',
  '합치기',
  '설치',
  '처음 쓰기',
  '닫기'
];
