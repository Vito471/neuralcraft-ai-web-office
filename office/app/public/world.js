// AI Web Office: a walkable 3D office high above Central Park (three.js, runs locally, no build step).
// You walk around in third person (W A S D). Agents sit in their departments, type while they work,
// and carry hand-offs to each other on foot. Driven by the same live events as the rest of the app:
// app.js calls window.officeWorld.*
//   world/city.js   Manhattan, Central Park, sky, time of day
//   world/floor.js  the office floor, furniture, collisions, path finding
//   world/people.js the people and how they move
import * as THREE from 'three';
import { OrbitControls } from './vendor/three/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from './vendor/three/jsm/renderers/CSS2DRenderer.js';
import { EffectComposer } from './vendor/three/jsm/postprocessing/EffectComposer.js';
import { Pass } from './vendor/three/jsm/postprocessing/Pass.js';
import { GTAOPass } from './vendor/three/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from './vendor/three/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/three/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from './vendor/three/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from './vendor/three/jsm/environments/RoomEnvironment.js';
import { buildCity, newYorkMood, MOODS, FLOOR, OZ } from './world/city.js';
import { buildFloor, roomAt, PLAN, CH } from './world/floor.js';
import { Person, lookFor } from './world/people.js';
import { makeScreens } from './world/screens.js';
import { Speakers } from './world/music.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const STALE_MS = 15 * 60 * 1000;
const WALK = 2.1, RUN = 5, AGENT_SPEED = 2.2;
const ME = { fem: false, skin: '#e2b08a', hair: '#17110d', top: '#2b3646', pant: '#8a7a62', shoe: '#6f4a2e', eyes: '#4a3222', style: 'quiff', tall: 1.02 };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const host = document.getElementById('world'), body = document.body;
const $ = (s, el = document) => el.querySelector(s);
const div = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const turn = (a, b, k) => a + (((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI) * k; // shortest way round
const app = () => window.officeApp;
const screens = makeScreens(app);
const store = { get: (k, d) => { try { return localStorage.getItem('office-' + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('office-' + k, v); } catch { /* private mode */ } } };

let music, renderer, labels, scene, camera, cityCam, controls, composer, bloom, ao, sun, hemi, city, floor, clock;
const agents = new Map(), planes = [], keys = new Set(), signs = [];
const me = { p: new V3(1.35, 0, -11.2), ry: Math.PI, v: new V3(), y: 0, vy: 0, person: null, room: null, near: null, sit: null, couch: null };
const view = { mode: 'walk', yaw: 0, pitch: 0.16, dist: 3.4, cur: 3.4, anchor: new V3(), intro: null, anim: null, follow: true, lastUser: 0, quiet: false, frame: 0, lastRender: 0, light: store.get('light', 'live'), mood: null, level: Number(store.get('quality', 0)), slow: 0, prev: 0 };
const LEVELS = [1, 0.86, 0.74, 0.64, 0.54]; // drawing resolution, lowered step by step on slower graphics cards

// ---------------------------------------------------------------- drawing: the city first, then the office in front of it
class WorldPass extends Pass {
  constructor() { super(); this.needsSwap = false; }
  render(r, write, read) {
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(read); r.clear();
    r.render(city.scene, cityCam); r.clearDepth(); r.render(scene, camera); r.autoClear = auto;
  }
}
const GRADE = {
  uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 u;uniform sampler2D tDiffuse;void main(){vec3 c=texture2D(tDiffuse,u).rgb;float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.08);c=mix(c,c*c*(3.-2.*c),.2);c*=1.-.14*pow(length(u-.5)*1.3,2.);gl_FragColor=vec4(c,1.);}',
};

async function init() {
  try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch { body.classList.add('flat', 'no-webgl'); return false; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'world-canvas'; host.append(renderer.domElement);
  labels = new CSS2DRenderer(); labels.domElement.className = 'world-labels'; host.append(labels.domElement);
  const loading = div('world-loading', '<b>Opening the office…</b><span>Building Manhattan and Central Park</span>'); host.append(loading);
  await new Promise((r) => setTimeout(r, 30)); // let the message appear

  city = await buildCity();
  scene = new THREE.Scene();
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = env; city.scene.environment = env;
  const names = Object.fromEntries(app().ROOMS.map((r) => [r.id, r.name]));
  floor = buildFloor({ names, studio: app().S.studio }); scene.add(floor.group);
  sun = new THREE.DirectionalLight('#fff', 1); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03; sun.shadow.autoUpdate = false;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 220 }); sun.target.position.set(0, FLOOR, OZ - 2);
  hemi = new THREE.HemisphereLight('#fff', '#8d7a60', 1); scene.add(sun, sun.target, hemi);

  camera = new THREE.PerspectiveCamera(58, 1, 0.08, 1600); cityCam = new THREE.PerspectiveCamera(58, 1, 4, 14000);
  controls = new OrbitControls(camera, renderer.domElement); Object.assign(controls, { enabled: false, enableDamping: true, dampingFactor: 0.08, minDistance: 6, maxDistance: 120, maxPolarAngle: 1.3 });
  controls.addEventListener('start', () => { view.lastUser = performance.now(); view.anim = null; });

  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new WorldPass());
  ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1, scale: 1.2, samples: 12 });
  const hide = ao.overrideVisibility.bind(ao), clear = []; scene.traverse((o) => { if (o.isMesh && o.material.transparent) clear.push(o); });
  ao.overrideVisibility = function () { hide(); for (const o of clear) { ao._visibilityCache.set(o, o.visible); o.visible = false; } }; // glass gets no contact shadows
  composer.addPass(ao);
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.1, 0.5, 0.95); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(new ShaderPass(GRADE));

  me.person = new Person(ME); floor.group.add(me.person.group);
  clock = new THREE.Clock(); music = new Speakers(floor.speakers, (x, y, z) => W3(x, y, z), paintMusic, store); bindInput(); buildHud(); music.load(); setInterval(() => { if (!document.hidden) music.load(); }, 60000); buildSigns(); setLight(view.light);
  new ResizeObserver(layout).observe(host); new MutationObserver(layout).observe(body, { attributes: true, attributeFilter: ['class'] }); layout();
  return true;
}

// Keep the centre of the picture in the visible area (between the top bars and the Conversations panel).
function layout() {
  if (!renderer) return;
  const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
  const q = Math.min(devicePixelRatio, 1.25) * LEVELS[view.level];
  renderer.setPixelRatio(q); composer.setPixelRatio(q); renderer.setSize(W, H, false); composer.setSize(W, H); labels.setSize(W, H);
  renderer.domElement.style.width = W + 'px'; renderer.domElement.style.height = H + 'px'; ao.setSize(Math.round(W * q * 0.6), Math.round(H * q * 0.6)); ao.enabled = view.level < 4;
  const clean = body.classList.contains('clean'), right = $('.right'), tabs = $('.left .tabs');
  const p = !clean && right && right.offsetParent && innerWidth > 820 ? right.getBoundingClientRect().width : 0, t = Math.max(0, (tabs && !clean ? tabs : $('.topbar')).getBoundingClientRect().bottom);
  camera.aspect = (W + p) / (H + t * 0.6); camera.setViewOffset(W + p, H + t * 0.6, p, 0, W, H); camera.updateProjectionMatrix();
  host.style.setProperty('--r', p + 'px'); host.style.setProperty('--t', t + 'px');
}

// ---------------------------------------------------------------- time of day
function setLight(mode) {
  view.light = mode; store.set('light', mode);
  const mood = mode === 'live' ? newYorkMood() : mode;
  if (mood !== view.mood) {
    view.mood = mood; const M = MOODS[mood], d = new V3(...M.sun).normalize();
    city.setMood(mood); floor.setMood(M); sun.color.set(M.sunC); sun.intensity = M.sunI; sun.position.copy(sun.target.position).addScaledVector(d, 110); sun.shadow.needsUpdate = true;
    hemi.color.set(M.hemi); hemi.intensity = M.amb; scene.environmentIntensity = M.env; renderer.toneMappingExposure = M.exp; bloom.strength = M.bloom;
  }
  paintClock();
}
function paintClock() {
  const c = $('.hud-clock'); if (!c) return;
  const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'America/New_York' });
  c.textContent = `New York ${t}`; $('[data-a="light"]').textContent = { live: 'Light: live', day: 'Light: day', sunset: 'Light: sunset', night: 'Light: night' }[view.light];
}
setInterval(() => { if (city && view.light === 'live') setLight('live'); else if (city) paintClock(); }, 60000);

// ---------------------------------------------------------------- agents
function rebuild() { // called at the start and whenever a new agent joins
  if (!floor) return;
  for (const room of app().ROOMS) {
    const ids = room.agents.filter((id) => id !== 'owner' && !/^a[0-9a-f]{12,}$/.test(id)), seats = floor.seats(room.id, ids.length);
    ids.forEach((id, i) => { if (!agents.has(id)) addAgent(id, room.id, seats[i] || overflow(i)); });
  }
  for (const id of agents.keys()) setAgent(id);
}
const overflow = (i) => { const x = -4 + (i % 6) * 1.5; return { x, z: -5.2, ry: Math.PI, pose: 'stand', seat: [x, -5.2], stand: [x, -5.2], visit: [x + 0.7, -5.2], screens: [] }; };
function addAgent(id, room, desk) {
  const a = app().agentInfo(id), person = new Person(lookFor(id)), g = person.group;
  g.position.set(desk.seat[0], 0, desk.seat[1]); g.rotation.y = desk.ry; floor.group.add(g); person.update(0, Math.random() * 9, desk.pose, 0, 0, true);
  const tag = div('wa', `<div class="wa-carry"></div><div class="wa-bubble"></div><div class="wa-tag"><i></i><b>${esc(a.name)}</b> <small></small></div>`), obj = new CSS2DObject(tag);
  obj.center.set(0.5, 1); floor.group.add(obj);
  const ag = { id, room, desk, person, g, tag, obj, name: a.name, state: 'seat', status: 'idle', path: [], queue: [], t: 0, flash: 0, act: $('.wa-bubble', tag), small: $('small', tag), carry: $('.wa-carry', tag), far: false };
  $('.wa-tag', tag).addEventListener('click', () => (view.mode === 'plan' ? jumpToAgent(id) : app().openAgent(id)));
  agents.set(id, ag);
  screens.attach(ag); // the monitor shows this agent's real work
}
function statusOf(a) { return a.status === 'working' && Date.now() - a.last > STALE_MS ? 'idle' : a.status; }
function setAgent(id) {
  const ag = agents.get(id), a = app() && app().S.agents.get(id); if (!ag || !a) return;
  const st = statusOf(a), ch = st !== ag.status; ag.status = st; ag.action = st === 'working' ? a.action || '' : '';
  ag.tag.classList.toggle('working', st === 'working'); ag.tag.classList.toggle('done', st === 'done'); ag.small.textContent = st;
  ag.act.textContent = ag.action.length > 90 ? ag.action.slice(0, 88) + '…' : ag.action;
  if (ag.screen) ag.screen.dirty();
  if (ch && st === 'done') ag.flash = 1;
  paintRooms();
}
function paintRooms() {
  for (const s of signs) { let n = 0; for (const ag of agents.values()) if (ag.room === s.id && ag.status === 'working') n++; s.small.textContent = n ? `${n} working` : ''; s.el.classList.toggle('busy', n > 0); }
}
setInterval(() => { for (const id of agents.keys()) setAgent(id); }, 30000);

// ---------------------------------------------------------------- hand-offs: the sender gets up and brings it over
function handoff(from, to, color, title) {
  if (!floor || from === to || document.hidden || body.classList.contains('flat')) return;
  const a = agents.get(from), b = to === 'owner' ? me : agents.get(to); if (!b) return;
  const job = { to, title: (title || 'Message').slice(0, 46), color };
  if (!a || reduceMotion || a.queue.length > 1) throwPlane(from, to, job); // you, or someone already busy carrying: a paper plane
  else { a.queue.push(job); if (a.state === 'seat') next(a); }
  if (view.mode === 'plan' && view.follow && performance.now() - view.lastUser > 8000) { const p = a ? a.g.position : me.p, q = to === 'owner' ? me.p : b.g.position; flyPlan(p.clone().add(q).multiplyScalar(0.5), clamp(p.distanceTo(q) * 0.9 + 12, 16, 50)); }
}
function next(ag) {
  const j = ag.queue[0];
  if (!j) { ag.carry.textContent = ''; ag.person.paper.visible = false; if (ag.state !== 'seat') { ag.state = 'back'; ag.path = floor.nav.path(here(ag), ag.desk.stand); } return; }
  ag.carry.textContent = '✉ ' + j.title; ag.person.paper.visible = true;
  if (ag.state === 'seat' || ag.state === 'sit') { ag.state = 'rise'; ag.t = 0; } else { ag.state = 'walk'; route(ag); }
}
const here = (ag) => [ag.g.position.x, ag.g.position.z];
function goal(j) { if (j.to === 'owner') return me.sit ? me.sit.c.front : [me.p.x, me.p.z]; return agents.get(j.to).desk.visit; }
function route(ag) { const g = goal(ag.queue[0]); ag.goal = g; ag.path = floor.nav.path(here(ag), g); ag.t = 0; }
function follow(ag, dt, stop = 0.06) { // walk along the path; true when there
  const p = ag.g.position; let left = AGENT_SPEED * dt, moved = 0;
  while (left > 0 && ag.path.length) {
    const [x, z] = ag.path[0], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), last = ag.path.length === 1;
    if (d <= (last ? stop : 0.02)) { ag.path.shift(); continue; }
    const s = Math.min(left, d); p.x += dx / d * s; p.z += dz / d * s; moved += s; left -= s; ag.g.rotation.y = turn(ag.g.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 9));
  }
  ag.person.update(dt, clock.elapsedTime, moved ? 'walk' : 'stand', moved); return !ag.path.length;
}
function updateAgent(ag, dt, t) {
  const P = ag.person, g = ag.g, D = ag.desk, mix2 = (a, b, k) => { g.position.x = a[0] + (b[0] - a[0]) * k; g.position.z = a[1] + (b[1] - a[1]) * k; };
  P.lookTo[0] = P.lookTo[1] = 0; ag.t += dt;
  if (ag.state === 'seat') {
    if (ag.far && view.frame % 4) return; // people far away move at a quarter of the rate
    const dx = me.p.x - g.position.x, dz = me.p.z - g.position.z, d = Math.hypot(dx, dz), work = ag.status === 'working';
    if (d < 2.6 && view.mode === 'walk' && !floorWall(g.position, me.p)) { const a = ((Math.atan2(dx, dz) - g.rotation.y + Math.PI) % TAU + TAU) % TAU - Math.PI; if (Math.abs(a) < 2.4) { P.lookTo[0] = clamp(a, -1.15, 1.15); P.lookTo[1] = -0.12; } }
    else if (!work) { const s = Math.sin(t * 0.21 + P.ph * 3); P.lookTo[0] = s > 0.55 ? 0.5 : s < -0.7 ? -0.6 : 0; P.lookTo[1] = s > 0.2 ? -0.1 : 0.05; }
    P.update(ag.far ? dt * 4 : dt, t, D.pose, 0, work ? 1 : 0);
  } else if (ag.state === 'rise') {
    const k = clamp(ag.t / 0.9, 0, 1); mix2(D.seat, D.stand, ease(k)); P.update(dt, t, 'stand'); if (k >= 1) { ag.state = 'walk'; route(ag); }
  } else if (ag.state === 'walk') {
    const j = ag.queue[0], mine = j.to === 'owner';
    if (mine && ag.t > 1 && Math.hypot(me.p.x - ag.goal[0], me.p.z - ag.goal[1]) > 1.2) route(ag);
    const close = mine && Math.hypot(me.p.x - g.position.x, me.p.z - g.position.z) < 1.15 && !floorWall(g.position, me.p); // stops in front of you
    if (close || follow(ag, dt)) { ag.state = 'give'; ag.t = 0; }
  } else if (ag.state === 'give') {
    const j = ag.queue[0], to = j.to === 'owner' ? me.p : agents.get(j.to).g.position; g.rotation.y = turn(g.rotation.y, Math.atan2(to.x - g.position.x, to.z - g.position.z), Math.min(1, dt * 8)); P.update(dt, t, 'give');
    if (ag.t > 1 && P.paper.visible) { P.paper.visible = false; ag.carry.textContent = ''; land(j); }
    if (ag.t > 1.5) { ag.queue.shift(); next(ag); }
  } else if (ag.state === 'back') { if (follow(ag, dt)) { ag.state = 'sit'; ag.t = 0; } }
  else if (ag.state === 'sit') { const k = clamp(ag.t / 0.9, 0, 1); mix2(D.stand, D.seat, ease(k)); g.rotation.y = turn(g.rotation.y, D.ry, Math.min(1, dt * 6)); P.update(dt, t, k > 0.35 ? D.pose : 'stand'); if (k >= 1) { g.rotation.y = D.ry; ag.state = 'seat'; if (ag.queue.length) next(ag); } }
}
const floorWall = (a, b) => floor.nav.ray({ x: a.x, y: 1.4, z: a.z }, { x: b.x, y: 1.4, z: b.z }, true) < 1;
function land(j) { if (j.to === 'owner') { if (view.mode === 'walk') note(`✉ ${j.title}`, 'delivered to you'); } else { const b = agents.get(j.to); if (b) b.flash = 1; } }

const dart = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, -0.1, 0.02, -0.12, -0.015, 0.02, -0.12, 0, 0, 0.16, 0.015, 0.02, -0.12, 0.1, 0.02, -0.12, 0, 0, 0.16, -0.015, 0.02, -0.12, 0, -0.045, -0.12, 0, 0, 0.16, 0, -0.045, -0.12, 0.015, 0.02, -0.12], 3)); g.computeVertexNormals(); return g; })();
const dartM = new THREE.MeshStandardMaterial({ color: '#fbf7ee', side: THREE.DoubleSide, roughness: 0.9, emissive: '#fff3dc', emissiveIntensity: 0.12 });
function throwPlane(from, to, j) {
  const a = from === 'owner' ? me.p : agents.get(from)?.g.position, b = to === 'owner' ? me.p : agents.get(to).g.position; if (!a) return;
  const way = floor.nav.path([a.x, a.z], to === 'owner' ? [b.x, b.z] : agents.get(to).desk.visit), pts = [new V3(a.x, 1.5, a.z), ...way.slice(0, -1).map(([x, z]) => new V3(x, 2.15, z)), new V3(b.x, 1.35, b.z)];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), m = new THREE.Mesh(dart, dartM); m.castShadow = true; m.scale.setScalar(1.3); floor.group.add(m);
  const chip = new CSS2DObject(div('wo', '✉ ' + esc(j.title))); chip.position.y = 0.3; m.add(chip); planes.push({ curve, m, chip, j, t: 0, dur: reduceMotion ? 0.3 : Math.max(1.2, curve.getLength() / 8) });
}
function updatePlanes(dt) {
  for (let i = planes.length - 1; i >= 0; i--) {
    const q = planes[i]; q.t += dt; const k = Math.min(1, q.t / q.dur), p = q.curve.getPointAt(k); q.m.position.copy(p); const d = q.curve.getTangentAt(k); q.m.rotation.set(-Math.asin(clamp(d.y, -1, 1)), Math.atan2(d.x, d.z), Math.sin(q.t * 5) * 0.15, 'YXZ');
    if (k >= 1) { q.m.remove(q.chip); q.chip.element.remove(); floor.group.remove(q.m); planes.splice(i, 1); land(q.j); }
  }
}

// ---------------------------------------------------------------- you
const can = () => view.mode === 'walk' && !view.intro && body.classList.contains('on-floor') && !body.classList.contains('flat');
function sitDown(c) { me.sit = { c, t: 0, up: false, p0: [me.p.x, me.p.z], ry0: me.ry }; me.v.set(0, 0, 0); keys.clear();
  let best = view.yaw, bs = -1; for (const a of [0, 0.7, -0.7, 1.5, -1.5]) { const y = c.ry + Math.PI + a, q = floor.nav.ray({ x: c.seat[0], y: 1.25, z: c.seat[1] }, { x: c.seat[0] + Math.sin(y) * 3, y: 1.75, z: c.seat[1] + Math.cos(y) * 3 }) - Math.abs(a) * 0.08; if (q > bs) { bs = q; best = y; } } view.yawTo = best; note('Take a seat', 'Press E or walk to get up'); }
function standUp() { const s = me.sit; if (s && !s.up) { s.up = true; s.t = 0; } }
function updateSit(dt, t) { // walk to the couch, turn round and sit; the same backwards
  const s = me.sit, c = s.c, P = me.person; s.t += dt; const go = (a, b, k) => { me.p.x = a[0] + (b[0] - a[0]) * k; me.p.z = a[1] + (b[1] - a[1]) * k; }; let pose = 'lounge', moved = 0;
  if (!s.up) {
    const d = Math.hypot(c.front[0] - s.p0[0], c.front[1] - s.p0[1]), tw = d / 1.7, x = me.p.x, z = me.p.z;
    if (s.t < tw) { go(s.p0, c.front, s.t / tw); moved = Math.hypot(me.p.x - x, me.p.z - z); if (d > 0.25) me.ry = turn(me.ry, Math.atan2(c.front[0] - s.p0[0], c.front[1] - s.p0[1]), Math.min(1, dt * 10)); pose = 'walk'; }
    else { const k = clamp((s.t - tw - 0.35) / 0.8, 0, 1); me.ry = turn(me.ry, c.ry, Math.min(1, dt * 9)); go(c.front, c.seat, ease(k)); pose = k > 0.15 ? 'lounge' : 'stand'; if (k >= 1) s.down = true; }
  } else { const k = clamp(s.t / 0.75, 0, 1); go(c.seat, c.front, ease(k)); pose = 'stand'; if (k >= 1) me.sit = null; }
  me.y = 0; me.vy = 0; P.group.position.set(me.p.x, 0, me.p.z); P.group.rotation.y = me.ry; P.update(dt, t, pose, moved);
  if (s.down && !s.up) { const a = ((view.yaw + Math.PI - me.ry + Math.PI) % TAU + TAU) % TAU - Math.PI; P.lookTo[0] = clamp(a, -0.9, 0.9) * (Math.abs(a) < 2 ? 1 : 0); P.lookTo[1] = clamp(view.pitch * 0.5, -0.25, 0.3); if (can() && [...keys].some((k) => /^(Key[WASD]|Arrow|Space)/.test(k))) standUp(); } else P.lookTo[0] = P.lookTo[1] = 0;
}
function updateMe(dt, t) {
  if (me.sit) { updateSit(dt, t); if (me.sit) return; }
  const on = can(), f = on ? (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown')) : 0, r = on ? (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft')) : 0;
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight'), l = Math.hypot(f, r) || 1, sp = (run ? RUN : WALK) / l, s = Math.sin(view.yaw), c = Math.cos(view.yaw);
  const tx = (-s * f + c * r) * sp * (f || r ? 1 : 0), tz = (-c * f - s * r) * sp * (f || r ? 1 : 0), k = 1 - Math.exp(-dt * 10); me.v.x += (tx - me.v.x) * k; me.v.z += (tz - me.v.z) * k;
  const x0 = me.p.x, z0 = me.p.z, n = Math.ceil(Math.hypot(me.v.x, me.v.z) * dt / 0.12) || 1; for (let i = 0; i < n; i++) { me.p.x += me.v.x * dt / n; me.p.z += me.v.z * dt / n; floor.nav.slide(me.p); }
  for (const ag of agents.values()) if (ag.state !== 'seat') { const dx = me.p.x - ag.g.position.x, dz = me.p.z - ag.g.position.z, d = Math.hypot(dx, dz); if (d < 0.5 && d > 0.001) { me.p.x += dx / d * (0.5 - d); me.p.z += dz / d * (0.5 - d); floor.nav.slide(me.p); } }
  if (on && keys.has('Space') && me.y === 0) me.vy = 3.3; me.vy -= 10.5 * dt; me.y = Math.max(0, me.y + me.vy * dt); if (me.y === 0) me.vy = 0;
  const moved = Math.hypot(me.p.x - x0, me.p.z - z0), speed = moved / Math.max(dt, 1e-4); if (f || r) me.ry = turn(me.ry, Math.atan2(tx, tz), Math.min(1, dt * 11));
  me.person.group.position.set(me.p.x, me.y, me.p.z); me.person.group.rotation.y = me.ry; me.person.update(dt, t, me.y > 0.04 ? 'jump' : speed > 3 ? 'run' : speed > 0.25 ? 'walk' : 'stand', moved);
  const room = roomAt(me.p.x, me.p.z); if (room !== me.room) { me.room = room; if (room && on) place(room); }
}
function place(id) {
  const name = id === 'lounge' ? 'Lounge' : app().ROOMS.find((r) => r.id === id)?.name; let n = 0, w = 0; for (const ag of agents.values()) if (ag.room === id) { n++; if (ag.status === 'working') w++; }
  if (name) note(name, id === 'lounge' ? 'Central Park view' : `${n} ${n === 1 ? 'person' : 'people'}${w ? ` · ${w} working` : ''}`);
}
let noteT; function note(a, b) { const e = $('.hud-note'); if (!e) return; e.innerHTML = `<b>${esc(a)}</b><span>${esc(b)}</span>`; e.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => e.classList.remove('on'), 2600); }
function findNear() { // who can I talk to?
  let best = null, bd = 2.1;
  if (can()) for (const ag of agents.values()) { const p = ag.g.position, dx = p.x - me.p.x, dz = p.z - me.p.z, d = Math.hypot(dx, dz); if (d > 2.1 || me.sit) continue; const face = (dx * Math.sin(me.ry) + dz * Math.cos(me.ry)) / (d || 1), q = d + (face < 0.2 ? 0.8 : 0); if (q < bd && !floorWall(me.p, p)) { bd = q; best = ag; } }
  const e = $('.hud-prompt'); if (!e) return; me.near = best; me.couch = null;
  if (!best && can() && !me.sit) { let cd = 1.4; for (const c of floor.couches) { const d = Math.hypot(c.front[0] - me.p.x, c.front[1] - me.p.z); if (d < cd && !floorWall({ x: me.p.x, z: me.p.z }, { x: c.seat[0], z: c.seat[1] })) { cd = d; me.couch = c; } } }
  const seatText = me.sit ? (me.sit.down && !me.sit.up && can() ? 'Stand up' : '') : me.couch ? 'Sit down' : ''; e.classList.toggle('on', !!best || !!seatText);
  if (seatText && e.dataset.k !== seatText) { e.dataset.k = seatText; e.innerHTML = `<kbd>E</kbd> ${seatText}`; }
  if (best) { const txt = `${best.id}|${best.status}|${best.action}`; if (e.dataset.k !== txt) { e.dataset.k = txt; e.innerHTML = `<kbd>E</kbd> Talk to ${esc(best.name)}<span> · ${esc(best.status === 'working' ? (best.action || 'working').slice(0, 60) : best.status === 'done' ? 'just finished' : 'free right now')}</span>`; } }
}
function act() { if (me.sit) { if (me.sit.down) standUp(); } else if (me.near) talk(); else if (me.couch) sitDown(me.couch); }
function talk() { if (!me.near) return; const p = me.near.g.position; me.ry = Math.atan2(p.x - me.p.x, p.z - me.p.z); document.exitPointerLock?.(); keys.clear(); app().openAgent(me.near.id); }

// ---------------------------------------------------------------- camera
const W3 = (x, y, z) => new V3(x, y + FLOOR, z + OZ), tmp = new V3(), tmp2 = new V3(), want = { p: new V3(), q: new THREE.Quaternion() }, eye = new THREE.Object3D();
function rig(dt) { // third-person camera behind your shoulder; walls push it closer
  if (view.yawTo != null) { view.yaw = turn(view.yaw, view.yawTo, 1 - Math.exp(-dt * 3.2)); if (Math.abs(Math.sin((view.yaw - view.yawTo) / 2)) < 0.004) view.yawTo = null; }
  const low0 = me.sit && !me.sit.up && me.sit.down ? 0.3 : 0; view.sink = (view.sink || 0) + (low0 - (view.sink || 0)) * (1 - Math.exp(-dt * 4));
  const cp = Math.cos(view.pitch), s = Math.sin(view.yaw), c = Math.cos(view.yaw), side = 0.62 * clamp(view.dist / 2.5, 0, 1);
  tmp.set(me.p.x, 1.52 + me.y - view.sink, me.p.z); const sh = { x: tmp.x + c * side, y: tmp.y, z: tmp.z - s * side }, k = floor.nav.ray(tmp, sh); tmp.lerp(tmp2.set(sh.x, sh.y, sh.z), Math.max(0, k < 1 ? k - 0.3 : 1));
  view.anchor.lerp(tmp, view.anchor.lengthSq() ? 1 - Math.exp(-dt * 16) : 1);
  const a = view.anchor, dir = { x: s * cp, y: Math.sin(view.pitch), z: c * cp }, e = { x: a.x + dir.x * view.dist, y: a.y + dir.y * view.dist, z: a.z + dir.z * view.dist };
  let d = view.dist * floor.nav.ray(a, e); if (d < view.dist) d -= 0.22; const top = CH - 0.28, low = 0.25; if (a.y + dir.y * d > top) d = (top - a.y) / dir.y; if (a.y + dir.y * d < low) d = (low - a.y) / dir.y; d = Math.max(0.05, d);
  view.cur += (d - view.cur) * (d < view.cur ? 1 - Math.exp(-dt * 22) : 1 - Math.exp(-dt * 5));
  want.p.copy(W3(a.x + dir.x * view.cur, a.y + dir.y * view.cur, a.z + dir.z * view.cur)); eye.position.copy(want.p); eye.rotation.set(-view.pitch, view.yaw, 0, 'YXZ'); want.q.copy(eye.quaternion); me.person.group.visible = view.cur > 0.55;
}
function updateCamera(dt, now) {
  if (view.mode === 'plan') {
    if (view.anim) { const v = view.anim, k = Math.min(1, (now - v.s) / v.ms), e = ease(k); camera.position.lerpVectors(v.p0, v.p1, e); controls.target.lerpVectors(v.t0, v.t1, e); if (k >= 1) view.anim = null; }
    controls.update(); me.person.group.visible = true; return;
  }
  rig(dt);
  if (view.intro) { // arrive over the park and fly in through the window
    const i = view.intro, k = i.s === Infinity ? 0 : clamp((now - i.s) / i.ms, 0, 1), e = ease(k); camera.position.copy(i.curve.getPoint(e)); camera.lookAt(tmp2.copy(i.look).lerp(W3(me.p.x, 1.5, me.p.z - 4 * e), Math.min(1, e * 1.2)));
    if (k > 0.72) { const m = ease((k - 0.72) / 0.28); camera.position.lerp(want.p, m); camera.quaternion.slerp(want.q, m); } if (k >= 1) { view.intro = null; place(me.room || 'lounge'); } return;
  }
  camera.position.copy(want.p); camera.quaternion.copy(want.q);
}
function setMode(m) {
  if (view.mode === m) return; view.mode = m; const plan = m === 'plan'; view.intro = null; view.anim = null; controls.enabled = plan; floor.roof.visible = city.top.visible = !plan; body.classList.toggle('plan', plan); camera.fov = plan ? 46 : 58; layout(); keys.clear(); sun.shadow.needsUpdate = true;
  for (const s of signs) s.obj.visible = plan; const b = $('[data-a="plan"]'); if (b) b.setAttribute('aria-pressed', String(plan));
  if (plan) { document.exitPointerLock?.(); const vis = host.clientWidth - parseFloat(host.style.getPropertyValue('--r') || 0), half = Math.tan(camera.fov * Math.PI / 360) * camera.aspect * (vis / camera.view.fullWidth), d = clamp(35 / half, 40, 110); controls.target.copy(W3(0, 0, -1)); camera.position.copy(W3(0, d * 0.78, -1 + d * 0.63)); controls.update(); } else { view.anchor.set(0, 0, 0); renderer.domElement.style.cursor = ''; }
}
function flyPlan(p, dist) { const t = W3(p.x, 0, p.z), d = camera.position.clone().sub(controls.target).normalize(); view.anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: t.clone().addScaledVector(d, dist), t1: t, s: performance.now(), ms: reduceMotion ? 1 : 1500 }; }
function overview() { setMode(view.mode === 'plan' ? 'walk' : 'plan'); }
function jump(x, z, ry) { setMode('walk'); me.sit = null; view.yawTo = null; view.intro = null; me.p.set(x, 0, z); floor.nav.slide(me.p); me.v.set(0, 0, 0); me.ry = ry; view.yaw = ry + Math.PI; view.pitch = 0.16; view.anchor.set(0, 0, 0); view.cur = 1.5; me.room = null; }
function focusRoom(id) { const r = PLAN[id]; if (!r) return; if (r.spawn) jump(...r.spawn); else jump(r.cx, r.door + r.into * 0.9, r.into > 0 ? 0 : Math.PI); }
function jumpToAgent(id) { if (id === 'owner') return setMode('walk'); const ag = agents.get(id); if (!ag) return; const v = ag.desk.visit, p = ag.g.position, at = ag.state === 'seat' ? v : [p.x + 0.9, p.z]; jump(at[0], at[1], Math.atan2(p.x - at[0], p.z - at[1])); if (view.mode === 'walk') { const free = (y) => { const s = Math.sin(y) * 2.6, c = Math.cos(y) * 2.6; return floor.nav.ray({ x: me.p.x, y: 1.5, z: me.p.z }, { x: me.p.x + s, y: 2, z: me.p.z + c }); }, a = view.yaw + 0.75, b = view.yaw - 0.75; view.yaw = free(a) >= free(b) ? a : b; } }
function focusAgent(id, open) { jumpToAgent(id); if (open) setTimeout(() => app().openAgent(id), 500); }

// ---------------------------------------------------------------- input
function bindInput() {
  const el = renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new V3(0, 1, 0), -FLOOR); let down = null;
  const pick = (ev) => {
    const r = el.getBoundingClientRect(); ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); let best = null, bd = 60;
    for (const ag of agents.values()) { const h = ag.desk.pose === 'sit' && ag.state === 'seat' ? 0.95 : 1.15; tmp.copy(W3(ag.g.position.x, h, ag.g.position.z)); const d = tmp.distanceTo(ray.ray.origin); if (ray.ray.distanceToPoint(tmp) < 0.42 && d < bd && (view.mode === 'plan' || !floorWall({ x: ray.ray.origin.x, z: ray.ray.origin.z - OZ }, ag.g.position))) { bd = d; best = ag.id; } }
    if (best) return { agent: best }; if (view.mode === 'plan' && ray.ray.intersectPlane(ground, tmp)) { const room = roomAt(tmp.x, tmp.z - OZ); if (room) return { room }; } return null;
  };
  const look = (dx, dy) => { view.yawTo = null; view.yaw -= dx * 0.0032; view.pitch = clamp(view.pitch + dy * 0.0026, -0.75, 1.15); };
  el.addEventListener('pointerdown', (ev) => { document.activeElement?.blur?.(); if (view.intro) { view.intro.s = -1e9; return; } down = { x: ev.clientX, y: ev.clientY, moved: 0 }; if (view.mode === 'walk' && !document.pointerLockElement) el.setPointerCapture(ev.pointerId); });
  el.addEventListener('pointermove', (ev) => {
    if (view.mode === 'walk') { if (document.pointerLockElement === el) return look(ev.movementX, ev.movementY); if (down) { down.moved += Math.abs(ev.movementX) + Math.abs(ev.movementY); if (down.moved > 4) look(ev.movementX, ev.movementY); return; } }
    if (ev.buttons || view.frame % 4) return; const u = pick(ev); el.style.cursor = u ? 'pointer' : ''; for (const ag of agents.values()) ag.hover = !!u && u.agent === ag.id;
  });
  el.addEventListener('pointerup', (ev) => {
    const d = down; down = null; if (!d || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 5 || ev.button) return; const locked = document.pointerLockElement === el, u = locked ? null : pick(ev);
    if (u && u.agent) view.mode === 'plan' ? jumpToAgent(u.agent) : app().openAgent(u.agent); else if (u && u.room) focusRoom(u.room); else if (view.mode === 'walk' && !locked && ev.pointerType === 'mouse') Promise.resolve(el.requestPointerLock?.()).catch(() => {});
  });
  el.addEventListener('pointercancel', () => { down = null; });
  el.addEventListener('wheel', (ev) => { if (view.mode === 'walk') { ev.preventDefault(); view.dist = clamp(view.dist + Math.sign(ev.deltaY) * 0.35, 0, 6); if (view.dist < 0.5) view.dist = ev.deltaY > 0 ? 0.8 : 0; } }, { passive: false });
  document.addEventListener('pointerlockchange', () => body.classList.toggle('mouselook', document.pointerLockElement === el));
  const MOVE = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/;
  addEventListener('keydown', (ev) => {
    const a = document.activeElement; if (/INPUT|TEXTAREA|SELECT/.test(a?.tagName || '') || !$('#drawer').hidden || ev.ctrlKey || ev.metaKey || ev.altKey || !body.classList.contains('on-floor')) return;
    if (ev.code === 'KeyV') { if (!ev.repeat) toggleFlat(); ev.preventDefault(); return; } if (body.classList.contains('flat')) return;
    if (MOVE.test(ev.code)) { if (a?.closest?.('.hud')) a.blur(); else if (ev.code === 'Space' && a && a !== body) return; if (view.intro && !ev.repeat) view.intro.s = -1e9; if (view.mode === 'plan') { if (!ev.code.startsWith('Shift') && ev.code !== 'Space') setMode('walk'); else return; } keys.add(ev.code); ev.preventDefault(); return; }
    if (ev.repeat) return; const n = /^(?:Digit|Numpad)(\d)$/.exec(ev.code);
    if (ev.code === 'KeyE') act(); else if (ev.code === 'KeyP') music.toggle(); else if (ev.code === 'KeyN') music.step(1); else if (ev.code === 'KeyM' || (n && n[1] === '0')) overview(); else if (n) { const r = app().ROOMS[n[1] - 1]; if (r) focusRoom(r.id); } else if (ev.code === 'KeyF') toggleFullscreen(); else if (ev.code === 'KeyH') togglePanels(); else if (ev.code === 'KeyT') cycleLight(); else return; ev.preventDefault();
  });
  addEventListener('keyup', (ev) => keys.delete(ev.code)); addEventListener('blur', () => keys.clear()); document.addEventListener('visibilitychange', () => keys.clear());
}

// ---------------------------------------------------------------- on-screen controls
const MX = (x) => (x + 30) * 4 + 2, MZ = (z) => (z + 14) * 4 + 2;
function buildHud() {
  const rooms = app().ROOMS.filter((r) => PLAN[r.id]), hud = div('hud');
  hud.innerHTML = `
    <div class="hud-map hud-card"><div class="hud-top"><b class="hud-clock"></b><button data-a="light" title="Change the light (T). Live follows New York's real time">Light</button></div>
      <svg viewBox="0 0 244 100" role="group" aria-label="Map of the office. Pick a room to go there"><rect x="2" y="2" width="240" height="96" rx="2" class="m-floor"/>
        ${rooms.map((r, i) => { const p = PLAN[r.id], x = MX(p.x0), y = MZ(p.z0), w = (p.x1 - p.x0) * 4, h = (p.z1 - p.z0) * 4; return `<g class="m-room" data-room="${r.id}" tabindex="0" role="button" aria-label="Go to ${esc(r.name)}"><title>${esc(r.name)} (${i + 1})</title><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.color}"/><text x="${x + w / 2}" y="${y + h / 2 + 4}">${i + 1}</text></g>`; }).join('')}
        <g class="m-dots"></g><path class="m-me" d="M0,-7 L5,5 L0,2.5 L-5,5Z"/></svg>
      <div class="hud-tools"><button data-a="plan" aria-pressed="false" title="See the whole floor from above (M)">Floor plan</button><button data-a="panels" title="Hide or show the panels (H)">Panels</button><button data-a="full" title="Fullscreen (F)">Fullscreen</button><button data-a="flat" title="Simple 2D view (V)">2D</button></div>
      <div class="hud-music"><span class="mu-title">No songs yet</span><button data-a="prev" aria-label="Previous song" title="Previous song">⏮</button><button data-a="music" aria-label="Play or pause the music" title="Play or pause (P)">▶</button><button data-a="next" aria-label="Next song" title="Next song (N)">⏭</button><input type="range" min="0" max="100" aria-label="Music volume" title="Volume"></div></div>
    <div class="hud-keys hud-card"><div class="kb" aria-hidden="true"><kbd>W</kbd><br><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><p class="walk-only"><span>Walk</span><br><b>Shift</b> run &nbsp;<b>Mouse</b> look<br><b>M</b> floor plan &nbsp;<b>1–9</b> rooms<br><b>E</b> talk or sit &nbsp;<b>P</b> music &nbsp;<b>N</b> next</p><p class="plan-only"><span>Floor plan</span><br>Click a room or a person to go there<br><b>Drag</b> turn &nbsp;<b>Scroll</b> zoom &nbsp;<b>M</b> back</p></div>
    <div class="hud-note" role="status"></div><div class="hud-prompt hud-card"></div><p class="hud-free">Press <b>Esc</b> to free the mouse</p>
    <p class="hud-credit">Map: NYC Open Data · © OpenStreetMap contributors</p>`;
  host.append(hud);
  const go = (ev) => { const g = ev.target.closest('.m-room'); if (g) { focusRoom(g.dataset.room); g.blur(); return true; } };
  hud.addEventListener('click', (ev) => {
    if (go(ev)) return; if (ev.target.closest('.hud-prompt')) return act(); const b = ev.target.closest('button'); if (!b) return; b.blur();
    ({ plan: overview, panels: togglePanels, full: toggleFullscreen, flat: toggleFlat, light: cycleLight, music: () => music.toggle(), next: () => music.step(1), prev: () => music.step(-1) })[b.dataset.a]?.();
  });
  const vol = $('.hud-music input', hud); vol.value = Math.round(music.vol * 100); vol.addEventListener('input', () => music.volume(vol.value / 100)); vol.addEventListener('change', () => vol.blur());
  hud.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && go(ev)) ev.preventDefault(); });
}
function paintMusic() {
  const box = $('.hud-music'); if (!box) return; const n = music.songs.length, t = $('.mu-title', box); box.classList.toggle('empty', !n); t.textContent = n ? music.title : 'Speakers: no songs yet'; t.title = n ? `${music.title} (${music.i + 1} of ${n})` : 'Put mp3 files in the Music folder';
  $('[data-a="music"]', box).textContent = music.playing ? '⏸' : '▶'; floor.speakerLed.color.set(music.playing ? '#8fe0ae' : '#33302b');
}
function paintMap() {
  const m = $('.m-me'); if (!m) return; m.setAttribute('transform', `translate(${MX(me.p.x).toFixed(1)},${MZ(me.p.z).toFixed(1)}) rotate(${(180 - me.ry * 180 / Math.PI).toFixed(0)})`);
  const box = $('.m-dots'); while (box.childNodes.length < agents.size) box.append(document.createElementNS('http://www.w3.org/2000/svg', 'circle')); let i = 0;
  for (const ag of agents.values()) { const c = box.childNodes[i++], p = ag.g.position; c.setAttribute('cx', MX(p.x).toFixed(1)); c.setAttribute('cy', MZ(p.z).toFixed(1)); c.setAttribute('r', ag.status === 'working' || ag.state !== 'seat' ? 2.6 : 1.5); c.setAttribute('class', ag.state !== 'seat' ? 'walk' : ag.status); }
}
function buildSigns() { // room names over the floor plan
  for (const [id, r] of Object.entries(PLAN)) {
    const name = id === 'lounge' ? 'Lounge' : app().ROOMS.find((x) => x.id === id)?.name; if (!name) continue; const el = div('wr', `<span>${esc(name)}</span><small></small>`); el.style.setProperty('--c', r.color);
    el.addEventListener('click', () => focusRoom(id)); const obj = new CSS2DObject(el); obj.center.set(0.5, 1); obj.position.set(r.cx, 3.1, r.side === 'N' ? -5 : r.side === 'S' ? 1.2 : r.cz); obj.visible = false; floor.group.add(obj); signs.push({ id, el, obj, small: $('small', el) });
  }
}
function cycleLight() { const o = ['live', 'day', 'sunset', 'night']; setLight(o[(o.indexOf(view.light) + 1) % o.length]); }
function togglePanels() { body.classList.toggle('clean'); }
function toggleFlat() { const flat = body.classList.toggle('flat'); document.exitPointerLock?.(); keys.clear(); if (!flat) layout(); }
function toggleFullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }

// Name tags: only people you could actually see or who are busy, so the room stays calm.
function updateTags() {
  const plan = view.mode === 'plan', cam = camera.position, zoom = plan ? cam.distanceTo(controls.target) : 0, px = cam.x, pz = cam.z - OZ;
  for (const ag of agents.values()) {
    const p = ag.g.position, d = Math.hypot(p.x - px, p.z - pz), busy = ag.status === 'working' || ag.state !== 'seat', sit = ag.desk.pose === 'sit' && ag.state === 'seat';
    ag.far = !plan && d > 16; ag.person.shadows(plan ? zoom < 45 : d < 13); ag.obj.position.set(p.x, (sit ? 1.38 : 1.8) * ag.person.scale + 0.1, p.z);
    const show = !view.intro && (plan ? ag.hover || busy || zoom < 26 : (d < 7 || (busy && d < 16) || ag.hover) && !floorWall({ x: px, z: pz }, p));
    ag.tag.classList.toggle('gone', !show); ag.tag.classList.toggle('nobubble', plan ? zoom > 40 && !ag.hover : d > 9); ag.tag.classList.toggle('far', plan ? zoom > 30 : d > 5);
  }
}

// ---------------------------------------------------------------- loop
function loop(now) {
  requestAnimationFrame(loop);
  const gap = now - view.prev; view.prev = now;
  if (document.hidden || body.classList.contains('flat') || !body.classList.contains('on-floor')) { view.slow = 0; return; }
  // While the local AI is working it needs the graphics card: draw half as often unless you are moving.
  const busy = keys.size || view.intro || view.anim || planes.length || document.pointerLockElement; if (view.quiet && !busy && now - view.lastRender < 31) return; view.lastRender = now;
  const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime; view.frame++;
  if (view.frame > 90 && gap < 400) { view.slow = view.slow * 0.97 + (gap > 27 ? 0.03 : 0); if (view.slow > 0.6 && view.level < LEVELS.length - 1) { view.level++; view.slow = 0; view.frame = 0; store.set('quality', view.level); layout(); } } // too slow: lower the resolution a step
  let carrying = false; for (const ag of agents.values()) if (ag.state !== 'seat') carrying = true;
  updateMe(dt, t); for (const ag of agents.values()) { updateAgent(ag, dt, t); if (ag.flash > 0) { ag.flash = Math.max(0, ag.flash - dt * 0.9); ag.tag.classList.toggle('ping', ag.flash > 0); } }
  updatePlanes(dt); updateCamera(dt, now); city.tick(t);
  if (view.frame % 6 === 0) { updateTags(); findNear(); paintMap(); }
  if (view.frame % (me.v.lengthSq() > 0.05 || carrying ? 2 : 8) === 0) sun.shadow.needsUpdate = true;
  cityCam.position.copy(camera.position); cityCam.quaternion.copy(camera.quaternion); cityCam.fov = camera.fov; cityCam.aspect = camera.aspect; cityCam.view = camera.view; cityCam.updateProjectionMatrix();
  music.hear(view.mode === 'plan' ? camera.position : tmp2.copy(W3(me.p.x, 1.6, me.p.z)), camera.quaternion);
  composer.render(dt); labels.render(scene, camera);
  if (!view.ready && view.frame > 3 && gap < 400) { view.ready = true; $('.world-loading')?.remove(); if (view.intro) view.intro.s = now + 200; } // first frames are slow: start the fly-in once the picture runs
}

// ---------------------------------------------------------------- public API for app.js
window.officeWorld = {
  setAgent, handoff, rebuild, overview, focusRoom, focusAgent, toggleFlat, setLight: (m) => city && setLight(m),
  setJob(running, local) { const q = running && local; if (view.quiet && !q && view.level) { view.level = Math.max(0, view.level - 1); store.set('quality', view.level); if (renderer && composer) layout(); } view.quiet = q; },
  state: () => ({ mode: view.mode, me: [me.p.x, me.p.z, me.ry], yaw: view.yaw, room: me.room, near: me.near && me.near.id, sit: me.sit ? (me.sit.up ? 'up' : me.sit.down ? 'down' : 'going') : null, couch: !!me.couch, music: music && { songs: music.songs, title: music.title, playing: music.playing, at: music.audio.currentTime, gain: music.gain, ctx: music.ctx && music.ctx.state }, level: view.level, mood: view.mood, intro: !!view.intro, agents: [...agents.values()].map((a) => [a.id, a.state, a.status, +a.g.position.x.toFixed(2), +a.g.position.z.toFixed(2)]) }),
};
document.getElementById('btn-3d')?.addEventListener('click', () => { if (body.classList.contains('flat')) toggleFlat(); });

async function start() {
  if (!await init()) return;
  rebuild(); const S = app().S; window.officeWorld.setJob(!!S.job, S.settings && S.settings.brain === 'local');
  rig(1); const a = new V3(-330, 300, -900), b = W3(-30, 14, -110), c = W3(-1.5, 2.4, -15.5);
  if (!reduceMotion && store.get('intro', '1') !== '0') view.intro = { s: Infinity, ms: 5200, curve: new THREE.CatmullRomCurve3([a, b, c, want.p.clone()]), look: new V3(30, 150, 0) };
  else place('lounge');
  requestAnimationFrame(loop);
}
if (window.officeApp && window.officeApp.ready) start(); else addEventListener('office-ready', start, { once: true });
