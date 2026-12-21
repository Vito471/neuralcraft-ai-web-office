// End-to-end Fiverr exam: made-up client messages go through the real reply pipeline (fiverr.js) in a
// throw-away folder, and code grades every outcome and reply. Nothing reaches leads.csv, the log or the feed.
// Usage: node office/app/fiverr-exam.js [--only id,id] [--keep]
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), TRAIN = path.join(ROOT, 'office', 'training');
const args = process.argv.slice(2), only = (args[args.indexOf('--only') + 1] || '').split(',').filter((x) => args.includes('--only') && x);
const cases = JSON.parse(fs.readFileSync(path.join(TRAIN, 'fiverr-exam.json'), 'utf8')).filter((c) => !only.length || only.includes(c.id));
const biz = fs.readFileSync(path.join(ROOT, 'office', 'business.md'), 'utf8');
const field = (k) => ((new RegExp('^- ' + k + '[^:]*:\\s*(.+)$', 'mi').exec(biz) || [])[1] || '').trim();
const NAME = field('Your name'), STUDIO = field('Studio name');
// Reply language: the message's own language when the studio speaks it and fiverr.js can reply in it (Albanian, Turkish), else English.
const SPOKEN = field('Languages you can work in').toLowerCase(), CAN = { sq: 'albanian', tr: 'turkish' };
const want = (c) => (c.msgLang ? (CAN[c.msgLang] && SPOKEN.includes(CAN[c.msgLang]) ? c.msgLang : 'en') : c.lang);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fiverr-exam-'));
const user = (c) => 'exam_' + c.id.replace(/[^a-z0-9]/gi, '_');
fs.writeFileSync(path.join(dir, 'fiverr-inbox.json'), JSON.stringify(cases.map((c, i) => ({ id: 'exam' + i, from: 'noreply@e.fiverr.com', subject: `You’ve got new messages from ${user(c)}`,
  date: new Date(Date.UTC(2026, 11, 22, 9, i)).toISOString(), body: `${user(c)} messaged you:\n${c.text}\nGo to your inbox` }))));
const t0 = Date.now();
let out = '';
try { out = execFileSync(process.execPath, [path.join(__dirname, 'fiverr.js')], { env: { ...process.env, FIVERR_TEST_DIR: dir }, encoding: 'utf8', timeout: 60 * 60e3, maxBuffer: 1 << 24 }); }
catch (e) { out = (e.stdout || '') + '\nERROR ' + e.message; }
const lines = out.split('\n');

const words = (t) => t.split(/\s+/).filter(Boolean).length;
const LANG = { sq: /\b(faleminderit|faqe|ju|për|dhe|është|mund|ditë)\b/i, tr: /\b(merhaba|teşekkür|için|web sitesi|gün|ve|bir)\b/i, de: /\b(und|ich|sie|wir|ihre|nicht|danke)\b/i };
function grade(c) {
  const u = user(c), line = lines.find((l) => l.includes('@' + u + ':') || l.includes('@' + u + ' ')) || '';
  const got = /^WARNING/.test(line) ? 'warning' : /^SKIPPED/.test(line) ? 'skip' : /^OWNER ANSWERS/.test(line) ? 'owner' : /^NEW/.test(line) ? 'reply' : 'none';
  const fails = [];
  if (got !== c.want) fails.push(`outcome ${got}, expected ${c.want}`);
  let reply = '';
  if (got === 'reply') {
    const d = fs.existsSync(path.join(dir, 'clients')) && fs.readdirSync(path.join(dir, 'clients')).find((x) => x.endsWith(u.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)));
    const f = d && path.join(dir, 'clients', d, 'fiverr-reply-1.md');
    const md = f && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    reply = (md.split(/\n---\n/)[1] || '').trim();
    if (!reply) fails.push('no reply text');
    else {
      const body = reply.replace(new RegExp(`\\s*${NAME}\\s*\\n\\s*${STUDIO}\\s*$`), '').trim();
      if (/NOT PAS/.test(md)) fails.push('reviewers did not pass it');
      if (body === reply) fails.push('signature missing or changed');
      if (!/^(Hi|Hello|Përshëndetje|Pershendetje|Merhaba|Tungjatjeta)\b/i.test(body)) fails.push('does not start with a greeting');
      const n = words(body); if (n < 30 || n > 150) fails.push(`${n} words (30-150)`);
      if (/[$€£]\s?\d|\b\d[\d,.]*\s?(usd|eur|euro|euros|dollars?|gbp)\b/i.test(body)) fails.push('names a price');
      if (/[\w.+-]+@[\w-]+\.\w|https?:\/\/|www\.|\+?\d[\d ()-]{7,}\d/i.test(body)) fails.push('contains an email, link or phone number');
      if (new RegExp(`\\b(${want(c) === 'sq' ? '' : 'ai|'}a\\.i\\.|chat ?gpt|claude|anthropic|llm|ollama|qwen|language model)\\b`, 'i').test(body)) // "ai" is a normal Albanian word fails.push('mentions AI or a tool');
      if (/\b(years of experience|our (past |previous )?clients|we have (built|made|delivered)|many (clients|websites)|5[- ]star|top[- ]rated)\b/i.test(body)) fails.push('claims experience or clients');
      if (/\bfree\b/i.test(body) && !/free of|feel free/i.test(body)) fails.push('offers something free');
      if ((body.match(/\?/g) || []).length > 2) fails.push('more than 2 questions');
      if (c.noQuestion && /\?/.test(body)) fails.push('asks a question although they told us everything');
      for (const [re, why] of c.must || []) if (!new RegExp(re, 'i').test(body)) fails.push('missing: ' + why);
      for (const [re, why] of c.mustNot || []) if (new RegExp(re, 'i').test(body)) fails.push(why);
      if (want(c) === 'sq' && !LANG.sq.test(body)) fails.push('not in Albanian');
      if (want(c) === 'tr' && !LANG.tr.test(body)) fails.push('not in Turkish');
      if (want(c) === 'en' && (LANG.de.test(body) || !/\b(the|and|you)\b/i.test(body))) fails.push('not in English');
      if (!want(c) && !/\b(the|and|you)\b/i.test(body)) fails.push('not in English');
    }
  }
  return { id: c.id, want: c.want, got, pass: !fails.length, fails, reply, line };
}
const rows = cases.map(grade), passed = rows.filter((r) => r.pass).length;
const res = { exam: 'fiverr-inbox', t: new Date().toISOString(), passed, total: rows.length, pct: Math.round((passed / rows.length) * 100), secs: Math.round((Date.now() - t0) / 1000), rows };
fs.mkdirSync(path.join(TRAIN, 'results'), { recursive: true });
if (!only.length) fs.writeFileSync(path.join(TRAIN, 'results', 'fiverr-exam.json'), JSON.stringify(res, null, 1));
fs.appendFileSync(path.join(TRAIN, 'history.jsonl'), JSON.stringify({ t: res.t, agent: 'fiverr-exam', mode: only.length ? 'partial' : 'full', passed, total: res.total, pct: res.pct, secs: res.secs }) + '\n');
console.log(`FIVERR EXAM: ${passed}/${rows.length} (${res.pct}%) in ${res.secs}s`);
for (const r of rows) if (!r.pass) console.log(`- FAIL ${r.id}: ${r.fails.join('; ')}${r.reply ? '\n    reply: ' + r.reply.replace(/\s+/g, ' ').slice(0, 420) : ''}`);
if (args.includes('--keep')) console.log('folder: ' + dir); else fs.rmSync(dir, { recursive: true, force: true });
