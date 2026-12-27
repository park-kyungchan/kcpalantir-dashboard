// CLOTH: one shader for the whole cloth and what lies behind it. JS and GLSL share one description of a zip:
// base point, direction, length, bend, and a profile (half gap, pucker, lapel) along it.
const MAXZ = 16,
  PROF = 256,
  PAD = 0.06;
const GLSL_ZIP = `
#define MAXZ 16
uniform int uN; uniform vec4 uA[MAXZ]; uniform vec4 uB[MAXZ]; uniform sampler2D uProf; uniform float uOpen; uniform float uWF; uniform float uOpenK;
vec4 prof(int i, float v, float L){ return texture2D(uProf, vec2((v / L + .06) / 1.12, (float(i) + .5) / 16.)); }
vec2 loc(vec4 a, vec4 b, vec2 p){ vec2 d = p - a.xy; float v = dot(d, a.zw), u = dot(d, vec2(a.w, -a.z)), t = clamp(v / b.x, 0., 1.); return vec2(u - b.y * 4. * t * (1. - t), v); }
`;
const GLSL_NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a * vn(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= .5; } return s; }
float ridge(vec2 p){ return 1. - abs(2. * vn(p) - 1.); }
`;
// the machines: four pieces of cloth below the band. x: distance to the seams of the piece, y: its air (0 flat, 1 full), z: 1 in a piece, w: 1 in the band
const GLSL_HEM = `
uniform vec4 uRow, uHem, uPan[4];
float edgeAt(float x, float k, float y){ return x + (mod(k, 2.) < .5 ? -1. : 1.) * (y - uHem.x + 59.) * .16; }
vec4 hemAt(vec2 p){ if (p.y > uHem.y) return vec4(99., 1., 0., 0.); if (p.y > uHem.x) return vec4(min(uHem.y - p.y, p.y - uHem.x), 1., 0., 1.); float top = uHem.x - p.y;
  for (int i = 0; i < 4; i++) { float k = float(i), l = edgeAt(uPan[i].x, k, p.y), r = edgeAt(uPan[i].y, k + 1., p.y); if (p.x >= l && p.x < r) return vec4(min(top, min(p.x - l, r - p.x)), uPan[i].z, 1., 0.); } return vec4(top, 1., 1., 0.); }
`;
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
// folds that belong to the cloth itself, made once
const FS_BAKE =
  GLSL_NOISE +
  `
varying vec2 vUv; uniform vec2 uDom;
void main(){ vec2 q = (vUv - .5) * uDom; float c = .82, s = -.57; vec2 r = vec2(c*q.x + s*q.y, -s*q.x + c*q.y);
  vec2 w = vec2(fbm(q / 300.), fbm(q / 300. + 9.)) - .5;
  float drape = fbm(vec2(r.x / 620., r.y / 170.) + w * 1.6);
  float a = ridge(vec2(r.x / 210., r.y / 74.) + w * 2.2); float b = ridge(vec2(q.x / 120. , q.y / 88.) + w * 3. + 4.); float mask = smoothstep(.35, .75, fbm(q / 260. + 3.));
  float crinkle = pow(a, 3.) * .7 + pow(b, 4.) * .5 * mask;
  float fine = pow(ridge(q / 34. + w * 4.), 3.) * (.35 + .65 * mask);
  gl_FragColor = vec4(drape, crinkle, fine, mask); }`;
const FS_FIELD =
  GLSL_ZIP +
  GLSL_HEM +
  `
varying vec2 vUv; uniform vec2 uDom, uBakeDom; uniform sampler2D uBake; uniform vec4 uAmp, uAmp2; uniform vec4 uDent; uniform vec4 uCord; uniform float uCordPull, uCalm; uniform vec4 uTear[4];
void main(){ vec2 p = (vUv - .5) * uDom, q = p; float sd = 400., h = 0.; vec2 rest = p; float puck = 0.;
  if (uOpen > -.5) for (int i = 0; i < MAXZ; i++) { if (float(i) != uOpen) continue; vec4 a = uA[i], b = uB[i]; vec2 l = loc(a, b, p); vec4 f = prof(i, l.y, b.x);
      float au = abs(l.x), off = max(au - f.r, 0.), sp = off * .42, gw = f.r; if (off > 1.) { gw = 0.; for (int k = -3; k < 4; k++) gw += prof(i, l.y + sp * float(k) / 3., b.x).r / 7.; gw = min(gw, f.r + .55 * off); } gw *= uOpenK; float r = au < uWF ? max(au - gw, 0.) / max(1. - gw / uWF, .05) : au; q = p + vec2(a.w, -a.z) * (r - au) * sign(l.x); rest = q; }
  for (int i = 0; i < MAXZ; i++) { if (i >= uN) break; vec4 a = uA[i], b = uB[i]; bool op = abs(float(i) - uOpen) < .5; vec2 l = loc(a, b, op || b.w > .5 ? p : q);
      if (abs(l.x) > 330. && !op) continue;
      vec4 f = prof(i, l.y, b.x); float g = f.r, dg = (prof(i, l.y + 3., b.x).r - prof(i, l.y - 3., b.x).r) / 6.; float au = abs(l.x), e = (au - g) / sqrt(1. + dg * dg);
      float low = b.w > 1.5 ? b.w : 0., inside = step(low - 6., l.y) * step(l.y, b.x + 6.); if (inside < .5) { float o = l.y < low ? low - l.y - 6. : l.y - b.x - 6.; e = length(vec2(max(e, 0.), o)); }
      sd = min(sd, e); float out0 = max(e, 0.), sg = sign(l.x);
      if (!op) rest -= vec2(a.w, -a.z) * sg * g * exp(-out0 / 70.) * (i == 0 && sg < 0. ? 1. - smoothstep(30., 75., out0) : 1.); // the names of the steps beside the first zip stand still
      // seam pucker: short waves across the seam, long ones along an open edge
      float closed = 1. - smoothstep(2., 14., g), n = texture2D(uBake, q / uBakeDom + .5).g;
      h += inside * uAmp2.y * f.g * closed * exp(-out0 / 24.) * sin(l.y * .30 + n * 7. + sg * .8);
      h += inside * uAmp2.z * (1. - closed) * exp(-out0 / 15.) * (.75 + .45 * sin(l.y * .045 + sg * 1.7 + float(i)));
      h += inside * uAmp2.y * 1.6 * (1. - closed) * exp(-out0 / 46.) * sin(l.y * .11 + n * 6. + sg * 2.1);
      // tension that leaves the slider like rays
      vec2 c = vec2(l.x, l.y - b.z); float rh = length(c), th = atan(c.x, -c.y); float pull = smoothstep(4., 34., rh) * exp(-rh / 92.) * f.a;
      h += uAmp2.x * pull * (pow(.5 + .5 * cos(th * 7. + n * 5. + float(i) * 1.3), 2.2) - .3) * smoothstep(-1., 8., e);
      puck += pull; }
  vec4 b = texture2D(uBake, rest / uBakeDom + .5);
  // the rows of the steps are quilted; above and below them the cloth lies calmer, because words are printed there
  float ry = (rest.y - uRow.x) / uRow.y, inr = step(0., ry) * step(ry, 12.), rd = (.5 - abs(fract(ry) - .5)) * uRow.y, calm = mix(uCalm, 1., smoothstep(-1., .6, ry) * (1. - smoothstep(11.6, 13., ry)));
  h += b.r * uAmp.x * mix(.6, 1., calm) + b.g * uAmp.y * calm * (1. - .35 * inr) * (1. + .8 * min(puck, 1.)) + b.b * uAmp.z;
  h += inr * uRow.z * (1. - exp(-rd / 8.)) + inr * 1.5 * exp(-rd / 8.) * (1. - exp(-rd / 2.)) * sin(rest.x * .30 + b.g * 11. + floor(ry) * 2.3);
  vec4 hm = hemAt(p); h += uHem.w * (hm.z * (uHem.z * hm.y * (1. - exp(-max(hm.x, 0.) / 13.)) + (1. - hm.y) * b.g * 11. + (1. - exp(-hm.x / 5.)) * exp(-hm.x / 9.) * 1.6 * sin(p.x * .34 + p.y * .2 + b.g * 8.)) + hm.w * 4. * (1. - exp(-hm.x / 3.)));
  // a tear: something of a machine has failed
  for (int i = 0; i < 4; i++) { vec4 t = uTear[i]; if (t.z < 1. || uHem.w < .5) continue; vec2 d = p - t.xy; d = vec2(.97 * d.x + .24 * d.y, -.24 * d.x + .97 * d.y); float k = clamp(d.x / t.z, -1., 1.), e = abs(d.y) - t.w * (1. - k * k) * (.75 + .5 * sin(d.x * .7) * sin(d.x * .31 + 1.)) + max(abs(d.x) - t.z, 0.);
      h += 9. * exp(-max(e, 0.) / 12.); sd = min(sd, e > 0. ? e + 16. : e); }
  if (uCordPull > .001) { vec2 d = uCord.zw - uCord.xy; float L = max(length(d), 1.); d /= L; vec2 c = p - uCord.xy; float s = dot(c, d), t = dot(c, vec2(-d.y, d.x)); float w = 26. + .16 * max(s, 0.);
      h += uCordPull * 17. * exp(-t * t / (w * w)) * smoothstep(-40., 60., s) * exp(-max(s, 0.) / 300.) * (.6 + .4 * cos(t * .16)); }
  vec2 dv = p - uDent.xy; h -= uDent.z * exp(-dot(dv, dv) / (uDent.w * uDent.w));
  gl_FragColor = vec4(h, rest - p, clamp(sd, -60., 400.)); }`;
const FS_LIGHT = `
varying vec2 vUv; uniform sampler2D uField; uniform vec2 uDom, uPx; uniform vec3 uL;
void main(){ float h = texture2D(uField, vUv).r; vec2 dir = normalize(uL.xy); float tn = uL.z / length(uL.xy), occ = 0.;
  for (int k = 1; k < 15; k++) { float d = 2.6 * float(k) * (1. + .13 * float(k)); vec4 f = texture2D(uField, vUv + dir * d / uDom); float o = (f.r - h - d * tn) / (3. + d * .10); occ = max(occ, o * step(0., f.a)); }
  float s = 0.; for (int k = 0; k < 8; k++) { float a = float(k) * .7854; vec2 o = vec2(cos(a), sin(a)); s += texture2D(uField, vUv + o * 9. / uDom).r + texture2D(uField, vUv + o * 24. / uDom).r * .8; }
  gl_FragColor = vec4(1. - clamp(occ, 0., 1.), clamp(.5 + (h - s / 14.4) * .055, 0., 1.), 0., 1.); }`;
const VS_MAIN =
  'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
const FS_MAIN =
  GLSL_NOISE +
  GLSL_HEM +
  `
varying vec2 vP; uniform sampler2D uField, uLight, uPrint, uBake; uniform vec2 uDom, uPx, uPrintDom, uBakeDom; uniform vec3 uL, uCloth, uLining, uInk, uPrintC, uCam; uniform vec3 uCloth2, uLining2, uInk2, uPrintC2, uSignal, uSignal2, uSignalInk, uSignalInk2; uniform vec4 uTurn; uniform vec2 uTurnDir; uniform float uDepth, uTape, uInkOn;
vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main(){ vec2 uv = vP / uDom + .5; vec4 f = texture2D(uField, uv); float aa = max(fwidth(f.a), .7); float cov = smoothstep(-aa * .5, aa * .5, f.a); vec3 L = normalize(uL);
  // another cloth drawn over this one: e0 = how far this point lies under its edge
  float along = dot(vP - uTurn.xy, vec2(uTurnDir.y, -uTurnDir.x)), e0 = uTurn.z - dot(vP - uTurn.xy, uTurnDir) + 7. * sin(along * .011 + 1.) + 3. * sin(along * .037);
  float over = step(.001, uTurn.w), turn = over * smoothstep(-1., 1., e0), ahead = over * (1. - turn) * exp(-max(-e0, 0.) / 17.), fold = over * turn * exp(-pow((e0 - 9.) / 6., 2.));
  vec3 inkC = mix(uInk, uInk2, turn), sigC = mix(uSignal, uSignal2, turn); vec4 hm = hemAt(vP); float bd = hm.w * uHem.w; vec3 baseC = mix(uCloth, uCloth2, turn), baseL = mix(uLining, uLining2, turn);
  vec3 col = vec3(0.);
  if (cov > 0.) {
    vec2 e = uPx; float hx = texture2D(uField, uv + vec2(e.x, 0.)).r - texture2D(uField, uv - vec2(e.x, 0.)).r, hy = texture2D(uField, uv + vec2(0., e.y)).r - texture2D(uField, uv - vec2(0., e.y)).r;
    vec2 g = vec2(hx, hy) / (2. * uPx * uDom); vec2 r = vP + f.gb; vec4 li = texture2D(uLight, uv);
    // where letters lie the cloth is ironed: no net, no threads, no fold and no shadow of a fold. The blurred print tells where that is
    vec2 pu = r / uPrintDom + .5; float near = 0.; for (int k = 0; k < 8; k++) { float a = float(k) * .7854 + .39; near = max(near, texture2D(uPrint, pu + vec2(cos(a), sin(a)) * 7. / uPrintDom, 2.5).r); }
    near = smoothstep(.02, .16, max(near, texture2D(uPrint, pu, 3.).r)) * uInkOn * smoothstep(4., 16., f.a); float loose = 1. - near;
    float iron = max(near, smoothstep(.004, .06, texture2D(uPrint, pu, 4.7).r) * uInkOn * smoothstep(4., 26., f.a)); // the folds run out softly, further away than the net
    // ripstop: a net of thicker threads, and the weave between them
    vec2 rp = vec2(r.x + r.y * .12, r.y - r.x * .12); vec2 cell = abs(fract(rp / 15.) - .5) * 15.; float thr = max(smoothstep(1.35, .35, 7.5 - cell.x), smoothstep(1.35, .35, 7.5 - cell.y));
    float wv = (sin(rp.x * 2.6) * sin(rp.y * 2.6)) * .05; float gr = (h21(floor(vP * 1.)) - .5) * .035;
    vec2 th = vec2(0.); vec2 fr = fract(rp / 15.) * 15. - 7.5; th.x = (7.5 - abs(fr.x) < 1.6) ? -sign(fr.x) * .16 : 0.; th.y = (7.5 - abs(fr.y) < 1.6) ? -sign(fr.y) * .16 : 0.;
    float tape = 1. - smoothstep(uTape - .7, uTape + .7, f.a); float quiet = (1. - bd) * loose; thr *= quiet; wv *= loose; gr *= loose; g = g * mix(1., .08, iron) + th * (1. - tape) * loose; li.rg = mix(li.rg, vec2(1., .5), iron);
    float rib = sin((vP.y + vP.x * .25) * 1.9) * tape; g.y += rib * .22; g += tape * 0.;
    vec3 n = normalize(vec3(-g * 1.15, 1.)); float nl = max(dot(n, L), 0.), sh = li.r, ao = clamp(li.g * 2., .25, 1.35);
    float dif = mix(nl * sh, .74, bd * .7); vec3 H = normalize(L + vec3(0., 0., 1.)); float sp = pow(max(dot(n, H), 0.), 26.) * sh; float graz = pow(1. - n.z, 1.5);
    vec3 sky = vec3(.60, .66, .86); vec3 b = mix(mix(baseC, baseC * 1.35 + .012, tape * .8), baseL * .80, bd) * (1. + thr * .16 * (1. - tape) + wv + gr);
    col = b * (sky * .42 * ao + 1.55 * dif * vec3(1., .97, .92)) + (sp * .10 + graz * .10 * sh) * (baseC * .6 + .4);
    col = mix(col, b, iron * .9); // under letters neither light nor shade is added
    float seam = smoothstep(1.1, .4, abs(f.a - uTape - 3.4)) * step(.38, fract((vP.y - vP.x * .1) / 6.4)); col = mix(col, (baseC * .4 + .5) * (.25 + .9 * dif), seam * .75);
    // thread between the rows and along the pieces of the hem
    float ry = (r.y - uRow.x) / uRow.y, rd = abs(fract(ry + .5) - .5) * uRow.y, inr = step(-.3, ry) * step(ry, 12.3) * (1. - tape) * uRow.w; float st = (1. - smoothstep(.5, 1.35, rd)) * smoothstep(.30, .42, fract(r.x / 7.5)) * inr * loose;
    float ps = hm.z * uHem.w * (1. - smoothstep(.5, 1.3, abs(hm.x - 6.))) * smoothstep(.30, .42, fract((vP.x + vP.y) / 7.5)); col *= 1. - .30 * inr * loose * exp(-rd / 1.8) - .4 * hm.z * uHem.w * exp(-max(hm.x, 0.) / 1.6);
    col = mix(col, (baseC * .45 + .5) * (.3 + .85 * dif), max(st, ps) * .8);
    vec4 pr = texture2D(uPrint, r / uPrintDom + .5, -.6); float pa = pr.r; col = mix(col, sigC * (.62 + .52 * dif), pr.b * uInkOn); col = mix(col, inkC, pr.g * bd * uInkOn); vec3 typeC = mix(mix(uPrintC, uPrintC2, turn), mix(uSignalInk, uSignalInk2, turn), pr.b); col = mix(col, typeC * mix(.56 + .58 * dif + .10 * ao, 1., iron), pa * uInkOn);
    col *= mix(.45, 1., smoothstep(0., 2.4, f.a)); }
  if (cov < 1.) { vec2 q = vP + (vP - uCam.xy) * uDepth / uCam.z; vec4 bk = texture2D(uBake, q / uBakeDom * .8 + .53), bx = texture2D(uBake, (q + vec2(5., 0.)) / uBakeDom * .8 + .53), by = texture2D(uBake, (q + vec2(0., 5.)) / uBakeDom * .8 + .53);
    vec2 g = vec2(bx.r - bk.r, by.r - bk.r) * 3.4 + vec2(bx.g - bk.g, by.g - bk.g) * .32; vec3 n = normalize(vec3(-g, 1.)); float nl = max(dot(n, L), 0.) / L.z;
    float s1 = texture2D(uField, uv + normalize(L.xy) * uDepth * 1.05 / uDom).a, s2 = texture2D(uField, uv + normalize(L.xy) * uDepth * .45 / uDom).a; float shade = max(smoothstep(-13., 6., s1), smoothstep(-6., 5., s2) * .9); float near = smoothstep(-20., 0., f.a);
    vec3 c = baseL * (.40 + .60 * nl * (1. - shade * .78)) * (1. - near * .16); c = mix(c, c * (baseC * 1.5 + .35), shade * .55 + near * .1);
    float pa = texture2D(uPrint, q / uPrintDom + .5, -.6).g * uInkOn; c = mix(c, inkC, pa); col = mix(c, col, cov); }
  col = col * (1. - .6 * ahead) * (1. - .35 * over * turn * exp(-max(e0, 0.) / 2.)) + fold * (baseC * .5 + .12);
  gl_FragColor = vec4(enc(col), 1.); }`;

function makeCloth(THREE, renderer, scene) {
  const lin = (h) => new THREE.Color(h).convertSRGBToLinear();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
    sc = new THREE.Scene(),
    cam0 = new THREE.Camera();
  quad.frustumCulled = false;
  sc.add(quad);
  const prof = new Float32Array(PROF * MAXZ * 4),
    profT = new THREE.DataTexture(prof, PROF, MAXZ, THREE.RGBAFormat, THREE.FloatType);
  profT.minFilter = profT.magFilter = THREE.LinearFilter;
  profT.generateMipmaps = false;
  const A = Array.from({ length: MAXZ }, () => new THREE.Vector4()),
    B = Array.from({ length: MAXZ }, () => new THREE.Vector4());
  const dom = new THREE.Vector2(),
    bakeDom = new THREE.Vector2(),
    printDom = new THREE.Vector2(),
    px = new THREE.Vector2(),
    L = new THREE.Vector3(...D.light.dir).normalize();
  const hem = {
      uRow: { value: new THREE.Vector4(0, 40, D.cloth.quilt, 1) },
      uHem: { value: new THREE.Vector4(-9e3, -9e3, D.cloth.pillow, 1) },
      uPan: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }
    },
    tears = Array.from({ length: 4 }, () => new THREE.Vector4());
  const zu = {
    uN: { value: 0 },
    uA: { value: A },
    uB: { value: B },
    uProf: { value: profT },
    uOpen: { value: -1 },
    uWF: { value: 900 },
    uOpenK: { value: 0 }
  };
  const rt = (w, h, t) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: t,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false
    });
  const c = D.cloth,
    HF = THREE.HalfFloatType;
  let bake, field, light;
  const mk = (fs, u) =>
    new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: fs,
      uniforms: u,
      depthTest: false,
      depthWrite: false
    });
  const mBake = mk(FS_BAKE, { uDom: { value: bakeDom } });
  const mField = mk(
    FS_FIELD,
    Object.assign({}, zu, hem, {
      uTear: { value: tears },
      uCalm: { value: c.calm },
      uDom: { value: dom },
      uBakeDom: { value: bakeDom },
      uBake: { value: null },
      uAmp: { value: new THREE.Vector4(c.drape * 3, c.crinkle, c.fine, 0) },
      uAmp2: { value: new THREE.Vector4(c.fan, c.pucker, c.lift, 0) },
      uDent: { value: new THREE.Vector4(0, 0, 0, c.dentR) },
      uCord: { value: new THREE.Vector4() },
      uCordPull: { value: 0 }
    })
  );
  const mLight = mk(FS_LIGHT, { uField: { value: null }, uDom: { value: dom }, uPx: { value: px }, uL: { value: L } });
  const mMain = new THREE.ShaderMaterial({
    vertexShader: VS_MAIN,
    fragmentShader: FS_MAIN,
    depthTest: false,
    depthWrite: false,
    extensions: { derivatives: true },
    uniforms: {
      ...hem,
      uSignal: { value: lin('#fff') },
      uSignalInk: { value: lin('#000') },
      uInk2: { value: lin('#000') },
      uPrintC2: { value: lin('#fff') },
      uSignal2: { value: lin('#fff') },
      uSignalInk2: { value: lin('#000') },
      uTurnDir: { value: new THREE.Vector2(0, 1) },
      uField: { value: null },
      uLight: { value: null },
      uPrint: { value: null },
      uBake: { value: null },
      uDom: { value: dom },
      uPx: { value: px },
      uPrintDom: { value: printDom },
      uBakeDom: { value: bakeDom },
      uL: { value: L },
      uCloth: { value: lin('#000') },
      uLining: { value: lin('#fff') },
      uCloth2: { value: lin('#000') },
      uLining2: { value: lin('#fff') },
      uTurn: { value: new THREE.Vector4(0, 0, 0, 0) },
      uInk: { value: lin('#000') },
      uPrintC: { value: lin('#fff') },
      uCam: { value: new THREE.Vector3() },
      uDepth: { value: D.lining.depth },
      uTape: { value: D.zip.tape },
      uInkOn: { value: 1 }
    }
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mMain);
  sheet.renderOrder = -10;
  sheet.frustumCulled = false;
  scene.add(sheet);
  const pass = (m, t) => {
    quad.material = m;
    renderer.setRenderTarget(t);
    renderer.render(sc, cam0);
    renderer.setRenderTarget(null);
  };
  return {
    A,
    B,
    hem,
    tears,
    prof,
    zu,
    main: mMain.uniforms,
    field: mField.uniforms,
    dom,
    printDom,
    lin,
    size(W, H) {
      [bake, field, light].forEach((t) => t && t.dispose());
      dom.set(W * 1.12, H * 1.12);
      bakeDom.set(W * 2, H * 2);
      printDom.set(W * 1.12, H * 1.12);
      const w = Math.round(dom.x / 2),
        h = Math.round(dom.y / 2);
      px.set(1 / w, 1 / h);
      bake = rt(Math.min(2048, w * 2), Math.min(2048, h * 2), HF);
      field = rt(w, h, HF);
      light = rt(w, h, THREE.UnsignedByteType);
      sheet.geometry.dispose();
      sheet.geometry = new THREE.PlaneGeometry(dom.x, dom.y);
      pass(mBake, bake);
      mField.uniforms.uBake.value = mMain.uniforms.uBake.value = bake.texture;
      mLight.uniforms.uField.value = mMain.uniforms.uField.value = field.texture;
      mMain.uniforms.uLight.value = light.texture;
    },
    update() {
      profT.needsUpdate = true;
      pass(mField, field);
      pass(mLight, light);
    },
    // p: a dress (05-colour.js); over: the cloth that is being drawn over the present one
    colours(p, over) {
      const u = mMain.uniforms,
        s = over ? '2' : '';
      u['uCloth' + s].value.copy(lin(p.cloth));
      u['uLining' + s].value.copy(lin(p.lining));
      u['uInk' + s].value.copy(lin(p.ink));
      u['uPrintC' + s].value.copy(lin(p.print));
      u['uSignal' + s].value.copy(lin(p.signal));
      u['uSignalInk' + s].value.copy(lin(p.signalink));
    },
    dispose() {
      [bake, field, light].forEach((t) => t && t.dispose());
      profT.dispose();
      [mBake, mField, mLight, mMain].forEach((m) => m.dispose());
      quad.geometry.dispose();
      sheet.geometry.dispose();
      scene.remove(sheet);
    }
  };
}
