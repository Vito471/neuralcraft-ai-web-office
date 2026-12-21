// First-run setup: asks for the studio's and owner's details and writes them into office/business.md.
//   node office/app/setup.js           (asks only while business.md still has its [placeholders])
//   node office/app/setup.js --force   (asks again and updates the details)
// Nothing is sent anywhere: the answers stay in office/business.md and office/memory.md on this PC.
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ROOT = path.resolve(__dirname, '..', '..');
const BIZ = path.join(ROOT, 'office', 'business.md');
const MEMORY = path.join(ROOT, 'office', 'memory.md');
const force = process.argv.includes('--force');
const STARTER = path.join(ROOT, 'office', 'starter');

// A fresh copy has no records yet: make them from office/starter/ (never overwrites a file that exists).
function ensureRecords() {
  let made = [];
  try {
    for (const f of fs.readdirSync(STARTER)) {
      const to = path.join(ROOT, 'office', f);
      if (!fs.existsSync(to)) { fs.copyFileSync(path.join(STARTER, f), to); made.push(f); }
    }
  } catch {}
  fs.mkdirSync(path.join(ROOT, 'clients'), { recursive: true });
  return made;
}

const current = (txt, label) => {
  const m = new RegExp('^- ' + label + '[^:\\n]*:[ \\t]*(.*)$', 'mi').exec(txt);
  const v = m ? m[1].trim() : '';
  return v.startsWith('[') ? '' : v;
};
const setField = (txt, label, value) => txt.replace(new RegExp('^(- ' + label + '[^:\\n]*:)[ \\t]*.*$', 'mi'), (_, head) => `${head} ${value}`);

async function main() {
  const made = ensureRecords();
  if (made.length) console.log('Made fresh records: ' + made.join(', '));
  let txt = '';
  try { txt = fs.readFileSync(BIZ, 'utf8'); } catch { console.log('office/business.md is missing and office/starter/ has no copy of it.'); process.exit(1); }
  if (current(txt, 'Studio name') && current(txt, 'Your name') && !force) {
    console.log(`Already set up for ${current(txt, 'Studio name')}. Run with --force to change the details.`);
    return;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const lines = rl[Symbol.asyncIterator](); // one answer per line, typed or piped
  const ask = async (q, def = '', must = false) => {
    for (let tries = 0; tries < 5; tries++) {
      process.stdout.write(`${q}${def ? ` [${def}]` : ''}: `);
      const r = await lines.next();
      const a = (r.done ? '' : String(r.value)).trim() || def;
      if (!process.stdin.isTTY) process.stdout.write(a + '\n');
      if (a || !must) return a;
      if (r.done) { console.log('\nSetup stopped: this answer is needed. Run node office/app/setup.js again.'); process.exit(1); }
      console.log('  This one is needed.');
    }
    process.exit(1);
  };
  console.log('\nWelcome to the AI Web Office. A few questions about your studio.');
  console.log('Everything stays on this PC, in office/business.md. Change it there any time.\n');
  const studio = await ask('Studio name', current(txt, 'Studio name'), true);
  const name = await ask('Your name (signs emails and proposals)', current(txt, 'Your name'), true);
  let email = await ask('Contact email clients may write to (leave empty if none yet)', current(txt, 'Contact email'));
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.log('  That does not look like an email; left empty for now.'); email = ''; }
  const website = await ask('Studio website (leave empty if none yet)', current(txt, 'Website'));
  const langs = await ask('Languages you can work in', current(txt, 'Languages you can work in') || 'English');
  const cur = (await ask('Default currency (EUR, USD, GBP, ...)', current(txt, 'Default currency') || 'EUR')).toUpperCase().slice(0, 3);
  rl.close();

  txt = setField(txt, 'Studio name', studio);
  txt = setField(txt, 'Your name', name);
  txt = setField(txt, 'Contact email', email || '[OWNER TO PROVIDE]');
  txt = setField(txt, 'Website', website || '[none yet. Never invent one.]');
  txt = setField(txt, 'Languages you can work in', langs);
  txt = setField(txt, 'Default currency', cur);
  txt = txt.replace(/(## Email signature[^\n]*\n```\r?\n)[\s\S]*?```/, `$1${name}\n${studio} — websites for small businesses, worldwide\n${email || '[OWNER TO PROVIDE]'}\n\`\`\``);
  fs.writeFileSync(BIZ, txt);

  const day = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD, local time
  try { fs.appendFileSync(MEMORY, `\n- ${day} — Setup: the studio is **${studio}**, run by ${name}. Details live in office/business.md.\n`); } catch {}
  console.log(`\nSaved. Open office/business.md to set your prices, payment methods and the kinds of businesses you want.`);
}
if (require.main === module) main();
module.exports = { ensureRecords };
