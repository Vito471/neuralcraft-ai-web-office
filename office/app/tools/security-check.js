#!/usr/bin/env node
// Pre-launch security check for a finished static site, and the maker of its security headers.
//   node office/app/tools/security-check.js clients/<id>/site [--write] [--json]
// --write  also writes the headers this site needs:
//            site/_headers            read by Netlify and Cloudflare Pages
//            hosting/.htaccess        for Apache / cPanel hosts (copy it into public_html by hand)
//          The content security policy lists only what THIS site really loads. The site tester then opens every
//          page with these headers on, so a policy that breaks the site is caught before launch.
// Exit code 0 = PASS (warnings allowed), 1 = FAIL.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MARK = '# Security headers (made by security-check, do not edit by hand)';
const TEXT = /\.(html?|css|m?js|json|xml|txt|svg|webmanifest|map)$/i;

function walk(dir, base = dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, d.name);
    if (d.isDirectory()) { if (d.name === '.git' || d.name === 'node_modules') out.push(path.relative(base, f).replace(/\\/g, '/') + '/'); else walk(f, base, out); }
    else out.push(path.relative(base, f).replace(/\\/g, '/'));
  }
  return out;
}
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)].slice(1).map((m) => [m[1].toLowerCase(), (m[2] ?? m[3] ?? m[4] ?? '').replace(/&amp;/g, '&')]));
const tags = (html, name) => [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(new RegExp(`<${name}\\b(?:"[^"]*"|'[^']*'|[^'">])*>`, 'gi'))].map((m) => attrs(m[0]));
const originOf = (u) => { try { const x = new URL(u.startsWith('//') ? 'https:' + u : u); return /^https?:$/.test(x.protocol) ? x.origin : ''; } catch { return ''; } };
const isJs = (a) => !a.type || /^(module|text\/javascript|application\/javascript)$/i.test(a.type);
const inlineScripts = (html) => [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/(<script\b(?:"[^"]*"|'[^']*'|[^'">])*>)([\s\S]*?)<\/script\s*>/gi)].map((m) => ({ a: attrs(m[1]), code: m[2] })).filter((x) => !('src' in x.a) && isJs(x.a) && x.code.trim());
const HANDLER = /<[a-z][^>]*\son[a-z]+\s*=\s*["']|href\s*=\s*["']\s*javascript:/i;

// ---------- secrets ----------
const SECRETS = [
  [/-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY/, 'a private key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an Amazon access key'],
  [/\b(?:sk|rk)_live_[0-9a-zA-Z]{16,}/, 'a live payment secret key'],
  [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}/, 'an API secret key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/, 'a GitHub token'],
  [/\bxox[abprs]-[A-Za-z0-9-]{12,}/, 'a Slack token'],
  [/\bnfp_[A-Za-z0-9]{30,}/, 'a Netlify token'],
  [/\bSG\.[\w-]{16,}\.[\w-]{16,}/, 'an email service (SendGrid) key'],
  [/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s"':]+:[^\s"'@]+@/, 'a database address with its password'],
  [/["']?(?:password|passwd|client_?secret|api_?secret|secret_?key)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i, 'a password or secret written in the code'],
];
const FORBIDDEN = [
  [/(^|\/)\.git\//, 'the version history folder'], [/(^|\/)node_modules\//, 'a developer folder'], [/(^|\/)\.env/, 'a secrets file'], [/(^|\/)\.(htpasswd|npmrc|netrc)$/, 'a login file'],
  [/\.(zip|rar|7z|tar|gz|sql|sqlite|db|bak|old|orig|swp|log|pem|key|pfx)$/i, 'a backup, database, log or key file'], [/~$/, 'an editor backup file'],
  [/\.(md|docx?|xlsx?|csv|psd|ai|fig)$/i, 'a working document'], [/(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i, 'a computer system file'],
  [/\.php\d?$|\.(aspx?|jsp|cgi|exe|bat|cmd|ps1|sh)$/i, 'a server program (a static site should have none)'],
];
const BAD_CDN = /(?:^|\.)(polyfill\.io|polyfill\.com|bootcss\.com|bootcdn\.net|staticfile\.(?:org|net)|unionadjs\.com)$/i;
const older = (v, min) => { const a = v.split('.').map(Number), b = min.split('.').map(Number); for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0); return false; };

// Things that must be gone before launch. Shared with the live check.
function leftovers(name, s) {
  const out = [];
  if (/SITE_URL/.test(s)) out.push(`${name} still says SITE_URL instead of the real address`);
  if (/\[(CLIENT|OWNER) TO PROVIDE|class="[^"]*\bph\b[^"]*"/.test(s)) out.push(`${name} still shows a placeholder the client has to fill`);
  if (/Photo: client to provide/i.test(s)) out.push(`${name} still has a photo slot without the client's photo`);
  if (/>\s*(Demo by|Practice project)\b/i.test(s)) out.push(`${name} still has the demo or practice line in the footer`);
  if (tags(s, 'meta').some((a) => /robots/i.test(a.name || '') && /noindex/i.test(a.content || ''))) out.push(`${name} is hidden from Google (noindex)`);
  if (/<!--\s*PLACEHOLDERS:(?!\s*none)/i.test(s)) out.push(`${name} still has our placeholder list in a comment`);
  return out;
}

function check(site, { launch = false } = {}) {
  const fails = [], warns = [], F = (x) => fails.includes(x) || fails.push(x), W = (x) => warns.includes(x) || warns.push(x);
  const files = walk(site), known = new Set(files);
  for (const f of files) {
    const why = FORBIDDEN.find(([re]) => re.test(f)); if (why) F(`${f}: ${why[1]} must not be published. Move it out of the site folder`);
    if (/\.map$/i.test(f)) W(`${f}: a source map shows visitors the original code; leave it out`);
  }
  const forms = [];
  for (const f of files.filter((x) => TEXT.test(x))) {
    const s = fs.readFileSync(path.join(site, f), 'utf8'), html = /\.html?$/i.test(f), js = /\.m?js$/i.test(f);
    for (const [re, what] of SECRETS) if (re.test(s)) F(`${f}: contains ${what}. Remove it, and have its owner replace it because it may already be known`); // never print the secret itself
    if (/\bAIza[0-9A-Za-z_-]{35}\b/.test(s)) W(`${f}: contains a Google key. In the Google console, limit it to this website's address`);
    if (/file:\/\/\/|[A-Z]:\\+Users\\+|\/Users\/[a-z]+\/|\/home\/[a-z]+\/|https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(s)) F(`${f}: points to a folder or address on somebody's own computer`);
    if (js || html) {
      const code = js ? s : inlineScripts(s).map((x) => x.code).join('\n');
      if (/\beval\s*\(|new Function\s*\(/.test(code)) W(`${f}: runs text as code (eval), which attackers look for`);
      if (/(?:innerHTML|outerHTML|insertAdjacentHTML|document\.write)[^;\n]*(?:location\.|URLSearchParams|document\.referrer|\.hash|\.search\b)/.test(code)) F(`${f}: puts text from the web address straight into the page, so a crafted link could run code on it (XSS). Use textContent`);
      const jq = /jQuery (?:JavaScript Library )?v(\d+\.\d+\.\d+)/.exec(s); if (jq && older(jq[1], '3.5.0')) W(`${f}: jQuery ${jq[1]} has known security holes; use 3.5.0 or newer`);
      const bs = /Bootstrap v(\d+\.\d+\.\d+)/.exec(s); if (bs && older(bs[1], bs[1].startsWith('3') ? '3.4.1' : '4.3.1')) W(`${f}: Bootstrap ${bs[1]} has known security holes; update it`);
    }
    if (/\.css$/i.test(f) && /url\(\s*["']?http:\/\/|@import\s+(?:url\()?["']?http:\/\//i.test(s)) F(`${f}: loads a file over http, which browsers block on a secure site`);
    if (!html) { if (launch) leftovers(f, s).forEach(F); continue; }
    if (launch) leftovers(f, s).forEach(F);
    for (const t of ['script', 'img', 'iframe', 'source', 'video', 'audio', 'embed']) for (const a of tags(s, t)) if (/^http:\/\//i.test(a.src || '') || /(^|,\s*)http:\/\//i.test(a.srcset || '')) F(`${f}: loads ${a.src || a.srcset} over http, which browsers block on a secure site. Use https`);
    for (const a of tags(s, 'link')) if (/stylesheet|icon|preload/i.test(a.rel || '') && /^http:\/\//i.test(a.href || '')) F(`${f}: loads ${a.href} over http. Use https`);
    for (const a of tags(s, 'a')) if (/^http:\/\//i.test(a.href || '')) W(`${f}: links to ${a.href}, which is not a secure address; use https if that site has it`);
    for (const a of tags(s, 'script')) {
      const o = originOf(a.src || ''); if (!o) continue;
      const host = new URL(o).hostname;
      if (BAD_CDN.test(host)) F(`${f}: loads a script from ${host}, which has served harmful code. Remove it`);
      else if (!a.integrity) W(`${f}: a script from ${host} can change without us knowing. Copy the file into the site, or pin it with an integrity code`);
      const v = /jquery[@/-](\d+\.\d+\.\d+)/i.exec(a.src); if (v && older(v[1], '3.5.0')) W(`${f}: jQuery ${v[1]} has known security holes; use 3.5.0 or newer`);
    }
    if (HANDLER.test(s)) W(`${f}: has code inside HTML attributes (onclick=…), which forces a weaker security policy. Move it to the script file`);
    for (const m of s.matchAll(/<form\b[\s\S]*?<\/form>/gi)) {
      const a = tags(m[0], 'form')[0] || {}, inputs = tags(m[0], 'input'); forms.push(f);
      const personal = inputs.some((i) => /email|tel/i.test(i.type || '') || /name|mail|phone|address/i.test(i.name || '')) || /<textarea/i.test(m[0]);
      if (/^http:\/\//i.test(a.action || '')) F(`${f}: the form sends people's details over http, readable by others. Use https`);
      if (personal && !/post/i.test(a.method || '') && !/^mailto:/i.test(a.action || '')) F(`${f}: the form puts people's details in the web address (method GET). Use method="POST"`);
      if (inputs.some((i) => /cc-|card|cvc|cvv|iban/i.test(`${i.autocomplete || ''} ${i.name || ''}`))) F(`${f}: the form asks for card or bank details. Payments belong on the payment company's own page`);
      if (inputs.some((i) => i.type === 'password')) W(`${f}: the form asks for a password; a static site cannot check one safely`);
      if (personal && !/honeypot|captcha|turnstile|_gotcha/i.test(m[0])) W(`${f}: the form has no spam trap (honeypot field), so expect robot messages`);
    }
  }
  if (forms.length && !files.some((f) => /\.html?$/i.test(f) && /href\s*=\s*["'][^"']*(privacy|datenschutz|privat)/i.test(fs.readFileSync(path.join(site, f), 'utf8')))) W('The form collects personal details but no page links to a privacy notice. The client must approve one before launch (required in the EU and UK)');
  const h = known.has('_headers') ? parseHeaders(fs.readFileSync(path.join(site, '_headers'), 'utf8'))('/') : null;
  if (!h) W('No _headers file yet: run this check with --write so the host sends the security headers');
  else for (const k of ['Strict-Transport-Security', 'Content-Security-Policy', 'X-Content-Type-Options']) if (!Object.keys(h).some((x) => x.toLowerCase() === k.toLowerCase())) F(`_headers does not send ${k}`);
  return { pass: !fails.length, fails, warns, files: files.length };
}

// ---------- headers ----------
function headersFor(site) {
  const src = { script: new Set(["'self'"]), style: new Set(["'self'"]), font: new Set(["'self'"]), img: new Set(["'self'", 'data:']), media: new Set(["'self'"]), frame: new Set(), connect: new Set(["'self'"]), form: new Set(["'self'"]) };
  const add = (k, u) => { const o = originOf(u || ''); if (o) src[k].add(o.replace(/^http:/, 'https:')); };
  let handlers = false, geo = false;
  const cssRefs = (s) => {
    for (const m of s.matchAll(/@import\s+(?:url\()?["']?([^"')\s;]+)/gi)) add('style', m[1]);
    for (const m of s.matchAll(/@font-face\s*{[^}]*}/gi)) for (const u of m[0].matchAll(/url\(\s*["']?([^"')]+)/gi)) { if (/^data:/.test(u[1])) src.font.add('data:'); add('font', u[1]); }
    for (const m of s.replace(/@font-face\s*{[^}]*}|@import[^;]+;/gi, '').matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')]+)/gi)) add('img', m[1]);
  };
  for (const f of walk(site).filter((x) => /\.(html?|css|m?js)$/i.test(x))) {
    const s = fs.readFileSync(path.join(site, f), 'utf8');
    if (/\.css$/i.test(f)) { cssRefs(s); continue; }
    const html = /\.html?$/i.test(f), code = html ? inlineScripts(s).map((x) => x.code).join('\n') : s;
    if (/navigator\.geolocation/.test(code)) geo = true;
    for (const m of code.matchAll(/(?:fetch|open|sendBeacon|EventSource|WebSocket)\s*\([^)]*?["'`]((?:https?|wss?):\/\/[^"'`]+)/g)) add('connect', m[1]);
    if (!html) continue;
    for (const x of inlineScripts(s)) src.script.add(`'sha256-${crypto.createHash('sha256').update(x.code.replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);
    if (HANDLER.test(s)) handlers = true;
    if (/<style\b|\sstyle\s*=\s*["']/i.test(s)) src.style.add("'unsafe-inline'");
    for (const m of s.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) cssRefs(m[1]);
    for (const a of tags(s, 'script')) add('script', a.src);
    for (const a of tags(s, 'link')) if (/stylesheet/i.test(a.rel || '')) add('style', a.href); else if (/icon/i.test(a.rel || '')) add('img', a.href);
    for (const a of tags(s, 'img')) { add('img', a.src); (a.srcset || '').split(',').forEach((x) => add('img', x.trim().split(/\s+/)[0])); }
    for (const t of ['video', 'audio', 'source']) for (const a of tags(s, t)) { add('media', a.src); add('img', a.poster); (a.srcset || '').split(',').forEach((x) => add('img', x.trim().split(/\s+/)[0])); }
    for (const a of tags(s, 'iframe')) add('frame', a.src);
    for (const a of tags(s, 'form')) { if (/^mailto:/i.test(a.action || '')) src.form.add('mailto:'); add('form', a.action); }
  }
  if (src.style.has('https://fonts.googleapis.com')) src.font.add('https://fonts.gstatic.com');
  if (handlers) { for (const x of [...src.script]) if (/^'sha256/.test(x)) src.script.delete(x); src.script.add("'unsafe-inline'"); } // a hash would switch 'unsafe-inline' off
  const l = (k) => [...src[k]].join(' ') || "'none'";
  const csp = `default-src 'self'; script-src ${l('script')}; style-src ${l('style')}; font-src ${l('font')}; img-src ${l('img')}; media-src ${l('media')}; frame-src ${l('frame')}; connect-src ${l('connect')}; form-action ${l('form')}; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`;
  return {
    'Strict-Transport-Security': 'max-age=31536000', // no includeSubDomains: the client may run other things on subdomains we don't know about
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': `camera=(), microphone=(), geolocation=(${geo ? 'self' : ''}), payment=(), usb=()`,
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  };
}
// A client's own site that we only repaired (it has site-original) is not changed: its headers file waits in hosting/.
function writeHeaders(site) {
  const h = headersFor(site), theirs = fs.existsSync(path.join(site, '..', 'site-original')), file = path.join(site, '..', theirs ? 'hosting' : 'site', '_headers'); fs.mkdirSync(path.dirname(file), { recursive: true });
  const ours = !fs.existsSync(file) || fs.readFileSync(file, 'utf8').startsWith(MARK);
  if (ours) fs.writeFileSync(file, `${MARK}\n/*\n${Object.entries(h).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`);
  const dir = path.join(site, '..', 'hosting'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '.htaccess'), `${MARK}
# For Apache or cPanel hosts only: copy this file into public_html next to index.html.
# If the host already has a .htaccess there, add these lines to it instead of replacing it.
Options -Indexes
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteCond %{HTTPS} !=on
RewriteCond %{HTTP:X-Forwarded-Proto} !=https
RewriteRule ^(?!\\.well-known/) https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
</IfModule>
<FilesMatch "^\\.|^_headers$">
Require all denied
</FilesMatch>
<IfModule mod_headers.c>
${Object.entries(h).map(([k, v]) => `Header always set ${k} "${v}"`).join('\n')}
</IfModule>
`);
  return { written: ours, where: theirs ? 'hosting/_headers (their own site: add it only with the client\'s yes)' : 'site/_headers', headers: h };
}
// Reads a _headers file; returns a function that gives the headers for a path. Used by the site tester.
function parseHeaders(text) {
  const blocks = []; let cur = null;
  for (const l of text.split(/\r?\n/)) { if (!l.trim() || /^\s*#/.test(l)) continue; if (/^\S/.test(l)) { cur = { path: l.trim(), h: {} }; blocks.push(cur); } else if (cur) { const i = l.indexOf(':'); if (i > 0) cur.h[l.slice(0, i).trim()] = l.slice(i + 1).trim(); } }
  return (p) => Object.assign({}, ...blocks.filter((b) => new RegExp('^' + b.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(p)).map((b) => b.h));
}

module.exports = { check, headersFor, writeHeaders, parseHeaders, leftovers, walk, tags, MARK };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) { console.error('Usage: node office/app/tools/security-check.js <site folder> [--write] [--launch] [--json]'); process.exit(2); }
  const site = path.resolve(dir), w = process.argv.includes('--write') ? writeHeaders(site) : null, r = check(site, { launch: process.argv.includes('--launch') });
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 1));
  else {
    console.log(`\nSecurity check: ${r.pass ? 'PASS' : 'FAIL'}  (${r.files} files)\n`);
    r.fails.forEach((x) => console.log('  MUST FIX  ' + x)); r.warns.forEach((x) => console.log('  should fix  ' + x));
    if (w) console.log(w.written ? `\n  Headers written: ${w.where} and hosting/.htaccess` : '\n  site/_headers is the client\'s own file, so it was left alone. Our version for Apache is in hosting/.htaccess');
  }
  process.exit(r.pass ? 0 : 1);
}
