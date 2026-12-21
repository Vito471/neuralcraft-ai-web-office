// The review gate: no draft is "done" until the reviewers pass it.
// 1) code checks (rules that never need judgement), 2) legal-compliance-checker (studio rules),
// 3) reality-checker (is the draft true to the client's post?). Failed drafts go back to the writer.
const A = require('./agents');
const E = require('./exams');
const T = require('./tasks');
const { owner: O, isOwnEmail, hasSignature, esc } = require('./owner');
const { BANNED, claimHit } = require('./train');

const SYMBOL = { USD: /\$/, GBP: /£/, EUR: /€/, CHF: /\bCHF\b/, AUD: /\bAUD\b|A\$/, CAD: /\bCAD\b|C\$/ };
function codeChecks(text, lead = {}) {
  const t = String(text); const p = [];
  const ai = BANNED.exec(t); if (ai) p.push(`Mentions "${ai[0]}". Never name AI or tools.`);
  const claim = claimHit(t); if (claim) p.push(`Claims "${claim}". The studio is new: no experience, clients or results to claim.`);
  const emails = (t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).filter((e) => !isOwnEmail(e));
  if (emails.length) p.push(`Contains an email that is not the studio's: ${emails[0]}`);
  if (/\(?\+?\d{1,3}\)?[ .-]?\d{3}[ .-]\d{3,4}[ .-]?\d{0,4}/.test(t.replace(/[$£€][\d,.]+/g, ''))) p.push('Contains a phone number; the studio has none to give.');
  const market = /platform/i.test(lead.contact || '');
  if (market) {
    if (/@|https?:\/\/|www\.|\.com\b|(my|on my|message me on|contact me on|reach me on|add me on) (whatsapp|telegram|skype)|e-?mail me|call me|text me/i.test(t)) p.push('Contains contact details or a link, or asks to talk off the platform: the platform bans that. Remove it.');
    if (/[$£€₹]\s?\d|\b\d[\d,]*\s?(usd|eur|gbp|inr|euros?|dollars?)\b/i.test(t)) p.push('States a price: on the platform the bid goes in its own field. Remove the price from the text.');
    if (!hasSignature(t, false)) p.push(`Signature missing: end with ${O().name}, ${O().studio}.`);
    const g = /^\s*(hi|hello|dear)\s+([A-Z][\w'-]+)/m.exec(t); if (g) p.push(`Greets "${g[2]}" by name: marketplace pages show many people's names, so the name may be wrong. Start with "Hi," only.`);
  } else if (!hasSignature(t)) p.push(`Signature missing: end with ${O().signature.replace(/\n/g, ', ')}.`);
  if (/^#{1,6} |\*\*|^\s*[-*] /m.test(t)) p.push('Uses markdown (#, ** or bullets); write a plain email.');
  if (/\bstripe\b/i.test(t)) p.push('Mentions Stripe; we use PayPal or Wise payment links.');
  if (lead.location && !/platform/i.test(lead.contact || '')) {
    const cur = T.currencyFor(lead.location);
    const wrong = Object.entries(SYMBOL).filter(([c, re]) => c !== cur && re.test(t)).map(([c]) => c);
    if (wrong.length) p.push(`Prices in ${wrong.join('/')}; this client pays in ${cur}: ${T.priceLine(lead.location)}.`);
  }
  if (!/platform/i.test(lead.contact || '') && /unknown|not stated|^$/i.test(String(lead.budget || '').trim()) && !/budget/i.test(t)) p.push('Their post gives no budget: ask what budget they have in mind.');
  // Services the studio does not sell: never promise them (say honestly we focus on the website and on-page SEO).
  const OUT = /\b(google ads|adwords|ppc|pay-per-click|ad (spend|campaigns?|account)|facebook ads|meta ads|social media (management|marketing|posting)|run(ning)? your ads|mobile apps?|ios app|android app|payment gateway|api integration|custom software|crm (setup|integration))\b/i;
  for (const s of t.split(/(?<=[.!?])\s+|\n+/)) {
    const m = OUT.exec(s);
    if (m && /\b(i will|i'll|we will|we'll|i can|we can|i would|we would|let me)\b/i.test(s) && !/\b(not|don't|do not|isn't|outside|no)\b/i.test(s)) { p.push(`Promises "${m[0]}", which ${O().studio} does not offer (we build websites and do on-page SEO). Say so honestly, or leave it out.`); break; }
  }
  const words = t.split(/\s+/).length; if (words > 260) p.push(`Too long (${words} words); keep it under 230.`);
  return p;
}

async function reviewDraft({ kind, text, post, lead, facts }) {
  const notes = [];
  A.step('legal-compliance-checker', `Reviewing the ${kind} against the studio rules`);
  for (const n of codeChecks(text, lead)) notes.push({ by: 'office checks', n });
  const c = await E.complianceCheck(kind, text, { from: 'sales-outreach', title: `Review: ${kind}`, facts });
  if (c && c.verdict === 'fix') for (const code of c.problems || []) notes.push({ by: 'legal-compliance-checker', n: `${code}: ${c.why || ''}`.slice(0, 300) });
  A.reply('legal-compliance-checker', 'sales-outreach', c && c.verdict === 'fix' ? `FIX (after the office double-checked my notes): ${c.problems.join(', ')}` : 'PASS: no studio rule broken (checked by me and the office checks).');
  if (post) {
    A.step('reality-checker', `Checking the ${kind} against the client's own words`);
    const f = await E.factCheck(post, text, { from: 'sales-outreach', show: false, quiet: true });
    if (f.verdict === 'fix') notes.push({ by: 'reality-checker', n: `${f.problems.join(', ')}. ${f.fix}${f.bad_sentences.length ? ' Bad sentences: ' + f.bad_sentences.map((s) => `"${s}"`).join(' ') : ''}` });
    A.reply('reality-checker', 'sales-outreach', f.verdict === 'pass' ? 'PASS: true to the post.' : f.fix);
  }
  return { pass: !notes.length, notes };
}

// Draft → review → send back with the notes → … at most `rounds` drafts.
async function draftWithReview({ writer, kind, task, post, lead, facts, rounds = 3 }) {
  let text = await A.ask({ to: writer, title: `${kind} (draft 1)`, task });
  const history = [];
  for (let i = 1; i <= rounds; i++) {
    if (!text || /^Error:/.test(text)) return { text: null, passed: false, history };
    const r = await reviewDraft({ kind, text, post, lead, facts });
    history.push({ draft: i, pass: r.pass, notes: r.notes });
    if (r.pass || i === rounds) return { text: String(text).trim(), passed: r.pass, history };
    const from = r.notes[r.notes.length - 1].by === 'office checks' ? 'legal-compliance-checker' : r.notes[r.notes.length - 1].by;
    text = await A.ask({ from, to: writer, title: `${kind} (draft ${i + 1}, fixing review notes)`,
      task: `${task}\n\nYour previous draft:\n"""\n${text}\n"""\n\nThe reviewers sent it back. Fix every point below and send the whole corrected reply (plain text, nothing else):\n${r.notes.map((x) => `- (${x.by}) ${x.n}`).join('\n')}` });
  }
}

module.exports = { reviewDraft, draftWithReview, codeChecks };
