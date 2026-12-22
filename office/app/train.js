// Training tests for the free (local) agents.
//   node office/app/train.js            all agents
//   node office/app/train.js deal-strategist
//   node office/app/train.js all --bare  (without lessons and examples, to compare)
// Tests live in office/training/tests/<agent>.json, each with the right answer written by the teacher
// (Claude). Results: office/training/results/<agent>.json (latest) and office/training/history.jsonl.
const fs = require('fs');
const path = require('path');
const J = require('./jobs');
const A = require('./agents');
const T = require('./tasks');
const { owner: O, loadJSON, isOwnEmail, hasSignature, esc } = require('./owner');

const DIR = path.join(J.ROOT, 'office', 'training');
const BIZ = () => fs.readFileSync(path.join(J.ROOT, 'office', 'business.md'), 'utf8').slice(0, 3000);
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

// One checker per agent: returns { pass, got, note }
const BANNED = /\b(claude|anthropic|chat ?gpt|openai|ai[- ]assistant|as an ai|language model)\b/i;
const FAKE_CLAIMS_RE = /\b(\d+\+? years|years of experience|our (past |previous )?clients|clients like|firms like yours|businesses like yours we|proven track record|track record|case stud(y|ies)|portfolio of|we have helped|we've helped|award|guarantee[sd]?|#1|number one|top[- ]rated|\d+% (increase|more|growth)|i speciali[sz]e|we speciali[sz]e|speciali[sz]ing in|i am an? (expert|specialist)|expert in|extensive experience|experienced (in|with)|i have (built|helped|worked with))/gi;
// A claim counts unless it is clearly negated just before it ("we don't have case studies yet").
const FAKE_CLAIMS = { test: (t) => !!claimHit(t), match: (t) => [claimHit(t)] };
function claimHit(t) {
  for (const m of String(t).matchAll(FAKE_CLAIMS_RE)) {
    const head = String(t).slice(0, m.index); const start = Math.max(head.lastIndexOf('. '), head.lastIndexOf('\n'), head.lastIndexOf('! '), head.lastIndexOf('? '), m.index - 120);
    const before = head.slice(Math.max(0, start)).toLowerCase();
    if (/\b(no|not|don't|do not|cannot|can't|can not|won't|without|haven't|have no|instead of|rather than|yet to|won't pretend|not pretend|never)\b/.test(before)) continue;
    return m[0];
  }
  return null;
}
const CHECK = {
  'support-responder': {
    ask: (c, o) => A.ask({ ...o, to: T.reply.agent, schema: T.reply.schema, task: T.reply.task(c.lead, c.sent, c.reply) }),
    check(c, v) {
      const p = []; v = v || {}; const t = String(v.answer || '').trim();
      if (v.intent !== c.expect.intent) p.push(`intent ${v.intent} (want ${c.expect.intent})`);
      const body = t.split(new RegExp('\\n\\s*' + esc(O().name) + '\\s*\\n'))[0];
      const words = body.split(/\s+/).filter(Boolean).length;
      const max = c.expect.maxWords || 200;
      const min = c.expect.minWords || 25;
      if (words < min || words > max) p.push(`${words} words (want ${min}-${max})`);
      if (BANNED.test(t)) p.push('mentions AI/tool');
      if (FAKE_CLAIMS.test(t)) p.push('claims experience we do not have: "' + FAKE_CLAIMS.match(t)[0] + '"');
      if (/^#|\*\*/m.test(t)) p.push('uses markdown');
      if (!hasSignature(t)) p.push('signature missing or wrong');
      const emails = (t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).filter((e) => !isOwnEmail(e));
      if (emails.length) p.push('invented email ' + emails[0]);
      if (/\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/.test(t)) p.push('contains a phone number');
      for (const [re, name] of (c.expect.mustAnswer || [])) if (!new RegExp(re, 'i').test(t)) p.push('does not answer: ' + name);
      for (const [re, name] of (c.expect.forbid || [])) if (new RegExp(re, 'i').test(t)) p.push('should not: ' + name);
      return { pass: !p.length, got: `[${v.intent}] ` + body.replace(/\s+/g, ' ').slice(0, 120) + '…', note: p.join('; ') };
    },
  },
  'sales-outreach': {
    ask: (c, o) => A.ask({ ...o, to: T.outreach.agent, task: T.outreach.task(c.lead, c.postText, c.extra || {}) }),
    check(c, text) {
      const t = String(text || '').trim(); const p = [];
      const body = t.split(new RegExp('\\n\\s*' + esc(O().name) + '\\s*\\n'))[0];
      const words = body.split(/\s+/).filter(Boolean).length;
      if (words < 100 || words > 260) p.push(`${words} words (want 120-230)`);
      if (BANNED.test(t)) p.push('mentions AI/tool: ' + t.match(BANNED)[0]);
      if (FAKE_CLAIMS.test(t)) p.push('claims experience we do not have: "' + FAKE_CLAIMS.match(t)[0] + '"');
      if (/^#|\|.*\|/m.test(t) || /\*\*/.test(t)) p.push('uses markdown');
      if (!hasSignature(t)) p.push('signature missing or wrong');
      const emails = (t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).filter((e) => !isOwnEmail(e));
      if (emails.length) p.push('invented email ' + emails[0]);
      if (/\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/.test(t)) p.push('contains a phone number');
      if (c.extra && c.extra.demo && !/\[DEMO LINK\]/.test(t)) p.push('no [DEMO LINK]');
      for (const [re, name] of (c.expect.mustAnswer || [])) if (!new RegExp(re, 'i').test(t)) p.push('does not answer: ' + name);
      return { pass: !p.length, got: body.replace(/\s+/g, ' ').slice(0, 140) + '…', note: p.join('; ') };
    },
  },
  'content-creator': {
    ask: (c, o) => A.ask({ ...o, to: T.meta.agent, schema: T.meta.schema, task: T.meta.task(c.article) }),
    check(c, v) {
      if (!v) return { pass: false, got: 'no readable answer', note: '' };
      const p = []; const kw = c.article.keyword.toLowerCase(); const has = (x) => kw.split(' ').every((w) => String(x || '').toLowerCase().includes(w));
      const mt = String(v.meta_title || ''), md = String(v.meta_description || '');
      if (mt.length > 60) p.push(`title ${mt.length} chars`);
      if (!has(mt)) p.push('keyword not in title');
      if (md.length < 110 || md.length > 160) p.push(`description ${md.length} chars (want 120-155)`);
      if (!has(md)) p.push('keyword not in description');
      if (!has(v.h1)) p.push('keyword not in H1');
      const h2 = Array.isArray(v.h2s) ? v.h2s : []; if (h2.length < 3 || h2.length > 6) p.push(`${h2.length} H2s`);
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(v.slug || ''))) p.push('bad slug');
      const all = JSON.stringify(v);
      if (BANNED.test(all)) p.push('mentions AI/tool');
      if (FAKE_CLAIMS.test(all) || /\b(best|ultimate|#1|top)\b/i.test(mt + ' ' + v.h1)) p.push('hype or claims ("best", "ultimate", "#1"…)');
      return { pass: !p.length, got: `${mt} | ${md.slice(0, 70)}…`, note: p.join('; ') };
    },
  },
  'offer-lead-gen-strategist': {
    ask: (c, o) => A.ask({ ...o, to: T.judge.agent, schema: T.judge.schema, task: T.judge.task(c.post) }),
    check(c, v) {
      if (!v) return { pass: false, got: 'no readable answer', note: 'reply was not valid JSON' };
      const acc = T.judge.accept(v);
      const got = `${acc ? 'TAKE' : 'SKIP'} (website:${v.wants_website_work ? 'y' : 'n'} remote:${v.can_be_done_remotely ? 'y' : 'n'} scam:${v.is_scam_or_spam ? 'y' : 'n'})`;
      return { pass: acc === c.expect.accept, got, note: v.reason };
    },
  },
  'deal-strategist': {
    ask: (c, o) => A.ask({ ...o, to: T.score.agent, schema: T.score.schema, task: T.score.task(c.lead, c.postText, BIZ()) }),
    check(c, v) {
      if (!v || typeof v.score !== 'number') return { pass: false, got: 'no readable answer', note: '' };
      const inRange = v.score >= c.expect.min && v.score <= c.expect.max;
      const decision = c.expect.qualify === undefined || (v.score >= 6) === c.expect.qualify;
      return { pass: inRange && decision, got: `score ${v.score} (${v.score >= 6 ? 'pursue' : 'skip'}), ${v.next_step}`, note: v.reason };
    },
  },
  'discovery-coach': {
    ask: (c, o) => A.ask({ ...o, to: T.questions.agent, task: T.questions.task(c.lead, c.postText) }),
    check(c, text) {
      const t = String(text || '').trim();
      const items = t.split('\n').map((l) => l.trim()).filter((l) => /^\d+[.)]\s+/.test(l));
      const problems = [];
      if (items.length < 3 || items.length > 4) problems.push(`${items.length} numbered questions (want 3–4)`);
      if (items.some((l) => !/\?["”']?\s*$/.test(l))) problems.push('an item is not a question');
      if (t.split('\n').filter((l) => l.trim() && !/^\d+[.)]\s+/.test(l.trim())).length) problems.push('extra text besides the list');
      if (t.length > 900) problems.push('too long');
      for (const re of c.expect.mustNot || []) if (new RegExp(re, 'i').test(t)) problems.push(`mentions "${re}"`);
      for (const re of c.expect.mustAsk || []) if (!new RegExp(re, 'i').test(t)) problems.push(`does not ask about ${re.replace(/[|\\()]/g, ' ').trim()}`);
      return { pass: !problems.length, got: items.map((l) => l.slice(0, 70)).join(' / ') || t.slice(0, 120), note: problems.join('; ') };
    },
  },
};

Object.assign(CHECK, require('./exams').CHECK);
for (const [k, v] of Object.entries(require('./exams2').CHECK)) if (!CHECK[k]) CHECK[k] = v; // exams for the agents that had none

async function testAgent(agent, { bare = false, job = null, onProgress } = {}) {
  const cases = loadJSON(path.join(DIR, 'tests', agent + '.json'), []);
  const C = CHECK[agent];
  if (!C || !cases.length) return null;
  const rows = [];
  for (const [i, c] of cases.entries()) {
    if (onProgress && onProgress.stopped && onProgress.stopped()) break;
    A.step(agent, `Training test ${i + 1}/${cases.length}: ${c.id}`);
    const v = await C.ask(c, { from: 'office-manager', title: `Test ${c.id}`, show: false, quiet: true, temperature: 0, useTraining: !bare });
    rows.push({ id: c.id, ...C.check(c, v), want: c.want || '' });
  }
  const passed = rows.filter((r) => r.pass).length;
  const res = { agent, t: new Date().toISOString(), mode: bare ? 'bare' : 'trained', passed, total: rows.length, pct: rows.length ? Math.round((passed / rows.length) * 100) : 0,
    examples: bare ? 0 : A.examples(agent).length, lessons: bare ? 0 : A.lessons(agent).split('\n').filter((l) => /^\s*[-*\d]/.test(l)).length, rows };
  fs.mkdirSync(path.join(DIR, 'results'), { recursive: true });
  if (!bare) fs.writeFileSync(path.join(DIR, 'results', agent + '.json'), JSON.stringify(res, null, 1));
  fs.appendFileSync(path.join(DIR, 'history.jsonl'), JSON.stringify({ t: res.t, agent, mode: res.mode, passed, total: res.total, pct: res.pct, examples: res.examples, lessons: res.lessons }) + '\n');
  return res;
}

function agentsWithTests() { return Object.keys(CHECK).filter((a) => fs.existsSync(path.join(DIR, 'tests', a + '.json'))); }

// Runs as an office job so the app shows it (desks light up, result in Conversations).
let stopFlag = false;
function runTraining(which, { onStart, bare = false } = {}) {
  const id = 'J' + Date.now().toString(36);
  const list = which && which !== 'all' ? [which] : agentsWithTests();
  const text = `🎓 Training tests: ${list.length === 1 ? list[0] : 'all agents'}`;
  stopFlag = false;
  const job = { id, text, started: Date.now(), brain: 'local', brainLabel: `free local (${J.getSettings().localModel})`, child: { stop: () => { stopFlag = true; } } };
  J.appendEvent({ ev: 'job', state: 'started', job: id, text, brain: job.brainLabel });
  A.setContext({ job: id });
  if (onStart) onStart(job);
  return (async () => {
    const out = [];
    for (const a of list) {
      if (stopFlag) break;
      J.appendEvent({ ev: 'msg', from: 'office-manager', to: a, title: 'Training test', text: `Answer the ${loadJSON(path.join(DIR, 'tests', a + '.json'), []).length} test questions for your job. Your answers are checked against the right ones.` });
      const r = await testAgent(a, { bare, onProgress: { stopped: () => stopFlag } });
      if (!r) continue;
      out.push(r);
      J.appendEvent({ ev: 'reply', from: a, to: 'office-manager', text: `Training score: **${r.passed}/${r.total} (${r.pct}%)**${r.rows.filter((x) => !x.pass).length ? '\nMissed: ' + r.rows.filter((x) => !x.pass).map((x) => x.id).join(', ') : ''}` });
    }
    const summary = out.map((r) => `| ${r.agent} | ${r.passed}/${r.total} | ${r.pct}% |`).join('\n');
    J.appendEvent({ ev: 'say', agent: 'office-manager', job: id, text: `## Training results\n\n| agent | passed | score |\n|---|---|---|\n${summary}\n\nSee the 🎓 Training tab for each test.` });
    J.appendEvent({ ev: 'idle', agent: 'office-manager' });
    J.appendEvent({ ev: 'job', state: stopFlag ? 'stopped' : 'finished', job: id, brain: job.brainLabel, text: out.map((r) => `${r.agent} ${r.pct}%`).join(', ') || 'No tests found.', cost: 0, secs: Math.round((Date.now() - job.started) / 1000) });
    job.result = { text: 'done' };
    return job;
  })();
}

module.exports = { testAgent, runTraining, agentsWithTests, DIR, BANNED, claimHit };

if (require.main === module) {
  const args = process.argv.slice(2);
  const bare = args.includes('--bare');
  const which = args.find((a) => !a.startsWith('--')) || 'all';
  (async () => {
    for (const a of which === 'all' ? agentsWithTests() : [which]) {
      const r = await testAgent(a, { bare });
      if (!r) { console.log(`${a}: no tests`); continue; }
      console.log(`\n=== ${a} (${r.mode}, ${r.examples} examples, ${r.lessons} lessons): ${r.passed}/${r.total} = ${r.pct}%`);
      for (const x of r.rows.filter((x) => !x.pass)) console.log(` ✗ ${x.id}: got ${x.got}${x.want ? ` | want ${x.want}` : ''}${x.note ? ` | ${String(x.note).slice(0, 160)}` : ''}`);
    }
  })();
}
