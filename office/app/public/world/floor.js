// The office floor itself: rooms, furniture, lamps, desks, plus what you can bump into and where people can walk.
// Local coordinates: the floor group sits in the tower (see city.js). x -30..30, z -14 (park side) .. 10 (Midtown side).
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three/jsm/geometries/RoundedBoxGeometry.js';
import { FLOOR, OZ, canvas as cv, tex, rnd, rr, pk, reseed } from './city.js';

export const CH = 3.7, HX = 30, ZN = -14, ZS = 10;
const V3 = THREE.Vector3;

// Where each department sits. N = park side, S = Midtown side.
export const PLAN = {
  sales: { x0: -30, x1: -18, side: 'N', color: '#b5673f' }, design: { x0: -18, x1: -6, side: 'N', color: '#8c6d9c' },
  build: { x0: 6, x1: 18, side: 'N', color: '#4f7a5d' }, content: { x0: 18, x1: 30, side: 'N', color: '#c08a3e' },
  qa: { x0: -30, x1: -18, side: 'S', color: '#b59a35' }, brand: { x0: -18, x1: -6, side: 'S', color: '#a64f4b' },
  money: { x0: 6, x1: 18, side: 'S', color: '#4b6f91' }, research: { x0: 18, x1: 30, side: 'S', color: '#6f8050' },
  front: { x0: -6, x1: 6, z0: 0, z1: 5.4, side: 'C', color: '#5d7482' }, lounge: { x0: -6, x1: 6, z0: -14, z1: -4, side: 'C', color: '#8a7a62' },
};
for (const r of Object.values(PLAN)) {
  if (r.side === 'N') Object.assign(r, { z0: ZN, z1: -4, door: -4, into: -1 }); if (r.side === 'S') Object.assign(r, { z0: 0, z1: ZS, door: 0, into: 1 });
  r.cx = (r.x0 + r.x1) / 2; r.cz = (r.z0 + r.z1) / 2;
}
PLAN.front.spawn = [0, 1.2, Math.PI]; PLAN.lounge.spawn = [0.2, -5.4, Math.PI];
export function roomAt(x, z) { for (const [id, r] of Object.entries(PLAN)) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return id; return null; }

export function buildFloor(opts) {
  reseed(41);
  const O = new THREE.Group(); O.position.set(0, FLOOR, OZ);
  const roof = new THREE.Group(); O.add(roof); // ceiling and lamps: hidden in the floor plan
  const solids = [], lampMats = [], lights = [], desks = {}, couches = [], speakers = [], ledM = new THREE.MeshBasicMaterial({ color: '#33302b' });

  // ---------- materials (cached, so the still parts can be merged into a few draws)
  const mats = new Map();
  const st = (color, roughness = 0.8, metalness = 0, x) => { const k = color + '|' + roughness + '|' + metalness; if (!x && mats.has(k)) return mats.get(k); const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...x }); if (!x) mats.set(k, m); return m; };
  const oak = st('#b98d5e', 0.5), wal = st('#6f4a2e', 0.48), blk = st('#1d1c1b', 0.45, 0.55), white = st('#f1ede5', 0.9), steel = st('#b9bbbc', 0.35, 0.8), leather = st('#8b5a34', 0.5), cream = st('#e5dccb', 0.95), green = st('#55664a', 0.9);
  const glass = new THREE.MeshStandardMaterial({ color: '#0c1212', transparent: true, opacity: 0.05, roughness: 0.02, envMapIntensity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const lampM = new THREE.MeshBasicMaterial({ color: '#ffe6bf' }); lampMats.push(lampM);

  // ---------- building blocks. Everything goes through add(), and is merged by material at the end.
  const still = new Map();
  const add = (g, m, x, y, z, p = O, ry = 0, rx = 0, rz = 0) => {
    const e = new THREE.Object3D(); e.position.set(x, y, z); e.rotation.set(rx, ry, rz); p.add(e); e.updateWorldMatrix(true, false);
    const root = p === roof ? roof : O, key = m.uuid + (root === roof ? 'r' : '');
    if (!still.has(key)) still.set(key, { m, root, list: [] }); still.get(key).list.push([g, e.matrixWorld.clone()]); p.remove(e); return e;
  };
  const bx = (w, h, d, m, x, y, z, p, ry, rx, rz) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p, ry, rx, rz);
  const rb = (w, h, d, m, x, y, z, p, r = 0.05, ry, rx) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z, p, ry, rx);
  const cy = (a, b, h, m, x, y, z, p, n = 20) => add(new THREE.CylinderGeometry(a, b, h, n), m, x, y, z, p);
  const at = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; O.add(g); g.updateWorldMatrix(true, false); return g; };
  // something solid: box on the floor, h tall; see: blocks sight; turned boxes become their outer rectangle
  const block = (x, z, w, d, h = 1, o = {}) => solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: o.y0 || 0, h, see: !!o.see });
  const blockIn = (g, x, z, w, d, h) => { const c = Math.abs(Math.cos(g.rotation.y)), s = Math.abs(Math.sin(g.rotation.y)), p = new V3(x, 0, z).applyAxisAngle(new V3(0, 1, 0), g.rotation.y).add(g.position); block(p.x, p.z, w * c + d * s, w * s + d * c, h); };
  const label = (t, w, h, o = {}) => {
    const c = cv(1024, Math.round(1024 * h / w), (g, a, b) => { g.fillStyle = o.c || '#fff'; let s = o.s || b * 0.62; g.textAlign = 'center'; g.textBaseline = 'middle'; do g.font = `${o.wt || 600} ${s}px Georgia`; while (g.measureText(t).width > a * 0.96 && (s -= 4) > 10); g.fillText(t, a / 2, b / 2); });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }));
  };
  const put = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; O.add(m); return m; };

  // ---------- shell
  const plank = cv(1024, 1024, (g) => {
    for (let r = 0; r < 12; r++) {
      let x = -rnd() * 400;
      while (x < 1024) {
        const w = rr(260, 520), h = 1024 / 12; g.fillStyle = `hsl(${rr(29, 34)} ${rr(30, 40)}% ${rr(51, 60)}%)`; g.fillRect(x, r * h, w, h); g.globalAlpha = 0.13;
        for (let i = 0; i < 16; i++) { g.strokeStyle = '#5b3c1e'; g.beginPath(); const y = r * h + rnd() * h; g.moveTo(x, y); g.bezierCurveTo(x + w / 3, y + rr(-6, 6), x + w / 1.5, y + rr(-6, 6), x + w, y); g.stroke(); }
        g.globalAlpha = 1; g.fillStyle = 'rgba(60,38,18,.5)'; g.fillRect(x, r * h, w, 1.6); g.fillRect(x, r * h, 1.6, h); x += w;
      }
    }
  });
  bx(HX * 2 + 0.6, 0.5, ZS - ZN + 0.6, st('#8f8a82', 0.9), 0, -0.26, -2);
  const wood = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, ZS - ZN), new THREE.MeshStandardMaterial({ color: '#d6cbbb', roughness: 0.4, map: tex(plank, 12, 9) })); wood.rotation.x = -Math.PI / 2; wood.position.set(0, 0.001, -2); wood.receiveShadow = true; O.add(wood);
  bx(HX * 2 + 0.6, 0.4, ZS - ZN + 0.6, st('#f6f3ec', 0.95), 0, CH + 0.2, -2, roof);
  for (let x = -HX; x <= HX + 0.01; x += 3) for (const z of [ZN, ZS]) bx(0.09, CH, 0.16, blk, x, CH / 2, z);
  for (let z = ZN; z <= ZS + 0.01; z += 3) for (const x of [-HX, HX]) bx(0.16, CH, 0.09, blk, x, CH / 2, z);
  for (const z of [ZN, ZS]) { bx(HX * 2, 0.12, 0.16, blk, 0, 0.06, z); bx(HX * 2, 0.16, 0.16, blk, 0, CH - 0.08, z); bx(HX * 2, CH, 0.02, glass, 0, CH / 2, z); block(0, z, HX * 2, 0.3, CH); }
  for (const x of [-HX, HX]) { bx(0.16, 0.12, 24, blk, x, 0.06, -2); bx(0.16, 0.16, 24, blk, x, CH - 0.08, -2); bx(0.02, CH, 24, glass, x, CH / 2, -2); block(x, -2, 0.3, 24, CH); }
  const brick = new THREE.MeshStandardMaterial({ color: '#efe3da', roughness: 1, map: tex(cv(512, 512, (g) => { g.fillStyle = '#cdbfb0'; g.fillRect(0, 0, 512, 512); for (let r = 0; r < 24; r++) for (let c = -1; c < 8; c++) { g.fillStyle = pk(['#b98a76', '#b08070', '#a87766', '#c49a86', '#9f6f60']); g.fillRect(c * 72 + (r % 2) * 36, r * 21.3, 68, 18.5); } }), 5, 2) });
  for (const x of [-18, -6, 6, 18]) for (const [a, b] of [[-14, -4], [0, 10]]) {
    bx(0.12, CH, b - a, Math.abs(x) === 6 ? brick : white, x, CH / 2, (a + b) / 2); block(x, (a + b) / 2, 0.14, b - a, CH, { see: true });
    for (const s of [-1, 1]) bx(0.02, 0.1, b - a, Math.abs(x) === 6 ? wal : st('#ddd6c9', 0.8), x + s * 0.07, 0.05, (a + b) / 2);
  }
  // black steel and glass fronts with a doorway and the room name on the glass
  for (const [id, r] of Object.entries(PLAN)) {
    if (r.side === 'C') continue;
    const z = r.door, side = -r.into, { x0, x1, cx: mid } = r, D = 0.85, h = 2.5;
    for (let x = x0; x <= x1 + 0.01; x += 1.2) if (Math.abs(x - mid) > D - 0.05) bx(0.05, CH, 0.06, blk, x, CH / 2, z);
    bx(x1 - x0, 0.06, 0.07, blk, mid, h, z); bx(x1 - x0, 0.1, 0.07, blk, mid, CH - 0.05, z); bx(D * 2, CH - h, 0.015, glass, mid, (CH + h) / 2, z);
    for (const s of [-1, 1]) { const w = (x1 - x0) / 2 - D, m = mid + s * (D + w / 2); bx(w, 0.08, 0.07, blk, m, 0.04, z); bx(w, 0.05, 0.06, blk, m, 0.95, z); bx(w, CH, 0.015, glass, m, CH / 2, z); bx(0.07, h, 0.09, blk, mid + s * D, h / 2, z); block(m, z, w, 0.12, CH); }
    const sx = mid + (side > 0 ? -1 : 1) * 3.1; put(label(opts.names[id] || id, 3.1, 0.42, { c: '#fbf7ee', s: 92 }), sx, 1.75, z + side * 0.05, side > 0 ? 0 : Math.PI); bx(1.5, 0.07, 0.02, st(r.color, 0.6), sx, 1.42, z + side * 0.05);
  }

  // ---------- furniture
  const leafG = (() => { const g = new THREE.PlaneGeometry(1, 1, 4, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, t = p.getY(i) + 0.5, w = Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.04)), 0.75) * (1 - t * 0.25); p.setXYZ(i, u * 0.5 * w, t - 0.12 * t * t, Math.abs(u) * 0.1 * w - 0.45 * t * t); } g.computeVertexNormals(); return g; })();
  const leaves = ['#3f6a35', '#4d7a3c', '#35592f'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, side: THREE.DoubleSide })), dry = st('#5b4630', 0.95), soil = st('#3a2b20', 1);
  const potM = [cream, st('#b5673f', 0.9), blk, st('#8f9488', 0.85)];
  const M4 = new THREE.Matrix4(), leaf = (x, y, z, yaw, tilt, w, l) => add(leafG.clone().applyMatrix4(M4.compose(new V3(), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')), new V3(w, l, l))), pk(leaves), x, y, z);
  function plant(x, z, h = 1.5) {
    const r = 0.13 + h * 0.045, ph = 0.24 + h * 0.08; cy(r, r * 0.76, ph, pk(potM), x, ph / 2, z, O, 26); cy(r * 0.9, r * 0.9, 0.02, soil, x, ph - 0.005, z); block(x, z, r * 2, r * 2, h * 0.8);
    const kind = h > 1.75 ? 'tree' : rnd() < 0.45 ? 'snake' : 'bush';
    if (kind === 'snake') for (let i = 0; i < 16; i++) { const a = i * 2.4, d = r * 0.6 * Math.sqrt(i / 16); leaf(x + Math.sin(a) * d, ph - 0.02, z + Math.cos(a) * d, a, rr(0.02, 0.2), 0.085, rr(0.5, 1) * h * 0.72); }
    else if (kind === 'bush') for (let i = 0; i < 34; i++) { const a = i * 2.4 + rr(-0.2, 0.2), q = i / 34, l = rr(0.34, 0.5) * h * 0.72, t = 0.35 + q * 1.15, s = rr(0.1, 0.42) * h * (1 - q * 0.5); add(new THREE.CylinderGeometry(0.005, 0.007, s, 5).translate(0, s / 2, 0), leaves[2], x, ph, z, O, a, t * 0.45); leaf(x + Math.sin(a) * Math.sin(t * 0.45) * s, ph + Math.cos(t * 0.45) * s, z + Math.cos(a) * Math.sin(t * 0.45) * s, a, t, l * 0.46, l); }
    else { const H = h * 0.62; add(new THREE.CylinderGeometry(0.018, 0.028, H, 8).translate(0, H / 2, 0), dry, x, ph, z, O, 0, 0.03); for (let i = 0; i < 46; i++) { const a = i * 2.4 + rr(-0.3, 0.3), q = i / 46, y = ph + H * (0.42 + q * 0.6), l = rr(0.2, 0.34) * (1.15 - q * 0.35); leaf(x + Math.sin(a) * 0.05, y, z + 0.03 * q + Math.cos(a) * 0.05, a, 1.15 - q * 0.75 + rr(-0.15, 0.15), l * 0.62, l * 1.25); } }
  }
  const screen = (kind) => tex(cv(256, 150, (g) => {
    const d = kind === 'code'; g.fillStyle = d ? '#1f2329' : '#f7f5f0'; g.fillRect(0, 0, 256, 150);
    if (d) for (let i = 0; i < 13; i++) { let x = 12 + pk([0, 12, 24]); for (let j = 0; j < 4; j++) { const w = rr(12, 48); g.fillStyle = pk(['#d8a26a', '#8fb58a', '#c9ccd1', '#7fa6c9']); g.fillRect(x, 10 + i * 10.5, w, 4); x += w + 6; } }
    else if (kind === 'chart') { g.fillStyle = '#d9d3c6'; g.fillRect(12, 12, 90, 8); for (let i = 0; i < 9; i++) { g.fillStyle = pk(['#5f7f95', '#c1784f']); const h = rr(20, 85); g.fillRect(16 + i * 25, 138 - h, 15, h); } }
    else { g.fillStyle = pk(['#42593c', '#2f4557', '#a8603f', '#d7b98c']); g.fillRect(10, 10, 236, 66); g.fillStyle = '#fff'; g.fillRect(24, 28, 90, 9); g.fillRect(24, 44, 60, 6); g.fillStyle = '#d4ccbd'; for (let i = 0; i < 3; i++) g.fillRect(10 + i * 80, 86, 74, 52); }
  }));
  // A desk with its chair. The person sits at the group origin and looks along local +z.
  function desk(room, x, z, ry, kind, o = {}) {
    const g = at(x, z, ry), scr = []; rb(1.6, 0.04, 0.78, oak, 0, 0.74, 0.62, g, 0.015);
    for (const s of [-1, 1]) { bx(0.04, 0.72, 0.05, blk, s * 0.74, 0.36, 0.32, g); bx(0.04, 0.72, 0.05, blk, s * 0.74, 0.36, 0.92, g); bx(0.04, 0.04, 0.6, blk, s * 0.74, 0.7, 0.62, g); }
    for (const s of kind === 'code' ? [-0.34, 0.34] : [0]) {
      rb(0.62, 0.37, 0.025, blk, s, 1.13, 0.84, g, 0.01, s * 0.3); cy(0.018, 0.018, 0.22, blk, s, 0.86, 0.87, g); cy(0.1, 0.1, 0.012, blk, s, 0.765, 0.87, g);
      const e = new THREE.Mesh(new THREE.PlaneGeometry(0.59, 0.34), new THREE.MeshBasicMaterial({ map: screen(kind), color: '#3a3b3c' })), p = g.localToWorld(new V3(s - Math.sin(s * 0.3) * 0.015, 1.13, 0.825)); O.worldToLocal(p); e.position.copy(p); e.rotation.y = ry + Math.PI + s * 0.3; O.add(e); scr.push(e.material);
    }
    rb(0.42, 0.015, 0.13, cream, 0, 0.768, 0.44, g, 0.006); rb(0.06, 0.025, 0.1, cream, 0.31, 0.77, 0.45, g, 0.012);
    if (rnd() < 0.6) { const m = pk([cream, green, leather]); cy(0.038, 0.034, 0.09, m, -0.55, 0.8, 0.5, g); add(new THREE.TorusGeometry(0.025, 0.006, 6, 14), m, -0.595, 0.8, 0.5, g); }
    if (rnd() < 0.5) for (let i = 0; i < 3; i++) bx(0.2, 0.022, 0.28, pk([leather, green, cream]), 0.6, 0.771 + i * 0.023, 0.65, g, rr(0.1, 0.4));
    if (rnd() < 0.4) { cy(0.05, 0.04, 0.08, pk(potM), 0.66, 0.8, 0.86, g); for (let i = 0; i < 7; i++) { const p = g.localToWorld(new V3(0.66, 0.83, 0.86)); O.worldToLocal(p); leaf(p.x, p.y, p.z, i * 2.4, rr(0.2, 0.9), 0.05, rr(0.1, 0.17)); } }
    const cM = pk([st('#3a3a3a', 0.85), st('#8c8474', 0.9), st('#5a6653', 0.9)]); rb(0.48, 0.07, 0.46, cM, 0, 0.415, -0.02, g, 0.03); rb(0.44, 0.5, 0.05, cM, 0, 0.8, -0.27, g, 0.025, 0, -0.1); bx(0.05, 0.22, 0.03, blk, 0, 0.5, -0.27, g); cy(0.025, 0.025, 0.28, steel, 0, 0.25, -0.02, g);
    for (let i = 0; i < 5; i++) { const a = i * 1.257; bx(0.035, 0.03, 0.27, steel, Math.sin(a) * 0.13, 0.09, -0.02 + Math.cos(a) * 0.13, g, a); cy(0.026, 0.026, 0.03, blk, Math.sin(a) * 0.25, 0.035, -0.02 + Math.cos(a) * 0.25, g, 10); }
    blockIn(g, 0, 0.62, 1.6, 0.78, 1.0); blockIn(g, 0, -0.05, 0.5, 0.5, 0.9);
    const w = (a, b) => { const p = new V3(a, 0, b).applyAxisAngle(new V3(0, 1, 0), ry); return [x + p.x, z + p.z]; };
    (desks[room] ||= []).push({ x, z, ry, pose: 'sit', seat: w(0, -0.03), stand: w(0.62, -0.3), visit: w(-0.72, -0.32), screens: scr, kind, ...o });
  }
  const rug = (x, z, w, d, c1, c2) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), new THREE.MeshStandardMaterial({ roughness: 1, map: tex(cv(512, 512, (g) => { g.fillStyle = c1; g.fillRect(0, 0, 512, 512); g.strokeStyle = c2; g.lineWidth = 8; g.strokeRect(26, 26, 460, 460); g.lineWidth = 3; g.strokeRect(46, 46, 420, 420); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},.06)`; g.fillRect(rnd() * 512, rnd() * 512, 3, 2); } })) })); m.position.set(x, 0.012, z); m.receiveShadow = true; O.add(m); };
  const bookC = ['#8a4f3d', '#31445c', '#d9cfbb', '#55664a', '#b78d52', '#3b3b40', '#a9b4b8'];
  const shelf = (x, z, w, ry) => {
    const g = at(x, z, ry); for (let i = 0; i < 6; i++) bx(w, 0.035, 0.32, wal, 0, 0.12 + i * 0.46, 0, g); for (const s of [-1, 1]) bx(0.04, 2.5, 0.32, wal, s * w / 2, 1.25, 0, g); bx(w, 2.5, 0.02, wal, 0, 1.25, -0.16, g); blockIn(g, 0, 0, w, 0.36, 2.5);
    for (let i = 0; i < 5; i++) { let a = -w / 2 + 0.06; while (a < w / 2 - 0.15) { if (rnd() < 0.16) { a += rr(0.1, 0.35); continue; } const t = rr(0.025, 0.06), h = rr(0.22, 0.36); bx(t, h, 0.22, st(pk(bookC), 0.9), a + t / 2, 0.14 + i * 0.46 + h / 2, 0, g); a += t + 0.004; } }
  };
  const board = (x, y, z, w, h, ry, f) => { bx(w + 0.06, h + 0.06, 0.03, blk, x, y, z, O, ry); const e = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ roughness: 0.6, map: tex(cv(1024, Math.round(1024 * h / w), f)) })); e.receiveShadow = true; put(e, x + Math.sin(ry) * 0.02, y, z + Math.cos(ry) * 0.02, ry); };
  const sofa = (x, z, ry, m, w = 2.1) => { const g = at(x, z, ry); rb(w, 0.26, 0.9, m, 0, 0.3, 0, g, 0.07); rb(w, 0.5, 0.24, m, 0, 0.62, -0.36, g, 0.09); for (const s of [-1, 1]) { rb(0.2, 0.42, 0.9, m, s * (w / 2 - 0.1), 0.44, 0, g, 0.08); rb(w / 2 - 0.22, 0.16, 0.64, m, s * (w / 4 - 0.05), 0.48, 0.08, g, 0.06); cy(0.02, 0.014, 0.18, wal, s * (w / 2 - 0.15), 0.09, 0.32, g); } blockIn(g, 0, 0, w, 0.94, 0.85);
    const w2 = (a, b) => { const p = new V3(a, 0, b).applyAxisAngle(new V3(0, 1, 0), ry); return [x + p.x, z + p.z]; }; for (const s of w > 1.5 ? [-1, 1] : [0]) couches.push({ seat: w2(s * (w / 4 - 0.05), 0.1), front: w2(s * (w / 4 - 0.05), 0.84), ry }); };
  // a speaker looking along local +z: on the wall, or standing on the floor
  const speaker = (x, y, z, ry, stands) => { const g = at(x, z, ry), h = stands ? 1.02 : 0.42, w = stands ? 0.26 : 0.25, cone = st('#4a463f', 0.55), q = (r, t, m, yy, zz) => add(new THREE.CylinderGeometry(r, r * 0.92, t, 28), m, 0, yy, zz, g, 0, N0 / 2); rb(w, h, 0.22, blk, 0, y, 0, g, 0.018); for (const [r, yy] of stands ? [[0.095, -0.22], [0.095, 0.02], [0.065, 0.24], [0.03, 0.39]] : [[0.088, -0.07], [0.035, 0.12]]) { q(r, 0.014, cone, y + yy, 0.112); q(r * 0.42, 0.02, steel, y + yy, 0.114); } bx(0.022, 0.006, 0.004, ledM, 0, y - h / 2 + 0.035, 0.112, g); if (stands) blockIn(g, 0, 0, w, 0.24, h); speakers.push([x, y + 0.1, z]); };
  const N0 = Math.PI;
  const round = (x, z, r, m, h = 0.74) => { cy(r, r, 0.045, m, x, h, z, O, 40); cy(0.05, 0.05, h - 0.02, blk, x, h / 2, z); cy(r * 0.45, r * 0.5, 0.02, blk, x, 0.012, z, O, 30); block(x, z, r * 1.6, r * 1.6, h); };
  const pend = (x, z, y = 2.45, r = 0.24) => { add(new THREE.SphereGeometry(r, 26, 14, 0, 7, 0, 1.57), st('#2a2723', 0.5, 0.3, { side: THREE.DoubleSide }), x, y, z, roof); add(new THREE.SphereGeometry(r * 0.42, 16, 12), lampM, x, y + 0.03, z, roof); cy(0.006, 0.006, CH - y - r, blk, x, (CH + y + r) / 2, z, roof); };

  // ---------- rooms
  const N = Math.PI;
  // Sales
  for (const [x, z] of [[-26.5, -10.6], [-24, -10.6], [-21.5, -10.6], [-26.5, -7.4], [-24, -7.4], [-21.5, -7.4]]) desk('sales', x, z, N, 'chart');
  board(-18.1, 1.75, -9, 3.6, 1.6, -N / 2, (g, w, h) => { g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, w, h); g.font = '600 34px Segoe UI'; ['New', 'Sent', 'Replied', 'Won'].forEach((t, i) => { g.fillStyle = '#3b3b40'; g.fillText(t, 40 + i * 250, 56); for (let j = 0; j < 4 - i; j++) { g.fillStyle = pk(['#f3d77a', '#f0b08a', '#b9d3b0', '#a9c9dd']); g.fillRect(36 + i * 250, 84 + j * 88, 170, 72); } }); });
  // Design
  rug(-12, -10, 6.5, 4.4, '#c9bda6', '#7b5f7f'); for (const x of [-14.8, -12.2, -9.6]) desk('design', x, -10.9, N, 'site');
  rb(3, 0.06, 1.2, oak, -12, 0.92, -7.3, O, 0.02); for (const s of [-1, 1]) bx(0.08, 0.9, 1, blk, -12 + s * 1.3, 0.45, -7.3); block(-12, -7.3, 3, 1.2, 0.95);
  for (let i = 0; i < 9; i++) bx(rr(0.2, 0.4), 0.008, rr(0.2, 0.42), st(pk(['#f5f1e6', '#d7b98c', '#8c6d9c', '#42593c', '#c1784f']), 0.9), -12 + rr(-1.2, 1.2), 0.956 + i * 0.001, -7.3 + rr(-0.4, 0.4), O, rr(-0.4, 0.4));
  board(-17.9, 1.75, -9, 5.4, 1.9, N / 2, (g, w, h) => { g.fillStyle = '#c9a77b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) { const x = 20 + (i % 7) * 142, y = 18 + ((i / 7) | 0) * 118, a = rr(90, 126), b = rr(74, 104); g.fillStyle = '#fff'; g.fillRect(x, y, a, b); g.fillStyle = pk(['#42593c', '#2f4557', '#a8603f', '#8c6d9c', '#d7b98c', '#5f7f95']); g.fillRect(x + 6, y + 6, a - 12, b * 0.55); } });
  // Build
  for (const x of [8.4, 11, 13.6]) desk('build', x, -10.9, N, 'code'); desk('build', 8.6, -7.2, N, 'code');
  rb(0.8, 2, 0.9, blk, 17.3, 1, -5.3, O, 0.02); block(17.3, -5.3, 0.8, 0.9, 2); const led = [new THREE.MeshBasicMaterial({ color: '#8fce9a' }), new THREE.MeshBasicMaterial({ color: '#e6c277' })]; for (let i = 0; i < 14; i++) bx(0.01, 0.03, 0.5, pk(led), 16.89, 0.3 + i * 0.12, -5.3); sofa(14.6, -5.1, N, green);
  // SEO & content
  for (const x of [20.4, 23, 25.6, 28.1]) desk('content', x, -10.9, N, 'chart'); shelf(18.3, -8, 4, N / 2); round(27, -6.6, 0.55, oak);
  // QA
  for (const x of [-27.6, -24.6, -21.6]) desk('qa', x, 6.9, 0, 'site'); desk('qa', -27.6, 3.2, 0, 'site'); desk('qa', -21.8, 3.2, 0, 'site');
  rb(0.8, 0.05, 4.4, oak, -18.6, 0.95, 5.4, O, 0.01); for (const z of [3.5, 7.3]) bx(0.7, 0.92, 0.06, blk, -18.6, 0.46, z); block(-18.6, 5.4, 0.8, 4.4, 1); for (let i = 0; i < 8; i++) bx(0.012, i % 3 ? 0.17 : 0.25, i % 3 ? 0.085 : 0.34, blk, -18.6, 1.08, 3.5 + i * 0.54, O, 0, 0, -0.2);
  // Marketing, finance, research
  for (const x of [-15, -12, -9]) desk('brand', x, 6.9, 0, 'site'); rug(-14.4, 2.9, 4.4, 2.8, '#d9cdb8', '#a64f4b'); sofa(-15.2, 1.7, 0, st('#a64f4b', 0.95)); round(-15.2, 3.2, 0.42, wal, 0.42);
  for (const x of [8.2, 11, 13.8, 16.4]) desk('money', x, 6.9, 0, 'chart'); desk('money', 8.2, 3.1, 0, 'chart'); round(15.2, 2.9, 0.8, wal);
  shelf(29.7, 5, 6, -N / 2); shelf(18.3, 5.4, 6, N / 2); desk('research', 22, 6.6, 0, 'site'); desk('research', 26, 6.6, 0, 'site'); rug(20.8, 2.6, 3.6, 2.8, '#7f8a66', '#e5dccb'); sofa(20.8, 1.7, 0, leather, 1.9);
  for (const [x, z] of [[24, 4.4], [27.8, 3.2], [20.2, 4.6], [28, 8.6]]) (desks.research).push({ spare: () => desk('research', x, z, 0, 'site') });
  // Lounge, reception and lift core
  bx(12, CH, 0.3, wal, 0, CH / 2, 5.6); for (let x = -5.9; x <= 5.9; x += 0.16) bx(0.07, CH, 0.07, wal, x, CH / 2, 5.42); block(0, 7.7, 12, 4.5, CH, { see: true });
  put(label(opts.studio || 'Your Studio', 4.6, 0.9, { c: '#f3e8d2', wt: 400, s: 170 }), 0, 2.35, 5.36, N);
  for (const s of [-1, 1]) { bx(2.1, 2.5, 0.06, steel, s * 4.4, 1.25, 5.33); bx(0.02, 2.5, 0.07, blk, s * 4.4, 1.25, 5.32); bx(0.09, 0.14, 0.02, blk, s * 3.15, 1.15, 5.35); }
  rb(4.6, 1.06, 0.7, st('#ece7dd', 0.35), 0, 0.53, 2.9, O, 0.04); rb(4.8, 0.05, 0.9, wal, 0, 1.085, 2.9, O, 0.02); block(0, 2.9, 4.8, 0.9, 1.1);
  for (const x of [-1.2, 1.2]) { // laptops on the counter
    rb(0.34, 0.016, 0.23, steel, x, 1.12, 3.02, O, 0.006); rb(0.34, 0.22, 0.012, steel, x, 1.225, 2.88, O, 0.006, 0, 0.18);
    const e = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.19), new THREE.MeshBasicMaterial({ map: screen('chart'), color: '#3a3b3c' })); e.position.set(x, 1.226, 2.889); e.rotation.x = 0.18; O.add(e);
    (desks.front ||= []).push({ x, z: 3.62, ry: N, pose: 'counter', seat: [x, 3.6], stand: [x, 3.85], visit: [x + 0.1, 1.95], visitRy: 0, screens: [e.material], kind: 'chart' });
  }
  rug(0, -9.6, 7.4, 5.4, '#d8ccb6', '#3d4c52'); sofa(-2.7, -9.7, N / 2, leather, 2.3); sofa(2.9, -10.6, -N / 2, cream, 1.1); sofa(2.9, -8.8, -N / 2, cream, 1.1); cy(0.65, 0.65, 0.05, wal, 0.1, 0.4, -9.7, O, 40); cy(0.3, 0.36, 0.36, wal, 0.1, 0.19, -9.7, O, 30); block(0.1, -9.7, 1.1, 1.1, 0.42);
  cy(0.05, 0.04, 0.16, cream, 0.2, 0.5, -9.6); bx(0.3, 0.03, 0.22, green, -0.15, 0.44, -9.85, O, 0.4); for (let i = 0; i < 3; i++) bx(0.26, 0.03, 0.19, pk([leather, green, cream]), 0.35, 0.44 + i * 0.032, -9.5, O, rr(0, 0.6));
  const art = (x, y, z, w, h, ry, cols) => board(x, y, z, w, h, ry, (g, a, b) => { g.fillStyle = '#f4efe4'; g.fillRect(0, 0, a, b); g.fillStyle = cols[0]; g.fillRect(a * 0.12, b * 0.12, a * 0.76, b * 0.76); g.fillStyle = cols[1]; g.beginPath(); g.arc(a * 0.58, b * 0.42, a * 0.2, 0, 7); g.fill(); g.fillStyle = cols[2]; g.fillRect(a * 0.12, b * 0.62, a * 0.76, b * 0.26); });
  art(-5.9, 1.95, -9.7, 1.5, 1.9, N / 2, ['#d9c5a0', '#b5673f', '#31445c']); art(-5.9, 1.95, -7.6, 1.1, 1.4, N / 2, ['#55664a', '#e5dccb', '#2f3d2c']); art(5.9, 1.95, -9.7, 2.2, 1.5, -N / 2, ['#c9d3d6', '#f3e8d2', '#4b6f91']);
  art(-5.9, 1.95, 2.6, 1.6, 1.2, N / 2, ['#c9b48f', '#55664a', '#8a4f3d']); art(5.9, 1.95, 2.6, 1.6, 1.2, -N / 2, ['#b9c3bd', '#d9a05f', '#31445c']); art(17.9, 1.9, -9, 1.8, 1.3, -N / 2, ['#dfd6c4', '#4f7a5d', '#23262d']); art(6.1, 1.9, 5, 1.9, 1.3, N / 2, ['#e0d8c8', '#4b6f91', '#c08a3e']); art(-6.1, 1.9, 5, 1.9, 1.3, -N / 2, ['#e7d9c9', '#a64f4b', '#3b3b40']);
  shelf(5.78, -6.2, 2.6, -N / 2); cy(0.16, 0.16, 0.02, blk, -2.6, 0.02, -11.6); cy(0.012, 0.012, 1.6, blk, -2.6, 0.8, -11.6); const shade = st('#f3e6cd', 0.9, 0, { emissive: '#ffdca8', emissiveIntensity: 0.6 }); cy(0.14, 0.2, 0.24, shade, -2.6, 1.68, -11.6); block(-2.6, -11.6, 0.3, 0.3, 1.8); round(2.9, -7.6, 0.3, oak, 0.5);
  for (const [x, z, h] of [[-2.6, -13.3, 1.4], [3.4, -13.3, 1.3], [-5.3, -13.2, 2.3], [5.3, -13.2, 2], [-5.4, -4.9, 1.6], [5.3, 1.1, 1.9], [-5.3, 1.1, 1.8], [-17.3, -13.2, 1.9], [-29.2, -1, 2], [29.2, -1, 2], [-6.8, -13.2, 1.6], [6.8, -13.2, 1.8], [-18.8, -13.2, 1.5], [17.2, -13.2, 1.5], [29.2, -4.8, 1.6], [-29.1, 9, 1.5], [-6.8, 9.2, 1.4], [6.8, 9.2, 1.5], [-29.3, -4.9, 1.8], [28.9, 0.8, 1.5], [17.3, 0.8, 1.4]]) plant(x, z, h);

  // ---------- speakers: two standing in the lounge, one on a wall of every room
  speaker(-4.15, 0.52, -13.35, 0, true); speaker(4.35, 0.52, -13.35, 0, true);
  for (const [x, z, d] of [[-18.28, -12.4, -1], [-17.72, -12.4, 1], [6.28, -12.4, 1], [18.28, -12.4, 1], [-18.28, 9, -1], [-17.72, 9, 1], [6.28, 8.6, 1], [18.28, 9, 1], [-5.72, 4.4, 1], [5.72, 4.4, -1]]) speaker(x, 2.75, z, d * N / 2);

  // ---------- ceiling lights
  const bar = (w, x, z) => bx(w, 0.05, 0.09, lampM, x, CH - 0.26, z, roof);
  for (let x = -27; x <= 27; x += 3) bar(1.9, x, -2); for (const x of [-27, -24, -21, -15, -12, -9, 9, 12, 15, 21, 24, 27]) { bar(1.6, x, -9); bar(1.6, x, 5); }
  for (let x = -5.6; x < 5.8; x += 0.4) bx(0.06, 0.16, 9.4, oak, x, CH - 0.1, -9, roof);
  for (const x of [-1.5, 0, 1.5]) pend(x, 2.9, 2.35, 0.2); pend(-1.1, -9.7, 2.3, 0.3); pend(1.2, -9.7, 2.5, 0.3); pend(-13, -7.3, 2.1, 0.26); pend(-11, -7.3, 2.1, 0.26); pend(15.2, 2.9, 2.2, 0.26); pend(27, -6.6, 2.2, 0.22);
  for (const [x, z, i] of [[0, -8.5, 1], [0, 1.5, 1], [-12, -9, 1], [-24, -9, 1], [12, -9, 0.85], [24, -9, 0.85], [-12, 5, 1], [-24, 5, 1], [12, 5, 0.85], [24, 5, 0.85], [-14, -2, 0.8], [14, -2, 0.8]]) { const l = new THREE.PointLight('#ffdcae', 1, 16, 1.7); l.position.set(x, 3.05, z); l.userData.k = i; O.add(l); lights.push(l); }

  // ---------- merge the still parts
  const inv = new THREE.Matrix4();
  function bake() {
    for (const { m, root, list } of still.values()) {
      let n = 0; const gs = list.map(([g, w]) => { const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(w); n += q.attributes.position.count; return q; });
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let i = 0;
      for (const q of gs) { pos.set(q.attributes.position.array, i * 3); nor.set(q.attributes.normal.array, i * 3); if (q.attributes.uv) uv.set(q.attributes.uv.array, i * 2); i += q.attributes.position.count; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      root.updateWorldMatrix(true, false); g.applyMatrix4(inv.copy(root.matrixWorld).invert());
      const e = new THREE.Mesh(g, m), solid = !m.transparent && !m.isMeshBasicMaterial; e.castShadow = solid; e.receiveShadow = solid; root.add(e);
    }
    still.clear();
  }
  bake();

  function setMood(M) {
    lampM.color.set('#ffe6bf').multiplyScalar(M.lamps * 1.1 + 0.6); shade.emissiveIntensity = M.lamps * 0.8;
    for (const l of lights) l.intensity = 10.5 * M.lamps * l.userData.k;
  }
  // an extra desk when more agents join than the office has seats for
  function seats(room, n) {
    const list = desks[room] || (desks[room] = []);
    for (let i = 0; i < list.length && list.filter((d) => !d.spare).length < n; i++) if (list[i].spare) { const { spare } = list.splice(i--, 1)[0]; spare(); bake(); }
    return list.filter((d) => !d.spare);
  }
  return { group: O, roof, solids, setMood, seats, couches, speakers, speakerLed: ledM, nav: navigator_(solids) };
}

// ---------------------------------------------------------------- walking: bumping into things and finding a way
const CELL = 0.2, NX = Math.round(HX * 2 / CELL), NZ = Math.round((ZS - ZN) / CELL), RAD = 0.27;
function navigator_(solids) {
  let grid = null, count = -1;
  const build = () => {
    grid = new Uint8Array(NX * NZ); count = solids.length;
    for (const s of solids) for (let k = Math.max(0, Math.floor((s.z0 - RAD - ZN) / CELL)); k < Math.min(NZ, Math.ceil((s.z1 + RAD - ZN) / CELL)); k++) for (let i = Math.max(0, Math.floor((s.x0 - RAD + HX) / CELL)); i < Math.min(NX, Math.ceil((s.x1 + RAD + HX) / CELL)); i++) {
      const x = -HX + (i + 0.5) * CELL, z = ZN + (k + 0.5) * CELL, dx = Math.max(s.x0 - x, 0, x - s.x1), dz = Math.max(s.z0 - z, 0, z - s.z1);
      if (dx * dx + dz * dz < RAD * RAD) grid[k * NX + i] = 1;
    }
  };
  const ready = () => { if (count !== solids.length) build(); };
  const cell = (x, z) => [Math.min(NX - 1, Math.max(0, Math.floor((x + HX) / CELL))), Math.min(NZ - 1, Math.max(0, Math.floor((z - ZN) / CELL)))];
  const free = (x, z) => { const [i, k] = cell(x, z); return !grid[k * NX + i]; };
  const nearest = ([i, k]) => { if (!grid[k * NX + i]) return [i, k]; for (let r = 1; r < 14; r++) { let best = null, bd = 1e9; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const u = i + a, v = k + b; if (u < 0 || v < 0 || u >= NX || v >= NZ || grid[v * NX + u]) continue; const d = a * a + b * b; if (d < bd) { bd = d; best = [u, v]; } } if (best) return best; } return [i, k]; };
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1); for (let i = 1; i < n; i++) if (!free(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
  function path(from, to) { // A* on the grid, then straightened
    ready(); const S = nearest(cell(...from)), T = nearest(cell(...to)), s = S[1] * NX + S[0], t = T[1] * NX + T[0], g = new Float64Array(NX * NZ).fill(1e9), done = new Uint8Array(NX * NZ), prev = new Int32Array(NX * NZ).fill(-1), heap = [];
    const push = (f, n) => { heap.push([f, n]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r[1]; };
    g[s] = 0; push(0, s);
    while (heap.length) {
      const n = pop(); if (n === t) break; if (done[n]) continue; done[n] = 1; const i = n % NX, k = (n / NX) | 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue; const u = i + a, v = k + b, m = v * NX + u; if (u < 0 || v < 0 || u >= NX || v >= NZ || grid[m] || done[m] || (a && b && (grid[k * NX + u] || grid[v * NX + i]))) continue;
        const c = g[n] + (a && b ? 1.414 : 1); if (c < g[m]) { g[m] = c; prev[m] = n; push(c + Math.hypot(u - T[0], v - T[1]), m); }
      }
    }
    if (prev[t] < 0 && t !== s) return [to]; // no way through: go straight rather than get stuck
    const pts = []; for (let n = t; n >= 0; n = prev[n]) pts.push([-HX + ((n % NX) + 0.5) * CELL, ZN + (((n / NX) | 0) + 0.5) * CELL]); pts.reverse();
    const out = []; let i = 0; while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !clear(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
    out.push(to); return out;
  }
  function slide(p, r = 0.3, y = 0) { // push a circle out of everything solid
    for (let pass = 0; pass < 2; pass++) for (const s of solids) {
      if (y > s.h) continue; const x = Math.max(s.x0, Math.min(p.x, s.x1)), z = Math.max(s.z0, Math.min(p.z, s.z1)), dx = p.x - x, dz = p.z - z, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = x + dx / d * r; p.z = z + dz / d * r; } else { const l = p.x - s.x0, q = s.x1 - p.x, u = p.z - s.z0, w = s.z1 - p.z, m = Math.min(l, q, u, w); if (m === l) p.x = s.x0 - r; else if (m === q) p.x = s.x1 + r; else if (m === u) p.z = s.z0 - r; else p.z = s.z1 + r; }
    }
    p.x = Math.max(-HX + 0.4, Math.min(HX - 0.4, p.x)); p.z = Math.max(ZN + 0.4, Math.min(ZS - 0.4, p.z)); return p;
  }
  function ray(a, b, see) { // first thing hit between two points (0..1), 1 = nothing. see: only what blocks sight
    let best = 1; const d = [b.x - a.x, b.y - a.y, b.z - a.z];
    for (const s of solids) {
      if (see && !s.see) continue; let t0 = 0, t1 = best, ok = true;
      for (const [o, v, lo, hi] of [[a.x, d[0], s.x0, s.x1], [a.y, d[1], s.y0, s.h], [a.z, d[2], s.z0, s.z1]]) { if (Math.abs(v) < 1e-7) { if (o < lo || o > hi) { ok = false; break; } } else { let p = (lo - o) / v, q = (hi - o) / v; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) { ok = false; break; } } }
      if (ok && t0 < best && t0 > 0) best = t0;
    }
    return best;
  }
  return { path, slide, ray, free: (x, z) => { ready(); return free(x, z); } };
}
