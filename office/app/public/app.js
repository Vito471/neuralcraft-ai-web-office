// AI Web Office — front end. Plain JS, no build step.
'use strict';

// ---------- rooms (departments) ----------
const ROOMS = [
  { id: 'front', name: 'Front desk', wide: true, agents: ['owner', 'office-manager', 'project-shepherd'] },
  { id: 'sales', name: 'Sales & leads', agents: ['offer-lead-gen-strategist', 'outbound-strategist', 'discovery-coach', 'deal-strategist', 'proposal-strategist', 'sales-outreach'] },
  { id: 'design', name: 'Design studio', agents: ['ux-architect', 'ui-designer', 'ui-finish-gate-reviewer'] },
  { id: 'content', name: 'SEO & content', agents: ['content-creator', 'seo-specialist', 'analytics-reporter', 'language-translator'] },
  { id: 'build', name: 'Build room', agents: ['frontend-developer', 'rapid-prototyper', 'cms-developer', 'technical-writer'] },
  { id: 'qa', name: 'QA lab', agents: ['site-tester', 'evidence-collector', 'reality-checker', 'accessibility-auditor', 'performance-benchmarker'] },
  { id: 'brand', name: 'Studio marketing', agents: ['brand-guardian', 'linkedin-content-creator', 'social-media-strategist'] },
  { id: 'money', name: 'Finance & client care', agents: ['finance-tracker', 'pricing-analyst', 'customer-success-manager', 'legal-compliance-checker', 'support-responder'] },
  { id: 'research', name: 'Research desk', agents: ['web-fetch', 'general-purpose'] },
];
const SPECIAL = {
  owner: { name: 'You (owner)', emoji: '👤', description: 'Approves and sends every message, handles payments and logins.' },
  'office-manager': { name: 'Office Manager', emoji: '🎛️', description: 'Claude: runs the pipeline, hands work to the specialists and keeps the records.' },
  'web-fetch': { name: 'Web Reader', emoji: '🌐', description: 'Opens and reads web pages for the team.' },
  'general-purpose': { name: 'Researcher', emoji: '🔬', description: 'General research and multi-step tasks.' },
};
const STATUS_COLS = ['new', 'qualified', 'demo-built', 'proposal-ready', 'sent', 'replied', 'won', 'building', 'qa-passed', 'delivered', 'paid', 'lost'];
const STALE_MS = 15 * 60 * 1000;

// ---------- state ----------
const S = { agents: new Map(), events: [], leads: [], clients: [], cli: {}, job: null, gaps: 0, replaying: false, settings: { brain: 'local', localModel: 'office-brain' }, ollama: { running: false, models: [] } };
const $ = (s, el = document) => el.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const titleCase = (id) => id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bUi\b/g, 'UI').replace(/\bUx\b/g, 'UX').replace(/\bSeo\b/g, 'SEO').replace(/\bCms\b/g, 'CMS');
const hue = (id) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const initials = (name) => name.replace(/\(.*\)/, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
// Small, safe Markdown: escape everything first, then add a few of our own tags.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inline = (s) => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
function md(text) {
  const lines = esc(text || '').split('\n');
  let out = '', list = null, table = null;
  const close = () => { if (list) { out += `</${list}>`; list = null; } if (table) { out += '</table>'; table = null; } };
  for (const raw of lines) {
    const l = raw.trimEnd();
    if (/^\s*\|.*\|\s*$/.test(l)) {
      if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) continue;
      if (!table) { close(); table = 'open'; out += '<table>'; }
      out += '<tr>' + l.trim().slice(1, -1).split('|').map((c) => `<td>${inline(c.trim())}</td>`).join('') + '</tr>';
      continue;
    }
    let m;
    if ((m = /^\s*#{1,6}\s+(.*)$/.exec(l))) { close(); out += `<div class="h">${inline(m[1])}</div>`; continue; }
    if ((m = /^\s*[-*•]\s+(.*)$/.exec(l))) { if (list !== 'ul') { close(); list = 'ul'; out += '<ul>'; } out += `<li>${inline(m[1])}</li>`; continue; }
    if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(l))) { if (list !== 'ol') { close(); list = 'ol'; out += '<ol>'; } out += `<li>${inline(m[1])}</li>`; continue; }
    close();
    out += l.trim() ? `<p>${inline(l)}</p>` : '';
  }
  close();
  return out;
}
const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const ago = (t) => { const s = (Date.now() - new Date(t)) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString(); };

function agentInfo(id) {
  if (!S.agents.has(id)) {
    const sp = SPECIAL[id] || {};
    S.agents.set(id, { id, name: sp.name || titleCase(id), emoji: sp.emoji || '', description: sp.description || '', status: 'idle', action: '', last: 0, history: [] });
    if (!ROOMS.some((r) => r.agents.includes(id))) { ROOMS.find((r) => r.id === 'research').agents.push(id); if (!S.replaying) renderFloor(); }
  }
  return S.agents.get(id);
}
function avatar(id) {
  const a = agentInfo(id);
  const av = el('div', 'avatar', initials(a.name));
  av.style.setProperty('--h', id === 'owner' ? 280 : id === 'office-manager' ? 200 : hue(id));
  if (a.emoji) av.append(el('span', 'emo', a.emoji));
  return av;
}

// ---------- floor ----------
function renderFloor() {
  const floor = $('#floor');
  [...floor.querySelectorAll('.room')].forEach((r) => r.remove());
  for (const room of ROOMS) {
    if (!room.agents.length) continue;
    const r = el('section', 'room' + (room.wide ? ' wide' : ''));
    r.dataset.room = room.id;
    const head = el('div', 'room-head');
    head.append(el('h3', '', room.name), el('span', 'busy'));
    const desks = el('div', 'desks');
    for (const id of room.agents) desks.append(deskEl(id));
    r.append(head, desks);
    floor.append(r);
  }
  for (const a of S.agents.values()) paintDesk(a);
  if (window.officeWorld && !S.replaying) window.officeWorld.rebuild();
}
function deskEl(id) {
  const a = agentInfo(id);
  const d = el('button', 'desk');
  d.dataset.agent = id;
  d.title = a.description;
  const meta = el('div', 'meta');
  meta.append(el('div', 'name', a.name), el('div', 'state', 'idle'));
  d.append(el('div', 'bubble'), avatar(id), meta);
  d.addEventListener('click', () => openAgent(id));
  return d;
}
function paintDesk(a) {
  const d = document.querySelector(`.desk[data-agent="${CSS.escape(a.id)}"]`);
  if (!d) return;
  const stale = a.status === 'working' && Date.now() - a.last > STALE_MS;
  const status = stale ? 'idle' : a.status;
  d.classList.toggle('working', status === 'working');
  d.classList.toggle('done', status === 'done');
  $('.state', d).textContent = status === 'working' ? 'working' : status === 'done' ? `done · ${ago(a.last)}` : a.last ? `idle · ${ago(a.last)}` : 'idle';
  const b = $('.bubble', d);
  b.textContent = a.action || '';
  b.classList.toggle('show', status === 'working' && !!a.action);
  for (const room of document.querySelectorAll('.room')) {
    const n = room.querySelectorAll('.desk.working').length;
    $('.busy', room).textContent = n ? `${n} working` : '';
  }
}
setInterval(() => S.agents.forEach(paintDesk), 30000);

function setAgent(id, status, action, t) {
  const a = agentInfo(id);
  a.status = status;
  if (action !== undefined) a.action = action;
  a.last = new Date(t || Date.now()).getTime();
  if (!S.replaying) { paintDesk(a); if (window.officeWorld) window.officeWorld.setAgent(id); }
}

// Flying envelope from one desk to another.
function fly(from, to, color, title) {
  if (!S.replaying && window.officeWorld) window.officeWorld.handoff(from, to, color, title);
  if (S.replaying || $('#tab-floor').hidden || !document.body.classList.contains('flat')) return;
  const a = document.querySelector(`.desk[data-agent="${CSS.escape(from)}"]`);
  const b = document.querySelector(`.desk[data-agent="${CSS.escape(to)}"]`);
  if (!a || !b || a === b) return;
  const svg = $('#wires');
  const box = $('#floor').getBoundingClientRect();
  const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  const x1 = ra.left + ra.width / 2 - box.left, y1 = ra.top + ra.height / 2 - box.top;
  const x2 = rb.left + rb.width / 2 - box.left, y2 = rb.top + rb.height / 2 - box.top;
  const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 60 - Math.abs(x1 - x2) * 0.08;
  const ns = 'http://www.w3.org/2000/svg';
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', `M${x1},${y1} Q${mx},${my} ${x2},${y2}`);
  p.setAttribute('class', 'wire');
  p.setAttribute('stroke', color);
  const env = document.createElementNS(ns, 'g');
  env.innerHTML = '<rect class="envelope" x="-9" y="-6" width="18" height="12" rx="2"/><path d="M-9,-6 L0,1 L9,-6" fill="none" stroke="#0f172a" stroke-width="1"/>';
  svg.append(p, env);
  const len = p.getTotalLength();
  const t0 = performance.now(), dur = 1100;
  (function step(now) {
    const k = Math.min(1, (now - t0) / dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const pt = p.getPointAtLength(len * e);
    env.setAttribute('transform', `translate(${pt.x},${pt.y})`);
    if (k < 1) requestAnimationFrame(step);
    else {
      b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
      env.remove();
      p.style.transition = 'opacity .8s'; p.style.opacity = '0';
      setTimeout(() => p.remove(), 900);
    }
  })(t0);
}

// ---------- feed ----------
const recentKeys = [];
function addFeed(e) {
  if ((e.ev === 'reply' || e.ev === 'msg') && e.from === e.to) return; // housekeeping, not a hand-off
  const feed = $('#feed');
  const key = `${e.ev}|${e.from || e.agent}|${(e.text || '').replace(/\s+/g, ' ').slice(0, 120)}`;
  if (recentKeys.includes(key)) return;
  recentKeys.push(key); if (recentKeys.length > 60) recentKeys.shift();
  const handoff = e.ev === 'msg' || e.ev === 'reply';
  const li = el('li', 'msg ' + e.ev + (e.from === 'owner' ? ' owner' : '') + (e.state ? ' ' + e.state : ''));
  li.dataset.handoff = handoff ? '1' : '0';
  const who = e.from || e.agent || 'office-manager';
  li.append(avatar(who));
  const card = el('div', 'card');
  const head = el('div', 'head');
  const label = el('span');
  if (e.ev === 'msg' || e.ev === 'reply') {
    label.append(el('b', '', agentInfo(who).name), document.createTextNode(e.ev === 'reply' ? ' reported to ' : ' → '), el('b', '', agentInfo(e.to).name));
    if (e.via && e.via !== who) label.append(document.createTextNode(` (via ${agentInfo(e.via).name})`));
  } else if (e.ev === 'job') {
    label.append(el('b', '', e.state === 'started' ? 'Job started' : e.state === 'finished' ? 'Job finished' : e.state === 'stopped' ? 'Job stopped' : 'Job failed'));
    if (e.brain) label.append(document.createTextNode(` · ${e.brain}`));
    if (e.secs) label.append(document.createTextNode(` · ${Math.max(1, Math.round(e.secs / 60))} min`));
    if (e.cost) label.append(document.createTextNode(` · plan usage ≈ ${Number(e.cost).toFixed(2)}`));
  } else if (e.ev === 'say') {
    label.append(el('b', '', agentInfo(who).name), document.createTextNode(' says'));
  } else label.append(el('b', '', agentInfo(who).name));
  head.append(label, el('time', '', time(e.t)));
  card.append(head);
  if (e.title) card.append(el('div', 'title', e.title));
  const txt = el('div', 'text md');
  txt.innerHTML = md(e.text); // md() escapes all text before adding its own tags
  card.append(txt);
  if ((e.text || '').length > 260 || (e.text || '').split('\n').length > 4) {
    const more = el('button', 'more', 'Show more');
    more.addEventListener('click', () => { txt.classList.toggle('open'); more.textContent = txt.classList.contains('open') ? 'Show less' : 'Show more'; });
    card.append(more);
  }
  li.append(card);
  if ($('#only-handoffs').checked && !handoff) li.hidden = true;
  const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
  feed.append(li);
  while (feed.children.length > 400) feed.firstChild.remove();
  if (atBottom || !S.replaying) feed.scrollTop = feed.scrollHeight;
}
$('#only-handoffs').addEventListener('change', (ev) => {
  for (const li of $('#feed').children) li.hidden = ev.target.checked && li.dataset.handoff !== '1';
});

// ---------- activity ----------
function addActivity(e) {
  const list = $('#activity');
  const li = el('li');
  li.dataset.agent = e.agent;
  li.append(el('time', '', time(e.t)), avatar(e.agent), el('b', '', agentInfo(e.agent).name), el('span', '', e.text));
  const f = $('#activity-agent').value;
  if (f && f !== e.agent) li.hidden = true;
  list.prepend(li);
  while (list.children.length > 600) list.lastChild.remove();
}
$('#activity-agent').addEventListener('change', (ev) => {
  for (const li of $('#activity').children) li.hidden = !!ev.target.value && li.dataset.agent !== ev.target.value;
});
function fillAgentFilter() {
  const sel = $('#activity-agent');
  const cur = sel.value;
  sel.length = 1;
  [...S.agents.values()].sort((a, b) => a.name.localeCompare(b.name)).forEach((a) => sel.append(new Option(a.name, a.id)));
  sel.value = cur;
}

// ---------- event handling ----------
function handle(e) {
  if (e.ev === 'cli') { S.cli = e; return paintChips(); }
  if (e.ev === 'leads') { S.leads = e.leads; return renderLeads(); }
  if (e.ev === 'brain') { S.settings = e.settings; S.ollama = e.ollama; return paintChips(); }
  S.events.push(e);
  if (S.events.length > 3000) S.events.shift();
  const t = e.t;
  if (e.job && e.ev !== 'job') for (const id of [e.agent, e.from, e.to]) if (id && id !== 'owner') agentInfo(id).job = e.job; // who works on which job
  switch (e.ev) {
    case 'session': setAgent('office-manager', 'working', 'Starting a session', t); break;
    case 'msg': {
      const sender = e.via && e.via !== e.from ? e.via : e.from; // relayed work: the manager is the one acting
      if (e.from === 'owner') setAgent('owner', 'done', '', t);
      else setAgent(sender, 'working', `Handing work to ${agentInfo(e.to).name}`, t);
      setAgent(e.to, 'working', e.title || 'New task received', t);
      agentInfo(e.to).history.push(e);
      addFeed(e); fly(e.from, e.to, `hsl(${hue(e.from)} 70% 65%)`, e.title || 'New task');
      break;
    }
    case 'start': setAgent(e.agent, 'working', 'Getting started', t); break;
    case 'tool': setAgent(e.agent, 'working', e.text, t); agentInfo(e.agent).history.push(e); addActivity(e); break;
    case 'reply': {
      setAgent(e.from, 'done', '', t);
      agentInfo(e.from).history.push(e);
      addFeed(e); fly(e.from, e.to, `hsl(${hue(e.from)} 70% 65%)`, 'Report');
      break;
    }
    case 'done': {
      setAgent(e.agent, 'done', '', t);
      if (e.text) { // the agent's final words are its report (free-mode jobs send no separate report)
        const r = { ...e, ev: 'reply', from: e.agent, to: 'office-manager' };
        addFeed(r);
        if (!S.events.some((x) => x !== e && x.ev === 'reply' && x.from === e.agent && Math.abs(new Date(x.t) - new Date(t)) < 5000)) fly(e.agent, 'office-manager', `hsl(${hue(e.agent)} 70% 65%)`, 'Report');
      }
      break;
    }
    case 'idle': setAgent('office-manager', 'done', '', t); break;
    case 'say': setAgent('office-manager', 'working', e.text.split('\n')[0].slice(0, 140), t); addFeed(e); break;
    case 'job':
      if (e.state === 'started') { S.job = { id: e.job, text: e.text, started: new Date(t).getTime() }; setAgent('office-manager', 'working', 'Starting: ' + e.text, t); }
      else { S.job = null; setAgent('office-manager', 'done', '', t); for (const a of [...S.agents.values()]) if (a.status === 'working' && a.job === e.job) setAgent(a.id, 'done', '', t); /* nobody keeps working on a job that ended */ if (!S.replaying) toast(`Job ${e.state}: ${(e.text || '').slice(0, 160)}`); refreshFiles(); }
      addFeed(e); paintChips(); if (!S.replaying && !$('#tab-training').hidden) renderTraining(); break;
  }
}

// ---------- pipeline & clients ----------
function renderLeads() {
  const board = $('#board');
  board.textContent = '';
  const open = S.leads.filter((l) => l.status !== 'lost');
  $('#count-leads').textContent = open.length;
  const cols = STATUS_COLS.filter((s) => s !== 'lost' || S.leads.some((l) => l.status === 'lost'));
  for (const st of cols) {
    const items = S.leads.filter((l) => (l.status || 'new') === st);
    if (!items.length && ['replied', 'building', 'qa-passed', 'delivered', 'paid'].includes(st) && S.leads.length < 15) continue;
    const col = el('div', 'col');
    const h = el('h4', '', st.replace('-', ' '));
    h.append(el('span', '', String(items.length)));
    col.append(h);
    for (const l of items) {
      const c = el('button', 'lead');
      const sc = el('span', 'score' + (Number(l.score) < 6 ? ' low' : ''), l.score ? `${l.score}/10` : '–');
      c.append(sc, el('b', '', l.business || l.id), el('small', '', l.need), el('small', '', `${l.budget || 'budget ?'} · ${l.location || ''} · ${l.source || ''}`));
      c.addEventListener('click', () => openLead(l));
      col.append(c);
    }
    if (!items.length) col.append(el('p', 'empty', '—'));
    board.append(col);
  }
  if (!S.leads.length) board.append(el('p', 'empty', 'No leads yet. Press “Find leads”.'));
  const sel = $('#lead-select');
  const cur = sel.value;
  sel.length = 1;
  for (const l of S.leads.filter((x) => x.status !== 'lost')) sel.append(new Option(`${l.id} · ${(l.business || '').slice(0, 30)}`, l.id));
  sel.value = cur;
  updateLeadButtons();
}
function renderClients() {
  const box = $('#clients');
  box.textContent = '';
  if (!S.clients.length) return box.append(el('p', 'empty', 'No client folders yet.'));
  for (const c of S.clients) {
    const card = el('div', 'client');
    card.append(el('h4', '', c.folder));
    const ul = el('ul');
    for (const f of c.files.filter((f) => !/\.(png|jpe?g|webp|gif|ico|zip|woff2?)$/i.test(f)).slice(0, 60)) {
      const li = el('li');
      const b = el('button', '', f);
      b.addEventListener('click', () => openFile(`clients/${c.folder}/${f}`));
      li.append(b); ul.append(li);
    }
    card.append(ul);
    if (c.hasSite) { const a = el('a', 'open-site', 'Open website preview ↗'); a.href = `/preview/${encodeURIComponent(c.folder)}/`; a.target = '_blank'; card.append(a); }
    box.append(card);
  }
}
async function refreshFiles() {
  const s = await (await fetch('/api/state')).json();
  S.leads = s.leads; S.clients = s.clients; S.gaps = s.gaps;
  renderLeads(); renderClients(); $('#log').textContent = s.log; paintChips();
}

// ---------- drawers ----------
function openDrawer(build) {
  const body = $('#drawer-body');
  body.textContent = '';
  build(body);
  $('#drawer').hidden = false;
  $('#drawer-close').focus();
}
$('#drawer-close').addEventListener('click', () => ($('#drawer').hidden = true));
$('#drawer').addEventListener('click', (e) => { if (e.target.id === 'drawer') $('#drawer').hidden = true; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#drawer').hidden = true; });

function openAgent(id) {
  const a = agentInfo(id);
  openDrawer((b) => {
    const h = el('h2', 'drawer-title');
    h.id = 'drawer-title';
    h.append(avatar(id), document.createTextNode(a.name));
    b.append(h, el('p', 'desc', a.description));
    if (id !== 'owner') { // give this person a job, straight from their desk
      const f = el('form', 'agent-ask'), i = el('input'), go = el('button', 'primary', 'Give task');
      i.placeholder = `Ask ${a.name} to do something…`; i.setAttribute('aria-label', i.placeholder); i.autocomplete = 'off'; go.type = 'submit'; f.append(i, go);
      f.addEventListener('submit', (ev) => { ev.preventDefault(); const v = i.value.trim(); if (!v) return; $('#drawer').hidden = true; run({ prompt: id === 'office-manager' ? v : `Hand this to the ${id} agent: ${v}` }); });
      b.append(f);
    }
    const recent = a.history.slice(-40).reverse();
    if (!recent.length) b.append(el('p', 'empty', 'No work recorded yet.'));
    for (const e of recent) {
      const head = e.ev === 'tool' ? `${time(e.t)} · ${e.text}` : `${time(e.t)} · ${e.ev === 'msg' ? 'Task from ' + agentInfo(e.from).name : 'Report to ' + agentInfo(e.to).name}${e.title ? ' — ' + e.title : ''}`;
      b.append(el('div', 'title', head));
      if (e.ev !== 'tool') { const d = el('div', 'md box'); d.innerHTML = md(e.text); b.append(d); }
    }
  });
}
function openLead(l) {
  openDrawer((b) => {
    const h = el('h2', '', `${l.business || l.id}`);
    h.id = 'drawer-title';
    b.append(h);
    const dl = el('dl', 'kv');
    for (const k of ['id', 'status', 'score', 'need', 'budget', 'location', 'source', 'contact', 'next_action', 'notes', 'found']) {
      if (!l[k]) continue;
      dl.append(el('dt', '', k.replace('_', ' ')), el('dd', '', l[k]));
    }
    if (l.url) { dl.append(el('dt', '', 'post')); const dd = el('dd'); if (/^https?:\/\//i.test(l.url)) { const a = el('a', '', l.url); a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; dd.append(a); } else dd.textContent = l.url; /* only web addresses are clickable */ dl.append(dd); }
    b.append(dl);
    const acts = el('div', 'actions');
    for (const [p, label] of [['demo', '🎨 Build demo'], ['propose', '✉️ Draft proposal'], ['build', '🛠️ Build full site'], ['test-site', '🖱️ Test every button'], ['fix-site', '🔧 Fix client site'], ['qa', '🧪 QA'], ['security', '🔒 Security check'], ['deliver', '📦 Deliver'], ['live-check', '🌐 Check live site']]) {
      const btn = el('button', '', label);
      btn.addEventListener('click', () => { $('#drawer').hidden = true; run({ preset: p, arg: l.id }); });
      acts.append(btn);
    }
    b.append(acts);
    const c = S.clients.find((c) => l.folder && l.folder.endsWith(c.folder));
    if (c) {
      b.append(el('div', 'title', 'Files'));
      const ul = el('ul');
      for (const f of c.files.filter((f) => /\.(md|txt|csv|html)$/i.test(f)).slice(0, 30)) {
        const li = el('li'); const x = el('button', 'more', f);
        x.addEventListener('click', () => openFile(`clients/${c.folder}/${f}`));
        li.append(x); ul.append(li);
      }
      b.append(ul);
    }
  });
}
async function openFile(p) {
  const r = await fetch('/api/file?path=' + encodeURIComponent(p));
  const j = await r.json();
  openDrawer((b) => {
    const h = el('h2', '', p.split('/').slice(-2).join(' / '));
    h.id = 'drawer-title';
    const copy = el('button', 'more', 'Copy text');
    copy.addEventListener('click', () => { navigator.clipboard.writeText(j.text || ''); toast('Copied.'); });
    b.append(h, copy, el('pre', '', j.text || j.error || ''));
  });
}

// ---------- jobs ----------
async function run(payload) {
  if (S.settings.brain === 'claude' && !S.cli.loggedIn) return explainCli();
  const r = await (await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })).json();
  if (r.error) toast(r.error); else toast('Sent to the office.');
}
document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
  const arg = b.hasAttribute('data-needs-lead') ? $('#lead-select').value : (b.dataset.arg || '');
  run({ preset: b.dataset.preset, arg });
}));
function updateLeadButtons() { const has = !!$('#lead-select').value; document.querySelectorAll('[data-needs-lead]').forEach((b) => (b.disabled = !has)); }
$('#lead-select').addEventListener('change', updateLeadButtons);
$('#ask-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#ask').value.trim();
  if (!v) return;
  run({ prompt: v });
  $('#ask').value = '';
});
$('#btn-stop').addEventListener('click', async () => { const r = await (await fetch('/api/stop', { method: 'POST' })).json(); toast(r.error || 'Stopping…'); });

function explainCli() {
  openDrawer((b) => {
    const h = el('h2', '', 'Sign in the Claude command-line tool (one time)');
    h.id = 'drawer-title';
    b.append(h, el('p', 'desc', 'The office app starts jobs with the “claude” command on this PC. It is installed, but not signed in yet. Open PowerShell, run this, and follow the browser sign-in:'));
    b.append(el('pre', '', 'claude auth login'));
    b.append(el('p', 'desc', 'Until then, you can still run the office from the Claude app (Code tab, this folder). Everything the agents do there shows up here live.'));
    const again = el('button', 'primary', 'I signed in — check again');
    again.addEventListener('click', async () => { await fetch('/api/cli', { method: 'POST' }); toast('Checking…'); });
    b.append(again);
  });
}
$('#chip-cli').addEventListener('click', () => (S.cli.loggedIn ? toast('Claude is signed in and ready.') : explainCli()));
$('#chip-profile').addEventListener('click', () => openFile('office/business.md'));
$('#chip-brain').addEventListener('click', openBrain);
function openBrain() {
  openDrawer((b) => {
    const h = el('h2', '', 'Who does the thinking?');
    h.id = 'drawer-title';
    b.append(h, el('p', 'desc', 'Pick the brain for jobs started from this app. You can switch any time; agents, files and history stay the same.'));
    const opt = (val, title, text) => {
      const lab = el('label', 'brain-opt' + (S.settings.brain === val ? ' on' : ''));
      const r = el('input'); r.type = 'radio'; r.name = 'brain'; r.value = val; r.checked = S.settings.brain === val;
      const d = el('div'); d.append(el('b', '', title), el('p', '', text));
      lab.append(r, d);
      return lab;
    };
    b.append(opt('local', '🆓 Free local (Ollama on this PC)', 'No cost and no limits. Runs on your graphics card. Slower and less clever than Claude: best for lead search, sorting, drafts, small edits. You improve it by improving the agents and commands.'));
    b.append(opt('claude', '✨ Claude plan', 'Much stronger for building and fixing websites. No extra charge on your Pro plan, but it uses your plan limits.'));
    const row = el('p', 'desc');
    const sel = el('select');
    const models = S.ollama.models.length ? S.ollama.models : [S.settings.localModel];
    for (const m of models) sel.append(new Option(m, m));
    sel.value = S.settings.localModel;
    row.append(document.createTextNode('Local model: '), sel, document.createTextNode(S.ollama.running ? '' : '  (Ollama is not running: start the Ollama app)'));
    b.append(row);
    const save = el('button', 'primary', 'Save');
    save.addEventListener('click', async () => {
      const brain = (b.querySelector('input[name=brain]:checked') || {}).value || 'local';
      const r = await (await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ brain, localModel: sel.value }) })).json();
      S.settings = r; paintChips(); $('#drawer').hidden = true; toast(brain === 'local' ? 'Jobs now run free on this PC.' : 'Jobs now run on your Claude plan.');
    });
    b.append(save);
  });
}

let jobTimer = null;
function paintChips() {
  const c = $('#chip-cli');
  c.className = 'chip ' + (S.cli.loggedIn ? 'ok' : S.cli.checked ? 'bad' : '');
  $('.label', c).textContent = S.cli.loggedIn ? 'Claude ready' : S.cli.checked ? 'Claude not signed in' : 'Checking Claude…';
  const br = $('#chip-brain');
  const local = S.settings.brain === 'local';
  br.className = 'chip ' + (local ? (S.ollama.running ? 'ok' : 'bad') : 'warn');
  $('.label', br).textContent = local ? (S.ollama.running ? `Free local · ${S.settings.localModel}` : 'Free local · Ollama is off') : 'Claude plan (uses limits)';
  $('#chip-cli').hidden = local;
  const p = $('#chip-profile');
  p.className = 'chip ' + (S.gaps ? 'warn' : 'ok');
  $('.label', p).textContent = S.gaps ? `Profile: ${S.gaps} fields to fill` : 'Profile complete';
  if (window.officeWorld) window.officeWorld.setJob(!!S.job, local);
  const j = $('#chip-job');
  j.hidden = !S.job;
  clearInterval(jobTimer);
  if (S.job) {
    const tick = () => { const m = Math.floor((Date.now() - S.job.started) / 60000); $('.label', j).textContent = `${S.job.text.slice(0, 40)} · ${m} min`; };
    tick(); jobTimer = setInterval(tick, 15000);
  }
}

let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 5000); }

// ---------- tabs ----------
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  document.querySelectorAll('.panel').forEach((p) => (p.hidden = p.id !== 'tab-' + b.dataset.tab));
  document.body.classList.toggle('on-floor', b.dataset.tab === 'floor');
  if (b.dataset.tab === 'activity') fillAgentFilter();
  if (b.dataset.tab === 'clients' || b.dataset.tab === 'log') refreshFiles();
  if (b.dataset.tab === 'training') renderTraining();
}));

$('#btn-newchat')?.addEventListener('click', async () => { if (!confirm('Start a new conversation with the office? It keeps the lasting decisions in office/memory.md but forgets this chat.')) return; const r = await (await fetch('/api/chat/reset', { method: 'POST' })).json(); toast(r.error || 'New conversation started.'); });

// ---------- training ----------
const TRAIN_JOBS = { 'offer-lead-gen-strategist': 'Judges if a post is a real website job', 'deal-strategist': 'Scores leads 1–10', 'discovery-coach': 'Writes questions for new leads', 'sales-outreach': 'Writes honest first replies to leads', 'content-creator': 'SEO titles, descriptions and headings', 'support-responder': 'Answers client replies safely', 'legal-compliance-checker': 'Catches rule breaks in drafts', 'pricing-analyst': 'Picks the package and currency', 'finance-tracker': 'Invoice amounts and currency', 'reality-checker': 'Checks drafts are true to the client' };
let trainOpen = null;
async function renderTraining() {
  const box = $('#training'); if (!box) return;
  let d; try { d = await (await fetch('/api/training')).json(); } catch { box.innerHTML = '<p class="empty">Could not load training data.</p>'; return; }
  const before = (a) => d.history.find((h) => h.agent === a && h.mode === 'bare');
  const trend = (a) => d.history.filter((h) => h.agent === a && h.mode === 'trained').slice(-12);
  const bar = (pct, cls = '') => `<div class="tr-bar ${cls}"><i style="width:${pct}%"></i></div>`;
  box.innerHTML = `
    <div class="tr-head">
      <div><h2>🎓 Training</h2><p>Each free agent answers a set of test questions with known right answers. Lessons and worked examples in <code>office/training/</code> teach them; a change is kept only if the score goes up.</p></div>
      <button class="btn primary" id="tr-run-all" ${S.job ? 'disabled' : ''}>▶ Run all tests</button>
    </div>
    <div class="tr-grid">${d.agents.map((x) => {
      const L = x.latest, b = before(x.agent), t = trend(x.agent), info = agentInfo(x.agent);
      const pct = L ? L.pct : 0;
      return `<article class="tr-card" style="--c:${hue(x.agent)}">
        <header><span class="tr-av">${esc(info.emoji || '🤖')}</span><div><b>${esc(info.name || x.agent)}</b><small>${esc(TRAIN_JOBS[x.agent] || '')}</small></div>
          <div class="tr-pct ${pct >= 90 ? 'good' : pct >= 70 ? 'ok' : 'bad'}">${L ? pct + '%' : '—'}</div></header>
        ${bar(pct)}
        <p class="tr-meta">${L ? `${L.passed}/${L.total} tests passed · ${esc(new Date(L.t).toLocaleString())}` : 'Not tested yet'}${b ? ` · before training: <b>${b.pct}%</b>` : ''}</p>
        <p class="tr-meta">${x.tests} tests · ${x.examples} worked examples · ${L ? L.lessons : 0} lessons</p>
        ${t.length > 1 ? `<div class="tr-spark">${t.map((h) => `<i title="${h.pct}% · ${esc(new Date(h.t).toLocaleString())}" style="height:${Math.max(6, h.pct)}%"></i>`).join('')}</div>` : ''}
        <div class="tr-actions"><button class="btn" data-train="${x.agent}" ${S.job ? 'disabled' : ''}>▶ Re-test</button>
          ${L ? `<button class="btn ghost" data-open="${x.agent}">${trainOpen === x.agent ? 'Hide' : 'Show'} each test</button>` : ''}</div>
        ${L && trainOpen === x.agent ? `<table class="tr-rows"><thead><tr><th></th><th>test</th><th>answer</th><th>right answer</th></tr></thead><tbody>${L.rows.map((r) => `<tr class="${r.pass ? 'pass' : 'fail'}"><td>${r.pass ? '✓' : '✗'}</td><td>${esc(r.id)}</td><td>${esc(r.got)}${!r.pass && r.note ? `<small>${esc(String(r.note).slice(0, 220))}</small>` : ''}</td><td>${esc(r.want)}</td></tr>`).join('')}</tbody></table>` : ''}
      </article>`;
    }).join('')}</div>
    <p class="tr-foot">Tests run on the free local model and take about 2 minutes. Ask Claude to "train the agents" to add lessons for new mistakes.</p>`;
  $('#tr-run-all')?.addEventListener('click', () => startTrain('all'));
  box.querySelectorAll('[data-train]').forEach((el) => el.addEventListener('click', () => startTrain(el.dataset.train)));
  box.querySelectorAll('[data-open]').forEach((el) => el.addEventListener('click', () => { trainOpen = trainOpen === el.dataset.open ? null : el.dataset.open; renderTraining(); }));
}
async function startTrain(agent) {
  const r = await (await fetch('/api/train', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent }) })).json();
  toast(r.error || 'Training tests started — watch the desks light up.');
}

// ---------- boot ----------
async function boot() {
  const s = await (await fetch('/api/state')).json();
  for (const a of s.agents) {
    const info = agentInfo(a.id);
    info.description = a.description;
    if (a.emoji && !info.emoji) info.emoji = a.emoji;
  }
  for (const room of ROOMS) room.agents.forEach(agentInfo);
  S.cli = s.cli; S.gaps = s.gaps; S.studio = s.studio || ''; S.leads = s.leads; S.clients = s.clients; S.settings = s.settings || S.settings; S.ollama = s.ollama || S.ollama;
  S.replaying = true;
  for (const e of s.events) handle(e);
  S.replaying = false;
  if (s.job) S.job = { id: s.job.id, text: s.job.text, started: s.job.started };
  else S.job = null;
  renderFloor(); renderLeads(); renderClients(); paintChips();
  $('#log').textContent = s.log;
  if (!$('#feed').children.length) $('#feed').append(el('li', 'empty', 'Nothing yet. Give the office some work, or use Claude in this folder. Hand-offs will appear here.'));
  $('#feed').scrollTop = $('#feed').scrollHeight;
  const es = new EventSource('/api/stream');
  window.officeApp.ready = true;
  window.dispatchEvent(new Event('office-ready'));
  es.onmessage = (m) => { try { const e = JSON.parse(m.data); const empty = $('#feed .empty'); if (empty && (e.ev === 'msg' || e.ev === 'reply' || e.ev === 'job' || e.ev === 'say')) empty.remove(); handle(e); } catch {} };
}
window.officeApp = { ROOMS, S, agentInfo, openAgent, hue };
boot();
window.addEventListener('resize', () => $('#wires').replaceChildren());
