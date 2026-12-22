// The Office report (/office) in free mode, made by code only. The local model used to write it and invented pipeline
// numbers, and even its one-line reasons could be wrong, so it has no part in it: every line comes from the records.
const fs = require('fs');
const path = require('path');

const ORDER = ['new', 'qualified', 'demo-built', 'proposal-ready', 'sent', 'replied', 'won', 'building', 'qa-passed', 'delivered', 'paid', 'lost'];
const CLOSED = /^(delivered|paid|lost)$/;
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const day = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); // local date
const ageDays = (from, now) => { const a = Date.parse(from), b = Date.parse(day(now)); return isNaN(a) ? null : Math.max(0, Math.round((b - a) / 864e5)); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const label = (r) => `${r.id}${r.business && !/^un(named|known)$/i.test(r.business) ? ` ${cut(r.business, 34)}` : ` (${cut(r.need || r.source || 'unnamed', 34)})`}`;

// The latest day the log mentions this lead; the day it was found when the log says nothing.
function lastTouched(r, log) {
  let last = r.found || '';
  for (const l of log.split('\n')) if (new RegExp(r.id + '(?!\\d)').test(l)) { const d = (/\d{4}-\d\d-\d\d/.exec(l) || [])[0]; if (d && d > last) last = d; }
  return last;
}
function readInvoice(text, file, now) {
  if (/^\s*PRACTICE/i.test(text)) return null;
  const dates = (/^\|[^\n]*Invoice date[^\n]*\n\|[-| :]+\n\|([^|\n]*)\|([^|\n]*)\|/im.exec(text) || []).slice(1).map((x) => { const t = Date.parse(x.trim()); return isNaN(t) ? '' : day(new Date(/^\d{4}-/.test(x.trim()) ? x.trim() + 'T12:00' : t)); });
  const total = ((/Total due[^|]*\|([^|\n]*)/i.exec(text) || [])[1] || '').replace(/\*/g, '').trim();
  const num = /\d[\d.,]*/.exec(total), cur = (/\b[A-Z]{3}\b/.exec(total) || [])[0] || { '€': 'EUR', '£': 'GBP', $: 'USD' }[(/[€£$]/.exec(total) || [])[0]] || '';
  let amount = null; if (num) { const s = num[0].replace(/[.,]$/, ''); amount = Number(/[.,]\d{2}$/.test(s) ? s.slice(0, -3).replace(/[.,]/g, '') + '.' + s.slice(-2) : s.replace(/[.,]/g, '')); }
  const paid = /^\W*PAID\b\W*(\d{4}-\d\d-\d\d|\d{1,2} \w+ \d{4})?/im.exec(text.split('\n').slice(0, 6).join('\n'));
  const age = dates[0] ? ageDays(dates[0], now) : null;
  return { file, amount, cur, date: dates[0] || '', due: dates[1] || '', age, paid: !!paid, paidOn: paid && paid[1] ? day(new Date(Date.parse(paid[1]) + 432e5)) : '' };
}

function build({ root, leads, now = new Date() }) {
  const log = read(path.join(root, 'office', 'log.md')), today = day(now), real = leads.filter((r) => /^L-/.test(r.id)), practice = leads.filter((r) => /^P-/.test(r.id));
  const st = (r) => (r.status || 'new').trim().toLowerCase(), counts = {}; for (const r of real) counts[st(r)] = (counts[st(r)] || 0) + 1;
  const statuses = [...ORDER.filter((s) => counts[s]), ...Object.keys(counts).filter((s) => !ORDER.includes(s))];
  const you = [], office = [], stale = [], quiet = [];
  for (const r of real) {
    const s = st(r); if (CLOSED.test(s)) continue;
    const next = (r.next_action || '').trim(), dir = r.folder ? path.join(root, 'clients', path.basename(r.folder.replace(/[\\/]+$/, ''))) : '', has = (f) => !!dir && fs.existsSync(path.join(dir, f)), at = (f) => `clients/${path.basename(dir)}/${f}`;
    const touched = lastTouched(r, log), age = ageDays(touched, now), end = (/before (\d{4}-\d\d-\d\d)(?: (\d\d:\d\d) UTC)?/.exec(next) || []), dueAt = end[1] ? Date.parse(end[1] + 'T' + (end[2] || '23:59') + ':00Z') : 0;
    const add = (what) => you.push({ id: r.id, rank: /\bscam\b/i.test(`${next} ${r.notes || ''}`) ? 9 : s === 'replied' ? 0 : s === 'sent' ? 3 : 2, who: label(r), what: ((t) => t[0].toUpperCase() + t.slice(1))(what.replace(/^Owner(:\s*|\s+(?=\w+s\b))/i, '').trim() || 'See the lead card'), due: dueAt, late: !!dueAt && dueAt < now.getTime(), found: r.found || '' });
    const cmd = (c) => office.push({ who: label(r), cmd: c });
    if (s === 'sent') {
      const f = (/follow up[^.;]*?(\d{4}-\d\d-\d\d)/i.exec(next) || [])[1];
      if (f ? f <= today : age !== null && age >= 5) add(f ? `No reply noted: follow up once (planned for ${f}). If they did reply, paste it into the office` : `No reply noted for ${plural(age, 'day')}: send one follow-up. If they did reply, paste it into the office`);
      else quiet.push(label(r));
    } else if (/^owner\b/i.test(next)) {
      let t = next; if (s === 'proposal-ready') { const f = ['outreach.md', 'outreach-free-draft.md', 'proposal.md'].filter(has); t = f.length ? `Review and send ${f.map(at).join(' and ')}` : `${next} (but no draft file is in the client folder)`; } add(t);
    } else if (s === 'new') { /* one command covers all of them, below */ }
    else if (s === 'qualified') cmd(/^\/[\w-]+$/.test(next) ? `${next} ${r.id}` : `/demo ${r.id}`);
    else if (s === 'demo-built') cmd(`/propose ${r.id}`);
    else if (s === 'proposal-ready') { const f = ['outreach.md', 'outreach-free-draft.md', 'proposal.md'].filter(has); if (f.length) add(`Review and send ${f.map(at).join(' and ')}`); else cmd(`/propose ${r.id}`); }
    else if (s === 'replied') add(next || 'Read their reply and answer it');
    else if (s === 'won') cmd(dir && fs.existsSync(dir) && fs.readdirSync(dir).some((f) => /^invoice-.*\.md$/i.test(f)) ? `/build ${r.id}` : `/invoice ${r.id} deposit`);
    else if (s === 'building') cmd(`/qa ${r.id}`);
    else if (s === 'qa-passed') cmd(`/deliver ${r.id}`);
    if (age !== null && age >= 14) stale.push(`${label(r)}: nothing noted for ${plural(age, 'day')} (${s}). Mark it lost?`);
  }
  if (counts.new) office.unshift({ who: plural(counts.new, 'new lead'), cmd: '/qualify all' });
  // money: only what the invoice files say
  const inv = [], base = path.join(root, 'clients');
  for (const d of fs.existsSync(base) ? fs.readdirSync(base) : []) if (/^L-/.test(d)) for (const f of fs.readdirSync(path.join(base, d))) if (/^invoice-.*\.md$/i.test(f)) { const x = readInvoice(read(path.join(base, d, f)), `clients/${d}/${f}`, now); if (x) inv.push(x); }
  const money = (x) => (x.amount === null ? 'amount not readable' : `${x.amount.toFixed(2)} ${x.cur}`.trim());
  const sum = (l) => { const m = {}; for (const x of l) if (x.amount !== null) m[x.cur] = (m[x.cur] || 0) + x.amount; return Object.entries(m).map(([c, n]) => `${n.toFixed(2)} ${c}`.trim()).join(' + ') || '0'; };
  const open = inv.filter((x) => !x.paid), paidNow = inv.filter((x) => x.paid && x.paidOn.slice(0, 7) === today.slice(0, 7)), undated = inv.filter((x) => x.paid && !x.paidOn);
  for (const x of open) you.push({ rank: x.due && x.due < today ? 1 : 4, id: (/L-\d{8}-\d+/.exec(x.file) || [''])[0], who: 'Invoice', what: `${x.file}: ${money(x)}, ${x.due && x.due < today ? `OVERDUE since ${x.due}` : x.due ? 'due ' + x.due : 'no due date'}. Send it if you have not, or tell the office when it is paid`, due: x.due ? Date.parse(x.due + 'T23:59:00Z') : 0, late: !!x.due && x.due < today, found: x.date });
  const gaps = read(path.join(root, 'office', 'business.md')).split('\n').filter((l) => !/optional/i.test(l)).flatMap((l) => (/\[[A-Z][^\]]{2,80}\]/.test(l) ? [(/^[-|\s]*([^:|[(]{3,40})/.exec(l) || [, 'the email signature'])[1].trim()] : []));
  you.sort((a, b) => (b.late - a.late) || ((a.due || Infinity) - (b.due || Infinity) || 0) || a.found.localeCompare(b.found) || a.id.localeCompare(b.id));
  if (gaps.length) you.push({ id: '', rank: 5, who: 'Your profile', what: `fill in ${plural(gaps.length, 'field')} in office/business.md: ${gaps.slice(0, 6).join(', ')}`, due: 0, late: false, found: '' });
  const lineOf = (y) => `${y.who}: ${y.what}${y.late && !/OVERDUE/.test(y.what) ? ' **(this time has passed)**' : ''}`;

  // What comes first: a client waiting for an answer, an overdue invoice, something to send, a follow-up, the rest. A likely scam is never first.
  const top = you.filter((y) => y.rank < 9).sort((a, b) => a.rank - b.rank)[0], first = top ? lineOf(top) : ''; // the sort keeps the order of the list inside each group
  const text = [
    `## Office report, ${today} ${now.toTimeString().slice(0, 5)}`,
    first ? `**Do this first:** ${first}` : '',
    `### Pipeline (${plural(real.length, 'lead')}, ${real.filter((r) => !CLOSED.test(st(r))).length} open)`,
    real.length ? `| status | leads |\n|---|---|\n${statuses.map((s) => `| ${s} | ${counts[s]} |`).join('\n')}` : 'No leads yet. Press **Find leads**.',
    practice.length ? `${plural(practice.length, 'practice client')} not counted.` : '',
    `### Waiting on you (${you.length})`, you.length ? you.map((y, i) => `${i + 1}. ${lineOf(y)}`).join('\n') : 'Nothing.',
    `### The office can do next (${office.length})`, office.length ? office.map((o) => `- \`${o.cmd}\` for ${o.who}`).join('\n') : 'Nothing.',
    '### Money', `- Unpaid invoices: ${open.length}${open.length ? `, ${sum(open)}` : ''}\n${open.map((x) => `- ${x.file}: ${money(x)}${x.age === null ? '' : `, ${plural(x.age, 'day')} old`}\n`).join('')}- Paid this month: ${paidNow.length}${paidNow.length ? `, ${sum(paidNow)}` : ''}${undated.length ? `\n- Marked paid without a date: ${undated.length}` : ''}`,
    quiet.length ? `### Waiting for the client\n${quiet.map((q) => '- ' + q).join('\n')}` : '',
    stale.length ? `### Quiet for two weeks or more\n${stale.map((q) => '- ' + q).join('\n')}` : '',
    'All numbers are counted from office/leads.csv, office/log.md and the invoice files.',
  ].filter(Boolean).join('\n\n');
  return { text, first, counts, total: real.length, you: you.map((y) => ({ ...y, line: lineOf(y) })), office, open, paidNow, stale, quiet };
}

module.exports = { build };

// node office/app/report.js   prints the report; changes no file
if (require.main === module) console.log(build({ root: path.resolve(__dirname, '..', '..'), leads: require('./pipelines').readLeads().rows }).text);
