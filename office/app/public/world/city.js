// Manhattan around the office: real building footprints and heights (NYC Open Data) and
// Central Park's real lakes, lawns and paths (© OpenStreetMap contributors, ODbL).
// Units are metres. x = east, -z = uptown. The office tower stands on Central Park South.
import * as THREE from 'three';

export const FLOOR = 190;   // height of the office floor
export const OZ = -22;      // where the tower stands
const V3 = THREE.Vector3;

export const MOODS = {
  day: { sun: [-0.45, 0.62, 0.62], sunC: '#fff1dc', sunI: 3.4, top: '#2f6fb4', mid: '#8fbbdd', hor: '#e3ebee', fog: '#b9cfdd', fogD: 0.0001, hemi: '#dbe8f5', amb: 1.0, env: 0.38, lamps: 0.7, win: 0, exp: 0.94, bloom: 0.1, water: '#5f7d8d', lake: '#7fa3b8', stars: 0 },
  sunset: { sun: [-1, 0.2, -0.1], sunC: '#ffb46b', sunI: 6.2, top: '#4a6a97', mid: '#d9a98c', hor: '#ffcf94', fog: '#e9b98f', fogD: 0.00012, hemi: '#cbb8c4', amb: 0.75, env: 0.38, lamps: 1.4, win: 0.35, exp: 0.94, bloom: 0.12, water: '#7d7c86', lake: '#b89480', stars: 0 },
  night: { sun: [0.5, 0.6, -0.5], sunC: '#8fa8d8', sunI: 0.28, top: '#070b16', mid: '#131c30', hor: '#3a3a4c', fog: '#1d2333', fogD: 0.00018, hemi: '#8ea2c8', amb: 0.13, env: 0.16, lamps: 2.5, win: 1.0, exp: 1.06, bloom: 0.26, water: '#0c1420', lake: '#101b2a', stars: 1 },
};

// Which light New York has right now (simple solar formula; New York is fixed, so this needs no internet).
export function newYorkMood(date = new Date()) {
  const day = Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5);
  const decl = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365) * Math.PI / 180, lat = 40.77 * Math.PI / 180;
  const solar = date.getUTCHours() + date.getUTCMinutes() / 60 - 73.98 / 15;
  const alt = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos((solar - 12) * 15 * Math.PI / 180)) * 180 / Math.PI;
  return alt > 10 ? 'day' : alt > -5 ? 'sunset' : 'night';
}

let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const rr = (a, b) => a + rnd() * (b - a);
export const pk = (a) => a[Math.floor(rnd() * a.length)];
export const reseed = (n) => { seed = n; };
export const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
export const tex = (c, rx, ry) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rx) t.repeat.set(rx, ry); t.anisotropy = 8; return t; };
const std = (color, roughness = 0.8, metalness = 0, x = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...x });

export function facade(kind, night) {
  return canvas(512, 512, (g) => {
    g.fillStyle = night ? '#000' : kind === 2 ? '#a3b3bc' : '#fff'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const l = rnd();
      if (night) g.fillStyle = l < 0.22 ? pk(['#e0a860', '#f0c48c', '#b97f3e', '#b9c4d8', '#7a5a34']) : '#05070b';
      else g.fillStyle = kind === 2 ? pk(['#6f8796', '#7b93a1', '#677f8e', '#8aa0ac']) : pk(['#3c4852', '#4b5963', '#33404a', '#6d7d88']);
      const [w, h, ox, oy] = kind === 0 ? [28, 36, 18, 14] : kind === 1 ? [56, 32, 4, 16] : [58, 54, 3, 4];
      g.fillRect(x * 64 + ox, y * 64 + oy, w, h);
      if (!night && kind === 0) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x * 64 + ox - 3, y * 64 + oy + h, w + 6, 4); } // window sill
    }
  });
}

const shape = (f) => { const s = []; for (let i = 0; i < f.length; i += 2) s.push(new THREE.Vector2(f[i], f[i + 1])); return s; };
function flat(f) { const g = new THREE.ShapeGeometry(new THREE.Shape(shape(f).map((v) => new THREE.Vector2(v.x, -v.y)))); g.rotateX(-Math.PI / 2); return g; }

export async function buildCity() {
  const map = await (await fetch('data/manhattan.json')).json();
  reseed(7);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#b9cfdd', 0.0001);
  const windows = [], far = new V3(0, 0, -650);

  // Sky
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, s: { value: new V3(0, 1, 0) }, sc: { value: new THREE.Color() }, n: { value: 1 }, st: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 a,b,c,s,sc;uniform float n,st,t;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
      float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 k=mix(c,b,smoothstep(0.,.16,y));k=mix(k,a,smoothstep(.1,.75,y));
        float g=max(dot(v,s),0.);k+=sc*(pow(g,9.)*.22+pow(g,600.)*2.)*n;
        vec2 p=v.xz/(y+.12)*1.5+t*.004;float f=0.,w=.5;for(int i=0;i<5;i++){f+=w*N(p);p*=2.1;w*=.5;}
        float cl=smoothstep(.5,.85,f)*smoothstep(.02,.2,y);
        k=mix(k,mix(vec3(1.),sc,.35)*(n>.5?1.05:.05),cl*.62);
        vec2 q=v.xz/(y+.3)*130.;float r=h(floor(q));k+=st*(1.-cl)*smoothstep(.05,.3,y)*step(.9965,r)*smoothstep(.45,.0,length(fract(q)-.5))*vec3(.9,.95,1.)*fract(r*917.);
        gl_FragColor=vec4(k,1.);}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(11000, 48, 24), sky); dome.frustumCulled = false; scene.add(dome);

  const sun = new THREE.DirectionalLight('#fff', 1), hemi = new THREE.HemisphereLight('#fff', '#8d7a60', 1);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.autoUpdate = false; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 2;
  Object.assign(sun.shadow.camera, { left: -1300, right: 1300, top: 1300, bottom: -1300, near: 1, far: 5200 });
  sun.target.position.copy(far); scene.add(sun, sun.target, hemi);

  // Buildings
  const pal = ['#c9b79c', '#b8a68c', '#d8cdb8', '#a58f78', '#9c6b55', '#8d5d4a', '#cfc6ba', '#b3aca2', '#e0d6c4', '#a89c8d'].map((c) => new THREE.Color(c));
  const gl = ['#dfe9ee', '#c5d5df', '#b7c7cf', '#e8eef0'].map((c) => new THREE.Color(c));
  const b = [0, 1, 2].map(() => ({ p: [], u: [], c: [] })), roof = { p: [], c: [] }, box = [];
  for (const f of map.city) {
    const h = f[0], s = shape(f.slice(1));
    let cx = 0, cz = 0; s.forEach((v) => { cx += v.x / s.length; cz += v.y / s.length; });
    if (Math.abs(cx) < 44 && cz > -60 && cz < 2) continue; // our own lot
    const a = THREE.ShapeUtils.area(s); if (Math.abs(a) < 25) continue; if (a < 0) s.reverse();
    const k = h > 140 ? (rnd() < 0.65 ? 2 : 1) : h > 70 ? pk([0, 0, 1, 2]) : pk([0, 0, 0, 0, 1]), B = b[k];
    const col = (k === 2 ? pk(gl) : pk(pal)).clone().multiplyScalar(rr(0.82, 1.08)), lo = col.clone().multiplyScalar(0.5); let d = 0;
    for (let i = 0; i < s.length; i++) {
      const p = s[i], q = s[(i + 1) % s.length], L = p.distanceTo(q), u0 = d / 28, u1 = (d + L) / 28, v1 = h / 28; d += L;
      B.p.push(p.x, 0, p.y, p.x, h, p.y, q.x, h, q.y, p.x, 0, p.y, q.x, h, q.y, q.x, 0, q.y);
      B.u.push(u0, 0, u0, v1, u1, v1, u0, 0, u1, v1, u1, 0);
      for (const t of [lo, col, col, lo, col, lo]) B.c.push(t.r, t.g, t.b);
    }
    const rc = new THREE.Color(pk(['#8b8883', '#a39e96', '#6f6d6a', '#b7b1a6']));
    for (const t of THREE.ShapeUtils.triangulateShape(s, [])) for (const i of [t[0], t[2], t[1]]) { roof.p.push(s[i].x, h, s[i].y); roof.c.push(rc.r, rc.g, rc.b); }
    if (Math.abs(a) > 180 && Math.hypot(cx, cz) < 2600) box.push([cx, h, cz, Math.min(11, Math.sqrt(Math.abs(a)) * 0.35)]);
  }
  const solid = (o, m) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    if (o.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
    g.computeVertexNormals();
    const e = new THREE.Mesh(g, m); e.castShadow = e.receiveShadow = true; e.frustumCulled = false; scene.add(e);
  };
  b.forEach((o, k) => { const m = std('#fff', k === 2 ? 0.28 : 0.85, k === 2 ? 0.35 : 0, { vertexColors: true, side: THREE.DoubleSide, map: tex(facade(k, false)), emissive: '#fff', emissiveIntensity: 0, emissiveMap: tex(facade(k, true)) }); windows.push(m); solid(o, m); });
  solid(roof, std('#fff', 0.95, 0, { vertexColors: true, side: THREE.DoubleSide }));
  { // rooftop plant rooms
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std('#8e8981', 0.9), box.length), m4 = new THREE.Matrix4();
    box.forEach((q, i) => { const h = rr(3, 7); m4.makeScale(q[3], h, q[3] * rr(0.6, 1.2)); m4.setPosition(q[0] + rr(-2, 2), q[1] + h / 2, q[2] + rr(-2, 2)); im.setMatrixAt(i, m4); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  }

  // Rivers and land
  const waterM = std('#5f7d8d', 0.25, 0.3), water = new THREE.Mesh(new THREE.CircleGeometry(12000, 64), waterM);
  water.rotation.x = -Math.PI / 2; water.position.y = -3; scene.add(water);
  const landM = std('#77746e', 0.95);
  for (const l of map.land) { const m = new THREE.Mesh(flat(l), landM); m.position.y = -0.4; m.receiveShadow = true; scene.add(m); }

  // Central Park
  const X0 = -455, X1 = 392, Z0 = -4188, Z1 = -70, K = 1.9, cw = Math.round((X1 - X0) * K), ch = Math.round((Z1 - Z0) * K), P = map.park;
  const trace = (g, f, cl) => { g.beginPath(); for (let i = 0; i < f.length; i += 2) g.lineTo((f[i] - X0) * K, (f[i + 1] - Z0) * K); if (cl) g.closePath(); };
  const paint = (mask) => canvas(cw, ch, (g) => {
    g.fillStyle = mask ? '#000' : '#4b6130'; g.fillRect(0, 0, cw, ch);
    if (!mask) for (let i = 0; i < 26000; i++) { g.fillStyle = pk(['#566d36', '#42562b', '#5e7540', '#4d5f34']); g.globalAlpha = 0.4; g.beginPath(); g.arc(rnd() * cw, rnd() * ch, rr(4, 26), 0, 7); g.fill(); }
    g.globalAlpha = 1;
    const c = (x) => (mask ? '#f00' : x);
    g.fillStyle = c('#7f9c4c'); for (const f of P.grass) { trace(g, f, 1); g.fill(); }
    g.fillStyle = c('#b79c6d'); for (const f of P.pitch) { trace(g, f, 1); g.fill(); }
    g.strokeStyle = c('#b9ae98'); g.lineWidth = 5.5; for (const f of P.path) { trace(g, f); g.stroke(); }
    g.strokeStyle = c('#8d8a84'); g.lineWidth = 15; for (const f of P.road) { trace(g, f); g.stroke(); }
    g.fillStyle = c('#4d6b78'); for (const f of P.water) { trace(g, f, 1); g.fill(); }
  });
  const park = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), std('#fff', 0.95, 0, { map: tex(paint(false)) }));
  park.rotation.x = -Math.PI / 2; park.position.set((X0 + X1) / 2, 0.15, (Z0 + Z1) / 2); park.receiveShadow = true; scene.add(park);
  const lakeM = std('#7fa3b8', 0.12, 0.55);
  for (const f of P.water) { const s = shape(f); if (s.length < 4 || s[0].distanceTo(s.at(-1)) > 5) continue; const m = new THREE.Mesh(flat(f), lakeM); m.position.y = 0.5; scene.add(m); }

  // Trees: three levels of detail by distance from the office
  const md = paint(true).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cw, ch).data, lots = [[], [], []];
  for (let n = 0, tries = 0; n < 24000 && tries < 4e5; tries++) {
    const x = rnd() * cw, z = rnd() * ch; if (md[((z | 0) * cw + (x | 0)) * 4] > 100) continue;
    const wz = Z0 + z / K; lots[wz > -700 ? 0 : wz > -1900 ? 1 : 2].push([X0 + x / K, wz]); n++;
  }
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  lots.forEach((list, lod) => {
    const g = new THREE.IcosahedronGeometry(1, 2 - lod), p = g.attributes.position, shade = [];
    for (let i = 0; i < p.count; i++) {
      const v = new V3().fromBufferAttribute(p, i), n = 1 + 0.16 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6 + v.y * 3);
      g.attributes.normal.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, v.x * n, v.y * n * 0.85, v.z * n);
      const k = 0.5 + 0.5 * THREE.MathUtils.smoothstep(v.y, -0.5, 0.8); shade.push(k, k, k); // darker underneath
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    const im = new THREE.InstancedMesh(g, std('#fff', 1, 0, { vertexColors: true }), list.length);
    list.forEach(([x, z], i) => { const s = rr(3.6, 6.8); m4.makeScale(s, s * rr(0.8, 1.2), s); m4.setPosition(x, s * 0.95, z); im.setMatrixAt(i, m4); im.setColorAt(i, c.setHSL(rr(0.2, 0.3), rr(0.32, 0.5), rr(0.15, 0.28))); });
    im.castShadow = lod < 2; im.receiveShadow = lod < 2; im.frustumCulled = false; scene.add(im);
  });

  // Our tower: everything except the office floor itself (that lives in its own scene)
  const skin = (rx, ry) => { const m = std('#b6c6cd', 0.28, 0.4, { map: tex(facade(2, false), rx, ry), emissive: '#fff', emissiveIntensity: 0, emissiveMap: tex(facade(2, true), rx, ry) }); windows.push(m); return m; };
  const low = new THREE.Mesh(new THREE.BoxGeometry(60.4, FLOOR - 0.6, 24.4), skin(4, 7)); low.position.set(0, (FLOOR - 0.6) / 2, OZ - 2);
  const top = new THREE.Group(), cap = new THREE.Mesh(new THREE.BoxGeometry(60.8, 14, 24.8), skin(2, 0.5)); cap.position.set(0, FLOOR + 11.2, OZ - 2);
  const mech = new THREE.Mesh(new THREE.BoxGeometry(30, 5, 12), std('#8f8c86', 0.9)); mech.position.set(0, FLOOR + 20.6, OZ - 2); top.add(cap, mech);
  for (const m of [low, cap, mech]) m.castShadow = m.receiveShadow = true;
  scene.add(low, top);

  function setMood(name) {
    const M = MOODS[name], d = new V3(...M.sun).normalize(), u = sky.uniforms;
    u.a.value.set(M.top); u.b.value.set(M.mid); u.c.value.set(M.hor); u.s.value.copy(d); u.sc.value.set(M.sunC); u.n.value = name === 'night' ? 0.15 : 1; u.st.value = M.stars;
    scene.fog.color.set(M.fog); scene.fog.density = M.fogD; scene.environmentIntensity = M.env;
    sun.color.set(M.sunC); sun.intensity = M.sunI; sun.position.copy(far).addScaledVector(d, 2500); sun.shadow.needsUpdate = true;
    hemi.color.set(M.hemi); hemi.intensity = M.amb;
    for (const w of windows) w.emissiveIntensity = M.win;
    waterM.color.set(M.water); lakeM.color.set(M.lake);
  }
  return { scene, setMood, top, tick: (t) => { sky.uniforms.t.value = t; } };
}
