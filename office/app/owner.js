// The owner's and studio's details, read from office/business.md at run time,
// so no person's name, email or studio name is written into the code.
// Training files (lessons, examples, tests, agent-rules) may use these placeholders,
// which fill() swaps for the real details:
//   {{OWNER_NAME}}  {{STUDIO}}  {{OWNER_EMAIL}}  {{LANGUAGES}}  {{TAGLINE}}
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const BIZ = path.join(ROOT, 'office', 'business.md');
let cache = { mtime: -1, v: null };

const field = (txt, label) => {
  const m = new RegExp('^- ' + label + '[^:\\n]*:[ \\t]*(.*)$', 'mi').exec(txt);
  const v = m ? m[1].trim() : '';
  return !v || v.startsWith('[') ? '' : v; // "[YOUR …]" placeholders count as empty
};

function owner() {
  let txt = '', mtime = 0;
  try { mtime = fs.statSync(BIZ).mtimeMs; } catch {}
  if (cache.v && cache.mtime === mtime) return cache.v;
  try { txt = fs.readFileSync(BIZ, 'utf8'); } catch {}
  const name = field(txt, 'Your name') || 'Your Name';
  const studio = field(txt, 'Studio name') || 'Your Studio';
  const email = field(txt, 'Contact email');
  const languages = field(txt, 'Languages you can work in') || 'English';
  // Second line of the signature block, e.g. "Studio — websites for small businesses, worldwide"
  const sig = (/## Email signature[^\n]*\n```\r?\n([\s\S]*?)```/.exec(txt) || [])[1] || '';
  const line2 = sig.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[1] || '';
  const tagline = line2 && !line2.startsWith('[') ? line2 : `${studio} — websites for small businesses, worldwide`;
  const v = { name, studio, email, languages, tagline, filled: !!(field(txt, 'Your name') && field(txt, 'Studio name')) };
  v.signature = [name, tagline, email].filter(Boolean).join('\n');
  cache = { mtime, v };
  return v;
}

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Is this the studio's own email? (an empty email in business.md means no email is the studio's)
const isOwnEmail = (e) => !!owner().email && String(e).toLowerCase() === owner().email.toLowerCase();
// Does the text carry the owner's signature? (name, and the email when the text must include it)
const hasSignature = (t, withEmail = true) => {
  const o = owner();
  return new RegExp(esc(o.name)).test(t) && (!withEmail || !o.email || new RegExp(esc(o.email), 'i').test(t));
};

function fill(text, json = false) {
  const o = owner();
  const put = (v) => (json ? JSON.stringify(String(v)).slice(1, -1) : String(v));
  return String(text)
    .replace(/\{\{OWNER_NAME\}\}/g, put(o.name))
    .replace(/\{\{STUDIO\}\}/g, put(o.studio))
    .replace(/\{\{OWNER_EMAIL\}\}/g, put(o.email || '[OWNER TO PROVIDE]'))
    .replace(/\{\{LANGUAGES\}\}/g, put(o.languages))
    .replace(/\{\{TAGLINE\}\}/g, put(o.tagline));
}
// Read a JSON file whose strings may hold placeholders.
function loadJSON(file, d) { try { return JSON.parse(fill(fs.readFileSync(file, 'utf8'), true)); } catch { return d; } }

module.exports = { owner, fill, loadJSON, isOwnEmail, hasSignature, esc };
