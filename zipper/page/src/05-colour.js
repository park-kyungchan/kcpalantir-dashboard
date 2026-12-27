// COLOUR: from one cloth to everything that is printed, sewn or shown on it. No choice may make a text unreadable or hide the signal.
const linear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const coded = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const linOf = (hex) => [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));
const byte = (c) => Math.round(Math.max(0, Math.min(1, coded(Math.max(0, c)))) * 255);
const hexOf = (rgb) => '#' + rgb.map((c) => byte(c).toString(16).padStart(2, '0')).join('');
const lumOf = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
const blend = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
function contrast(a, b) {
  const x = lumOf(linOf(a)),
    y = lumOf(linOf(b));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function labOf(hex) {
  const [r, g, b] = linOf(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}
const apart = (a, b) => {
  const x = labOf(a),
    y = labOf(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
function rgbOfLab(L, a, b) {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ];
}
// lightness, strength, hue in degrees; a colour that no screen can show loses strength until one can
function tone(L, C, hue) {
  const h = (hue * Math.PI) / 180;
  for (let c = C; ; c -= 0.004) {
    const rgb = rgbOfLab(L, Math.max(0, c) * Math.cos(h), Math.max(0, c) * Math.sin(h));
    if (c <= 0 || rgb.every((x) => x > -0.0005 && x < 1.0005)) return hexOf(rgb);
  }
}
function toneOf(hex) {
  const [L, a, b] = labOf(hex);
  return { L, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180) / Math.PI };
}
// between light and dark there is a narrow band where neither white nor black type can be read well: a cloth from there goes to the nearer edge of the band
function wearable(hex) {
  const best = (c) => Math.max(contrast(c, '#ffffff'), contrast(c, '#000000'));
  if (best(hex) >= D.keep.aim) return hex;
  const t = toneOf(hex);
  for (let d = 0.004; d < 0.3; d += 0.004)
    for (const s of [-1, 1]) {
      const c = tone(t.L + s * d, t.C, t.h);
      if (best(c) >= D.keep.aim) return c;
    }
  return hex;
}
const first = (list, ok, worth) => list.find(ok) || list.slice().sort((a, b) => worth(b) - worth(a))[0];
function typeOn(ground, hue, wish) {
  const tints = [tone(0.975, 0.014, hue), '#ffffff', tone(0.17, 0.02, hue), '#000000'];
  const c = (x) => contrast(x, ground);
  if (wish && c(wish) >= D.keep.aim) return wish;
  // the stronger side of the two, tinted if the tint may be had
  const light = c('#ffffff') >= c('#000000');
  return first(light ? tints.slice(0, 2) : tints.slice(2), (x) => c(x) >= D.keep.aim, c);
}
function liningFor(cloth) {
  const t = toneOf(cloth);
  return t.L < 0.8 ? tone(0.955, 0.022, t.h + 180) : tone(0.86, 0.15, t.h + 170);
}
function signalFor(cloth, lining, wish) {
  const K = D.keep,
    near = (x) => Math.min(contrast(x, cloth) / K.apart, apart(x, cloth) / K.distance, apart(x, lining) / 0.16);
  return first((wish ? [wish] : []).concat(D.signals), (x) => near(x) >= 1, near);
}
// how strong a quiet line on the cloth has to be printed at least (the shader mixes in linear light)
function quietest(cloth, print) {
  const a = linOf(cloth),
    b = linOf(print);
  const least = lumOf(b) < lumOf(a) ? D.keep.dark : D.keep.quiet;
  for (let q = 0.7; q < 1; q += 0.01) if (contrast(hexOf(blend(a, b, q)), cloth) >= least + 0.05) return q;
  return 1;
}
// a sample becomes a dress: all the colours of the page
function dress(s) {
  const cloth = wearable(s.cloth),
    hue = toneOf(cloth).h,
    lining = s.lining || liningFor(cloth),
    print = typeOn(cloth, hue, s.print),
    signal = signalFor(cloth, lining, s.signal);
  return {
    id: s.id,
    ko: s.ko,
    cloth,
    lining,
    print,
    ink: tone(0.19, 0.025, hue),
    signal,
    signalink: typeOn(signal, toneOf(signal).h),
    quiet: quietest(cloth, print),
    dark: lumOf(linOf(print)) < lumOf(linOf(cloth)),
    metal: s.metal || (toneOf(cloth).L > D.metal.from ? D.metal.dark : D.metal.light)
  };
}
// a cloth that has lain in the sun: the colour goes, the lightness stays, so that every text keeps its contrast
function bleached(p, k) {
  const c = linOf(p.cloth),
    y = lumOf(c);
  return Object.assign({}, p, { cloth: hexOf(blend(c, [y, y, y], k)) });
}
function dyed(u, v) {
  const d = D.dye,
    h = u < 0.5 ? d.blues[0] + (d.blues[1] - d.blues[0]) * u * 2 : d.rest[0] + (d.rest[1] - d.rest[0]) * (u * 2 - 1);
  return tone(d.light + (d.dark - d.light) * v, d.chroma * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.8)), h);
}
// where in the dyed sample a colour lies: the nearest of a net of points, made once
let dyeNet = null;
function dyeAt(hex) {
  if (!dyeNet) {
    dyeNet = [];
    for (let i = 0; i <= 40; i++)
      for (let j = 0; j <= 24; j++) dyeNet.push([i / 40, j / 24, labOf(dyed(i / 40, j / 24))]);
  }
  const l = labOf(hex),
    far = (p) => Math.hypot(p[2][0] - l[0], p[2][1] - l[1], p[2][2] - l[2]);
  const best = dyeNet.reduce((a, b) => (far(b) < far(a) ? b : a));
  return [best[0], best[1]];
}
