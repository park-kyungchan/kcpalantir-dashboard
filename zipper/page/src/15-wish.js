// WISH: what he may change: the cloth, the size of the writing, the sound, which works are rolled and in what order. Kept in his browser; a short code carries all of it to another one.
// Works stand here by a code of four letters made from their key, so that the short code can hold them.
const WISH = { sample: 'blue', dye: '#3a6ea5', size: 0, sound: 0, order: [], rolled: {} };
function mash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}
const keyCode = (key) => (mash(key) % 1679616).toString(36).padStart(4, '0');
const isHex = (x) => /^#[0-9a-f]{6}$/.test(x);
const isCode = (x) => /^[0-9a-z]{4}$/.test(x);
// anything that is not a known choice falls back to the first one
function cleanWish(o) {
  const w = Object.assign({}, WISH, isObject(o) ? o : {});
  return {
    sample: w.sample === 'dye' || D.samples.some((s) => s.id === w.sample) ? w.sample : WISH.sample,
    dye: isHex(w.dye) ? w.dye : WISH.dye,
    size: D.sizes[w.size] ? +w.size : 0,
    sound: w.sound ? 1 : 0,
    order: (Array.isArray(w.order) ? w.order : []).filter(isCode).slice(0, 40),
    rolled: Object.fromEntries(
      Object.entries(isObject(w.rolled) ? w.rolled : {})
        .filter(([k, v]) => isCode(k) && (v === 0 || v === 1))
        .slice(0, 40)
    )
  };
}
const sampleOf = (w) =>
  w.sample === 'dye'
    ? { id: 'dye', ko: '직접 물들인 천', cloth: w.dye }
    : D.samples.find((s) => s.id === w.sample) || D.samples[0];
const seal = (s) => (mash(s) % 1296).toString(36).padStart(2, '0');
function codeOf(w) {
  const s = [
    w.sample === 'dye' ? w.dye.slice(1) : w.sample,
    '' + w.size + w.sound,
    w.order.join('') || '0',
    Object.entries(w.rolled)
      .map(([k, v]) => k + v)
      .join('') || '0'
  ].join('.');
  return 'zip1.' + s + '.' + seal(s);
}
function wishOf(code) {
  const p = String(code).trim().toLowerCase().split('.');
  if (p.length !== 6 || p[0] !== 'zip1' || seal(p.slice(1, 5).join('.')) !== p[5]) return null;
  const [, cloth, few, order, rolled] = p,
    dye = isHex('#' + cloth);
  return cleanWish({
    sample: dye ? 'dye' : cloth,
    dye: dye ? '#' + cloth : WISH.dye,
    size: +few[0],
    sound: +few[1],
    order: order === '0' ? [] : order.match(/.{4}/g) || [],
    rolled: rolled === '0' ? {} : Object.fromEntries((rolled.match(/.{5}/g) || []).map((x) => [x.slice(0, 4), +x[4]]))
  });
}
// his browser: one entry, one object
function store() {
  const all = () => {
    try {
      return JSON.parse(localStorage.getItem('f-zip') || '{}') || {};
    } catch (e) {
      return {};
    }
  };
  return {
    get: (k) => all()[k],
    set(k, v) {
      try {
        localStorage.setItem('f-zip', JSON.stringify(Object.assign(all(), { [k]: v })));
      } catch (e) {} // a browser that keeps nothing still shows everything
    }
  };
}
