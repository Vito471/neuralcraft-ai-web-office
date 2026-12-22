// Starts office jobs with Claude Code, on either brain:
//   local  — free: Ollama on this PC (model office-brain by default), no account usage
//   claude — Claude Pro/Max subscription (counts against plan limits)
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const APP = __dirname;
const ROOT = path.resolve(APP, '..', '..');
const DATA = path.join(APP, 'data');
const EVENTS = path.join(DATA, 'events.jsonl');
const SETTINGS = path.join(DATA, 'settings.json');
const OLLAMA = 'http://127.0.0.1:11434';

const DEFAULTS = { brain: 'local', localModel: 'office-brain' };
function getSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS, 'utf8')) }; } catch { return { ...DEFAULTS }; }
}
function saveSettings(patch) {
  const s = { ...getSettings(), ...patch };
  if (!['local', 'claude'].includes(s.brain)) s.brain = 'local';
  s.localModel = String(s.localModel || DEFAULTS.localModel).replace(/[^\w.:/-]/g, '').slice(0, 80) || DEFAULTS.localModel;
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2));
  return s;
}

async function ollamaStatus() {
  try {
    const r = await fetch(OLLAMA + '/api/tags', { signal: AbortSignal.timeout(3000) });
    const j = await r.json();
    const models = (j.models || []).map((m) => m.name.replace(/:latest$/, ''));
    return { running: true, models };
  } catch { return { running: false, models: [] }; }
}

function appendEvent(e) {
  fs.mkdirSync(DATA, { recursive: true });
  fs.appendFileSync(EVENTS, JSON.stringify({ t: new Date().toISOString(), ...e }) + '\n');
}

const PRESETS = {
  'find-leads': (a) => `/find-leads ${a || ''}`.trim(),
  qualify: () => '/qualify all',
  office: () => '/office',
  demo: (a) => `/demo ${a}`,
  propose: (a) => `/propose ${a}`,
  outreach: (a) => `/outreach ${a}`,
  'test-site': (a) => `/test-site ${a}`,
  security: (a) => `/security ${a}`,
  'live-check': (a) => `/live-check ${a}`,
  'fix-site': (a) => `/fix-site ${a}`,
  'build-site': (a) => `/build-site ${a}`,
  build: (a) => `/build ${a}`,
  qa: (a) => `/qa ${a}`,
  deliver: (a) => `/deliver ${a}`,
};
function jobText({ preset, arg, prompt }) {
  if (preset) return PRESETS[preset] ? PRESETS[preset](String(arg || '').replace(/[^\w\s.,:/&'-]/g, '').slice(0, 200)) : null;
  return String(prompt || '').trim().slice(0, 4000) || null;
}

// A clean environment: never inherit another Claude session's settings.
function envFor(settings) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^(CLAUDE|ANTHROPIC)/.test(k) && k !== 'CLAUDECODE') env[k] = v;
  if (settings.brain === 'local') {
    const m = settings.localModel;
    Object.assign(env, {
      ANTHROPIC_BASE_URL: 'http://localhost:11434', ANTHROPIC_AUTH_TOKEN: 'ollama', ANTHROPIC_API_KEY: '',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: m, ANTHROPIC_DEFAULT_SONNET_MODEL: m, ANTHROPIC_DEFAULT_OPUS_MODEL: m,
      ANTHROPIC_SMALL_FAST_MODEL: m, CLAUDE_CODE_SUBAGENT_MODEL: m,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    });
  }
  return env;
}

// Runs one job; resolves when it ends. Writes job/say events to the office event log.
// ---------- office memory ----------
// 1) The office continues the same Claude session from one message to the next (--resume).
// 2) When it can't (new day, other brain, session too long for the free model, owner pressed "New chat"),
//    the last exchanges are passed in as a short "recent conversation" note.
// 3) office/memory.md holds lasting decisions; the office reads and updates it (see CLAUDE.md).
const CHAT = path.join(DATA, 'chat.json');
const CHAT_LOG = path.join(DATA, 'chat-history.jsonl');
const MEMORY = path.join(ROOT, 'office', 'memory.md');
function getChat() { try { return JSON.parse(fs.readFileSync(CHAT, 'utf8')); } catch { return {}; } }
function saveChat(c) { fs.writeFileSync(CHAT, JSON.stringify(c, null, 2)); }
function resetChat() { saveChat({ resetAt: new Date().toISOString() }); appendEvent({ ev: 'say', agent: 'office-manager', text: '🧹 New conversation started. I still remember lasting decisions in office/memory.md.' }); return { ok: true }; }
function recentChat(n = 6) {
  let rows = [];
  try { rows = fs.readFileSync(CHAT_LOG, 'utf8').trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch {}
  const since = getChat().resetAt || '';
  return rows.filter((r) => r.t > since && Date.now() - Date.parse(r.t) < 3 * 86400000).slice(-n);
}
function memoryNote(resuming) {
  let mem = '';
  try { mem = fs.readFileSync(MEMORY, 'utf8').trim().slice(-6000); } catch {}
  const parts = ['You are the office manager of the owner\'s AI web office (' + require('./owner').owner().studio + '). The owner talks to you through the Office app; each message continues one ongoing conversation, so use what was said before.'];
  if (mem) parts.push('## Office memory (office/memory.md: lasting decisions; add to it when the owner decides or tells you something that should be remembered)\n' + mem);
  if (!resuming) {
    const r = recentChat();
    if (r.length) parts.push('## Recent conversation with the owner (oldest first)\n' + r.map((x) => `Owner: ${x.owner}\nYou: ${x.reply}`).join('\n\n'));
  }
  return parts.join('\n\n');
}

// Fix orders: keep the client's site as it arrived, once. The site tester compares every repair with it.
function keepOriginal(id) {
  const base = path.join(ROOT, 'clients'), d = fs.readdirSync(base).filter((x) => x.startsWith(id)); if (d.length !== 1) return;
  fs.rmSync(path.join(base, d[0], 'qa', 'site-test.json'), { force: true }); fs.rmSync(path.join(base, d[0], 'qa', 'site-test.md'), { force: true }); // an old verdict must not be reused
  const from = path.join(base, d[0], 'site'), to = path.join(base, d[0], 'site-original');
  if (fs.existsSync(path.join(from, 'index.html')) && !fs.existsSync(to)) fs.cpSync(from, to, { recursive: true });
}

function runJob(text, { settings = getSettings(), onStart, chat = true } = {}) {
  { const m = /^\/test-site\s+([LP]-[\w-]+)$/.exec(text.trim()); if (m) return require('./pipelines').runPipeline('test-site', m[1], { settings, onStart }); } // code only: free in both modes
  { const m = /^\/security\s+([LP]-[\w-]+)$/.exec(text.trim()); if (m) return require('./pipelines').runPipeline('security', m[1], { settings, onStart }); } // code only
  { const m = /^\/live-check\s+([LP]-[\w-]+)(?:\s+(\S+))?$/.exec(text.trim()); if (m) return require('./pipelines').runPipeline('live-check', { id: m[1], url: m[2] || '' }, { settings, onStart }); } // code only
  { const m = /^\/fix-site\s+([LP]-[\w-]+)/.exec(text.trim()); if (m) { keepOriginal(m[1]); if (settings.brain === 'local') return require('./pipelines').runPipeline('fix-site', m[1], { settings, onStart }); } }
  { const m = /^fiverr(?: message)?(?: from)?\s+@?([\w.-]{2,40})\s*:\s*([\s\S]{2,})$/i.exec(text.trim()); if (m) return require('./pipelines').runPipeline('fiverr', { user: m[1], text: m[2].trim() }, { settings, onStart }); } // "Fiverr from <user>: <their message>", pasted by the owner: free local agents draft the reply
  { const m = /^\/(?:build-site|build)\s+([LP]-[\w-]+)/.exec(text.trim()); if (m && settings.brain === 'local') return require('./pipelines').runPipeline('build-site', m[1], { settings, onStart }); } // agents decide, code assembles
  if (settings.brain === 'local') { // free mode: lead search and scoring run as small, reliable steps
    const P = require('./pipelines');
    const t = text.trim();
    let m;
    if ((m = /^\/find-leads\b\s*([\s\S]*)$/.exec(t)) && !/\n/.test(t)) return P.runPipeline('find-leads', m[1], { settings, onStart });
    if (/^\/qualify( all)?$/.test(t)) return P.runPipeline('qualify', '', { settings, onStart });
    if (t === '/office') return P.runPipeline('office', '', { settings, onStart }); // code counts, so the numbers are right
    if (t === 'DAILY') return P.runPipeline('daily', '', { settings, onStart });
    if ((m = /^\/outreach\s+(L-[\w-]+)$/.exec(t))) return P.runPipeline('outreach', m[1], { settings, onStart });
  }
  const id = 'J' + Date.now().toString(36);
  const args = ['-p', text, '--output-format', 'stream-json', '--verbose', '--permission-mode', 'auto'];
  if (settings.brain === 'local') args.push('--model', settings.localModel);
  const c = chat ? getChat() : {};
  const fresh = c.sessionId && c.brain === settings.brain && Date.now() - Date.parse(c.lastAt || 0) < 12 * 3600000;
  const resuming = !!(fresh && (settings.brain === 'claude' || (c.turns || 0) < 6)); // the free model has a smaller memory
  if (resuming) args.push('--resume', c.sessionId);
  if (chat) args.push('--append-system-prompt', memoryNote(resuming));
  const brainLabel = settings.brain === 'local' ? `free local (${settings.localModel})` : 'Claude plan';
  const child = spawn('claude', args, { cwd: ROOT, env: envFor(settings), shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const job = { id, text, child, started: Date.now(), brain: settings.brain, brainLabel };
  appendEvent({ ev: 'job', state: 'started', job: id, text, brain: brainLabel });
  if (onStart) onStart(job);
  let buf = '';
  let err = '';
  child.stdout.on('data', (c) => {
    buf += c.toString('utf8');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.type === 'assistant' && !m.parent_tool_use_id) {
        for (const b of (m.message && m.message.content) || []) {
          if (b.type === 'text' && b.text.trim()) { job.lastSay = b.text.trim(); appendEvent({ ev: 'say', agent: 'office-manager', job: id, sid: (m.session_id || '').slice(0, 8), text: b.text.slice(0, 8000) }); }
        }
      }
      if (m.session_id) job.sessionId = m.session_id;
      if (m.type === 'result') job.result = { text: String(m.result || '').slice(0, 8000), cost: m.total_cost_usd, error: !!m.is_error };
    }
  });
  child.stderr.on('data', (c) => { err += c.toString('utf8'); if (err.length > 4000) err = err.slice(-4000); });
  return new Promise((resolve) => {
    child.on('error', (e) => { err += e.code === 'ENOENT' ? 'This job needs the Claude Code command-line tool, and it was not found on this PC (see Requirements in the README). Find leads, Qualify, Test, Fix, Build and Security work without it on the free brain.' : String(e); });
    child.on('close', (code) => {
      const r = job.result || {};
      const ok = code === 0 && !r.error;
      const said = job.lastSay && r.text && r.text.trim() === job.lastSay;
      if (chat && job.sessionId) {
        if (ok) saveChat({ sessionId: job.sessionId, brain: settings.brain, lastAt: new Date().toISOString(), turns: resuming ? (c.turns || 0) + 1 : 1, resetAt: c.resetAt });
        else if (resuming && /No conversation found|session/i.test(err)) saveChat({ resetAt: c.resetAt }); // broken session: start clean next time
        try { fs.appendFileSync(CHAT_LOG, JSON.stringify({ t: new Date().toISOString(), owner: text.slice(0, 1500), reply: String(job.lastSay || r.text || '').slice(0, 1500) }) + '\n'); } catch {}
      }
      const errText = err.split('\n').filter((l) => l.trim() && !/connectors are disabled|unrecognized_model/.test(l)).join('\n').trim();
      appendEvent({ ev: 'job', state: ok ? 'finished' : (job.stopped ? 'stopped' : 'failed'), job: id, brain: brainLabel,
        text: said ? 'Report is in the message above.' : (r.text || errText.slice(-1500) || `Exited with code ${code}`),
        cost: settings.brain === 'claude' ? r.cost : 0, secs: Math.round((Date.now() - job.started) / 1000) });
      if (!ok && !job.result) job.result = { text: 'Failed: ' + (errText.slice(-1500) || 'exited with code ' + code), error: true }; // so run-job.js never says Done for a failed job
      resolve(job);
    });
  });
}

function stopChild(child) {
  if (child && child.stop) return child.stop();
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
  else child.kill('SIGTERM');
}

module.exports = { ROOT, DATA, EVENTS, getSettings, saveSettings, ollamaStatus, jobText, runJob, stopChild, appendEvent, resetChat, getChat };
