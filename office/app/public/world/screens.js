// Live desk screens: every monitor shows what its agent is really doing, drawn from the same events as the
// feed (task received, steps, reports). Design, build and QA desks also show a real screenshot of the client
// site they work on (the server renders /preview/<client>/ with headless Chrome when the site files change).
import * as THREE from 'three';

const W = 512, H = 296, SHOT_ROOMS = new Set(['design', 'build', 'qa']);
const clean = (t) => String(t || '').replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim();
const hhmm = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toTimeString().slice(0, 5); };
const CLIENT = /\b([LP]-\d{8}-\d{2})\b/;

function wrap(g, text, maxW) { // greedy word wrap
  const out = []; let line = '';
  for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}

export function makeScreens(app) {
  const shots = new Map(); // client id -> { img, at, loading }
  function shot(id, repaint) { // newest picture of the client's site, refreshed at most every 15 s
    let s = shots.get(id); const now = Date.now();
    if (!s) { s = { img: null, at: 0, loading: false, wait: new Set() }; shots.set(id, s); }
    s.wait.add(repaint);
    if (!s.loading && now - s.at > 15000) {
      s.loading = true; s.at = now; const img = new Image();
      img.onload = () => { s.img = img; s.loading = false; for (const f of s.wait) f(); s.wait.clear(); };
      img.onerror = () => { s.loading = false; };
      img.src = `/api/screen?id=${encodeURIComponent(id)}&t=${Math.floor(now / 15000)}`;
    }
    return s.img;
  }

  function lines(a) { // newest work first, as short real lines
    const out = [];
    for (const e of a.history.slice(-14).reverse()) {
      if (e.ev === 'msg') out.push(['→', `Task from ${app().agentInfo(e.from).name}: ${clean(e.title || e.text)}`, '#8fb7ff']);
      else if (e.ev === 'tool') out.push(['•', clean(e.text), '#c9d1d9']);
      else if (e.ev === 'reply') out.push(['✓', `Report: ${clean(e.text)}`, '#7ee2a8']);
      if (out.length >= 9) break;
    }
    return out;
  }
  function clientOf(a) {
    for (let i = a.history.length - 1; i >= 0; i--) { const e = a.history[i], m = CLIENT.exec(`${e.title || ''} ${e.text || ''}`); if (m) return m[1]; }
    const j = app().S.job; const m = j && CLIENT.exec(j.text || ''); return m ? m[1] : '';
  }

  function paint(ag, c, part) {
    const g = c.getContext('2d'), a = app().S.agents.get(ag.id), st = ag.status, code = ag.desk.kind === 'code';
    const hue = app().hue(ag.id), live = st === 'working';
    g.fillStyle = code ? '#0f1318' : '#151b22'; g.fillRect(0, 0, W, H);
    // header
    g.fillStyle = `hsl(${hue} 35% 22%)`; g.fillRect(0, 0, W, 34);
    g.fillStyle = live ? '#4be3a0' : st === 'done' ? '#8fb7ff' : '#5b6570'; g.beginPath(); g.arc(18, 17, 6, 0, 7); g.fill();
    g.font = '600 17px system-ui, sans-serif'; g.fillStyle = '#f4f1e8'; g.textBaseline = 'middle'; g.fillText(ag.name, 32, 18);
    g.font = '500 14px system-ui, sans-serif'; g.fillStyle = '#b9c4cc'; g.textAlign = 'right';
    g.fillText(live ? `working · ${hhmm(Date.now())}` : a && a.last ? `${st === 'done' ? 'done' : 'idle'} · ${hhmm(a.last)}` : 'idle', W - 12, 18); g.textAlign = 'left';
    const client = SHOT_ROOMS.has(ag.room) ? clientOf(a) : '';
    let top = 46;
    if (part === 'shot' || (part === 'one' && client)) { // the client's real site
      const img = client && shot(client, () => ag.screen && ag.screen.dirty());
      const sh = part === 'shot' ? H - 34 : 150;
      if (img) { const r = Math.max(W / img.width, sh / img.height); g.drawImage(img, 0, 0, W / r, sh / r, 0, 34, W, sh); }
      else { g.fillStyle = '#1d252e'; g.fillRect(0, 34, W, sh); g.fillStyle = '#7f8b95'; g.font = '500 15px system-ui'; g.fillText(client ? `Loading ${client}…` : 'No client site open', 16, 34 + sh / 2); }
      if (client) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 34 + sh - 24, W, 24); g.fillStyle = '#e8eef2'; g.font = '500 13px system-ui'; g.fillText(`Live site · ${client}`, 10, 34 + sh - 12); }
      if (part === 'shot') return; top = 34 + sh + 12;
    }
    if (part === 'doc' && a) { // the newest piece of real writing, in full
      const e = [...a.history].reverse().find((x) => (x.ev === 'reply' || x.ev === 'msg') && clean(x.text).length > 40);
      if (e) { g.font = '700 15px system-ui, sans-serif'; g.fillStyle = '#f4f1e8'; g.fillText((e.ev === 'reply' ? 'Report to ' + app().agentInfo(e.to).name : 'Task from ' + app().agentInfo(e.from).name) + (e.title ? ': ' + clean(e.title).slice(0, 40) : ''), 14, top + 6); top += 26;
        g.font = code ? '13px ui-monospace, Consolas, monospace' : '14px system-ui, sans-serif'; g.fillStyle = '#c9d1d9';
        for (const l of wrap(g, clean(e.text), W - 28)) { if (top > H - 12) break; g.fillText(l, 14, top + 6); top += 18; }
        if (!live) { g.fillStyle = 'rgba(8,12,16,.35)'; g.fillRect(0, 34, W, H - 34); } return; }
    }
    if (!a || !a.history.length) { g.fillStyle = '#7f8b95'; g.font = '500 16px system-ui'; g.fillText('No work yet today', 16, top + 14); return; }
    if (live && a.action) { g.font = '700 16px system-ui, sans-serif'; g.fillStyle = '#f4f1e8'; for (const l of wrap(g, clean(a.action), W - 28).slice(0, 2)) { g.fillText(l, 14, top + 8); top += 21; } top += 6; }
    g.font = code ? '13px ui-monospace, Consolas, monospace' : '14px system-ui, sans-serif';
    for (const [mark, text, col] of lines(a)) {
      if (top > H - 12) break;
      g.fillStyle = col; g.globalAlpha = live ? 1 : 0.6; g.fillText(mark, 12, top + 6);
      g.fillStyle = '#c9d1d9'; const ws = wrap(g, text, W - 44).slice(0, 2);
      for (const l of ws) { if (top > H - 12) break; g.fillText(l, 30, top + 6); top += 18; }
      top += 4; g.globalAlpha = 1;
    }
    if (!live) { g.fillStyle = 'rgba(8,12,16,.35)'; g.fillRect(0, 34, W, H - 34); }
  }

  // one texture per monitor; two-monitor desks show the work left and the client site right
  function attach(ag) {
    const mats = ag.desk.screens; if (!mats.length) return;
    const parts = mats.length > 1 ? ['text', SHOT_ROOMS.has(ag.room) ? 'shot' : 'text2'] : ['one'];
    const cans = mats.map((m, i) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      if (m.map) m.map.dispose(); m.map = t; m.color.set('#ffffff'); m.needsUpdate = true; return { c, t, part: parts[i] };
    });
    let due = 0, timer = 0;
    const draw = () => { timer = 0; due = Date.now(); for (const x of cans) { paint(ag, x.c, x.part === 'text2' ? 'doc' : x.part); x.t.needsUpdate = true; } };
    ag.screen = { dirty: () => { if (timer) return; const w = Math.max(0, 1000 - (Date.now() - due)); timer = setTimeout(draw, w); } }; // at most once a second
    (window.officeScreens ||= new Map()).set(ag.id, cans.map((x) => x.c)); // for checking the screens in the browser console
    draw();
  }
  return { attach };
}
