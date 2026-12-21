// People for the office, generated in code (no downloaded models, so nothing to license).
// Each body is a smooth distance-field shape turned into a mesh, bound to a small skeleton and
// posed by simple walk / run / sit / stand cycles.
import * as THREE from 'three';

const V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- distance-field helpers
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { // ellipsoid, distance good enough near the surface
  const px = x - cx, py = y - cy, pz = z - cz, k0 = Math.hypot(px / rx, py / ry, pz / rz), k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
const cone = (x, y, z, a, b, ra, rb) => { // capsule with two radii
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
};
const curve = (pts) => (y) => { // smooth table lookup
  if (y <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (y <= pts[i][0]) {
    const [x0, v0] = pts[i - 1], [x1, v1] = pts[i], d = x1 - x0, t = (y - x0) / d;
    const s0 = i > 1 ? (v1 - pts[i - 2][1]) / (x1 - pts[i - 2][0]) : (v1 - v0) / d, s1 = i < pts.length - 1 ? (pts[i + 1][1] - v0) / (pts[i + 1][0] - x0) : (v1 - v0) / d;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * d * s0 + (3 * t2 - 2 * t3) * v1 + (t3 - t2) * d * s1;
  }
  return pts.at(-1)[1];
};

// Surface nets: distance field -> smooth mesh
const EDGES = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
function net(f, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1;
  const D = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[at(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h);
  const pos = [], idx = [], v = new Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { v[c] = D[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; }
    if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of EDGES) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix((a >> 1) & 1, (b >> 1) & 1, t); z += mix(a >> 2, b >> 2, t); n++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(x0 + (i + x / n) * h, y0 + (j + y / n) * h, z0 + (k + z / n) * h);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[at(i, j, k)] < 0;
    if (s !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const nor = [], e = h * 0.35;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2], a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    nor.push(a / l, b / l, c / l);
  }
  return { pos, nor, idx };
}
const mirror = (m) => ({ pos: m.pos.map((v, i) => (i % 3 ? v : -v)), nor: m.nor.map((v, i) => (i % 3 ? v : -v)), idx: m.idx.map((_, i) => m.idx[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1]) });

// ---------------------------------------------------------------- skeleton
const ARM = 0.5, UA = 0.275, FA = 0.245; // arm angle in the rest pose, upper and lower arm length
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'faL', 'haL', 'uaR', 'faR', 'haR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR'];
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
const dims = (fem) => ({ fem, sx: fem ? 0.153 : 0.18, sy: fem ? 1.378 : 1.392, hx: fem ? 0.086 : 0.09 });
function skeleton(d) {
  const b = BONES.map((n) => { const o = new THREE.Bone(); o.name = n; return o; });
  const put = (c, p, x, y, z) => { b[B[c]].position.set(x, y, z); if (p) b[B[p]].add(b[B[c]]); };
  put('hips', null, 0, 0.95, 0); put('spine', 'hips', 0, 0.13, 0); put('chest', 'spine', 0, 0.16, 0); put('neck', 'chest', 0, 0.22, -0.012); put('head', 'neck', 0, 0.085, 0.01);
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    put('ua' + s, 'chest', k * d.sx, d.sy - 1.24, -0.012); b[B['ua' + s]].rotation.z = k * ARM; put('fa' + s, 'ua' + s, 0, -UA, 0); put('ha' + s, 'fa' + s, 0, -FA, 0);
    put('th' + s, 'hips', k * d.hx, -0.04, 0); put('sh' + s, 'th' + s, 0, -0.415, 0.004); put('ft' + s, 'sh' + s, 0, -0.41, -0.016);
  }
  return b;
}

// ---------------------------------------------------------------- body
function bodyGeometry(fem) {
  const d = dims(fem), dir = [Math.sin(ARM), -Math.cos(ARM)], on = (t, z = 0) => [d.sx + dir[0] * t, d.sy + dir[1] * t, -0.012 + z];
  const S = on(0), EL = on(UA), WR = on(UA + FA), hip = [d.hx, 0.91, 0], kn = [d.hx + 0.004, 0.495, 0.004], an = [d.hx + 0.004, 0.085, -0.012];
  const R = curve(fem ? [[0.78, 0.15], [0.9, 0.168], [0.97, 0.155], [1.08, 0.124], [1.16, 0.127], [1.27, 0.146], [1.35, 0.148], [1.41, 0.122], [1.455, 0.07], [1.49, 0.045]]
    : [[0.78, 0.145], [0.9, 0.157], [0.98, 0.154], [1.08, 0.146], [1.18, 0.156], [1.29, 0.176], [1.37, 0.175], [1.42, 0.142], [1.46, 0.082], [1.5, 0.05]]);
  const dep = curve(fem ? [[0.8, 0.7], [0.9, 0.73], [1.08, 0.7], [1.28, 0.7], [1.42, 0.62], [1.5, 0.85]] : [[0.8, 0.7], [0.95, 0.72], [1.15, 0.69], [1.3, 0.66], [1.42, 0.62], [1.5, 0.85]]);
  const off = curve([[0.8, -0.012], [0.92, -0.01], [1.1, 0.004], [1.3, 0.004], [1.46, -0.018], [1.5, -0.016]]);
  const torso = (x, y, z) => { const q = Math.abs(z - off(y)) / dep(y), a = Math.abs(x); return (Math.pow(Math.pow(a, 2.35) + Math.pow(q, 2.35), 1 / 2.35) - R(y)) * 0.72; };
  const folds = (x, y, z, c, w, a) => a * Math.exp(-((y - c) ** 2) / (w * w)) * Math.sin(y * 150 + x * 34 + Math.sin(z * 40) * 1.4);
  const parts = [], add = (name, m, bones) => parts.push({ name, m, bones });

  // top: torso and sleeves in one piece
  const arm = (x, y, z, r0, r1, r2) => smin(cone(x, y, z, S, EL, r0, r1), cone(x, y, z, EL, WR, r1 * 0.98, r2), 0.03);
  const along = (x, y) => (x - d.sx) * dir[0] + (y - d.sy) * dir[1];
  const topF = (x, y, z) => {
    const a = Math.abs(x); let t = torso(x, y, z) - 0.011;
    if (fem) t = smin(t, ell(a, y, z, 0.062, 1.27, 0.075, 0.06, 0.062, 0.05), 0.05);
    const s = smax(arm(a, y, z, fem ? 0.046 : 0.055, fem ? 0.041 : 0.049, fem ? 0.034 : 0.039), along(a, y) - (UA + FA - 0.012), 0.008);
    let k = smin(t, s, 0.045);
    k = smin(k, cone(a, y, z, [0.03, 1.435, -0.02], [d.sx - 0.02, d.sy + 0.002, -0.014], 0.04, fem ? 0.042 : 0.05), 0.04);
    k += folds(x, y, z, 1.04, 0.07, 0.0022) + 0.0024 * Math.exp(-((along(a, y) - UA) ** 2) / 0.0025) * ss(0.17, 0.24, a) * Math.sin(along(a, y) * 170 + z * 40);
    return smax(smax(k, 0.925 - y, 0.012), y - 1.468 + (z + 0.014) * 0.42, 0.008);
  };
  add('top', net(topF, [-0.56, 0.9, -0.2], [0.56, 1.52, 0.2], 0.0165), ['hips', 'spine', 'chest', 'neck', 'ua', 'fa']);
  const nr = fem ? 0.047 : 0.057; // collar and neck
  const ring = new THREE.TorusGeometry(1, 0.11, 7, 36).rotateX(Math.PI / 2 + 0.398); ring.scale(nr + 0.011, nr + 0.011, nr + 0.009);
  add('collar', moved(ring, 0, 1.468, -0.014), ['chest', 'neck']);
  add('skin', net((x, y, z) => cone(x, y, z, [0, 1.43, -0.022], [0, 1.6, 0.0], nr, nr * 0.92), [-0.1, 1.35, -0.1], [0.1, 1.6, 0.1], 0.009), ['chest', 'neck', 'head']);

  // trousers
  const pantsF = (x, y, z) => {
    const a = Math.abs(x), hips = smax(smax(torso(x, y, z) + 0.001, y - 1.0, 0.01), 0.835 - y, 0.05);
    let l = smin(cone(a, y, z, hip, kn, fem ? 0.092 : 0.088, fem ? 0.059 : 0.064), cone(a, y, z, kn, an, fem ? 0.058 : 0.063, fem ? 0.045 : 0.054), 0.03);
    l = smax(l, 0.003 - a, 0.008);
    let k = smin(hips, l, 0.035);
    k = smin(k, ell(a, y, z, 0.06, 0.89, -0.044, 0.08, 0.085, 0.064), 0.06);
    k += folds(x, y, z, 0.49, 0.06, 0.0026) + folds(x, y, z, 0.13, 0.04, 0.003) + 0.0016 * Math.exp(-((y - 0.85) ** 2) / 0.0016) * Math.sin(a * 120 + y * 60);
    return smax(k, 0.07 - y, 0.006);
  };
  add('pant', net(pantsF, [-0.22, 0.045, -0.17], [0.22, 1.02, 0.15], 0.0155), ['hips', 'spine', 'th', 'sh']);

  // shoes
  const fx = d.hx + 0.006;
  const shoe = (x, y, z) => smax(smin(smin(ell(x, y, z, fx + 0.004, 0.04, 0.085, 0.043, 0.042, 0.105), ell(x, y, z, fx, 0.052, -0.02, 0.037, 0.055, 0.058), 0.05), cone(x, y, z, [fx, 0.06, -0.018], [fx, 0.1, -0.014], 0.038, 0.037), 0.03), 0.018 - y, 0.004);
  const sole = (x, y, z) => { const q = (z - 0.052) / 0.135, w = 0.043 + 0.006 * q - 0.008 * Math.exp(-((q + 0.15) ** 2) * 10); return smax((Math.pow(Math.pow(Math.abs(x - fx - 0.003) / w, 2.4) + Math.pow(Math.abs(q), 3), 0.36) - 1) * 0.04, Math.abs(y - 0.013) - 0.0125, 0.004); };
  const shoeM = net(shoe, [fx - 0.07, 0, -0.1], [fx + 0.07, 0.15, 0.21], 0.0085), soleM = net(sole, [fx - 0.07, -0.01, -0.11], [fx + 0.07, 0.035, 0.21], 0.0075);
  add('shoe', shoeM, ['ftL']); add('sole', soleM, ['ftL']); add('shoe', mirror(shoeM), ['ftR']); add('sole', mirror(soleM), ['ftR']);

  // hands: palm faces the thigh, fingers slightly curled. at(t down the arm, w forward, n outward)
  const at = (t, w, n) => [WR[0] + dir[0] * t - dir[1] * n, WR[1] + dir[1] * t + dir[0] * n, WR[2] + w];
  const k = fem ? 0.9 : 1, fing = [[0.027, 0.078], [0.009, 0.086], [-0.009, 0.081], [-0.026, 0.066]].map(([w, l]) => [at(0.075, w * k, 0.001), at(0.075 + l * 0.52, w * k * 1.05, -0.005), at(0.075 + l * 0.9, w * k, -0.02)]);
  const w0 = at(-0.06, 0, 0), w1 = at(0.01, 0, 0), pc = at(0.05, 0.002, 0.002), t0 = at(0.018, 0.026, -0.004), t1 = at(0.052, 0.052, -0.012), t2 = at(0.08, 0.056, -0.018);
  const hand = (x, y, z) => {
    const t = (x - pc[0]) * dir[0] + (y - pc[1]) * dir[1], n = -(x - pc[0]) * dir[1] + (y - pc[1]) * dir[0];
    let h = smin(cone(x, y, z, w0, w1, 0.027 * k, 0.023 * k), ell(t, z, n, 0, pc[2], 0, 0.047, 0.039 * k, 0.018), 0.025);
    for (const [a, m, e] of fing) h = smin(h, Math.min(cone(x, y, z, a, m, 0.0092 * k, 0.0082 * k), cone(x, y, z, m, e, 0.0082 * k, 0.0068 * k)), 0.006);
    return smin(h, smin(cone(x, y, z, t0, t1, 0.014 * k, 0.0098 * k), cone(x, y, z, t1, t2, 0.0098 * k, 0.0078 * k), 0.006), 0.014);
  };
  const handM = net(hand, [WR[0] - 0.09, WR[1] - 0.19, WR[2] - 0.06], [WR[0] + 0.13, WR[1] + 0.08, WR[2] + 0.09], 0.0068);
  add('skin', handM, ['faL', 'haL']); add('skin', mirror(handM), ['faR', 'haR']);

  // join the parts and bind each point to the nearest bones
  const seg = {
    hips: [[0, 0.84, 0], [0, 0.99, 0], 0.15], spine: [[0, 1.06, 0], [0, 1.17, 0], 0.14], chest: [[0, 1.24, 0], [0, 1.4, -0.01], 0.17], neck: [[0, 1.46, -0.012], [0, 1.53, 0], 0.055], head: [[0, 1.56, 0], [0, 1.68, 0], 0.08],
    uaL: [on(0.035), on(UA - 0.02), 0.06], faL: [on(UA + 0.02), on(UA + FA - 0.03), 0.05], haL: [on(UA + FA + 0.02), on(UA + FA + 0.15), 0.045],
    thL: [[d.hx, 0.83, 0], [d.hx, 0.53, 0], 0.085], shL: [[d.hx, 0.46, 0], [d.hx, 0.12, 0], 0.065], ftL: [[d.hx, 0.07, 0], [d.hx, 0.03, 0.1], 0.06],
  };
  for (const n of ['ua', 'fa', 'ha', 'th', 'sh', 'ft']) { const [a, b, r] = seg[n + 'L']; seg[n + 'R'] = [[-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r]; }
  const pos = [], nor = [], idx = [], si = [], sw = [], ranges = [];
  for (const { name, m, bones } of parts) {
    const base = pos.length / 3, use = bones.flatMap((b) => (seg[b] ? [b] : [b + 'L', b + 'R']));
    for (let i = 0; i < m.pos.length; i += 3) {
      const x = m.pos[i], y = m.pos[i + 1], z = m.pos[i + 2];
      const w = use.map((b) => { const [a, e, r] = seg[b]; return [B[b], 1 / (Math.pow((cone(x, y, z, a, e, 0, 0) + 0.01) / r, 7) + 1e-4)]; }).sort((p, q) => q[1] - p[1]).slice(0, 4);
      while (w.length < 4) w.push([0, 0]);
      const t = w.reduce((s, q) => s + q[1], 0); for (const q of w) { si.push(q[0]); sw.push(q[1] / t); }
    }
    ranges.push([name, base, base + m.pos.length / 3]); for (const v of m.pos) pos.push(v); for (const v of m.nor) nor.push(v); for (const i of m.idx) idx.push(i + base);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx);
  g.userData.ranges = ranges;
  return g;
}

// ---------------------------------------------------------------- head and hair (both move with the head bone)
const HEAD = [0, 0.092, 0.012]; // head centre from the head bone
const skull = (x, y, z, f) => {
  const a = Math.abs(x);
  let h = smin(ell(x, y, z, 0, 0.026, -0.014, 0.0735, 0.087, 0.092), ell(x, y, z, 0, -0.045, 0.02, f ? 0.05 : 0.056, f ? 0.062 : 0.067, 0.06), 0.045);
  h = smin(h, ell(a, y, z, 0.034, -0.022, 0.046, 0.024, 0.02, 0.022), 0.03);
  return smin(h, ell(x, y, z, 0, f ? -0.09 : -0.094, 0.052, f ? 0.014 : 0.02, 0.014, 0.015), 0.034);
};
const raw = (g) => ({ pos: [...g.attributes.position.array], nor: [...g.attributes.normal.array], idx: [...g.index.array] });
const moved = (g, x, y, z) => raw(g.translate(x, y, z));
function headGeometry(f) {
  const face = (x, y, z) => {
    const a = Math.abs(x); let h = skull(x, y, z, f);
    h = smin(h, cone(a, y, z, [0, 0.022, 0.069], [0.034, 0.024, 0.062], f ? 0.0085 : 0.0115, f ? 0.007 : 0.01), 0.018); // brow
    h = smax(h, -(Math.hypot(a - 0.031, y - 0.004, z - 0.094) - 0.0135), 0.016); // eye sockets
    h = smin(h, cone(x, y, z, [0, 0.012, 0.073], [0, -0.026, f ? 0.091 : 0.095], 0.0062, f ? 0.0085 : 0.0105), 0.013); // nose
    h = smin(h, Math.hypot(a - 0.0088, y + 0.0295, z - 0.084) - (f ? 0.0058 : 0.0072), 0.008);
    h = smin(h, smax(Math.hypot(a - 0.031, y - 0.004, z - 0.0655) - 0.0142, 0.0072 - y + (a - 0.031) * 0.12, 0.002), 0.004); // upper lid
    h = smin(h, ell(x, y, z, 0, -0.061, 0.067, 0.025, 0.013, 0.01), 0.016); // mouth
    const e = smax(ell(a, y, z, 0.0765, -0.002, -0.012, 0.0095, 0.03, 0.019), -ell(a, y, z, 0.086, 0.001, -0.006, 0.0065, 0.018, 0.0105), 0.006); // ears
    return smin(h, e, 0.008);
  };
  const ball = (r, cx, cy, cz, sz = 1) => moved(new THREE.SphereGeometry(r, 12, 9).scale(1, 1, sz), cx, cy, cz);
  const tube = (pts, r) => raw(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), 12, r, 5, false));
  const onFace = (x, y, up = 0) => { let z = 0.12; while (z > 0 && face(x, y, z) > 0) z -= 0.0005; return [x, y, z + up]; };
  const parts = [['skin', net(face, [-0.098, -0.125, -0.12], [0.098, 0.125, 0.12], 0.0058)]];
  for (const s of [1, -1]) {
    parts.push(['eye', ball(0.0125, s * 0.031, 0.004, 0.0655)], ['iris', ball(0.0071, s * 0.0303, 0.0032, 0.0746, 0.55)], ['pupil', ball(0.0035, s * 0.0303, 0.0032, 0.0778, 0.5)]);
    parts.push(['brow', tube([onFace(s * 0.0155, 0.0225), onFace(s * 0.03, 0.0275), onFace(s * 0.045, 0.0225)], f ? 0.0018 : 0.0028)]);
  }
  const lw = f ? 0.0185 : 0.02, lt = f ? 0.0042 : 0.0031;
  parts.push(['lip', tube([onFace(-lw, -0.0578, -0.001), onFace(-0.008, -0.0575), onFace(0, -0.0585), onFace(0.008, -0.0575), onFace(lw, -0.0578, -0.001)], lt)]);
  parts.push(['lip', tube([onFace(-lw * 0.8, -0.0612), onFace(0, -0.0665, 0.0005), onFace(lw * 0.8, -0.0612)], lt * 1.2)]);
  return join(parts);
}
function join(parts) {
  const pos = [], nor = [], idx = [], ranges = [];
  for (const [name, m] of parts) { const base = pos.length / 3; for (const v of m.pos) pos.push(v); for (const v of m.nor) nor.push(v); for (const i of m.idx) idx.push(i + base); ranges.push([name, base, pos.length / 3]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.userData.ranges = ranges;
  return g;
}
const line = curve([[-0.1, -0.072], [-0.075, -0.062], [-0.045, -0.04], [-0.02, 0.0], [0.004, -0.008], [0.02, 0.02], [0.035, 0.052], [0.06, 0.062], [0.1, 0.066]]);
const strands = (x, y, z, a) => a * Math.sin(Math.atan2(x, z + 0.01) * 34 + y * 60 + Math.sin(y * 90) * 0.8);
const HAIR = {
  short: (x, y, z) => smax(skull(x, y, z) - 0.0115 - 0.006 * ss(0.05, 0.11, y) + strands(x, y, z, 0.0014), line(z) - y, 0.008),
  quiff: (x, y, z) => smax(smin(skull(x, y, z) - 0.0075, ell(x, y, z, 0.006, 0.1, 0.03, 0.056, 0.03, 0.062), 0.03) + strands(x, y, z, 0.0018), line(z) - y, 0.008),
  side: (x, y, z) => smax(smin(skull(x, y, z) - 0.009, ell(x, y, z, 0.022, 0.092, 0.018, 0.06, 0.032, 0.072), 0.03) + 0.0016 * Math.sin(x * 260 + z * 60), line(z) - y + x * 0.1, 0.008),
  buzz: (x, y, z) => smax(skull(x, y, z) - 0.0035, line(z) - y - 0.002, 0.004),
  curly: (x, y, z) => smax(skull(x, y, z) - 0.02 - 0.007 * (Math.sin(x * 150) * Math.sin(y * 150 + 1) + Math.sin(z * 150) * Math.cos(x * 110)), line(z) - y, 0.012),
  long: (x, y, z) => hang(x, y, z, -0.215, 0.15), bob: (x, y, z) => hang(x, y, z, -0.115, 0.1),
  bun: (x, y, z) => smin(tied(x, y, z), Math.hypot(x, y - 0.088, z + 0.095) - 0.037 + 0.002 * Math.sin(y * 260 + x * 130), 0.012),
  pony: (x, y, z) => smin(tied(x, y, z), smin(cone(x, y, z, [0, 0.06, -0.102], [0, 0.0, -0.138], 0.02, 0.03), cone(x, y, z, [0, 0.0, -0.138], [0, -0.17, -0.122], 0.03, 0.009), 0.02) + 0.0016 * Math.sin(x * 300 + y * 40), 0.01),
};
const tied = (x, y, z) => smax(skull(x, y, z, 1) - 0.0085 + 0.0012 * Math.sin(y * 300 + z * 160), line(z) - y, 0.008);
function hang(x, y, z, end, len) { // long and bob cuts: a cap, a curtain down the back and sides, a window for the face
  const a = Math.abs(x); let h = skull(x, y, z, 1) - 0.0135;
  h = smin(h, smax(smax(ell(x, y, z, 0, -0.03, -0.045, 0.086, len + 0.1, 0.056), end - y, 0.02), y - 0.04, 0.05), 0.03);
  h = smin(h, cone(a, y, z, [0.07, 0.03, 0.0], [0.08, end + 0.03, 0.006], 0.022, 0.016), 0.03);
  h += strands(x, y, z, 0.0016);
  h = smax(h, -ell(x, y, z, 0, -0.03, 0.1, 0.061, 0.094, 0.085), 0.012);
  return smax(h, -cone(x, y, z, [0, -0.07, 0.01], [0, -0.3, -0.005], 0.062, 0.07), 0.01);
}
const BOX = { long: [[-0.115, -0.24, -0.15], [0.115, 0.15, 0.12]], bob: [[-0.115, -0.14, -0.15], [0.115, 0.15, 0.12]], pony: [[-0.1, -0.2, -0.19], [0.1, 0.15, 0.12]], bun: [[-0.1, -0.09, -0.15], [0.1, 0.15, 0.12]] };
const beard = (x, y, z) => smax(smax(skull(x, y, z) - 0.005 + strands(x, y, z, 0.0008), y + 0.042 - 1.1 * Math.max(0, 0.04 - z), 0.006), smax(-0.002 - z, -ell(x, y, z, 0, -0.062, 0.085, 0.0205, 0.0072, 0.02), 0.003), 0.003);

const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const hairGeo = (n) => once('hair-' + n, () => { const [a, b] = BOX[n] || [[-0.11, -0.1, -0.13], [0.11, 0.15, 0.12]]; return join([['hair', net(HAIR[n], a, b, 0.0072)]]); });
const beardGeo = () => once('beard', () => join([['hair', net(beard, [-0.09, -0.13, -0.03], [0.09, 0, 0.11], 0.0055)]]));
const glassesGeo = () => once('glasses', () => {
  const ring = (s) => ['g', moved(new THREE.TorusGeometry(0.0195, 0.0016, 6, 22).rotateY(s * 0.12), s * 0.031, 0.002, 0.086)], arm = (s) => ['g', raw(new THREE.TubeGeometry(new THREE.LineCurve3(new V3(s * 0.05, 0.006, 0.0835), new V3(s * 0.0785, 0.006, -0.008)), 1, 0.0015, 5, false))];
  return join([ring(1), ring(-1), arm(1), arm(-1), ['g', moved(new THREE.BoxGeometry(0.024, 0.0026, 0.0026), 0, 0.005, 0.089)]]);
});

// ---------------------------------------------------------------- looks
const SKIN = ['#f0c9ab', '#e2b08a', '#cf976c', '#b07a52', '#8a5a3a', '#f3d3ba', '#6e4630'], HAIRC = ['#17110d', '#2d1e15', '#4c3220', '#70482a', '#a37a4c', '#8b8a88', '#20160f'];
const TOPS = ['#31445c', '#e6e0d3', '#6d7f69', '#8a4f3d', '#c3aa82', '#3f4046', '#9db0bf', '#a9704a', '#5a6b86', '#7c5566', '#4f6b6a', '#d8cfc0'], PANTS = ['#23262d', '#3a3f4b', '#4c4336', '#8a7a62', '#1c2433', '#5b5a57'];
const EYES = ['#4a3222', '#5b3f28', '#3c5a6e', '#54683f', '#2f2219'];
const FEM = ['long', 'bob', 'bun', 'pony', 'long'], MEN = ['short', 'quiff', 'side', 'buzz', 'curly', 'short'];
export function lookFor(id) { // the same agent always looks the same
  let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const r = () => { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }, p = (a) => a[Math.floor(r() * a.length)];
  const fem = r() < 0.5;
  return { fem, skin: p(SKIN), hair: p(HAIRC), top: p(TOPS), pant: p(PANTS), eyes: p(EYES), style: p(fem ? FEM : MEN), collar: r() < 0.35 ? '#f2eee6' : null, shoe: r() < 0.5 ? '#2a211b' : '#e9e5dc', beard: !fem && r() < 0.35, glasses: r() < 0.25, tall: 0.97 + r() * 0.06 };
}
function tint(geo, map) { // shares the shape, adds this person's colours
  const g = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
  const col = new Float32Array(geo.attributes.position.count * 3), c = new THREE.Color();
  for (const [name, a, b] of geo.userData.ranges) { c.set(map[name] || '#888'); for (let i = a; i < b; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const clothM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), faceM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 });
const hairM = (c) => once('hm' + c, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, side: THREE.DoubleSide })), frameM = new THREE.MeshStandardMaterial({ color: '#1c1a18', roughness: 0.35 });
const paperM = new THREE.MeshStandardMaterial({ color: '#f6f2e8', roughness: 0.9, side: THREE.DoubleSide });

// ---------------------------------------------------------------- poses: [x, y, z] turns per bone, plus hip height
const stand = (p, t) => {
  const b = Math.sin(t * 1.5 + p.ph) * 0.012, w = Math.sin(t * 0.45 + p.ph);
  return { y: 0.946 + b * 0.15, roll: w * 0.018, spine: [0.01, 0, -w * 0.02], chest: [b, 0, -w * 0.016], neck: [0.04, 0, 0], uaL: [0.03 + b, 0, 0.12], uaR: [0.03 + b, 0, -0.12], faL: [-0.22, 0, 0], faR: [-0.22, 0, 0], thL: [-0.02, 0.08, 0.035 - w * 0.02], thR: [-0.02, -0.08, -0.035 - w * 0.02], shL: [0.05, 0, 0], shR: [0.05, 0, 0] };
};
const POSE = {
  stand, walk: (p) => gait(p.gait, 0.47, 0.95, 0.4, 0.28, 0.022, 0.05), run: (p) => gait(p.gait, 0.78, 1.65, 0.85, 1.35, 0.045, 0.2),
  sit: (p, t) => {
    const b = Math.sin(t * 1.4 + p.ph) * 0.012, k = p.typing, f = t * 9 + p.ph; // hands on the keyboard, or resting while idle
    return {
      y: 0.575, hips: [-0.06, 0, 0], spine: [0.08, 0, 0], chest: [0.05 + b, 0, 0], neck: [0.06, 0, 0], thL: [-1.42, 0.1, 0.03], thR: [-1.42, -0.1, -0.03], shL: [1.36, 0, 0], shR: [1.5, 0, 0], ftL: [0.06, 0, 0], ftR: [0.02, 0, 0],
      uaL: [-0.5 - 0.06 * (1 - k), 0.1, 0.1], uaR: [-0.5, -0.1, -0.1], faL: [-1.16, 0.45, -0.28], faR: [-1.16, -0.45, 0.28],
      haL: [0.1 + k * 0.1 * Math.sin(f), -1.25, 0.05 * k * Math.sin(f * 0.7)], haR: [0.1 + k * 0.1 * Math.sin(f * 1.13 + 2), 1.25, 0.05 * k * Math.sin(f * 0.8 + 1)],
    };
  },
  lounge: (p, t) => { // leaning back on a couch, hands resting on the thighs
    const b = Math.sin(t * 1.2 + p.ph) * 0.014;
    return { y: 0.665, hips: [-0.3, 0, 0], spine: [-0.02, 0, 0], chest: [0.06 + b, 0, 0], neck: [0.16, 0, 0], thL: [-1.2, 0.16, 0.05], thR: [-1.2, -0.12, -0.04], shL: [1.22, 0, 0], shR: [1.36, 0, 0], ftL: [0.26, 0, 0], ftR: [0.14, 0, 0], uaL: [-0.2, 0.1, 0.16], uaR: [-0.2, -0.1, -0.16], faL: [-0.86, 0.25, -0.12], faR: [-0.86, -0.25, 0.12], haL: [0.25, -1.1, 0], haR: [0.25, 1.1, 0] };
  },
  give: (p, t) => ({ ...stand(p, t), uaR: [-0.95, -0.2, -0.05], faR: [-0.55, 0, 0], haR: [0.1, 0.9, 0], chest: [0.05, 0.08, 0] }),
  talk: (p, t) => ({ ...stand(p, t), uaR: [-0.35 + 0.08 * Math.sin(t * 2.1), -0.2, -0.14], faR: [-1.25 + 0.25 * Math.sin(t * 2.7), 0.2, 0.1], haR: [0, 0.8, 0], uaL: [-0.12, 0.1, 0.12], faL: [-0.55 + 0.1 * Math.sin(t * 1.9 + 1), 0, 0] }),
  counter: (p, t) => ({ ...stand(p, t), uaL: [-0.42, 0.1, 0.12], uaR: [-0.42, -0.1, -0.12], faL: [-1.08, 0.3, -0.2], faR: [-1.08, -0.3, 0.2], haL: [0.1 * p.typing * Math.sin(t * 9), -1.2, 0], haR: [0.1 * p.typing * Math.sin(t * 10 + 2), 1.2, 0], neck: [0.2, 0, 0] }),
  jump: () => ({ y: 0.98, spine: [0.1, 0, 0], uaL: [-0.5, 0, 0.5], uaR: [-0.5, 0, -0.5], faL: [-0.7, 0, 0], faR: [-0.7, 0, 0], thL: [-0.7, 0, 0], thR: [-0.15, 0, 0], shL: [1.0, 0, 0], shR: [0.5, 0, 0], ftL: [0.4, 0, 0], ftR: [0.4, 0, 0] }),
};
function gait(ph, A, K, arm, elbow, bob, lean) {
  const o = { y: 0.925 + bob * Math.cos(2 * ph), hips: [lean * 0.4, 0, 0], spine: [lean * 0.4, 0, 0], chest: [lean * 0.3, 0, 0], neck: [-lean * 0.7, 0, 0] };
  for (const [s, k] of [['L', 0], ['R', Math.PI]]) {
    const a = ph + k, sn = Math.sin(a), m = s === 'L' ? 1 : -1;
    o['th' + s] = [-(lean * 0.6 + 0.06 + A * sn), m * 0.03, m * 0.01];
    o['sh' + s] = [0.1 + K * Math.pow(Math.max(0, Math.cos(a + 0.35)), 2) + 0.12 * Math.max(0, Math.sin(a + 2.4)), 0, 0];
    o['ft' + s] = [0.02 - 0.2 * Math.max(0, sn) + 0.42 * Math.max(0, -Math.sin(a + 0.25)) ** 2, 0, 0];
    o['ua' + s] = [arm * Math.sin(a) * 0.95 + 0.04, 0, m * 0.1]; o['fa' + s] = [-elbow - 0.22 * Math.max(0, -sn), 0, 0];
  }
  o.hips[1] = -A * 0.14 * Math.sin(ph); o.chest[1] = A * 0.24 * Math.sin(ph); return o;
}
const BLEND = Object.keys(POSE), ZERO = [0, 0, 0];

export class Person {
  constructor(look) {
    this.look = look;
    const d = dims(look.fem), body = once('body-' + look.fem, () => bodyGeometry(look.fem)), head = once('head-' + look.fem, () => headGeometry(look.fem));
    const sk = new THREE.Color(look.skin), lip = sk.clone().lerp(new THREE.Color(look.fem ? '#a8443f' : '#9c5348'), look.fem ? 0.45 : 0.3);
    this.group = new THREE.Group(); this.bones = skeleton(d); this.scale = look.tall * (look.fem ? 0.965 : 1.01);
    const m = new THREE.SkinnedMesh(tint(body, { top: look.top, collar: look.collar || look.top, skin: sk, pant: look.pant, shoe: look.shoe, sole: '#d9d4c9' }), clothM);
    this.group.add(this.bones[0], m); this.group.updateMatrixWorld(true); m.bind(new THREE.Skeleton(this.bones)); this.group.scale.setScalar(this.scale);
    m.boundingSphere = new THREE.Sphere(new V3(0, 0.9, 0), 1.2); this.body = m;
    const H = new THREE.Group(); H.position.set(...HEAD); this.bones[B.head].add(H); this.head = H;
    const f = new THREE.Mesh(tint(head, { skin: sk, eye: '#f1ece6', iris: look.eyes, pupil: '#0d0a08', brow: look.hair, lip }), faceM), hr = new THREE.Mesh(hairGeo(look.style), hairM(look.hair));
    H.add(f, hr); this.parts = [m, f, hr];
    if (look.beard) { const b = new THREE.Mesh(beardGeo(), hairM(look.hair)); H.add(b); this.parts.push(b); }
    if (look.glasses) { const g = new THREE.Mesh(glassesGeo(), frameM); H.add(g); this.parts.push(g); }
    for (const o of this.parts) o.castShadow = o.receiveShadow = true;
    this.paper = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.297), paperM); this.paper.position.set(0, -0.13, 0.07); this.paper.rotation.set(0.2, Math.PI / 2, 0.15); this.paper.visible = false; this.bones[B.haR].add(this.paper);
    this.ph = Math.random() * 6; this.gait = 0; this.typing = 0; this.w = Object.fromEntries(BLEND.map((k) => [k, 0])); this.w.stand = 1; this.look2 = [0, 0]; this.lookTo = [0, 0];
  }
  // pose: which pose to ease towards; dist: metres moved since the last frame
  update(dt, t, pose, dist = 0, typing = 0, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * (pose === 'sit' || pose === 'lounge' || this.w.sit > 0.05 || this.w.lounge > 0.05 ? 6 : 11)); let sum = 0;
    for (const n of BLEND) { this.w[n] += ((n === pose ? 1 : 0) - this.w[n]) * k; if (this.w[n] < 0.004) this.w[n] = 0; sum += this.w[n]; }
    this.gait += (dist / mix(1.42, 2.5, this.w.run / sum)) * Math.PI * 2; this.typing += (typing - this.typing) * (snap ? 1 : Math.min(1, dt * 5));
    const P = BLEND.filter((n) => this.w[n]).map((n) => [POSE[n](this, t), this.w[n] / sum]);
    let y = 0, roll = 0; for (const [p, w] of P) { y += p.y * w; roll += (p.roll || 0) * w; }
    for (let i = 0; i < 2; i++) this.look2[i] += (this.lookTo[i] - this.look2[i]) * Math.min(1, dt * 4);
    for (const n of BONES) {
      let a = 0, b = 0, c = 0; for (const [p, w] of P) { const r = p[n] || ZERO; a += r[0] * w; b += r[1] * w; c += r[2] * w; }
      if (n === 'neck') { b += this.look2[0] * 0.4; a += this.look2[1] * 0.4; } if (n === 'head') { b += this.look2[0] * 0.6; a += this.look2[1] * 0.6; }
      this.bones[B[n]].rotation.set(a, b, c);
    }
    this.bones[0].position.y = y + 0.004; this.bones[0].rotation.z += roll;
  }
  shadows(on) { for (const o of this.parts) o.castShadow = on; }
  headPos(v = new V3()) { return this.head.getWorldPosition(v); }
  dispose() { this.parts[0].geometry.dispose(); this.parts[1].geometry.dispose(); this.body.skeleton.dispose(); }
}
