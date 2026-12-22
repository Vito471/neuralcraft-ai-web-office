#!/usr/bin/env node
// Site tester: opens every page of a finished site in real (headless) Chrome, at desktop and phone size,
// clicks every button, checks every link, image, form and anchor, and writes a report.
// No packages needed: it talks to the installed Chrome over the DevTools protocol.
//
//   node office/app/tools/site-test.js clients/<id>/site [--out clients/<id>/qa]
//
// Fix orders: when clients/<id>/site-original exists (the client's site as it arrived), every page is also compared
// with it, so a repair can't pass by deleting or redirecting what was broken.
//
// Exit code 0 = PASS (no failures; warnings allowed), 1 = FAIL.
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn } = require('child_process');
const { parseHeaders } = require('./security-check');

const SITE = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv.includes('--shots');
const OUT = path.resolve(process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : path.join(SITE, '..', 'qa'));
const CHROMES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const VIEWS = [{ name: 'desktop', width: 1440, height: 900, mobile: false }, { name: 'phone', width: 375, height: 812, mobile: true }];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const issues = []; // { level: 'fail'|'warn', page, view, what }
const checked = { pages: 0, buttons: 0, links: 0, images: 0, forms: 0, anchors: 0, focus: 0 };
const add = (level, page, view, what) => { if (!issues.some((i) => i.page === page && i.what === what)) issues.push({ level, page, view, what }); };

// ---------- a tiny static server for the site folder ----------
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
function serve(ROOT = SITE) {
  const hf = path.join(ROOT, '_headers'), headers = fs.existsSync(hf) ? parseHeaders(fs.readFileSync(hf, 'utf8')) : () => ({}); // the site is tested with its own security headers on, as the host will send them
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let f = path.join(ROOT, p);
      if (!f.startsWith(ROOT)) { rsp.writeHead(403); return rsp.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
      if (!fs.existsSync(f)) { rsp.writeHead(404); return rsp.end('not found'); }
      rsp.writeHead(200, { ...headers(p), 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

// ---------- Chrome over the DevTools protocol ----------
async function launch() {
  const exe = CHROMES.find((c) => fs.existsSync(c));
  if (!exe) throw new Error('No Chrome, Edge or Brave found on this PC.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-test-'));
  const ch = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((res, rej) => {
    let buf = '';
    const t = setTimeout(() => rej(new Error('Chrome did not start')), 20000);
    ch.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\S+)/.exec(buf); if (m) { clearTimeout(t); res(m[1]); } });
  });
  return { ch, ws, dir };
}
function connect(url) {
  return new Promise((res, rej) => {
    const sock = new WebSocket(url); let id = 0; const wait = new Map(); const handlers = [];
    sock.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && wait.has(d.id)) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w.rej(new Error(d.error.message)) : w.res(d.result); }
      else if (d.method) handlers.forEach((h) => h(d));
    };
    sock.onerror = rej;
    sock.onopen = () => res({
      send: (method, params = {}, sessionId) => new Promise((r, j) => { const n = ++id; wait.set(n, { res: r, rej: j }); sock.send(JSON.stringify({ id: n, method, params, sessionId })); }),
      on: (h) => handlers.push(h),
      close: () => sock.close(),
    });
  });
}

async function openPage(cdp, view) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => cdp.send(m, p, sessionId);
  const events = { errors: [], failed: [], loaded: false };
  cdp.on((d) => {
    if (d.sessionId !== sessionId) return;
    if (d.method === 'Runtime.exceptionThrown') events.errors.push((d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text || 'error').split('\n')[0]);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') events.errors.push('console.error: ' + d.params.args.map((a) => a.value || a.description || '').join(' ').slice(0, 200));
    if (d.method === 'Network.responseReceived' && d.params.response.status >= 400) events.failed.push(`${d.params.response.status} ${d.params.response.url}`);
    if (d.method === 'Network.loadingFailed' && !/ERR_ABORTED/.test(d.params.errorText)) events.failed.push(`${d.params.errorText} (${d.params.requestId})`);
    if (d.method === 'Log.entryAdded' && /Content Security Policy/i.test(d.params.entry.text)) events.errors.push('the security policy (_headers) blocks something this page needs: ' + d.params.entry.text.slice(0, 220));
    if (d.method === 'Page.loadEventFired') events.loaded = true;
  });
  await s('Page.enable'); await s('Runtime.enable'); await s('Network.enable'); await s('Log.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile });
  if (view.mobile) await s('Emulation.setTouchEmulationEnabled', { enabled: true });
  const evalJs = async (expr) => { const r = await s('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result.value; };
  const go = async (url) => { events.loaded = false; await s('Page.navigate', { url }); for (let i = 0; i < 100 && !events.loaded; i++) await sleep(100); await sleep(400); };
  const click = async (x, y) => {
    if (view.mobile) { await s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return; }
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await s('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };
  const key = async (k, code) => { for (const type of ['keyDown', 'keyUp']) await s('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: k === 'Tab' ? 9 : k === 'Escape' ? 27 : 13 }); };
  return { s, events, evalJs, go, click, key, close: () => cdp.send('Target.closeTarget', { targetId }) };
}

// ---------- what we look at on each page ----------
const SCAN = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('[inert],[hidden],[aria-hidden="true"]'); };
  const label = (e) => (e.getAttribute('aria-label') || e.innerText || e.value || e.title || e.getAttribute('href') || e.tagName).trim().replace(/\\s+/g, ' ').slice(0, 60);
  const sel = (e) => { const a = []; for (let n = e; n && n.nodeType === 1 && a.length < 6; n = n.parentElement) { let s = n.tagName.toLowerCase(); if (n.id) { a.unshift(s + '#' + CSS.escape(n.id)); break; } const p = n.parentElement; if (p) s += ':nth-child(' + ([...p.children].indexOf(n) + 1) + ')'; a.unshift(s); } return a.join(' > '); };
  const buttons = [...document.querySelectorAll('button, [role="button"], summary, input[type="button"], input[type="submit"], input[type="reset"]')]
    .filter(vis).map((e) => ({ sel: sel(e), label: label(e), type: e.type || '', inForm: !!e.closest('form'), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, name: !!(e.getAttribute('aria-label') || e.innerText.trim() || e.value || e.title || e.getAttribute('aria-labelledby')) }));
  const links = [...document.querySelectorAll('a')].map((e) => ({ href: e.getAttribute('href'), abs: e.href, label: label(e), visible: vis(e), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, name: !!(e.getAttribute('aria-label') || e.textContent.trim() || e.querySelector('img[alt]:not([alt=""]),svg title')), blank: e.target === '_blank', rel: e.rel }));
  const images = [...document.images].map((i) => ({ src: i.currentSrc || i.src, ok: i.complete && i.naturalWidth > 0, alt: i.hasAttribute('alt'), lazy: i.loading === 'lazy' }));
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  const forms = [...document.forms].map((f) => ({ sel: sel(f), action: f.getAttribute('action') || '', method: f.method, netlify: f.hasAttribute('data-netlify') || f.hasAttribute('netlify'),
    unlabeled: [...f.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea')].filter((i) => !(i.labels && i.labels.length) && !i.getAttribute('aria-label') && !i.getAttribute('aria-labelledby')).map((i) => i.name || i.id || i.type),
    required: f.querySelectorAll('[required]').length, hasSubmit: !!f.querySelector('button:not([type=button]), input[type=submit]') }));
  return { title: document.title, lang: document.documentElement.lang, buttons, links, images, ids, forms,
    // clientWidth, not innerWidth: a phone browser widens innerWidth to fit a page that is too wide, which hid the problem
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    // the elements that stick out of their own parent are the cause; fixed bars and scroll strips only follow or hide it
    widest: [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(), w = document.documentElement.clientWidth; if (!r.width || r.right <= w + 1 || r.right <= p.right + 1) return false;
      for (let n = e; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); if (c.position === 'fixed' || (n !== e && /auto|scroll|hidden|clip/.test(c.overflowX))) return false; } return true; })
      .map((e) => '<' + e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.getAttribute('class') ? '.' + e.getAttribute('class').trim().split(/\\s+/).join('.') : '') + '> (' + Math.round(e.getBoundingClientRect().width) + 'px wide)').filter((x, k, l) => l.indexOf(x) === k).slice(0, 3).join(', '), h1: document.querySelectorAll('h1').length };
})()`;
const SNAP = `(() => { const b = document.body; return [location.href, [...document.documentElement.attributes, ...b.attributes].map((a) => a.name + '=' + a.value).join(), [...document.querySelectorAll('[aria-expanded],[aria-pressed],[aria-selected],[open],details,dialog,[hidden],[inert]')].map((e) => e.tagName + (e.getAttribute('aria-expanded')||'') + (e.getAttribute('aria-pressed')||'') + (e.getAttribute('aria-selected')||'') + e.hasAttribute('open') + e.hidden + e.inert + e.className).join('|'), scrollY, document.body.innerText.length].join('§'); })()`;

// Real screenshots: true device size (1440x900 / 375x812), scrolled through so lazy content and reveals run, then the full page.
async function shoot(cdp, base, file, view) {
  const pg = await openPage(cdp, view);
  try {
    await pg.go(base + '/' + file.replace(/\\/g, '/'));
    await pg.evalJs('(async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=innerHeight/2){scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}await new Promise(r=>setTimeout(r,1200));scrollTo(0,0);await new Promise(r=>setTimeout(r,600));})()');
    // Full-page captures stretch fixed/sticky bars down the page: pin them where they sit at the top first.
    await pg.evalJs("document.querySelectorAll('body *').forEach(e=>{const p=getComputedStyle(e).position;if(p==='fixed')e.style.position='absolute';else if(p==='sticky')e.style.position='relative';})");
    const m = await pg.s('Page.getLayoutMetrics');
    const w = view.width, h = Math.min(Math.ceil((m.cssContentSize || m.contentSize).height), 16000);
    const shot = await pg.s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    await pg.go(base + '/' + file.replace(/\\/g, '/')); await sleep(1500);
    await pg.evalJs('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    const top = await pg.s('Page.captureScreenshot', { format: 'png' });
    const name = file.replace(/\\/g, '/').replace(/\.html$/i, '').replace(/[\/]/g, '-');
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, `shot-${name}-${view.name}-full.png`), Buffer.from(shot.data, 'base64'));
    fs.writeFileSync(path.join(OUT, `shot-${name}-${view.name}-first-screen.png`), Buffer.from(top.data, 'base64'));
  } catch (e) { add('warn', file, view.name, 'Could not take screenshot: ' + e.message); } finally { await pg.close().catch(() => {}); }
}

// Text you can't read: every visible text element's colour against the solid background behind it (WCAG contrast).
// Also quotes that look like testimonials but are not marked as client-provided (invented reviews are banned).
const READ = `(() => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cv.clearRect(0,0,1,1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0,0,1,1); const d = cv.getImageData(0,0,1,1).data;
    const m = /\\/\\s*([\\d.]+%?)\\s*\\)|rgba\\([^,)]*,[^,)]*,[^,)]*,\\s*([\\d.]+%?)\\s*\\)/.exec(c); let a = 1; if (/transparent/.test(c)) a = 0; else if (m) { const v = m[1] || m[2]; a = v.endsWith('%') ? parseFloat(v)/100 : parseFloat(v); }
    return [d[0], d[1], d[2], a]; };
  const lum = ([r,g,b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }; return 0.2126*f(r) + 0.7152*f(g) + 0.0722*f(b); };
  const over = (top, under) => { const a = top[3]; return [top[0]*a + under[0]*(1-a), top[1]*a + under[1]*(1-a), top[2]*a + under[2]*(1-a), 1]; };
  const bgOf = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && !/radial-gradient\\(.{0,60}?1px/.test(cs.backgroundImage)) return null; // picture or gradient behind: can't judge
      const c = rgba(cs.backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] >= 1) break; } }
    let b = [255,255,255,1]; for (let i = layers.length - 1; i >= 0; i--) b = over(layers[i], b); return b; };
  const out = [], seen = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (/^(SCRIPT|STYLE|NOSCRIPT|SVG|PATH|TEMPLATE|OPTION)$/i.test(e.tagName)) continue;
    const txt = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\\s+/g, ' ').trim();
    if (txt.length < 2) continue;
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || cs.display === 'none' || e.closest('[hidden],[aria-hidden="true"],.sr-only,.visually-hidden,.skip-link')) continue;
    let op = 1; for (let n = e; n; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity); if (op < 0.2) continue;
    const bg = bgOf(e); if (!bg) continue;
    const fg = over(rgba(cs.color), bg); const L1 = lum(fg), L2 = lum(bg);
    const ratio = (Math.max(L1,L2) + 0.05) / (Math.min(L1,L2) + 0.05);
    const px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700; const large = px >= 24 || (bold && px >= 18.66);
    const need = large ? 3 : 4.5;
    if (ratio < need) { const k = txt.slice(0,40) + '|' + ratio.toFixed(1); if (!seen.has(k)) { seen.add(k); out.push({ text: txt.slice(0, 50), ratio: Math.round(ratio*100)/100, need, el: '<' + e.tagName.toLowerCase() + (e.getAttribute('class') ? '.' + e.getAttribute('class').trim().split(/\\s+/).join('.') : '') + '>', dark: L2 < 0.18, color: cs.color, bg: 'rgb(' + bg.slice(0,3).map(Math.round).join(',') + ')' }); } }
  }
  // text cut off at the right edge of the screen by a container that hides what sticks out
  const cut = [], W = document.documentElement.clientWidth, name = (e) => '<' + e.tagName.toLowerCase() + (e.getAttribute('class') ? '.' + e.getAttribute('class').trim().split(/\\s+/).join('.') : '') + '>';
  for (const e of document.querySelectorAll('body *')) {
    const tn = [...e.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim().length > 2); if (!tn || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/i.test(e.tagName) || e.closest('[hidden],[aria-hidden="true"],[inert],.sr-only,.visually-hidden,svg')) continue;
    const rg = document.createRange(); rg.selectNodeContents(tn); const r = rg.getBoundingClientRect(); if (r.width < 1 || r.right <= W + 6 || r.left >= W) continue;
    let skip = false, clip = false, wide = null; for (let n = e; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); if (/auto|scroll/.test(c.overflowX) || c.position === 'fixed' || c.visibility === 'hidden' || parseFloat(c.opacity) < 0.2 || n.getAnimations().length || /marquee|ticker|carousel|slider|track/i.test(n.getAttribute('class') || '')) { skip = true; break; } if (/hidden|clip/.test(c.overflowX)) clip = true; if (!clip && n.getBoundingClientRect().right > n.parentElement.getBoundingClientRect().right + 1) wide = n; }
    if (!skip && clip) cut.push({ text: tn.textContent.replace(/\\s+/g, ' ').trim().slice(0, 40), wide: wide ? name(wide) + ' (' + Math.round(wide.getBoundingClientRect().width) + 'px wide)' : name(e) });
  }
  const quotes = [];
  for (const e of document.querySelectorAll('blockquote, q, [class*="testimon"], [class*="review"], [class*="quote"], [class*="marquee"] span, [class*="stories"] span')) {
    const t = (e.innerText || '').replace(/\\s+/g, ' ').trim();
    if (t.length < 12 || e.closest('[data-client-provided],.ph') || e.querySelector('.ph,[title*="lient to provide" i]')) continue;
    if (/placeholder|client to provide|\\[[^\\]]+\\]|lorem/i.test(t + ' ' + (e.title || '') + ' ' + e.className)) continue;
    if (/["\u201c\u201d]/.test(t) || /^(blockquote|q)$/i.test(e.tagName)) quotes.push(t.slice(0, 70));
  }
  return { cut, low: out.slice(0, 12), quotes: [...new Set(quotes)].slice(0, 6) };
})()`;

// ---------- hints: name the likely fix, so the builder repairs a thing instead of deleting it ----------
const walk = (dir, rel = '') => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? walk(dir, rel + e.name + '/') : [rel + e.name]));
const dist = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };
const closest = (w, list) => { const r = list.map((x) => [dist(w.toLowerCase(), x.toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0]; return r && r[0] <= Math.max(2, w.length * 0.4) ? r[1] : ''; };
const local = (src) => { try { const u = new URL(src); return /^127\./.test(u.hostname) ? decodeURIComponent(u.pathname).slice(1) : src; } catch { return src; } };
function near(src, kind) {
  const files = walk(SITE).filter((f) => (kind === 'image' ? /\.(svg|png|jpe?g|webp|avif|gif)$/i : /\.html$/i).test(f)), base = path.basename(local(src));
  const hit = closest(base, files.map((f) => path.basename(f)));
  return hit ? `. Closest file in the site: ${files.find((f) => path.basename(f) === hit)} (correct the name, don't remove the ${kind === 'image' ? 'picture' : 'link'})` : kind === 'image' ? '. No similar file in the site: ask the client for it, don\'t remove the picture without saying so' : '';
}
const plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().toLowerCase();
const pageFor = (label) => { const l = String(label || '').toLowerCase().trim(); if (l.length < 4) return ''; return walk(SITE).filter((f) => /\.html$/i.test(f)).find((f) => { const h = fs.readFileSync(path.join(SITE, f), 'utf8'); return plain((/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(h) || [])[1] || '') === l || plain((/<title>([\s\S]*?)<\/title>/i.exec(h) || [])[1] || '').split(/\s*[|,\u2013\u2014-]\s+/)[0] === l; }) || ''; };
function deadSelectors() { // '#ids' the scripts look for that are on no page: the usual reason for a dead button
  const files = walk(SITE), html = files.filter((f) => /\.html$/i.test(f)).map((f) => fs.readFileSync(path.join(SITE, f), 'utf8')).join('\n'), out = [];
  for (const f of files.filter((x) => /\.js$/i.test(x) && !/\.min\./.test(x))) for (const m of fs.readFileSync(path.join(SITE, f), 'utf8').matchAll(/(?:querySelector(?:All)?\(\s*['"`]#|getElementById\(\s*['"`])([\w-]+)/g)) if (!new RegExp(`id=["']${m[1]}["']`).test(html)) out.push(`${f} looks for #${m[1]}, which is on no page`);
  return out.length ? `. Likely reason: ${[...new Set(out)].slice(0, 3).join('; ')}` : '';
}

// A script that looks for an id no page has: that part of the site is dead, even when nothing throws an error.
function checkScripts(pages) {
  const html = pages.map((p) => [p.replace(/\\/g, '/'), fs.readFileSync(path.join(SITE, p), 'utf8')]), ids = [...new Set(html.flatMap(([, h]) => [...h.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1])))];
  for (const f of walk(SITE).filter((x) => /\.js$/i.test(x) && !/\.min\./.test(x))) {
    const js = fs.readFileSync(path.join(SITE, f), 'utf8'), page = (html.find(([, h]) => h.includes(path.basename(f))) || [])[0]; if (!page) continue;
    for (const id of new Set([...js.matchAll(/(?:querySelector(?:All)?\(\s*['"`]#|getElementById\(\s*['"`])([\w-]+)['"`]/g)].map((m) => m[1]))) {
      if (ids.includes(id) || new RegExp(`id\\s*=\\s*\\\\?["'\`]${id}\\b`).test(js)) continue; // created by the script itself
      const c = closest(id, ids); add(c ? 'fail' : 'warn', page, 'script', `${f} looks for the id "${id}", which is on no page, so that part does nothing${c ? `. Closest id in the pages: "${c}"` : ''}`);
    }
  }
}

// ---------- fix orders: nothing the client had may disappear ----------
const INVENTORY = `(async () => {
  for (const i of document.images) i.loading = 'eager'; await Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 4000))]);
  const t = (e) => (e.textContent || '').replace(/\\s+/g, ' ').trim();
  const texts = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode; if (!/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.parentElement.tagName)) { const s = n.textContent.replace(/\\s+/g, ' ').trim(); if (s.length > 1) texts.push(s); } }
  return { images: [...document.images].map((i) => ({ src: i.getAttribute('src') || '', alt: (i.alt || '').trim(), ok: i.naturalWidth > 0 })),
    links: [...document.querySelectorAll('a[href]')].map((a) => ({ label: a.getAttribute('aria-label') || t(a), href: a.getAttribute('href'), abs: a.href })),
    buttons: [...document.querySelectorAll('button,[role="button"],input[type="submit"],summary')].map((b) => b.getAttribute('aria-label') || t(b) || b.value || ''),
    fields: [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]),select,textarea')].map((f) => f.name || f.id || f.type), ids: [...document.querySelectorAll('[id]')].map((e) => e.id), all: texts.join(' '), texts };
})()`;
async function compareWithOriginal(cdp, base) {
  const ORIG = path.join(SITE, '..', 'site-original'); if (!fs.existsSync(path.join(ORIG, 'index.html'))) return;
  const srv = await serve(ORIG), obase = `http://127.0.0.1:${srv.address().port}`;
  const read = async (b, f) => { const pg = await openPage(cdp, VIEWS[0]); try { await pg.go(b + '/' + f); return await pg.evalJs(INVENTORY); } finally { await pg.close().catch(() => {}); } };
  const works = async (l, page, ids) => { const u = new URL(l.abs); if (u.origin !== obase) return true; const r = await fetch(u.origin + u.pathname).catch(() => ({ status: 0 })); return r.status === 200 && (!u.hash || u.pathname !== new URL(obase + '/' + page).pathname || ids.includes(decodeURIComponent(u.hash.slice(1)))); };
  const target = (l) => { const u = new URL(l.abs); return /^(127\.0\.0\.1)$/.test(u.hostname) ? u.pathname.replace(/\/index\.html$/, '/') + u.hash : u.href; };
  try {
    for (const f of walk(ORIG).filter((x) => /\.html$/i.test(x))) {
      const bad = (what) => add('fail', f, 'compared with the original', what);
      if (!fs.existsSync(path.join(SITE, f))) { bad('This page was deleted. Put it back'); continue; }
      const a = await read(obase, f), b = await read(base, f); checked.compared = (checked.compared || 0) + 1;
      const left = [...b.images]; for (const i of a.images) { const k = left.findIndex((x) => (i.alt && x.alt === i.alt) || x.src === i.src); if (k >= 0) left.splice(k, 1); else bad(`The picture "${i.alt || i.src}" was removed. Put it back exactly as in site-original/${f}${i.ok ? ' (it was not broken)' : near(i.src, 'image')}`); }
      const lost = (name, x, y) => { const rest = [...y]; for (const v of x) { const k = rest.indexOf(v); if (k >= 0) rest.splice(k, 1); else if (v) bad(`The ${name} "${v.slice(0, 60)}" was removed or renamed. Put it back as it was`); } };
      lost('button', a.buttons, b.buttons); lost('form field', a.fields, b.fields);
      const links = [...b.links]; for (const l of a.links) { const k = links.findIndex((x) => x.label === l.label); if (k < 0) { bad(`The link "${l.label.slice(0, 60)}" was removed or renamed. Put it back as it was`); continue; }
        const n = links.splice(k, 1)[0]; if (target(n) === target(l)) continue;
        if (await works(l, f, a.ids)) bad(`The link "${l.label}" worked and went to ${l.href}, now it goes to ${n.href}. Change it back`);
        else { const p = pageFor(l.label); if (p && target(n).split('#')[0].slice(1) !== p) bad(`The link "${l.label}" now goes to ${n.href}, but the page about this is ${p}. Link there`); } }
      for (const t of new Set(a.texts)) if (!b.all.includes(t)) bad(`The text "${t.slice(0, 70)}" was removed or changed. The client's words stay as they are`);
    }
  } finally { srv.close(); }
}

async function testPage(cdp, base, file, view) {
  const url = base + '/' + file.replace(/\\/g, '/');
  const pg = await openPage(cdp, view);
  const P = file.replace(/\\/g, '/');
  try {
    await pg.go(url);
    let d = await pg.evalJs(SCAN);
    checked.pages++;
    // Load problems
    pg.events.errors.forEach((e) => add('fail', P, view.name, `JavaScript error on load: ${e}`));
    pg.events.failed.filter((e) => !d.images.some((im) => !im.ok && e.endsWith(' ' + im.src))).forEach((e) => /\/favicon\.ico$/.test(e) ? add('warn', P, view.name, 'The site has no tab icon (favicon)') : add('fail', P, view.name, `File failed to load: ${e.replace(/https?:\/\/127\.0\.0\.1:\d+\//, '')}`));
    if (d.overflow > 1) add('fail', P, view.name, `Page is ${d.overflow}px wider than the screen (sideways scrolling)${d.widest ? `; too wide: ${d.widest}` : ''}`);
    if (!d.title) add('fail', P, view.name, 'Page has no <title>');
    if (!d.lang) add('warn', P, view.name, 'No lang attribute on <html>');
    if (d.h1 !== 1) add('warn', P, view.name, `Page has ${d.h1} <h1> headings (should be 1)`);
    // Images (scroll to the bottom first so lazy images load)
    await pg.evalJs('(async()=>{for(let y=0;y<document.body.scrollHeight;y+=innerHeight/1.5){scrollTo(0,y);await new Promise(r=>setTimeout(r,60));}scrollTo(0,0);await Promise.race([Promise.all([...document.images].map(i=>{i.loading="eager";return i.decode().catch(()=>{});})),new Promise(r=>setTimeout(r,5000))]);await new Promise(r=>setTimeout(r,300));})()');
    d = await pg.evalJs(SCAN);
    // Readable text and honest quotes (after the scroll above, so reveal animations have run)
    const rd = await pg.evalJs(READ).catch(() => null);
    if (rd) {
      checked.contrast = (checked.contrast || 0) + 1;
      for (const c of rd.low) add(c.ratio < 3 ? 'fail' : 'warn', P, view.name, `Text hard to read: "${c.text}" is ${c.color} on ${c.bg}, contrast ${c.ratio}:1 (needs ${c.need}:1)${c.ratio < 1.6 ? ' — practically invisible' : ''}. It is in ${c.el}, and its background is ${c.dark ? 'dark: give it a light colour' : 'light: give it a dark colour'}`);
      if (view.mobile) for (const wide of new Set(rd.cut.map((c) => c.wide))) add('fail', P, view.name, `Text is cut off at the right edge of the screen ("${rd.cut.find((c) => c.wide === wide).text}"); too wide: ${wide}`);
      if (view.name === 'desktop') for (const q of rd.quotes) add('fail', P, view.name, `Looks like a testimonial or review: "${q}". Invented quotes are banned: use [CLIENT TO PROVIDE] unless the client gave it (then add data-client-provided to its container)`);
    }
    for (const im of d.images) { checked.images++; if (!im.ok) add('fail', P, view.name, `Broken image: ${local(im.src)} does not load${near(im.src, 'image')}`); if (!im.alt) add('fail', P, view.name, `Image without alt text: ${im.src}`); }
    // Links and anchors (desktop pass only; they are the same on phone)
    if (view.name === 'desktop') for (const l of d.links) {
      checked.links++;
      if (P !== '404.html' && /^\/(?!\/)/.test(l.href || '')) add('warn', P, view.name, `Link "${l.label}" goes to "${l.href}": that opens the top of the computer's drive when the site is opened as files. Use index.html or a relative path`);
      const h = l.href || '';
      if (!h || h === '#') { add('fail', P, view.name, `Link "${l.label}" goes nowhere (href="${h}")`); continue; }
      if (/^javascript:/i.test(h)) { add('warn', P, view.name, `Link "${l.label}" uses javascript: (should be a button)`); continue; }
      if (l.visible && !l.name) add('fail', P, view.name, `Link with no readable name (${h})`);
      if (/^mailto:/i.test(h)) { if (!/^mailto:[^@\s]+@[^@\s]+\.[a-z]{2,}/i.test(h)) add('fail', P, view.name, `Bad email link: ${h}`); continue; }
      if (/^tel:/i.test(h)) { if (!/^tel:\+?[\d\s().-]{6,}$/.test(h)) add('fail', P, view.name, `Bad phone link: ${h}`); continue; }
      if (l.blank && !/noopener|noreferrer/.test(l.rel)) add('warn', P, view.name, `Link "${l.label}" opens a new tab without rel="noopener"`);
      const u = new URL(l.abs);
      if (u.origin === new URL(base).origin) {
        const r = await fetch(u.origin + u.pathname).catch(() => ({ status: 0 }));
        if (r.status !== 200) add('fail', P, view.name, `Broken link "${l.label}": ${u.pathname.slice(1)} does not exist${pageFor(l.label) ? `. The page about this is ${pageFor(l.label)}: link there` : near(u.pathname, 'page')}`);
        if (u.hash && u.hash.length > 1) {
          checked.anchors++;
          const id = decodeURIComponent(u.hash.slice(1));
          if (u.pathname === new URL(url).pathname) { if (!d.ids.includes(id)) add('fail', P, view.name, `Link "${l.label}" jumps to #${id}, which does not exist${closest(id, d.ids) ? `. Closest id on this page: #${closest(id, d.ids)}` : ''}`); }
          else { const other = fs.readFileSync(path.join(SITE, u.pathname === '/' ? 'index.html' : u.pathname), 'utf8'); if (!new RegExp(`id=["']${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(other)) add('fail', P, view.name, `Link "${l.label}" jumps to ${u.pathname}#${id}, which does not exist`); }
        }
      } else if (/^https?:/.test(u.protocol)) {
        const r = await fetch(u.href, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 site-test' } }).catch(() => null);
        if (r && r.status === 404) add('fail', P, view.name, `Outside link is dead (404): ${u.href}`);
        else if (!r) add('warn', P, view.name, `Could not reach outside link: ${u.href}`);
      }
    }
    // Tap targets on the phone (WCAG 2.2: at least 24×24 px)
    if (view.mobile) {
      for (const b of d.buttons) if (b.w < 24 || b.h < 24) add('warn', P, view.name, `Button "${b.label}" is small to tap (${Math.round(b.w)}×${Math.round(b.h)}px)`);
      for (const l of d.links) if (l.visible && (l.w < 24 || l.h < 24) && !/^(p|li|span)$/i.test('')) { if (l.h < 16) add('warn', P, view.name, `Link "${l.label}" is small to tap (${Math.round(l.w)}×${Math.round(l.h)}px)`); }
    }
    // Forms
    if (view.name === 'desktop') for (const f of d.forms) {
      checked.forms++;
      if (!f.action && !f.netlify) add('fail', P, view.name, `Form ${f.sel} has no action (it would send nowhere)`);
      if (!f.hasSubmit) add('fail', P, view.name, `Form ${f.sel} has no submit button`);
      f.unlabeled.forEach((n) => add('fail', P, view.name, `Form field "${n}" has no label (add a visible <label for="..."> above it, like the other fields)`));
      if (f.required) {
        const blocked = await pg.evalJs(`(()=>{const f=document.querySelector(${JSON.stringify(f.sel)});return f?!f.checkValidity():true})()`);
        if (!blocked) add('fail', P, view.name, `Form ${f.sel} can be sent empty`);
      }
    }
    // Every button: click it, see that something happens and nothing breaks
    for (const b of d.buttons) {
      checked.buttons++;
      if (!b.name) add('fail', P, view.name, `Button with no readable name (${b.sel})`);
      if (b.inForm && /submit/.test(b.type)) continue; // forms are checked above, never really sent
      await pg.go(url);
      const errs = pg.events.errors.length;
      await pg.evalJs(`(()=>{document.documentElement.style.scrollBehavior='auto';const e=document.querySelector(${JSON.stringify(b.sel)});if(e)e.scrollIntoView({block:'center',behavior:'instant'});})()`);
      await sleep(250);
      const pos = await pg.evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(b.sel)});if(!e)return null;const r=e.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const top=document.elementFromPoint(x,y);return {x,y,on:['aria-checked','aria-pressed','aria-selected'].some((a)=>e.getAttribute(a)==='true'),covered:!!top&&top!==e&&!e.contains(top)&&!top.contains(e)};})()`);
      if (!pos) continue;
      await sleep(150);
      if (pos.covered) { add('fail', P, view.name, `Button "${b.label}" is covered by another element and cannot be clicked`); continue; }
      const before = await pg.evalJs(SNAP);
      await pg.click(pos.x, pos.y); await sleep(600);
      const after = await pg.evalJs(SNAP).catch(() => 'navigated');
      if (pg.events.errors.length > errs) add('fail', P, view.name, `Clicking "${b.label}" causes a JavaScript error: ${pg.events.errors[pg.events.errors.length - 1]}`);
      else if (before === after) { if (!pos.on) add('fail', P, view.name, `Button "${b.label}" does nothing when clicked${deadSelectors()}`); }
      else {
        // A button that opens something (menu, dialog) must close again with Escape or a second click.
        const exp = await pg.evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(b.sel)});return e?e.getAttribute('aria-expanded'):null})()`).catch(() => null);
        if (exp === 'true') {
          await pg.key('Escape', 'Escape'); await sleep(400);
          let again = await pg.evalJs(`document.querySelector(${JSON.stringify(b.sel)}).getAttribute('aria-expanded')`).catch(() => null);
          if (again === 'true') { await pg.click(pos.x, pos.y); await sleep(500); again = await pg.evalJs(`document.querySelector(${JSON.stringify(b.sel)}).getAttribute('aria-expanded')`).catch(() => null); if (again === 'true') add('fail', P, view.name, `"${b.label}" opens but cannot be closed again`); else add('warn', P, view.name, `"${b.label}" does not close with the Escape key`); }
        }
      }
    }
    // Keyboard: Tab through the page and check focus is visible
    if (view.name === 'desktop') {
      await pg.go(url);
      let invisible = 0, seen = new Set();
      for (let i = 0; i < 40; i++) {
        await pg.key('Tab', 'Tab'); await sleep(40);
        const f = await pg.evalJs(`(()=>{const e=document.activeElement;if(!e||e===document.body)return null;const cs=getComputedStyle(e);const r=e.getBoundingClientRect();const vis=(cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth)>0)||cs.boxShadow!=='none'||e.matches(':focus-visible')&&(cs.textDecorationLine!=='none');return {k:e.outerHTML.slice(0,80),vis,off:r.width===0||r.height===0||r.bottom<0||r.right<0||r.left>innerWidth}})()`);
        if (!f) break; if (seen.has(f.k)) break; seen.add(f.k); checked.focus++;
        if (!f.vis) invisible++;
        if (f.off) add('warn', P, view.name, `Keyboard focus lands on something you cannot see: ${f.k.replace(/\s+/g, ' ')}`);
      }
      if (invisible) add('fail', P, view.name, `${invisible} element(s) show no visible focus ring when reached with the Tab key`);
    }
  } catch (e) {
    add('fail', P, view.name, `Tester could not finish this page: ${e.message}`);
  } finally { await pg.close().catch(() => {}); }
}

(async () => {
  if (!fs.existsSync(path.join(SITE, 'index.html'))) { console.error(`No index.html in ${SITE}`); process.exit(2); }
  const pages = fs.readdirSync(SITE, { recursive: true }).filter((f) => /\.html$/i.test(f) && !/node_modules/.test(f)).map(String);
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const { ch, ws, dir } = await launch();
  const cdp = await connect(ws);
  const started = Date.now();
  try {
    for (const view of VIEWS) for (const p of pages) { process.stdout.write(`testing ${p} (${view.name})…\n`); await testPage(cdp, base, p, view); if (SHOTS) await shoot(cdp, base, p, view); }
    checkScripts(pages);
    await compareWithOriginal(cdp, base);
  } finally { cdp.close(); ch.kill(); srv.close(); setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }, 1500); }
  const fails = issues.filter((i) => i.level === 'fail'), warns = issues.filter((i) => i.level === 'warn');
  const verdict = fails.length ? 'FAIL' : 'PASS';
  const line = (i) => `- [${i.page}, ${i.view}] ${i.what}`;
  const md = `# Site test — ${verdict}

Tested ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC by the site tester (headless Chrome, desktop 1440px and phone 375px), in ${Math.round((Date.now() - started) / 1000)}s.
Checked: ${checked.pages} page views, ${checked.buttons} button clicks, ${checked.links} links (${checked.anchors} jump links), ${checked.images} images, ${checked.forms} forms, ${checked.focus} keyboard stops.${checked.compared ? ` Compared ${checked.compared} page(s) with the client's original.` : ''}

## Must fix (${fails.length})
${fails.map(line).join('\n') || 'None.'}

## Should fix (${warns.length})
${warns.map(line).join('\n') || 'None.'}

Not covered by this tester: how it looks (screenshots and the design review do that), real form sending, speed (Lighthouse).
`;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'site-test.md'), md);
  fs.writeFileSync(path.join(OUT, 'site-test.json'), JSON.stringify({ verdict, checked, issues }, null, 1));
  console.log(`\n${verdict}: ${fails.length} must fix, ${warns.length} should fix. Report: ${path.relative(process.cwd(), path.join(OUT, 'site-test.md'))}`);
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('Site test crashed:', e.message); process.exit(2); });
