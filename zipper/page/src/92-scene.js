// SCENE: the renderer, the light, the camera, and where everything stands in a frame.
function makeScene(S, host) {
  const { THREE, el } = S,
    r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
  r.outputEncoding = THREE.sRGBEncoding;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(r.domElement);
  r.domElement.setAttribute('aria-hidden', 'true');
  S.renderer = r;
  S.scene = new THREE.Scene();
  S.cam = new THREE.PerspectiveCamera();
  S.sway = { x: 0, y: 0, px: 0, py: 0 };
  S.env = studio(THREE, r);
  S.cl = makeCloth(THREE, r, S.scene);
  S.metal = makeMetal(THREE, S.scene, S.env.texture, S.cl.lin);
  S.sun = new THREE.DirectionalLight(0xffffff, 1.7);
  S.sun.castShadow = true;
  S.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.42, color: 0x05062a }));
  S.floor.position.z = 2;
  S.floor.receiveShadow = true;
  S.floor.renderOrder = -5;
  S.scene.add(S.sun, S.sun.target, new THREE.HemisphereLight(0xffffff, 0xcfcfcf, 0.95), S.floor);
  S.paper = document.createElement('canvas');
  S.printed = new THREE.CanvasTexture(S.paper);
  S.printed.anisotropy = 4;
  S.cl.main.uPrint.value = S.printed;
  S.layer = document.createElement('div');
  S.layer.className = 'layer';
  el.appendChild(S.layer);
  S.host0 = host;
}
// the window: everything is drawn in a picture of at least 1440 x 800 and scaled down when the window is smaller.
// Where that would make the words too small to read, the picture stops shrinking and the window becomes a frame that is moved over it (class pan). The zips are always drawn: the text list opens only when he asks for it.
const leastScale = (hw) => (hw < D.pan.phone ? D.pan.small : D.pan.scale);
function fitWindow(S) {
  const { el, renderer, sun, host0 } = S,
    fit = () => Math.min(1, host0.clientWidth / D.stage[0], host0.clientHeight / D.stage[1]);
  if (!host0.clientWidth || !host0.clientHeight) {
    S.window = [0, 0];
    return false;
  }
  S.pan = fit() < leastScale(host0.clientWidth);
  host0.classList.toggle('pan', S.pan); // its scrollbar takes room: the window is measured after it
  const hw = host0.clientWidth,
    hh = host0.clientHeight,
    s = (S.k = S.pan ? leastScale(hw) : fit()),
    W = (S.W = S.pan ? Math.max(D.stage[0], Math.floor(hw / s)) : Math.round(hw / s)),
    H = (S.H = S.pan ? Math.max(hw < D.pan.phone ? D.pan.tall : D.stage[1], Math.floor(hh / s)) : Math.round(hh / s));
  S.window = [hw, hh];
  S.see = Math.min(W, Math.floor(hw / s)); // how much of the picture the window shows at once
  S.tall = Math.min(H, Math.floor(hh / s));
  S.slim = S.see < D.pan.slim;
  host0.classList.toggle('slim', S.slim); // no room beside the column: the side notes stand above their text
  el.style.setProperty('--seen', S.see + 'px');
  el.style.setProperty('--tall', S.tall + 'px');
  el.style.setProperty('--u', unit(W, H));
  el.style.width = W + 'px';
  el.style.height = H + 'px';
  el.style.transform = s < 1 ? 'scale(' + s + ')' : '';
  renderer.setPixelRatio(Math.min((devicePixelRatio || 1) * s, 1.5));
  renderer.setSize(W, H);
  S.cl.size(W, H);
  S.floor.geometry.dispose();
  S.floor.geometry = new S.THREE.PlaneGeometry(W * 1.1, H * 1.1);
  sun.position.set(-620, 640, 900);
  const c = sun.shadow.camera;
  Object.assign(c, { left: -W * 0.56, right: W * 0.56, top: H * 0.66, bottom: -H * 0.66, near: 100, far: 2400 });
  c.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 1024);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.002;
  if (sun.shadow.map) {
    sun.shadow.map.dispose();
    sun.shadow.map = null;
  }
  return true;
}
// a small window goes to the middle of the picture while he reads there, and back to where it was
function makePan(S) {
  const h = S.host0;
  let was = null;
  S.toMiddle = (v) => {
    if (!S.pan || v === (was != null)) return;
    const to = v ? (S.W * S.k - h.clientWidth) / 2 : was;
    was = v ? h.scrollLeft : null;
    h.scrollTo({ left: to, top: v ? 0 : h.scrollTop, behavior: S.still ? 'auto' : 'smooth' });
  };
}
function placeCamera(S) {
  const { W, H, cam, sway } = S,
    d = H / 2 / Math.tan((D.cam.fov * Math.PI) / 360),
    n = 200,
    k = n / d;
  cam.position.set(sway.x, sway.y, d);
  cam.rotation.set(0, 0, 0);
  cam.projectionMatrix.makePerspective(
    (-W / 2 - sway.x) * k,
    (W / 2 - sway.x) * k,
    (H / 2 - sway.y) * k,
    (-H / 2 - sway.y) * k,
    n,
    5000
  );
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  cam.updateMatrixWorld();
  S.cl.main.uCam.value.set(sway.x, sway.y, d);
}
// the camera leans a little after the pointer; true while it is on its way
function lean(S, dt) {
  const w = S.sway,
    tx = S.still ? 0 : w.px * D.cam.sway,
    ty = S.still ? 0 : w.py * D.cam.sway * 0.6;
  if (Math.abs(tx - w.x) + Math.abs(ty - w.y) <= 0.15) return false;
  w.x += (tx - w.x) * Math.min(1, dt * 6);
  w.y += (ty - w.y) * Math.min(1, dt * 6);
  return true;
}
function placeZip(S, z) {
  const zs = S.zs,
    p = spot(zs, z, z.S, 0),
    move = (e, x, y, a) =>
      (e.style.transform =
        'translate(' +
        (S.W / 2 + x).toFixed(1) +
        'px,' +
        (S.H / 2 - y).toFixed(1) +
        'px) rotate(' +
        a.toFixed(4) +
        'rad)');
  z.slider.position.set(p[0], p[1], 3);
  z.slider.rotation.z = -z.a * 0.9;
  z.slider.ring.rotation.z = z.a * 0.9 + z.swing;
  if (z.lapel) z.lapel.update(zs);
  if (z.tack) {
    z.tack.visible = !!z.leg || !zs.openZ;
    if (z.tack.visible) z.tack.redraw();
  }
  if (z.pull) {
    z.pull.g.position.set(p[0], p[1] - D.pull.hang * z.u, 17);
    z.pull.g.rotation.z = z.swing;
  }
  move(z.tag, p[0] + z.swing * 26, p[1] - (z.leg && !z.guest ? 34 : 15), -z.swing);
  if (z.flag) {
    const f = spot(zs, z, z.S0 - 92 * z.u, 5);
    move(z.flag, f[0], f[1], z.a);
  }
}
function placeDoll(S, o) {
  const zs = S.zs,
    z = o.z,
    p = spot(zs, z, z.S, 0),
    g = o.d.group;
  if (o.worker != null) {
    const s = o.worker % 2 ? 1 : -1,
      c = o.worker > 1 ? 1 : 0;
    g.position.set(p[0] + s * (52 + c * 24) * z.u, p[1] - 8 - c * 6, D.doll.z + 6 - c * 4);
  } else if (o.j) {
    // the helper stands beside the slider, above the label and in front of its Lead
    const q = spot(zs, z, z.S0 - 6 * z.u, -46 * z.u);
    g.position.set(q[0], q[1], D.doll.z + 8);
  } else if (z.open) {
    const q = spot(zs, z, z.S + 150, -(gapAt(z, z.S + 150) + 34));
    g.position.set(mix(p[0], q[0], z.open), mix(p[1] + 15, q[1] - 10, z.open), D.doll.z);
  } else g.position.set(p[0], p[1] + 15, D.doll.z);
  g.visible =
    !zs.openZ ||
    // where the text fills the window nobody but the Lead of the opened work may stand there: a helper would stand on the words
    (zs.openZ === z && !(S.slim && z.open > 0.2 && (o.j || o.worker != null))) ||
    Math.abs(g.position.x) > Math.min(D.eye.max, S.W * D.eye.half) * zs.openZ.open + 40;
  g.rotation.z = z.swing * 0.55;
  g.rotation.x = 0.04;
}
function placeAll(S) {
  S.zs.forEach((z) => placeZip(S, z));
  S.dolls.forEach((o) => placeDoll(S, o));
}
