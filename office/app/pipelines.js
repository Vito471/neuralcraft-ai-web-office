// Free-mode pipelines: plain code does the searching, reading and record keeping; the local model
// (through the office agents in agents.js) only judges ONE small thing at a time, which a 9B model does well.
// Used for "Find leads" and "Qualify new" when the brain is Free local.
const fs = require('fs');
const path = require('path');
const J = require('./jobs');
const A = require('./agents');
const { read, sleep, strip } = require('./tools/web');
const T = require('./tasks');

const ROOT = J.ROOT;
const LEADS = path.join(ROOT, 'office', 'leads.csv');
const LOG = path.join(ROOT, 'office', 'log.md');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

// ---------- leads.csv ----------
function parseCsv(text) {
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const cell = (v) => { v = String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').trim(); return /[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
function readLeads() {
  const [head, ...rows] = parseCsv(fs.readFileSync(LEADS, 'utf8'));
  return { head, rows: rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || '']))) };
}
function writeLeads({ head, rows }) {
  fs.writeFileSync(LEADS, [head.join(','), ...rows.map((r) => head.map((h) => cell(r[h])).join(','))].join('\n') + '\n');
}
const log = (line) => fs.appendFileSync(LOG, line.replace(/\n/g, ' ') + '\n');
const today = () => new Date().toISOString().slice(0, 10);
const say = (text) => J.appendEvent({ ev: 'say', agent: 'office-manager', job: ctx.job, text });

// ---------- where to look ----------
const REGIONS = [
  { name: 'UK & Ireland', cities: ['london', 'manchester', 'birmingham', 'glasgow', 'edinburgh', 'dublin', 'belfast', 'leeds'] },
  { name: 'USA & Canada', cities: ['newyork', 'losangeles', 'chicago', 'sfbay', 'miami', 'toronto', 'vancouver', 'seattle', 'austin', 'boston'] },
  { name: 'Australia & New Zealand', cities: ['sydney', 'melbourne', 'brisbane', 'perth', 'auckland'] },
  { name: 'Germany/Austria/Switzerland', cities: ['berlin', 'munich', 'hamburg', 'frankfurt', 'zurich', 'vienna'] },
  { name: 'rest of Europe', cities: ['amsterdam', 'paris', 'madrid', 'barcelona', 'rome', 'stockholm', 'copenhagen', 'prague', 'lisbon'] },
  { name: 'Gulf states', cities: ['dubai'] },
];
// Most Craigslist gigs are in North America, so every run also checks a few big US cities (rotating).
const US_EXTRA = ['newyork', 'losangeles', 'chicago', 'sfbay', 'miami', 'houston', 'dallas', 'atlanta', 'seattle', 'washingtondc', 'philadelphia', 'phoenix', 'denver', 'boston', 'austin', 'sandiego'];
const QUERIES = ['website', 'web design', 'wordpress', 'shopify'];
const SPAM = /(\$\s?\d[\d,]*\+?\s*(\/|per|a)?\s*(day|daily|hr|hour|week)|get paid|earn|income|money|cash|commission|closer|sales rep|appointment setter|leads? for|crypto|casino|tester|testing|study|survey|participants?|focus group|mlm|work from home|anyone can|no experience|💰|💸|🚀|🔥|✅|☎|📞|\bhiring\b.*\bsales\b|i will|we build|we design|affordable|cheap websites?|web design services|seo services|happy clients)/i;

function pickRegion(focus) {
  if (focus) {
    const f = focus.toLowerCase();
    const hit = REGIONS.find((r) => r.name.toLowerCase().includes(f) || r.cities.some((c) => f.includes(c)));
    if (hit) return hit;
  }
  const past = fs.readFileSync(LOG, 'utf8').split('\n').filter((l) => /\| find-leads/.test(l));
  const last = past.length ? past[past.length - 1] : '';
  const i = REGIONS.findIndex((r) => last.includes(r.name));
  return REGIONS[(i + 1) % REGIONS.length];
}

async function cityResults(city, cat, query) {
  const url = `https://${city}.craigslist.org/search/${cat}?query=${encodeURIComponent(query)}`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    const h = await r.text();
    const out = [];
    for (const m of h.matchAll(/<li class="cl-static-search-result"[^>]*title="([^"]*)"[^>]*>\s*<a href="([^"]+)"[\s\S]*?<\/li>/g)) {
      const loc = /<div class="location">\s*([\s\S]*?)\s*<\/div>/.exec(m[0]);
      const price = /<div class="price">\s*([\s\S]*?)\s*<\/div>/.exec(m[0]);
      out.push({ title: strip(m[1]), url: m[2], location: loc ? strip(loc[1]) : city, price: price ? strip(price[1]) : '', city, cat });
    }
    return out;
  } catch { return []; }
}

async function readPost(url) {
  const p = await read(url, 4000);
  if (!p.html) return null;
  const body = /<section id="postingbody">([\s\S]*?)<\/section>/.exec(p.html);
  const when = /<time[^>]*datetime="([^"]+)"/.exec(p.html);
  const gone = /This posting has (been deleted|expired)|been flagged for removal/i.test(p.html);
  let text = body ? strip(body[1].replace(/<div class="print-information[\s\S]*?<\/div>\s*<\/div>/, '').replace(/<br\s*\/?>/gi, '\n')).replace(/QR Code Link to This Post/i, '').trim() : '';
  return { text: text.slice(0, 2500), posted: when ? when[1].slice(0, 10) : '', gone };
}

// ---------- Freelance marketplaces (the office only reads; the owner applies by hand) ----------
const MARKETS = [
  { name: 'PeoplePerHour', pages: ['website', 'wordpress'].map((q) => 'https://www.peopleperhour.com/freelance-jobs?q=' + q),
    more: ['landing+page', 'small+business+website', 'website+redesign'].map((q) => 'https://www.peopleperhour.com/freelance-jobs?q=' + q),
    re: /href="(https:\/\/www\.peopleperhour\.com\/freelance-jobs\/[^"]+-\d+)"/g, base: '', site: / - PeoplePerHour\.com$/ },
  { name: 'Freelancer.com', pages: ['website-design', 'wordpress'].map((q) => 'https://www.freelancer.com/jobs/' + q),
    more: ['html', 'landing-pages', 'website-development'].map((q) => 'https://www.freelancer.com/jobs/' + q),
    re: /href="(\/projects\/[^"?#]+)"/g, base: 'https://www.freelancer.com', site: / \| Freelancer$/ },
];
const slugTitle = (u) => decodeURIComponent(u.split('/').filter(Boolean).pop()).replace(/-\d+$/, '').replace(/-/g, ' ');
async function marketResults(m, url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-GB,en;q=0.9' }, signal: AbortSignal.timeout(20000) });
    const h = await r.text();
    return [...new Set([...h.matchAll(m.re)].map((x) => m.base + x[1]))]
      .map((u) => ({ title: slugTitle(u), url: u, location: 'remote (marketplace)', price: '', city: m.name, cat: 'market', market: m }));
  } catch { return []; }
}
// Job pages are mostly menus: keep the text from the job title on, and turn "Posted 3 days ago" into a date.
async function readMarketPost(c) {
  const p = await read(c.url, 30000);
  if (!p || !p.text) return null;
  const title = strip((p.title || '').replace(c.market.site, '')).trim();
  const t = p.text; let i = title ? t.toLowerCase().indexOf(title.toLowerCase().slice(0, 30)) : -1; if (i < 0) i = 0;
  const text = t.slice(i, i + 2500);
  const ago = /Posted:?\s*(\d+|an?)\s*(minute|hour|day|week|month)s?\s*ago/i.exec(t);
  let posted = '';
  if (ago) { const n = /^\d/.test(ago[1]) ? +ago[1] : 1; const ms = { minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6 }[ago[2].toLowerCase()]; posted = new Date(Date.now() - n * ms).toISOString().slice(0, 10); }
  return { text, posted, gone: /no longer (open|available)|project (has been )?(closed|awarded)/i.test(text.slice(0, 600)), title };
}

// Any lead's post: marketplace pages need their own reader.
async function readAnyPost(url) {
  const m = MARKETS.find((x) => url.startsWith(x.base || 'https://www.peopleperhour.com') && (x.base ? url.startsWith(x.base + '/projects/') : url.includes('peopleperhour.com/freelance-jobs/')));
  return m ? readMarketPost({ url, market: m }) : readPost(url);
}

let ctx = { job: null, stopped: false };
const stopped = () => ctx.stopped;

// ---------- Find leads ----------
async function findLeads(focus) {
  const marketsOnly = /market|freelanc|other sites|no craigslist/i.test(focus || '');
  if (marketsOnly) focus = '';
  const region = marketsOnly ? { name: 'Marketplaces (PeoplePerHour, Freelancer.com)', cities: [] } : pickRegion(focus);
  const day = Math.floor(Date.now() / 864e5);
  const us = [0, 1, 2, 3].map((k) => US_EXTRA[(day * 4 + k) % US_EXTRA.length]);
  const cities = marketsOnly ? [] : [...new Set([...region.cities, ...(region.name === 'USA & Canada' ? [] : us)])];
  const known = new Set(readLeads().rows.map((r) => r.url));
  const seen = new Set();
  if (marketsOnly) say('Searching **other sites, not Craigslist**: website jobs on PeoplePerHour and Freelancer.com (more search terms than usual). Each job goes to the Offer & Lead-Gen Strategist for a yes/no. You apply on the platform yourself.');
  else say(`Today's region: **${region.name}**${region.name === 'USA & Canada' ? '' : ` (plus ${us.join(', ')}, where most Craigslist gigs are)`}. Reading Craigslist gigs in ${cities.length} cities and website jobs on PeoplePerHour and Freelancer.com, then each new post goes to the Offer & Lead-Gen Strategist for a yes/no.`);
  A.setContext({ job: ctx.job });

  const candidates = [];
  let spam = 0;
  for (const city of cities) {
    if (stopped()) break;
    A.step('outbound-strategist', `Reading Craigslist gigs in ${city}`);
    for (const cat of ['cpg', 'crg']) for (const q of QUERIES) {
      for (const r of await cityResults(city, cat, q)) {
        const id = r.url.split('/').pop();
        if (seen.has(id) || known.has(r.url)) continue;
        seen.add(id);
        if (SPAM.test(r.title)) { spam++; continue; }
        candidates.push(r);
      }
      await sleep(300);
    }
  }
  // Marketplaces: same judging, but the owner applies on the platform himself.
  const market = [];
  for (const m of MARKETS) {
    if (stopped()) break;
    A.step('outbound-strategist', `Reading website jobs on ${m.name}`);
    for (const page of marketsOnly ? [...m.pages, ...m.more] : m.pages) {
      for (const r of await marketResults(m, page)) {
        if (seen.has(r.url) || known.has(r.url)) continue;
        seen.add(r.url);
        if (SPAM.test(r.title)) { spam++; continue; }
        market.push(r);
      }
      await sleep(500);
    }
  }
  candidates.unshift(...market.slice(0, marketsOnly ? 30 : 10));
  const msg = `${candidates.length} new posts to check (${market.length} from PeoplePerHour and Freelancer.com) (${spam} spam or sales posts skipped by title).`;
  A.step('outbound-strategist', msg);
  if (!candidates.length) { say(marketsOnly ? 'No new website jobs on the marketplaces right now.' : 'No new website requests on Craigslist in these cities today.'); return finishFind(region, [], 0); }

  const found = [];
  for (const c of candidates.slice(0, marketsOnly ? 30 : 30)) {
    if (stopped() || found.length >= 10) break;
    A.step('outbound-strategist', `Opening post: ${c.title}`);
    const post = c.market ? await readMarketPost(c) : await readPost(c.url);
    if (post && post.title) c.title = post.title;
    if (!post || post.gone || !post.text) continue;
    if (post.posted && Date.now() - new Date(post.posted) > 21 * 864e5) continue; // older than 3 weeks
    const v = await A.ask({ from: 'outbound-strategist', to: T.judge.agent, title: c.title, schema: T.judge.schema,
      task: T.judge.task({ title: c.title, price: c.price && c.price !== '$0' ? c.price : 'not stated', place: c.location, posted: post.posted, text: post.text }) });
    if (T.judge.accept(v)) found.push({ ...c, ...v, posted: post.posted });
  }
  return finishFind(region, found, candidates.length);
}

function finishFind(region, found, checked) {
  const L = readLeads();
  const d = today().replace(/-/g, '');
  let n = L.rows.filter((r) => r.id.startsWith(`L-${d}-`)).length;
  const added = found.map((f) => {
    n++;
    const row = { id: `L-${d}-${String(n).padStart(2, '0')}`, found: today(), source: f.market ? `${f.city} (marketplace)` : `craigslist ${f.city} ${f.cat === 'cpg' ? 'computer gigs' : 'creative gigs'}`, url: f.url,
      business: f.business || 'unnamed', contact: f.market ? 'owner applies on the platform, by hand' : 'reply on post (craigslist)', need: f.need, budget: f.budget && !/^\$?0\b/.test(f.budget) ? f.budget : 'unknown', location: f.location,
      score: '', status: 'new', next_action: '/qualify', folder: '', notes: `posted ${f.posted}; ${f.reason}` };
    L.rows.push(row);
    return row;
  });
  if (added.length) writeLeads(L);
  log(`${today()} | ${added.map((r) => r.id).join(', ') || '-'} | find-leads | Free mode, region ${region.name}: ${checked} posts checked, ${added.length} new leads | ${added.length ? 'Qualify new' : 'Try again tomorrow or paste posts'}`);
  const table = added.length
    ? '| id | business | need | budget | where |\n|---|---|---|---|---|\n' + added.map((r) => `| ${r.id} | ${r.business} | ${r.need} | ${r.budget} | ${r.location} |`).join('\n') + '\n\nNext: press **Qualify new**. Nobody has been contacted.'
    : 'No new leads this time. Craigslist is quiet in this region; the next run moves to the next region.';
  say(`## New leads — ${region.name}\n\n${table}`);
  return `${added.length} new lead(s) from ${checked} posts checked.`;
}

// ---------- Qualify ----------
async function qualify() {
  const L = readLeads();
  const todo = L.rows.filter((r) => r.status === 'new');
  A.setContext({ job: ctx.job });
  if (!todo.length) { say('No leads with status **new** to qualify.'); return 'Nothing to qualify.'; }
  say(`Qualifying ${todo.length} new lead(s): Deal Strategist scores each one; 6+ go to the Discovery Coach for questions.`);
  const biz = fs.readFileSync(path.join(ROOT, 'office', 'business.md'), 'utf8').slice(0, 3000);
  const results = [];
  for (const r of todo) {
    if (stopped()) break;
    let post = null;
    if (/^https?:/.test(r.url)) { A.step('deal-strategist', `Re-opening ${r.id}`); post = await readAnyPost(r.url); }
    if (post && post.gone) { r.status = 'lost'; r.notes = (r.notes + '; post removed').trim(); results.push([r, '-', 'post removed']); continue; }
    const v = await A.ask({ to: T.score.agent, title: `Score ${r.id}`, schema: T.score.schema, task: T.score.task(r, post ? post.text : '', biz) });
    if (!v) { results.push([r, '?', 'model reply unreadable, left as new']); continue; }
    r.score = String(v.score);
    if (v.score >= 6) {
      const slug = (r.business || 'lead').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'lead';
      r.folder = `clients/${r.id}-${slug}/`;
      r.status = 'qualified'; r.next_action = '/' + v.next_step;
      const dir = path.join(ROOT, r.folder);
      fs.mkdirSync(dir, { recursive: true });
      const tpl = fs.readFileSync(path.join(ROOT, 'templates', 'brief.md'), 'utf8')
        .replace('{{business}}', r.business).replace('{{id}}', r.id).replace('{{source}}', r.source).replace('{{url}}', r.url)
        .replace('{{date}}', r.found).replace('{{contact}}', r.contact).replace('{{location}}', r.location).replace('{{request}}', r.need)
        .replace('- Budget (stated or estimated):', `- Budget (stated or estimated): ${r.budget}`)
        .replace('- Score (1–10):', `- Score (1–10): ${v.score}`).replace('- Why:', `- Why: ${v.reason}`)
        .replace('- Risks / red flags:', `- Risks / red flags: ${v.red_flags}`).replace('- Decision: pursue / skip', '- Decision: pursue');
      fs.writeFileSync(path.join(dir, 'brief.md'), tpl);
      const qs = await A.ask({ from: 'deal-strategist', to: T.questions.agent, title: `Questions for ${r.id}`, task: T.questions.task(r, post ? post.text : '') });
      fs.appendFileSync(path.join(dir, 'notes.md'), `# Notes — ${r.id}\n\n## Questions to ask (discovery-coach, free local model — check before using)\n${String(qs).trim()}\n`);
      results.push([r, v.score, 'qualified → ' + r.next_action]);
    } else {
      r.status = 'lost'; r.notes = (r.notes + `; score ${v.score}: ${v.reason}`).trim();
      results.push([r, v.score, 'skip']);
    }
  }
  writeLeads(L);
  log(`${today()} | ${results.map(([r]) => r.id).join(', ')} | qualify | Free mode: ${results.filter((x) => /qualified/.test(x[2])).length} qualified, ${results.filter((x) => x[2] === 'skip').length} skipped | Review qualified leads`);
  say(`## Qualified\n\n| id | business | score | decision |\n|---|---|---|---|\n${results.map(([r, s, d]) => `| ${r.id} | ${r.business} | ${s} | ${d} |`).join('\n')}\n\nNobody has been contacted. Scores come from the free local model: check them before acting.`);
  return `${results.length} lead(s) checked, ${results.filter((x) => /qualified/.test(x[2])).length} qualified.`;
}

// Runs a pipeline as an office job; same events as a Claude job, so the app shows it the same way.
// Free first-reply draft for one lead, written by the trained sales-outreach agent.
async function draftOutreach(leadId) {
  const L = readLeads();
  const r = L.rows.find((x) => x.id === String(leadId || '').trim());
  if (!r) return `No lead ${leadId} in leads.csv.`;
  const dir = r.folder ? path.join(ROOT, r.folder) : null;
  let post = null;
  if (/^https?:/.test(r.url)) { A.step('sales-outreach', `Re-reading the post for ${r.id}`); post = await readAnyPost(r.url); }
  if ((!post || post.gone) && dir) { try { post = { text: fs.readFileSync(path.join(dir, 'brief.md'), 'utf8').slice(0, 2500) }; } catch {} }
  const demo = !!(dir && fs.existsSync(path.join(dir, 'site', 'index.html')));
  const market = /platform/i.test(r.contact || '');
  const R = await require('./review').draftWithReview({ writer: T.outreach.agent, kind: market ? `proposal on ${T.application.platform(r.url)} for ${r.id}` : `first reply to ${r.id}`, task: market ? T.application.task(r, post ? post.text : r.need, { demo }) : T.outreach.task(r, post ? post.text : r.need, { demo }), post: post ? post.text : '', lead: r, facts: demo ? (market ? 'A free homepage concept for this client is already built; its screenshots are attached to the proposal.' : 'A free demo homepage for this client is already built (the owner adds its link as [DEMO LINK]).') : '' });
  const text = R.text;
  if (!text) return 'The model did not answer; nothing saved.';
  const checked = R.passed
    ? `Checked by the office checks, legal-compliance-checker and reality-checker: PASSED${R.history.length > 1 ? ` after ${R.history.length - 1} revision(s)` : ''}.`
    : `NOT PASSED after ${R.history.length} drafts. Still open: ${R.history[R.history.length - 1].notes.map((x) => `(${x.by}) ${x.n}`).join(' | ')}. Fix these before sending.`;
  const out = path.join(dir || path.join(ROOT, 'clients'), dir && fs.existsSync(path.join(dir, 'outreach.md')) ? 'outreach-free-draft.md' : 'outreach.md');
  if (!dir) return 'This lead has no client folder yet. Run Qualify first.';
  fs.writeFileSync(out, `${market ? `# Proposal on ${T.application.platform(r.url)} — ${r.id} (paste it into the platform yourself; enter the bid amount in its own field)\n\nJob: ${r.url}` : `# First reply — ${r.id} (draft by the free sales-outreach agent; the owner reviews and sends)\n\nTo: ${r.contact || '[reply address from the post]'}`}\n\n---\n\n${String(text).trim()}\n\n---\nReview: ${checked}\nOwner: ${market ? `paste it into ${T.application.platform(r.url)}, enter your bid in the bid field${demo ? ', attach qa/shot-index-desktop-first-screen.png and qa/shot-index-phone-first-screen.png' : ''}, then submit it yourself.` : `${demo ? 'paste the Netlify link for [DEMO LINK], then ' : ''}send it yourself.`}\n`);
  if (R.passed) { const L2 = readLeads(); const row = L2.rows.find((x) => x.id === r.id); if (row && ['qualified', 'demo-built'].includes(row.status)) { row.status = 'proposal-ready'; row.next_action = 'Owner reviews and sends outreach.md'; writeLeads(L2); } }
  log(`[${new Date().toISOString().slice(0, 16).replace('T', ' ')}] /outreach ${r.id} (free) — first reply drafted in ${path.relative(ROOT, out).replace(/\\/g, '/')}; review ${R.passed ? 'PASSED' : 'NOT passed'} (${R.history.length} draft(s))`);
  return `Draft saved: ${path.relative(ROOT, out).replace(/\\/g, '/')}. ${checked}`;
}

// Runs the tester and returns only a result made now: an old report is never mistaken for a new one.
async function freshTest(site) {
  const out = path.join(site, '..', 'qa', 'site-test.json'); fs.rmSync(out, { force: true });
  await new Promise((res) => { const c = require('child_process').spawn(process.execPath, [path.join(__dirname, 'tools', 'site-test.js'), site], { cwd: ROOT, stdio: 'ignore' }); c.on('exit', res); c.on('error', res); });
  try { return JSON.parse(fs.readFileSync(out, 'utf8')); } catch { return null; }
}

// ---------- Fix site: code runs every test and writes the verdict; the builder only repairs, one problem at a time ----------
const FIX = { type: 'object', properties: {
  cause: { type: 'string', description: 'why it is broken, one sentence' },
  edits: { type: 'array', maxItems: 4, items: { type: 'object', properties: { file: { type: 'string', description: 'the file name exactly as given' }, find: { type: 'string', description: 'text copied exactly from that file, long enough to occur only once' }, replace: { type: 'string', description: 'the repaired text that takes its place' } }, required: ['file', 'find', 'replace'] } },
}, required: ['cause', 'edits'] };
const MAX_FILE = 45000;
function filesFor(site, page) { // the page itself and the local styles and scripts it loads
  const html = fs.readFileSync(path.join(site, page), 'utf8'), dir = path.posix.dirname(page);
  const refs = [...html.matchAll(/<(?:link|script)\b[^>]*?(?:href|src)=["']([^"':?#]+\.(?:css|js))["']/gi)].map((m) => path.posix.normalize(path.posix.join(dir, m[1])));
  return [...new Set([page, ...refs])].filter((f) => !f.startsWith('..') && fs.existsSync(path.join(site, f))).map((f) => ({ f, text: fs.readFileSync(path.join(site, f), 'utf8') }));
}
function applyEdits(site, allowed, edits) { // all or nothing, only in the files shown
  const next = new Map(), seen = [];
  for (const e of edits || []) {
    const f = String(e.file || '').replace(/^\.?\/|^site\//g, ''); if (!allowed.includes(f)) return `the file "${e.file}" is not one of: ${allowed.join(', ')}`;
    if (!e.find || e.find === e.replace) return 'an edit changes nothing'; const key = f + '\0' + e.find + '\0' + e.replace; if (seen.includes(key)) continue; seen.push(key);
    let s = next.has(f) ? next.get(f) : fs.readFileSync(path.join(site, f), 'utf8'); const crlf = s.includes('\r\n'); if (crlf) s = s.replace(/\r\n/g, '\n');
    const n = s.split(e.find).length - 1; if (n !== 1) return `the "find" text occurs ${n} times in ${f}; it must be copied exactly and occur once: ${e.find.slice(0, 120)}`;
    s = s.replace(e.find, () => e.replace); next.set(f, crlf ? s.replace(/\n/g, '\r\n') : s);
  }
  if (!next.size) return 'there are no edits'; for (const [f, s] of next) fs.writeFileSync(path.join(site, f), s); return '';
}
const issueKey = (i) => i.page + '|' + i.what.split(/ is (?:rgb|okl|lab|lch|color)|;|\. |, which/)[0].replace(/\d+/g, ''); // the same problem, even when its numbers changed
function undo(site, edits) { // put one repair back, newest change first
  for (const e of [...edits].reverse()) { const p = path.join(site, e.file.replace(/^\.?\/|^site\//g, '')); let s = fs.readFileSync(p, 'utf8'); const crlf = s.includes('\r\n'); if (crlf) s = s.replace(/\r\n/g, '\n'); if (e.replace && s.split(e.replace).length === 2) { s = s.replace(e.replace, () => e.find); fs.writeFileSync(p, crlf ? s.replace(/\n/g, '\r\n') : s); } }
}
async function fixSite(id) {
  const dirs = fs.readdirSync(path.join(ROOT, 'clients')).filter((d) => d.startsWith(id)); if (!id || dirs.length !== 1) return `No single client folder starts with "${id}".`;
  const dir = path.join(ROOT, 'clients', dirs[0]), site = path.join(dir, 'site'), log1 = (t) => log(`[${new Date().toISOString().slice(0, 16).replace('T', ' ')}] /fix-site ${dirs[0]}: ${t}`);
  if (!fs.existsSync(path.join(site, 'index.html')) || !fs.existsSync(path.join(dir, 'site-original'))) return `clients/${dirs[0]} has no site to fix (the client's files go in its "site" folder).`;
  A.setContext({ job: ctx.job }); const done = []; let r, must = [], round = 0;
  for (;; round++) {
    A.step('site-tester', round ? `Testing the repairs (round ${round}) and comparing every page with the client's original` : 'Testing the client\'s site: every button, link, picture and form, on desktop and phone');
    r = await freshTest(site); if (!r) return 'The tester could not run, so there is no verdict. Nothing was marked as fixed.';
    must = r.issues.filter((i) => i.level === 'fail');
    const open = new Set(must.map(issueKey)); for (const x of done.filter((y) => y.ok && y.round === round && open.has(issueKey(y.i)))) { x.ok = false; x.why = 'it did not help, so it was undone'; undo(site, x.edits); A.step('site-tester', `Undone, it did not help: ${x.i.what.slice(0, 80)}`); } // a repair that does not help never stays in the client's site
    if (!must.length || round === 3 || stopped()) break;
    A.reply('site-tester', 'frontend-developer', `**FAIL, round ${round + 1}.** Must fix:\n` + must.map((i) => `- ${i.page} (${i.view}): ${i.what}`).join('\n'));
    const shared = new Set(); // one mistake in a shared stylesheet or script shows on many pages: repair it once, then test again
    for (const i of must) {
      const same = (/ is (\S.*) on (rgb\([^)]*\)), contrast/.exec(i.what) || /(?:sideways scrolling\)|edge of the screen \(.*\)); (too wide: .*)/.exec(i.what) || /^(Button .*)/.exec(i.what) || /^(JavaScript error.*)/.exec(i.what) || []).slice(1).join('|'); if (same && shared.has(same)) continue;
      if (stopped()) break; const page = i.page.replace(/\\/g, '/'); if (!fs.existsSync(path.join(site, page))) { done.push({ i, round, ok: false, why: 'the page is missing' }); continue; }
      const orig = path.join(dir, 'site-original', page), back = /original/.test(i.view) && fs.existsSync(orig); let why = '', d = null; const tried = done.filter((x) => issueKey(x.i) === issueKey(i) && x.edits && x.edits.length).map((x) => x.edits.map((e) => `in ${e.file}, "${e.find.slice(0, 150)}" became "${e.replace.slice(0, 150)}"`).join('; '));
      for (let t = 0; t < 2; t++) {
        const files = filesFor(site, page), big = files.find((x) => x.text.length > MAX_FILE); if (big) { why = `${big.f} is too long for the free brain; use the Claude brain for this one`; break; }
        d = await A.ask({ from: 'site-tester', to: 'frontend-developer', title: `Repair: ${i.what.slice(0, 80)}`, schema: FIX, temperature: t || tried.length ? 0.4 : 0, quiet: true, task:
`Repair ONE problem on a client's website. Reply in JSON with exact text replacements.

The problem on ${page} (${i.view}): ${i.what}

Rules:
- Repair it, never delete it. Pictures, links, buttons, form fields and words all stay. Change as little as possible and nothing else.
- Correct a wrong file name, link or id to one that exists. These files exist: ${listSite(site).join(', ')}
- A dead button is repaired in the script: compare the ids it looks for with the ids in the page.
- Hard-to-read text: change the colour in ONE rule only, the rule for the element named above, so the contrast is at least 4.5:1. On a dark background that means a light colour (like the site's lightest colour), on a light background a dark one. Change no shared variable.
- Page too wide on phones: find the rule for the element named above, and make its fixed width or fixed columns flexible (a fixed width usually becomes max-width). Columns must stack on a phone, not shrink: use repeat(auto-fit, minmax(min(100%, 220px), 1fr)), never repeat(3, 1fr) or minmax(0, 1fr). Never hide the overflow. The desktop look stays.
- A missing label: add a visible <label for="the field's id"> directly above the field, worded like the other labels.
- "find" is copied exactly from the file, with its spaces and line breaks, and is long enough to occur only once.
${tried.length ? `\nTried before without success, and undone. Do something different:\n${tried.map((x) => '- ' + x).join('\n')}\n` : ''}${why ? `\nYour last answer could not be used: ${why}. Copy the text exactly.\n` : ''}
${files.map((x) => `=== ${x.f} ===\n${x.text.replace(/\r\n/g, '\n')}`).join('\n\n')}${back ? `\n\n=== how ${page} was when the client sent it (only to compare) ===\n${fs.readFileSync(orig, 'utf8').slice(0, MAX_FILE)}` : ''}` });
        if (!d) { why = 'no usable answer'; continue; } if (/^Text hard to read/.test(i.what) && d.edits.length > 1) { const own = (/It is in <([^>]+)>/.exec(i.what) || [])[1] || '', cls = own.split('.').slice(1), hit = d.edits.filter((e) => cls.some((c) => e.find.includes('.' + c))); if (hit.length === 1) d.edits = hit; else { why = `it changed ${d.edits.length} places; change only the one colour rule for <${own}>`; continue; } } // nothing that was fine may change
        why = applyEdits(site, files.map((x) => x.f), d.edits); if (!why) break;
      }
      if (!why && same && d.edits.some((e) => !/\.html$/i.test(e.file))) shared.add(same);
      done.push({ i, round: round + 1, ok: !why, why, edits: d && d.edits, cause: d && d.cause, files: d && d.edits ? [...new Set(d.edits.map((e) => e.file))] : [] });
      A.step('frontend-developer', why ? `Could not repair: ${i.what.slice(0, 80)} (${why.slice(0, 120)})` : `Repaired in ${[...new Set(d.edits.map((e) => e.file))].join(', ')}: ${i.what.slice(0, 80)}`);
    }
  }
  const pass = !must.length, list = done.map((x) => `- ${x.ok ? 'Changed' : 'NOT changed'} (round ${x.round || 1}) ${x.i.page}: ${x.i.what.slice(0, 160)}${x.ok ? ` [${x.files.join(', ')}]` : ` (${x.why})`}`).join('\n');
  const text = `**${pass ? 'PASS' : stopped() ? 'STOPPED, not finished' : 'FAIL'}** after ${round} repair round(s), tested ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC and compared with the client's original.\n\n${list || 'The first test found nothing to repair.'}${pass ? '' : '\n\n**Still wrong:**\n' + must.map((i) => `- ${i.page} (${i.view}): ${i.what}`).join('\n')}\n\nLook at the site yourself before it goes to the client: the tester can't judge how it looks. Report: clients/${dirs[0]}/qa/site-test.md`;
  fs.writeFileSync(path.join(dir, 'qa', 'fix-report.md'), `# Fix report: ${dirs[0]}\n\n${text}\n`);
  A.reply('site-tester', 'owner', text); say(`## Fix site: ${dirs[0]}\n\n${text}`); log1(`${pass ? 'PASS' : 'FAIL'} after ${round} repair round(s), ${done.filter((x) => x.ok).length} repair(s), ${must.length} problem(s) left`);
  return `${pass ? 'PASS' : 'FAIL'}: ${done.filter((x) => x.ok).length} repair(s) in ${round} round(s), ${must.length} problem(s) left.`;
}
const listSite = (site, rel = '') => fs.readdirSync(path.join(site, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listSite(site, rel + e.name + '/') : [rel + e.name])).slice(0, 200);

// ---------- Test site: the site-tester clicks everything and reports to the builder ----------
async function testSite(id) {
  id = String(id || '').trim();
  const dirs = fs.readdirSync(path.join(ROOT, 'clients')).filter((d) => d.startsWith(id));
  if (!id || dirs.length !== 1) return `No single client folder starts with "${id}".`;
  const site = path.join(ROOT, 'clients', dirs[0], 'site');
  if (!fs.existsSync(path.join(site, 'index.html'))) return `clients/${dirs[0]} has no site yet.`;
  A.setContext({ job: ctx.job });
  A.step('site-tester', `Opening clients/${dirs[0]}/site in a real browser: clicking every button, link, image and form at desktop and phone size`);
  const r = await freshTest(site); if (!r) return 'The tester could not run, so there is no verdict.';
  const must = r.issues.filter((i) => i.level === 'fail'), should = r.issues.filter((i) => i.level === 'warn');
  const c = r.checked;
  const text = `**${r.verdict}** — checked ${c.pages} page views, ${c.buttons} button clicks, ${c.links} links, ${c.images} images, ${c.forms} forms, ${c.focus} keyboard stops.\n\n` +
    (must.length ? '**Must fix:**\n' + must.map((i) => `- ${i.page} (${i.view}): ${i.what}`).join('\n') : 'Nothing must be fixed.') +
    (should.length ? '\n\n**Should fix:**\n' + should.map((i) => `- ${i.page} (${i.view}): ${i.what}`).join('\n') : '') +
    `\n\nFull report: clients/${dirs[0]}/qa/site-test.md`;
  A.reply('site-tester', 'frontend-developer', text);
  say(`## Site test — ${dirs[0]}\n\n${text}${must.length ? '\n\nNot done yet: the builder fixes these, then run **Test site** again.' : ''}`);
  log(`[${new Date().toISOString().slice(0, 16).replace('T', ' ')}] /test-site ${dirs[0]} — site-tester: ${r.verdict} (${must.length} must fix, ${should.length} should fix)`);
  return `${r.verdict}: ${must.length} must fix, ${should.length} should fix.`;
}

// ---------- Security before launch, and the check of the live site after it (code only, free in both modes) ----------
function secure(site, o) { const S = require('./tools/security-check'); try { const w = S.writeHeaders(site); return { ...S.check(site, o), where: w.written ? w.where : '' }; } catch (e) { return { pass: false, fails: ['the security check crashed: ' + e.message], warns: [], where: '' }; } }
const secText = (s) => `**Security check ${s.pass ? 'PASS' : 'FAIL'}**${s.where ? ` (security headers written to ${s.where})` : ''}${s.fails.length ? '\n\n**Must fix:**\n' + s.fails.map((x) => '- ' + x).join('\n') : ''}${s.warns.length ? '\n\n**Should fix:**\n' + s.warns.map((x) => '- ' + x).join('\n') : ''}`;
function clientDir(id) { const d = fs.readdirSync(path.join(ROOT, 'clients')).filter((x) => x.startsWith(id)); return id && d.length === 1 ? d[0] : ''; }
const stamp = () => `[${new Date().toISOString().slice(0, 16).replace('T', ' ')}]`;
// /security <id>: the last gate before launch. Security, leftovers, the full site test with the headers on, and a backup.
async function securityJob(id) {
  const d = clientDir(id), dir = path.join(ROOT, 'clients', d), site = path.join(dir, 'site'); if (!d) return `No single client folder starts with "${id}".`; if (!fs.existsSync(path.join(site, 'index.html'))) return `clients/${d} has no site yet.`;
  A.setContext({ job: ctx.job }); A.step('site-tester', 'Security check before launch: secrets, private files, forms, foreign scripts, leftovers');
  const s = secure(site, { launch: true }); A.reply('site-tester', 'frontend-developer', secText(s));
  A.step('site-tester', 'Testing the whole site again with the security headers switched on'); const t = await freshTest(site);
  let b, err = ''; const ok = s.pass && t && t.verdict === 'PASS';
  if (ok) { A.step('technical-writer', 'Making a backup and unpacking it again to prove it works'); try { b = require('./tools/backup').backup(dir); } catch (e) { err = e.message; } }
  const ready = ok && !!b, must = t ? t.issues.filter((i) => i.level === 'fail') : [];
  const text = `**${ready ? 'READY TO LAUNCH' : 'NOT READY'}**\n\n${secText(s)}\n\n**Site test with the headers on:** ${t ? t.verdict : 'did not run'}${must.length ? '\n' + must.map((i) => `- ${i.page} (${i.view}): ${i.what}`).join('\n') : ''}\n\n**Backup:** ${b ? `made and restore-tested (clients/${d}/backups/${b.zip}). Give the client a copy with the handover.` : err ? 'FAILED: ' + err : 'made once everything above passes'}`;
  fs.mkdirSync(path.join(dir, 'qa'), { recursive: true }); fs.writeFileSync(path.join(dir, 'qa', 'security.md'), `# Security before launch — ${d}\n\n${stamp()}\n\n${text}\n`);
  say(`## Security check — ${d}\n\n${text}${ready ? `\n\nAfter you launch it: **Check live site**, or type /live-check ${id} https://the-address` : ''}`);
  log(`${stamp()} /security ${d} — ${ready ? 'ready to launch, backup made and restore-tested' : `NOT ready (${s.fails.length} security, ${must.length} site test${err ? ', backup failed' : ''})`}`);
  return ready ? 'Ready to launch.' : 'Not ready to launch.';
}
// /live-check <id> [address]: after launch, from the outside.
async function liveJob({ id, url }) {
  const L = require('./tools/live-check'), d = clientDir(id), dir = path.join(ROOT, 'clients', d); if (!d) return `No single client folder starts with "${id}".`;
  url = url || L.savedUrl(dir); if (!url) { const m = `Where is the site? Type: /live-check ${id} https://the-address`; say(m); return m; }
  A.setContext({ job: ctx.job }); A.step('site-tester', `Checking ${url} from the outside: SSL, security headers, private files, every page, backup`);
  const r = await L.liveCheck(url, { client: dir }); L.save(dir, r);
  const list = (h, x) => (x.length ? `\n\n**${h}:**\n` + x.map((y) => '- ' + y).join('\n') : ''), text = `**${r.verdict}** — ${r.url}${list('Must fix', r.fails)}${list('Should fix', r.warns)}${list('Passed', r.passes)}${list('Notes', r.notes)}\n\nNot covered: whether a real form message arrives (send one yourself). Full report: clients/${d}/qa/live-check.md`;
  A.reply('site-tester', r.fails.length ? 'frontend-developer' : 'office-manager', text); say(`## Live check — ${d}\n\n${text}`);
  log(`${stamp()} /live-check ${d} ${r.url} — ${r.verdict} (${r.fails.length} must fix, ${r.warns.length} should fix)`);
  return `${r.verdict}: ${r.fails.length} must fix, ${r.warns.length} should fix.`;
}

// ---------- Build site: the agents decide pages, words and style; code assembles; code checks; the fix loop repairs ----------
async function buildSiteJob(id) {
  A.setContext({ job: ctx.job });
  const r = await require('./sitebuild').buildSite(String(id || '').trim(), { stopped }); if (!r.ok) return r.text;
  const t0 = new Date().toISOString().slice(0, 16).replace('T', ' ');
  A.step('ui-finish-gate-reviewer', 'Running the design check on the new site');
  const dc = (() => { try { return require('./tools/design-check').check(r.site); } catch (e) { return { pass: false, fails: ['the design check crashed: ' + e.message], warns: [] }; } })();
  A.reply('ui-finish-gate-reviewer', 'frontend-developer', dc.pass ? `**Design check PASS** (${dc.modern} modern features, display type ${dc.maxRem}rem).${dc.warns.length ? '\nShould fix: ' + dc.warns.join('; ') : ''}` : '**Design check FAIL.** Must fix:\n' + dc.fails.map((f) => '- ' + f).join('\n'));
  A.step('site-tester', 'Security check: secrets, private files, forms and foreign scripts; writing the security headers');
  const sec = secure(r.site);
  A.reply('site-tester', 'frontend-developer', secText(sec));
  A.step('reality-checker', 'Reading every page: is there real content in every section, or empty space?');
  const cc = require('./sitebuild').contentCheck(r.site);
  A.reply('reality-checker', 'content-creator', cc.pass ? '**Content check PASS**: every page and section has real text.' : '**Content check FAIL.** Not done:\n' + cc.fails.map((f) => '- ' + f).join('\n'));
  A.step('site-tester', 'Testing every button, link, form and keyboard stop of the new site, desktop and phone');
  let t = await freshTest(r.site), fixed = '';
  if (t && t.verdict !== 'PASS') { // repair rounds: the same loop as /fix-site, the first build counts as the original
    const dir = path.join(r.site, '..'), orig = path.join(dir, 'site-original'), held = path.join(dir, 'site-original.held');
    if (fs.existsSync(orig)) { fs.rmSync(held, { recursive: true, force: true }); fs.renameSync(orig, held); } // a client's own original site (from /fix-site) is put back afterwards
    fs.cpSync(r.site, orig, { recursive: true });
    try { fixed = await fixSite(id); try { t = JSON.parse(fs.readFileSync(path.join(dir, 'qa', 'site-test.json'), 'utf8')); } catch { t = null; } }
    finally { fs.rmSync(orig, { recursive: true, force: true }); if (fs.existsSync(held)) fs.renameSync(held, orig); }
  }
  const must = t ? t.issues.filter((i) => i.level === 'fail') : [], ok = dc.pass && cc.pass && sec.pass && t && t.verdict === 'PASS';
  const text = `**${ok ? 'BUILT and PASSED' : 'BUILT, NOT PASSED'}** — clients/${r.dir}/site: ${r.pages} page(s), ${r.placeholders} placeholder(s) for the client.\n\nBig idea: ${r.idea}\n\n- Design check: ${dc.pass ? 'PASS' : 'FAIL — ' + dc.fails.join('; ')}\n- Content check: ${cc.pass ? 'PASS' : 'FAIL — ' + cc.fails.join('; ')}\n- Security check: ${sec.pass ? 'PASS, security headers written' : 'FAIL — ' + sec.fails.join('; ')}\n- Site test: ${t ? t.verdict + (t.checked ? ` (${t.checked.buttons} button clicks, ${t.checked.links} links, ${t.checked.forms} forms, ${t.checked.focus} keyboard stops)` : '') : 'did not run'}${must.length ? '\n' + must.map((i) => `  - ${i.page} (${i.view}): ${i.what}`).join('\n') : ''}${fixed ? '\n- Repairs: ' + fixed : ''}\n\nRead every headline and promise yourself before the client sees it: the checkers can miss a new promise made from the brief's own words ("we reply the same day" turning into "fixed the same day").\n\nPlaceholders and launch steps: clients/${r.dir}/notes.md`;
  say(`## Build site — ${r.dir}\n\n${text}`);
  log(`[${t0}] /build-site ${r.dir} — ${ok ? 'built, design, content, security and site test PASS' : 'built, NOT passed'} (${r.pages} pages, ${r.placeholders} placeholders)`);
  return text;
}

// ---------- Office report: code only, so every number is counted and nothing is guessed (see report.js) ----------
async function officeReport() {
  A.setContext({ job: ctx.job }); A.step('project-shepherd', 'Counting the pipeline, the invoices and what waits on you');
  const r = require('./report').build({ root: ROOT, leads: readLeads().rows });
  A.reply('project-shepherd', 'office-manager', `Counted ${r.total} leads: ${r.you.length} thing(s) wait on the owner, ${r.office.length} for the office, ${r.open.length} unpaid invoice(s).`); say(r.text);
  log(`${stamp()} /office — ${r.total} leads, ${r.you.length} waiting on the owner, ${r.open.length} unpaid invoice(s)`);
  return `${r.total} leads, ${r.you.length} waiting on you, ${r.open.length} unpaid invoice(s). The full report is in the conversation; in a terminal: node office/app/report.js`;
}

// The owner pasted a Fiverr message into the app: same steps as the email check, all on the free local model.
async function fiverrPaste(m) {
  A.setContext({ job: ctx.job }); const F = require('./fiverr'), line = await F.handle({ kind: 'message', name: '', user: m.user, text: m.text.slice(0, 4000) }, new Date().toISOString());
  let draft = ''; const f = (/clients\/[^\s:]+?\/fiverr-reply-\d+\.md/.exec(line) || [])[0]; if (f) { try { draft = fs.readFileSync(path.join(ROOT, f), 'utf8').split(/\n---\n/).slice(1).join('\n---\n').trim(); } catch {} }
  say(`## Fiverr: @${m.user}\n\n${line}${draft ? `\n\n---\n\n${draft}` : ''}`); return line;
}

function runPipeline(name, arg, { settings, onStart } = {}) {
  const id = 'J' + Date.now().toString(36);
  const brainLabel = `free local (${settings.localModel})`;
  const text = name === 'office' ? '/office' : name === 'find-leads' ? `/find-leads ${arg || ''}`.trim() : name === 'daily' ? 'Daily: find leads, then qualify' : name === 'outreach' ? `/outreach ${arg}` : name === 'fiverr' ? `Fiverr message from @${arg.user}` : name === 'test-site' || name === 'fix-site' || name === 'build-site' || name === 'security' ? `/${name} ${arg}` : name === 'live-check' ? `/live-check ${arg.id} ${arg.url}`.trim() : false ? `/${name} ${arg}` : '/qualify all';
  ctx = { job: id, stopped: false };
  const job = { id, text, started: Date.now(), brain: 'local', brainLabel, child: { stop: () => { ctx.stopped = true; } } };
  J.appendEvent({ ev: 'job', state: 'started', job: id, text, brain: brainLabel });
  J.appendEvent({ ev: 'msg', from: 'owner', to: 'office-manager', text });
  if (onStart) onStart(job);
  const work = name === 'office' ? officeReport() : name === 'fiverr' ? fiverrPaste(arg) : name === 'build-site' ? buildSiteJob(arg) : name === 'security' ? securityJob(arg) : name === 'live-check' ? liveJob(arg) : name === 'test-site' ? testSite(arg) : name === 'fix-site' ? fixSite(arg) : name === 'outreach' ? draftOutreach(arg) : name === 'find-leads' ? findLeads(arg) : name === 'daily' ? findLeads('').then((a) => qualify().then((b) => a + ' ' + b)) : qualify();
  return work.then((result) => ({ ok: true, result }), (e) => ({ ok: false, result: String(e && e.stack || e) })).then(({ ok, result }) => {
    J.appendEvent({ ev: 'idle', agent: 'office-manager' });
    J.appendEvent({ ev: 'job', state: ctx.stopped ? 'stopped' : ok ? 'finished' : 'failed', job: id, brain: brainLabel, text: result, cost: 0, secs: Math.round((Date.now() - job.started) / 1000) });
    job.result = { text: result };
    return job;
  });
}

module.exports = { runPipeline, officeReport, securityJob, liveJob, buildSiteJob, testSite, fixSite, draftOutreach, findLeads, qualify, readLeads, writeLeads, parseCsv, cityResults, readPost, SPAM };
