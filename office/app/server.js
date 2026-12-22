// AI Web Office — local app server. Runs only on this PC (127.0.0.1), no dependencies.
//   node office/app/server.js        then open http://127.0.0.1:4747
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const J = require('./jobs');

const PORT = Number(process.env.OFFICE_PORT || 4747);
const APP = __dirname;
const ROOT = path.resolve(APP, '..', '..');           // the AUTOMATION folder
const PUBLIC = path.join(APP, 'public');
const DATA = path.join(APP, 'data');
const EVENTS = path.join(DATA, 'events.jsonl');
fs.mkdirSync(DATA, { recursive: true });
try { require("./setup").ensureRecords(); } catch {} // a fresh copy gets its empty records from office/starter/
if (!fs.existsSync(EVENTS)) fs.writeFileSync(EVENTS, '');

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.flac': 'audio/flac' };
const MUSIC = path.resolve(process.env.OFFICE_MUSIC || path.join(J.ROOT, 'Music')); // songs for the office speakers (mp3, m4a, ogg, wav, flac)

// ---------- office data ----------
function parseFrontmatter(txt) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(txt);
  const o = {};
  if (m) for (const line of m[1].split(/\r?\n/)) {
    const k = /^([a-zA-Z_]+):\s*(.*)$/.exec(line);
    if (k) o[k[1]] = k[2].replace(/^["']|["']$/g, '');
  }
  return o;
}
function agents() {
  const dir = path.join(ROOT, '.claude', 'agents');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
    const fm = parseFrontmatter(fs.readFileSync(path.join(dir, f), 'utf8'));
    return { id: fm.name || f.replace(/\.md$/, ''), description: (fm.description || '').slice(0, 220), emoji: fm.emoji || '' };
  });
}
function parseCSV(text) {
  const rows = []; let row = []; let cur = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])));
}
function leads() {
  try { return parseCSV(fs.readFileSync(path.join(ROOT, 'office', 'leads.csv'), 'utf8')); } catch { return []; }
}
function clients() {
  const dir = path.join(ROOT, 'clients');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => {
    const p = path.join(dir, d.name);
    const files = [];
    (function walk(rel) {
      for (const e of fs.readdirSync(path.join(p, rel), { withFileTypes: true })) {
        const r = rel ? rel + '/' + e.name : e.name;
        if (e.isDirectory()) { if (files.length < 200) walk(r); } else files.push(r);
      }
    })('');
    return { folder: d.name, files, hasSite: fs.existsSync(path.join(p, 'site', 'index.html')) };
  });
}
function readEvents(limit = 1500) {
  const txt = fs.readFileSync(EVENTS, 'utf8');
  const lines = txt.split('\n').filter(Boolean);
  return lines.slice(-limit).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
function tail(file, n) {
  try { return fs.readFileSync(file, 'utf8').split('\n').slice(-n).join('\n'); } catch { return ''; }
}
function businessGaps() {
  try { return (fs.readFileSync(path.join(ROOT, 'office', 'business.md'), 'utf8').match(/\[[A-Z][^\]]{2,80}\]/g) || []).length; } catch { return 0; }
}

function studioName() { // from office/business.md, so nobody's name lives in the code
  const o = require('./owner').owner(); return o.studio !== 'Your Studio' ? o.studio.slice(0, 40) : ''; // empty until setup
}

// ---------- Claude CLI status ----------
let cli = { found: false, loggedIn: false, checked: 0 };
function checkCli() {
  execFile('claude auth status', { shell: true, timeout: 15000, windowsHide: true }, (err, out) => {
    try { const j = JSON.parse(out); cli = { found: true, loggedIn: !!j.loggedIn, method: j.authMethod, checked: Date.now() }; }
    catch { cli = { found: !err, loggedIn: false, checked: Date.now() }; }
    broadcast({ ev: 'cli', ...cli });
  });
}
checkCli();
setInterval(checkCli, 60000);

// ---------- live events (SSE) ----------
const clientsSSE = new Set();
function broadcast(obj) {
  const s = `data: ${JSON.stringify(obj)}\n\n`;
  for (const res of clientsSSE) res.write(s);
}
let offset = fs.statSync(EVENTS).size;
let partial = '';
function pump() {
  let size;
  try { size = fs.statSync(EVENTS).size; } catch { return; }
  if (size < offset) offset = 0; // rotated
  if (size === offset) return;
  const fd = fs.openSync(EVENTS, 'r');
  const buf = Buffer.alloc(size - offset);
  fs.readSync(fd, buf, 0, buf.length, offset);
  fs.closeSync(fd);
  offset = size;
  const text = partial + buf.toString('utf8');
  const lines = text.split('\n');
  partial = lines.pop();
  for (const l of lines) if (l.trim()) { try { broadcast(JSON.parse(l)); } catch {} }
}
fs.watch(DATA, () => setTimeout(pump, 30));
setInterval(pump, 1000);
let leadsStamp = 0;
setInterval(() => {
  try {
    const m = fs.statSync(path.join(ROOT, 'office', 'leads.csv')).mtimeMs;
    if (m !== leadsStamp) { if (leadsStamp) broadcast({ ev: 'leads', leads: leads() }); leadsStamp = m; }
  } catch {}
}, 2000);

// ---------- jobs (see jobs.js) ----------
let job = null;
let ollama = { running: false, models: [] };
async function checkOllama() { ollama = await J.ollamaStatus(); broadcast({ ev: 'brain', settings: J.getSettings(), ollama }); }
checkOllama();
setInterval(checkOllama, 60000);
function startJob(payload) {
  if (job) return { error: 'A job is already running. Stop it or wait for it to finish.' };
  const settings = J.getSettings(), text = J.jobText(payload), codeOnly = /^\/(test-site|security|live-check)\s/.test(text || '') || (settings.brain === 'local' && text === '/office'); // these need no AI at all
  if (!codeOnly && settings.brain === 'claude' && !cli.loggedIn) return { error: 'Claude is not signed in. Run "claude auth login" once in a terminal, or switch the brain to Free local.' };
  if (!codeOnly && settings.brain === 'local' && !ollama.running) return { error: 'Ollama is not running. Start the Ollama app (it is in your Start menu), then try again.' };
  if (!codeOnly && settings.brain === 'local' && !ollama.models.includes(settings.localModel)) return { error: `The local model "${settings.localModel}" is missing. Run: ollama create office-brain -f office/models/office-brain.Modelfile` };
  if (!text) return { error: 'Nothing to run.' };
  { const m = /^fiverr(?: message)?(?: from)?\s+@?([\w.-]{2,40})\s*:\s*([\s\S]*)$/i.exec(text.trim()); if (m && (/^(username|user|name|their-?username)$/i.test(m[1]) || /paste (their|the) message|their message here/i.test(m[2]) || m[2].trim().length < 2)) return { error: 'That is the example, not a real message. Write the client\'s Fiverr name instead of "username" and paste their real message after the colon, for example: Fiverr from nora_plants: Hi, my site slides sideways on phones...' }; }
  J.runJob(text, { settings, onStart: (j) => { job = j; } }).then(() => { job = null; });
  return { ok: true };
}
function startTraining(which) {
  if (job) return { error: 'A job is already running. Stop it or wait for it to finish.' };
  if (!ollama.running) return { error: 'Ollama is not running. Start the Ollama app, then try again.' };
  require('./train').runTraining(which || 'all', { onStart: (j) => { job = j; } }).then(() => { job = null; }, () => { job = null; });
  return { ok: true };
}
function trainingState() {
  const T = require('./train');
  const dir = T.DIR; const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
  const agents = T.agentsWithTests().map((a) => ({ agent: a, tests: rd(path.join(dir, 'tests', a + '.json'), []).length,
    examples: rd(path.join(dir, 'examples', a + '.json'), []).length, latest: rd(path.join(dir, 'results', a + '.json'), null) }));
  let history = [];
  try { history = fs.readFileSync(path.join(dir, 'history.jsonl'), 'utf8').trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch {}
  return { agents, history };
}
function stopJob() {
  if (!job) return { error: 'No job running.' };
  job.stopped = true;
  J.stopChild(job.child);
  return { ok: true };
}

// ---------- http ----------
function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
// A real screenshot of a client's site for the desk monitors in the 3D office. Made with headless Chrome from
// /preview/<folder>/, kept in data/screens/ and made again only when a file in the site changes.
const SHOTS = path.join(APP, 'data', 'screens'), shooting = new Map();
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', (process.env.LOCALAPPDATA || '') + '/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } });
function newest(dir, depth = 2) { let t = 0; for (const d of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, d.name); if (d.isDirectory()) { if (depth) t = Math.max(t, newest(f, depth - 1)); } else t = Math.max(t, fs.statSync(f).mtimeMs); } return t; }
function siteScreen(id, res) {
  if (!/^[LP]-\d{8}-\d{2}$/.test(id)) return send(res, 400, { error: 'bad id' });
  const folder = (fs.readdirSync(path.join(ROOT, 'clients')).find((d) => d === id || d.startsWith(id + '-')) || '');
  const site = folder && path.join(ROOT, 'clients', folder, 'site');
  if (!site || !fs.existsSync(path.join(site, 'index.html'))) return send(res, 404, { error: 'no site' });
  fs.mkdirSync(SHOTS, { recursive: true });
  const png = path.join(SHOTS, folder + '.png'), stamp = String(Math.round(newest(site)));
  let old = ''; try { old = fs.readFileSync(png + '.stamp', 'utf8'); } catch {}
  const give = () => fs.readFile(png, (e, b) => (e ? send(res, 404, { error: 'no picture yet' }) : send(res, 200, b, 'image/png')));
  if ((old === stamp && fs.existsSync(png)) || !CHROME) return give();
  if (shooting.has(folder)) return fs.existsSync(png) ? give() : shooting.get(folder).then(give);
  const prof = path.join(require('os').tmpdir(), 'office-screens-chrome');
  const job = new Promise((done) => execFile(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio', '--user-data-dir=' + prof, '--window-size=1280,740', '--virtual-time-budget=4000', '--screenshot=' + png, `http://127.0.0.1:${PORT}/preview/${encodeURIComponent(folder)}/`], { timeout: 25000 }, () => { try { if (fs.existsSync(png)) fs.writeFileSync(png + '.stamp', stamp); } catch {} shooting.delete(folder); done(); }));
  shooting.set(folder, job); return job.then(give);
}
function safeJoin(base, rel) {
  try { rel = decodeURIComponent(rel); } catch { return null; } // a broken address like /%ZZ is refused, not a crash
  const p = path.resolve(base, '.' + path.sep + rel);
  return p.startsWith(base + path.sep) || p === base ? p : null;
}
const parseUrl = (req) => { try { return new URL(req.url, 'http://x'); } catch { return null; } }; // null for addresses like "//"
function serveFile(res, p) {
  fs.stat(p, (e, st) => {
    if (e) return send(res, 404, 'Not found', 'text/plain');
    if (st.isDirectory()) return serveFile(res, path.join(p, 'index.html'));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(p).on('error', () => res.destroy()).pipe(res); // a locked file must not stop the office
  });
}
function body(req) {
  return new Promise((ok) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 1e5) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok({}); } }); });
}

// Client sites run their own code, so they are shown on a separate port. For the browser that is a different website:
// a hacked client site can't read the office's files or give the agents orders.
const PREVIEW_PORT = +PORT + 1, OWN_HOST = new RegExp(`^(127\\.0\\.0\\.1|localhost):${PORT}$`), OWN_ORIGIN = new RegExp(`^http://(127\\.0\\.0\\.1|localhost):${PORT}$`);
let previewUp = false;
function servePreview(p, res) {
  const [, , folder, ...rest] = p.split('/');
  const siteDir = safeJoin(path.join(ROOT, 'clients'), folder || '');
  if (!siteDir) return send(res, 403, 'no', 'text/plain');
  if (!rest.length) { res.writeHead(302, { Location: p + '/' }); return res.end(); }
  const f = safeJoin(path.join(siteDir, 'site'), rest.join('/') || 'index.html');
  return f ? serveFile(res, f) : send(res, 403, 'no', 'text/plain');
}
const previewServer = http.createServer((req, res) => {
  if (!new RegExp(`^(127\\.0\\.0\\.1|localhost):${PREVIEW_PORT}$`).test(req.headers.host || '')) return send(res, 403, 'no', 'text/plain');
  const u = parseUrl(req), p = u ? u.pathname : '';
  return p.startsWith('/preview/') ? servePreview(p, res) : send(res, 404, 'Not found', 'text/plain');
});
previewServer.on('error', (e) => console.log(`Site previews: port ${PREVIEW_PORT} is not free (${e.code}); showing them closed off in the app instead.`));

const server = http.createServer(async (req, res) => {
  const url = parseUrl(req);
  if (!url) return send(res, 400, { error: 'bad address' });
  const p = url.pathname;
  // Only this PC, and only the app itself: no other website, and no client site we preview or test on another port.
  if (!OWN_HOST.test(req.headers.host || '')) return send(res, 403, { error: 'forbidden' }); // a website whose name was pointed at this PC
  const origin = req.headers.origin;
  if (req.method === 'POST' && origin && !OWN_ORIGIN.test(origin)) return send(res, 403, { error: 'forbidden' });
  res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.setHeader('X-Content-Type-Options', 'nosniff');

  if (p === '/api/state') {
    return send(res, 200, { agents: agents(), leads: leads(), clients: clients(), events: readEvents(),
      log: tail(path.join(ROOT, 'office', 'log.md'), 40), cli, job: job && { id: job.id, text: job.text, started: job.started, brain: job.brainLabel },
      settings: J.getSettings(), ollama,
      gaps: businessGaps(), studio: studioName(), root: ROOT });
  }
  if (p === '/api/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': hi\n\n');
    clientsSSE.add(res);
    const ka = setInterval(() => res.write(': ka\n\n'), 20000);
    req.on('close', () => { clearInterval(ka); clientsSSE.delete(res); });
    return;
  }
  if (p === '/api/settings' && req.method === 'POST') { const st = J.saveSettings(await body(req)); checkOllama(); return send(res, 200, st); }
  if (p === '/api/run' && req.method === 'POST') return send(res, 200, startJob(await body(req)));
  if (p === '/api/stop' && req.method === 'POST') return send(res, 200, stopJob());
  if (p === '/api/training') return send(res, 200, trainingState());
  if (p === '/api/chat/reset' && req.method === 'POST') { if (job) return send(res, 200, { error: 'Wait for the running job to finish first.' }); return send(res, 200, J.resetChat()); }
  if (p === '/api/train' && req.method === 'POST') return send(res, 200, startTraining((await body(req)).agent));
  if (p === '/api/cli' && req.method === 'POST') { checkCli(); return send(res, 200, { ok: true }); }
  if (p === '/api/screen') return siteScreen(url.searchParams.get('id') || '', res);
  if (p === '/api/file') {
    const f = safeJoin(ROOT, encodeURIComponent(url.searchParams.get('path') || ''));
    if (!f || !/^(clients|office|templates)[\\/]/.test(path.relative(ROOT, f)) || /[\\/]app[\\/]/.test(f)) return send(res, 403, { error: 'not allowed' });
    return fs.readFile(f, 'utf8', (e, t) => (e ? send(res, 404, { error: 'not found' }) : send(res, 200, { path: path.relative(ROOT, f), text: t.slice(0, 200000) })));
  }
  if (p.startsWith('/preview/')) {
    if (previewUp) { res.writeHead(302, { Location: `http://127.0.0.1:${PREVIEW_PORT}${p}${url.search}` }); return res.end(); }
    res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-forms allow-popups allow-modals'); // no second port: cut it off from the app this way
    return servePreview(p, res);
  }
  if (p === '/api/music') return fs.readdir(MUSIC, (e, l) => send(res, 200, { songs: e ? [] : l.filter((f) => /\.(mp3|m4a|ogg|wav|flac)$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) }));
  if (p.startsWith('/music/')) { const f = safeJoin(MUSIC, p.slice(7)); return f ? serveFile(res, f) : send(res, 404, 'Not found', 'text/plain'); }
  const f = safeJoin(PUBLIC, p === '/' ? 'index.html' : p.slice(1));
  return f ? serveFile(res, f) : send(res, 404, 'Not found', 'text/plain');
});

// Started from the desktop launcher: shut down 10 minutes after the last window closes (never while a job runs).
if (process.argv.includes('--auto-exit')) {
  let emptySince = Date.now();
  setInterval(() => {
    if (clientsSSE.size || job) emptySince = Date.now();
    else if (Date.now() - emptySince > 10 * 60 * 1000) process.exit(0);
  }, 30000);
}

server.listen(PORT, '127.0.0.1', () => previewServer.listen(PREVIEW_PORT, '127.0.0.1', () => { previewUp = true; }));
server.on('listening', () => console.log(`AI Web Office running on http://127.0.0.1:${PORT}  (folder: ${ROOT})`));
server.on('error', (e) => { if (e.code === 'EADDRINUSE') { console.log(`Office already running on port ${PORT}.`); process.exit(0); } throw e; });
