/* 03 SKIN. One shader for all: its own light, skin, gloss, metal, glow; and the face, drawn on the head by angle. */
var VERT = `
#include <common>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute vec3 tint;
attribute vec4 surf;
varying vec3 vT, vP, vN, vV;
varying vec4 vS;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
  vT = tint;
  vS = surf;
  vP = position;
  vN = normalMatrix * objectNormal;
  vV = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
#include <fog_vertex>
}
`;
var FRAG = `
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
varying vec3 vT, vP, vN, vV;
varying vec4 vS;
uniform vec3 uL, uKey, uShade, uSky, uGround;
uniform float uWorld, uRim, uLit, uFuzz;
#ifdef FACE
uniform vec3 cBelly, uHC, uHR, cDark, cGlow, cBlush, cMask, cBrow, cMouth, cTongue;
uniform vec4 uEye, uLid, uGaze, uMouth, uBrow, uOpt, uLook, uBelly;
float aa(float d, float w){
  return 1. - smoothstep(-w, w, d);
}
vec4 eye(vec2 p, float side, vec2 r, float lid, float happy, float w, vec3 skin){
  p = mat2(cos(uLook.y), sin(uLook.y) * side, -sin(uLook.y) * side, cos(uLook.y)) * p;
  vec2 q = p / r;
  float mr = min(r.x, r.y), e = (length(q) - 1.) * mr;
  vec4 o = vec4(0.);
  float top = mix(-.30, 1.12, lid) - .46 * q.x * q.x * (1. - lid * .5), low = mix(-.42, -1.2, smoothstep(0., .45, lid));
  float open = aa(e, w) * aa((q.y - top) * r.y, w) * aa((low - q.y) * r.y, w);
  float moon = smoothstep(.70, 1.04, length(q - vec2(-uGaze.x * .5, .34 - uGaze.y * .5))) * smoothstep(.5, -.5, q.y);
  if (uLook.x > .5) moon *= .30;
  if (uLook.x > 1.5) {
    float l = length(q - uGaze.xy * .4);
    moon = smoothstep(.52, .60, l) * smoothstep(.97, .88, length(q));
  }
  vec3 c = mix(cDark, cGlow, moon * mix(.95, .45, smoothstep(.022, .045, w)));
  vec2 g = q - vec2(-.30, min(.40, mix(-.30, 1.12, lid) - .50));
  g = mat2(.86, .5, -.5, .86) * g;
  float hi = aa((length(g / (vec2(.36, .27) * uLook.z)) - 1.) * .27 * mr, w);
  hi = max(hi, aa((length(q - vec2(.36, -.34)) - .13) * mr, w) * .85);
  c = mix(c, vec3(1.), hi);
  o = vec4(c, open);
  float shut = aa(e - .02 * mr, w) * (1. - aa((q.y - top) * r.y, w)) * step(lid, .97);
  o.rgb = mix(skin * .90, o.rgb, open);
  o.a = max(open, shut * .9);
  float line = aa(abs((q.y - top) * r.y) - .013 - w * .25, w) * aa(e - .012, w) * smoothstep(.97, .85, lid);
  o = mix(o, vec4(cDark, 1.), line);
  float hy = .30 - .85 * q.x * q.x;
  float sl = length(vec2(1., 1.7 * q.x * r.y / r.x));
  float smile = aa(abs((q.y - hy) * r.y) / sl - .024 - w * .2, w) * aa((abs(q.x) - .98) * r.x, w);
  return mix(o, vec4(cDark, smile), smoothstep(.45, .55, happy));
}
#endif
void main(){
#include <logdepthbuf_fragment>
  vec3 N = normalize(vN), V = normalize(vV), alb = vT;
  if (!gl_FrontFacing) N = -N;
  float metal = floor(vS.y / 2.) / 8., gloss = vS.y - floor(vS.y / 2.) * 2., ao = vS.z, flat_ = 0.;
  vec3 ink = vec3(0.);
#ifdef FACE
  if (vS.x > 1.5 && vP.z > .05) {
    float k = length(vec2(vP.x / uBelly.y, (vP.y - uBelly.x) / uBelly.z)) - 1.;
    float w = fwidth(k);
    alb = mix(alb, cBelly, smoothstep(.02 + w, -.10 - w, k));
  }
  if (vS.x > .5 && (vS.x < 1.5 || vS.x > 2.5)) {
    vec3 h = (vP - uHC) / uHR;
    if (h.z > -.1) {
      vec2 f = vec2(atan(h.x, h.z), atan(h.y, length(h.xz)));
      float w = max(length(vec2(dFdx(f.x), dFdy(f.x))), length(vec2(dFdx(f.y), dFdy(f.y)))) * .75 + 1e-5;
      float side = f.x < 0. ? -1. : 1.;
      vec2 m = vec2(abs(f.x), f.y);
      if (uOpt.x > 0.) {
        float k = min(length((m - uEye.xy - vec2(-.04, .05)) / vec2(.42, .44)) - 1., length((m - vec2(0., uMouth.w)) / vec2(.55, .30)) - 1.);
        alb = mix(alb, cMask, smoothstep(.05, -.05, k) * uOpt.x);
      }
      float bl = 1.25 * exp(-dot((m - vec2(uEye.x + uEye.z * 1.55, uEye.y - uEye.w * 1.08)) / vec2(.17, .115), (m - vec2(uEye.x + uEye.z * 1.55, uEye.y - uEye.w * 1.08)) / vec2(.17, .115)));
      alb = mix(alb, cBlush, min(1., bl) * uOpt.y);
      vec2 r = uEye.zw * (side < 0. ? uGaze.z : uGaze.w), c = vec2(uEye.x * side, uEye.y) + uGaze.xy * .20;
      vec2 bp = f - vec2((uEye.x - .03) * side, uEye.y + uEye.w + .13 + uBrow.x) - uGaze.xy * .1;
      float ba = uBrow.y * side;
      bp = mat2(cos(ba), sin(ba), -sin(ba), cos(ba)) * bp;
      alb = mix(alb, cBrow, aa((length(bp / vec2(.088, .050)) - 1.) * .050, w) * uBrow.z * smoothstep(.034, .020, w));
      vec4 e = eye(f - c, side, r, side < 0. ? uLid.x : uLid.y, uLid.z, w, alb);
      ink = e.rgb;
      flat_ = e.a;
      vec2 q = f - vec2(uGaze.x * .16, uMouth.w + uGaze.y * .12);
      float W = uMouth.y, mo = uMouth.x, x = uOpt.z > .5 ? abs(q.x) - W * .5 : q.x, ww = uOpt.z > .5 ? W * .5 : W;
      float cy = uMouth.z * (x * x / (ww * ww) - 1.);
      float st = aa(abs(q.y - cy) / length(vec2(1., 2. * uMouth.z * x / (ww * ww))) - .014 - w * .3, w) * aa(abs(q.x) - W, w);
      vec4 M = vec4(cDark, st * (1. - smoothstep(.12, .2, mo)));
      if (mo > .12) {
        float H = mix(.090, .28, mo), wd = W * mix(.34, 1.2, mo);
        vec2 u = (q - vec2(0., .02));
        float dn = length(vec2(u.x / wd, min(u.y, 0.) / H)) - 1., up = u.y - mix(.060, -.020, smoothstep(.2, .5, mo)) * (1. - u.x * u.x / (wd * wd));
        float s = max(dn * min(wd, H), up);
        vec3 cc = mix(cMouth, cTongue, aa((length((u - vec2(0., -H * .95)) / vec2(wd * .72, H * .55)) - 1.) * H * .5, w));
        M = vec4(cc, aa(s, w));
      }
      ink = mix(ink, M.rgb, M.a);
      flat_ = max(flat_, M.a);
    }
  }
#endif
  float fz = uFuzz * step(.5, vS.x), grain = sin(vP.x * 120. + 3. * sin(vP.y * 90.)) * sin(vP.y * 130. + 3. * sin(vP.z * 95.)) * sin(vP.z * 115. + 2.) * smoothstep(1.2, .3, length(vV) * .16);
  alb *= 1. + grain * .16 * fz;
  N = normalize(N + grain * .22 * fz);
  vec3 L = uWorld > .5 ? normalize((viewMatrix * vec4(uL, 0.)).xyz) : normalize(uL), up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
  float nl = dot(N, L), nv = clamp(dot(N, V), 0., 1.), uy = dot(N, up) * .5 + .5, F = pow(1. - nv, 3.);
  float d = smoothstep(-.42, .92, nl) * mix(.30, 1., ao);
  vec3 deep = alb * uShade * mix(vec3(1.), alb / (max(alb.r, max(alb.g, alb.b)) + .001), .45);
  vec3 c = mix(deep, alb * uKey, d);
  c += alb * vec3(1., .38, .22) * .13 * exp(-pow((nl + .02) / .3, 2.)) * ao;
  c += alb * mix(uGround, uSky, uy) * ao;
  c += (alb * .62 + .10 + .10 * max(alb.r, max(alb.g, alb.b))) * pow(1. - nv, 2.4) * uRim * (1. + fz * 1.1) * mix(.35, 1., uy) * mix(.5, 1., ao) * (1. - gloss * .75);
  vec3 Rf = reflect(-V, N);
  float rl = dot(Rf, L), ry = dot(Rf, up);
  float softbox = smoothstep(.86, .93, rl);
  vec3 env = mix(vec3(.10, .07, .09), vec3(.95, .97, 1.), smoothstep(-.25, .75, ry)) * mix(.4 + metal * .35, 1., ao);
  vec3 g = c + (env * (.018 + .42 * F) + softbox * .62) * gloss;
  c = mix(c, g, step(.01, gloss));
  vec3 me = mix(alb * alb * .50 + alb * .14, alb * 1.10, smoothstep(-.75, .70, ry)) * mix(.72, 1., ao) + softbox * (alb * .45 + .5) * .85 + alb * pow(max(rl, 0.), 5.) * .45 + F * (alb * .3 + .12);
  c = mix(c, me, metal);
  c = mix(c, alb * (1.02 + .35 * (1. - nv)) + vec3(.10) * nv, vS.w * uLit);
  c = mix(c, ink * mix(.82, 1.02, d) , flat_);
  gl_FragColor = vec4(c, 1.);
#include <encodings_fragment>
#include <fog_fragment>
}
`;
var LU;
function lightU() {
  if (LU) return LU;
  var l = C.light;
  LU = {
    uL: { value: new T.Vector3().fromArray(l.dir) },
    uWorld: { value: l.world ? 1 : 0 },
    uKey: { value: new T.Vector3().fromArray(l.key) },
    uShade: { value: new T.Vector3().fromArray(l.shade) },
    uSky: { value: new T.Vector3().fromArray(l.sky) },
    uGround: { value: new T.Vector3().fromArray(l.ground) },
    uRim: { value: l.rim }
  };
  return LU;
}
function v3(s) {
  return new T.Vector3().fromArray(lin(s));
}
function material(face) {
  var u = { fogColor: { value: new T.Color() }, fogNear: { value: 1 }, fogFar: { value: 2000 }, fogDensity: { value: 0 } },
    l = lightU();
  Object.keys(l).forEach(function (k) {
    u[k] = l[k];
  });
  u.uLit = { value: 1 };
  u.uFuzz = { value: (face && face.fuzz) || 0 };
  if (face) {
    var e = face.eye;
    Object.assign(u, {
      uHC: { value: new T.Vector3().fromArray(face.c) },
      uHR: { value: new T.Vector3().fromArray(face.r) },
      cDark: { value: v3(face.dark || C.eye.dark) },
      cGlow: { value: v3(face.glow) },
      cBelly: { value: v3(face.belly || '#ffffff') },
      cBlush: { value: v3(face.blush) },
      cMask: { value: v3(face.mask || '#ffffff') },
      cBrow: { value: v3(face.brow) },
      cMouth: { value: v3(C.eye.mouth) },
      cTongue: { value: v3(C.eye.tongue) },
      uEye: { value: new T.Vector4(e[0], e[1], e[2], e[3]) },
      uLid: { value: new T.Vector4(1, 1, 0, 0) },
      uGaze: { value: new T.Vector4(0, 0, face.sR || 1, face.sL || 1) },
      uMouth: { value: new T.Vector4(0, face.mouthW || 0.12, 0.05, face.mouthY || -0.3) },
      uBrow: { value: new T.Vector4(0, 0, face.browA === undefined ? 0.8 : face.browA, 0) },
      uLook: { value: new T.Vector4(face.eyeKind || 0, face.eyeTilt || 0, face.spark || 1, 0) },
      uBelly: { value: new T.Vector4().fromArray((face.bellyAt || [0.172, 0.12, 0.104]).concat(0)) },
      uOpt: { value: new T.Vector4(face.mask ? 1 : 0, face.blushA || 0.75, face.cat ? 1 : 0, 0) }
    });
  }
  var m = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: VERT,
    fragmentShader: FRAG,
    fog: true,
    skinning: true,
    defines: face ? { FACE: 1 } : {},
    extensions: { derivatives: true }
  });
  m.toneMapped = false;
  m.shadowSide = T.FrontSide;
  return m;
}
