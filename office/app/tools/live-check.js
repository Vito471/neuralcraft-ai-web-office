#!/usr/bin/env node
// Checks a launched site from the outside, the way a visitor (or an attacker) sees it: the things that look
// fine on the page when they are broken. Only for sites we built or were asked to look after.
//   node office/app/tools/live-check.js https://client-site.com [--client clients/<id>]
//   node office/app/tools/live-check.js --all        every client with a saved live address
// It only asks for normal pages and a few file names that must NOT exist. It never sends a form, logs in or guesses.
// With --client it also compares the live files with the tested ones, checks the backup, and writes
// clients/<id>/qa/live-check.md and .json. Exit code 0 = PASS (warnings allowed), 1 = FAIL.
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const tls = require('tls');
const crypto = require('crypto');
const dns = require('dns').promises;
const S = require('./security-check');
const B = require('./backup');

const UA = 'Mozilla/5.0 (compatible; site-launch-check)';
const MAX = 5e6, PAGES = 40;
const FREE_HOST = /\.(netlify\.app|pages\.dev|github\.io|vercel\.app|web\.app)$/i;

// One request, no redirects followed, certificate always verified.
function get(url, { timeout = 15000 } = {}) {
  return new Promise((res) => {
    let done = false; const end = (x) => { if (!done) { done = true; clearTimeout(t); res(x); } };
    const u = new URL(url), req = (u.protocol === 'https:' ? https : http).get(u, { headers: { 'User-Agent': UA, Accept: '*/*', 'Accept-Encoding': 'identity' }, agent: false }, (r) => {
      const s = r.socket, cert = s.getPeerCertificate && s.getPeerCertificate(), proto = s.getProtocol && s.getProtocol(), parts = []; let n = 0;
      r.on('data', (c) => { n += c.length; if (n <= MAX) parts.push(c); else { req.destroy(); end({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts), cut: true, cert, proto, url }); } });
      r.on('end', () => end({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts), cert, proto, url }));
      r.on('error', (e) => end({ error: e.code || e.message, url }));
    });
    const t = setTimeout(() => { req.destroy(); end({ error: 'ETIMEDOUT', url }); }, timeout);
    req.on('error', (e) => end({ error: e.code || e.message, url }));
  });
}
async function follow(url, max = 6) {
  const hops = []; let r;
  for (let i = 0; i <= max; i++) { r = await get(url); hops.push(url); const l = r.headers && r.headers.location; if (!(r.status >= 300 && r.status < 400 && l)) return { ...r, hops }; try { url = new URL(l, url).href; } catch { return { ...r, hops }; } if (!/^https?:/.test(url)) return { ...r, hops }; }
  return { ...r, error: 'too many redirects', hops };
}
const CERT = {
  CERT_HAS_EXPIRED: 'the certificate has EXPIRED: visitors see a full-page warning', DEPTH_ZERO_SELF_SIGNED_CERT: 'the certificate is self-made, so browsers do not trust it', SELF_SIGNED_CERT_IN_CHAIN: 'the certificate comes from an issuer browsers do not trust',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'the host does not send the full certificate chain, so some phones refuse it', UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'the certificate comes from an issuer browsers do not trust', ERR_TLS_CERT_ALTNAME_INVALID: 'the certificate belongs to a different address',
  ENOTFOUND: 'the address does not exist (check the domain settings)', ECONNREFUSED: 'the host refuses secure connections', ETIMEDOUT: 'the host does not answer', ECONNRESET: 'the host breaks off the connection',
};
const oldTls = (host, port, v) => new Promise((res) => { // does the host still accept a retired encryption version?
  let s; try { s = tls.connect({ host, port, servername: host, minVersion: v, maxVersion: v, ciphers: 'DEFAULT@SECLEVEL=0', rejectUnauthorized: false }, () => { s.destroy(); res(true); }); } catch { return res(false); }
  s.on('error', () => res(false)); s.setTimeout(6000, () => { s.destroy(); res(false); });
});

async function liveCheck(address, { client = '', httpPort = '' } = {}) {
  const fails = [], warns = [], passes = [], notes = [];
  const F = (x) => fails.includes(x) || fails.push(x), W = (x) => warns.includes(x) || warns.push(x), P = (x) => passes.push(x);
  if (!/^https?:\/\//i.test(address)) address = 'https://' + address;
  const start = new URL(address); start.protocol = 'https:'; start.hash = ''; start.search = '';
  const host = start.hostname, port = start.port || 443, base = host.replace(/^www\./, ''), free = FREE_HOST.test(host);
  const out = () => ({ url: start.href, when: new Date().toISOString(), verdict: fails.length ? 'FAIL' : 'PASS', fails, warns, passes, notes });

  // 1. The certificate
  const home = await follow(start.href);
  if (home.error || !home.status) { F(`SSL / connection: ${CERT[home.error] || 'the site cannot be opened securely (' + home.error + ')'}`); return out(); }
  if (home.status !== 200) { F(`The home page answers with error ${home.status}`); return out(); }
  const live = new URL(home.url);
  if (live.protocol !== 'https:') { F('The secure address sends visitors on to an insecure (http) one'); return out(); }
  if (live.hostname.replace(/^www\./, '') !== base) W(`The address sends visitors on to ${live.hostname}: is that the right site?`);
  const days = home.cert && home.cert.valid_to ? Math.floor((Date.parse(home.cert.valid_to) - Date.now()) / 864e5) : null;
  if (days === null) W('The certificate\'s end date could not be read');
  else if (days < 7) F(`The SSL certificate ends in ${days} day(s) and has not renewed itself`);
  else if (days < 21) W(`The SSL certificate ends in ${days} days. It should have renewed itself by now: check the host's SSL settings`);
  else P(`SSL certificate is valid, for ${days} more days (issued by ${(home.cert.issuer && (home.cert.issuer.O || home.cert.issuer.CN)) || 'unknown'})`);
  const old = []; for (const v of ['TLSv1', 'TLSv1.1']) if (await oldTls(live.hostname, live.port || 443, v)) old.push(v.replace('TLSv', 'TLS '));
  if (old.length) W(`The host still accepts outdated encryption (${old.join(', ')}). Turn it off in the host's settings if it can be`); else P(`Encryption is modern (${home.proto || 'TLS'}; outdated versions refused)`);

  // 2. http goes to https; www and the bare address both work
  const plain = await follow(`http://${host}${httpPort ? ':' + httpPort : ''}/`);
  if (plain.error) (/ECONNREFUSED|ETIMEDOUT/.test(plain.error) && plain.hops.length === 1 ? W : F)(`The plain http address does not lead to the site (${CERT[plain.error] || plain.error})`);
  else if (new URL(plain.url).protocol !== 'https:') F('The site also opens over plain http, without encryption. Turn on "Force HTTPS" at the host');
  else P('http sends visitors to https');
  if (!free && !/^[\d.]+$|^localhost$/.test(host)) {
    const other = host.startsWith('www.') ? base : 'www.' + host, r = await follow(`https://${other}/`);
    if (r.error) { if (host.split('.').length <= 3) W(`https://${other} does not work (${CERT[r.error] || r.error}); people type both, so add it at the host`); }
    else if (new URL(r.url).hostname !== live.hostname) W(`https://${other} opens separately from ${live.hostname}: let one send visitors to the other`);
    else P('The address works with and without www');
  }

  // 3. Security headers
  const h = home.headers, csp = String(h['content-security-policy'] || ''), dir = (n) => ((new RegExp(`(?:^|;)\\s*${n}\\s+([^;]+)`, 'i').exec(csp)) || [])[1] || '';
  const age = +((/max-age=(\d+)/i.exec(h['strict-transport-security'] || '')) || [])[1] || 0;
  if (!age) F('Header missing: Strict-Transport-Security (tells browsers to always use https)'); else if (age < 15552000) W('Strict-Transport-Security lasts under 6 months; use a year'); else P('Strict-Transport-Security is on');
  if (!csp) F('Header missing: Content-Security-Policy (stops foreign code from running on the page)');
  else { const sc = dir('script-src') || dir('default-src'); if (!sc) W('The Content-Security-Policy does not limit scripts'); else if (/'unsafe-inline'|'unsafe-eval'|(^|\s)(\*|https?:)(\s|$)/i.test(sc) && !/'(sha|nonce)/i.test(sc)) W('The Content-Security-Policy still allows any inline or foreign script'); else P('Content-Security-Policy limits which scripts can run'); }
  if (!/nosniff/i.test(h['x-content-type-options'] || '')) F('Header missing: X-Content-Type-Options: nosniff'); else P('X-Content-Type-Options is on');
  if (!/frame-ancestors/i.test(csp) && !h['x-frame-options']) F('Nothing stops other sites from showing this one inside a hidden frame (X-Frame-Options or frame-ancestors)'); else P('Other sites cannot frame it');
  if (!h['referrer-policy']) W('Header missing: Referrer-Policy'); if (!h['permissions-policy']) W('Header missing: Permissions-Policy');
  if (/\d+\.\d+/.test(h.server || '')) W(`The host shows its software version (${h.server}), which helps attackers`); if (h['x-powered-by']) W(`The host shows its software (X-Powered-By: ${h['x-powered-by']})`);
  if (h['access-control-allow-origin'] === '*' && h['access-control-allow-credentials']) F('Any website may read this site as a logged-in visitor (CORS)');

  // 4. Private files must not be there. A site that answers 200 to everything is recognised by a made-up name.
  const ghost = await get(new URL(`/no-such-page-${crypto.randomBytes(4).toString('hex')}`, live).href);
  if (ghost.status === 200) W('A page that does not exist answers "OK" instead of "not found" (404); Google may list junk pages'); else if (ghost.status === 404) P('Missing pages answer 404');
  const PRIVATE = [['/.env', /^\s*[A-Z_]+\s*=/m], ['/.git/HEAD', /^ref: |^[0-9a-f]{40}/], ['/.git/config', /\[core\]/], ['/.htpasswd', /^[^:\s]+:\S+/m], ['/brief.md', /^#/m], ['/notes.md', /^#/m], ['/proposal.md', /^#/m], ['/design-system.md', /^#/m],
    ['/site.zip', /^PK/], ['/backup.zip', /^PK/], ['/backup.sql', /CREATE TABLE|INSERT INTO/i], ['/wp-config.php.bak', /DB_PASSWORD/], ['/.DS_Store', /Bud1/], ['/phpinfo.php', /phpinfo\(\)/i]];
  if (client) PRIVATE.push([`/${path.basename(client).split('-').slice(0, 3).join('-')}-site.zip`, /^PK/]);
  let open = 0; for (const [p, sign] of PRIVATE) { const r = await get(new URL(p, live).href, { timeout: 8000 }); if (r.status === 200 && sign.test(r.body.slice(0, 4000).toString('latin1'))) { open++; F(`A private file is open to everyone: ${p}. Remove it from the host now`); } }
  if (!open) P(`None of ${PRIVATE.length} private file names is open to the public`);

  // 5. Every page, as it is really served
  const queue = [live.href], seen = new Set(), bodies = new Map(); let listing = false;
  const sm = await get(new URL('/sitemap.xml', live).href), rb = await get(new URL('/robots.txt', live).href);
  for (const [n, r] of [['sitemap.xml', sm], ['robots.txt', rb]]) { if (r.status !== 200) W(`${n} is missing`); else S.leftovers(n, r.body.toString('utf8')).forEach(F); }
  if (rb.status === 200 && /^\s*Disallow:\s*\/\s*$/mi.test(rb.body.toString('utf8'))) F('robots.txt blocks Google from the whole site');
  if (sm.status === 200) for (const m of sm.body.toString('utf8').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) { try { const u = new URL(m[1]); if (u.hostname === live.hostname) queue.push(u.href); else if (!/SITE_URL/.test(m[1])) W(`sitemap.xml lists another address: ${u.hostname}`); } catch {} }
  while (queue.length && bodies.size < PAGES) {
    const key = queue.shift().split('#')[0]; if (seen.has(key)) continue; seen.add(key);
    const r = key === home.url ? home : await follow(key); const name = new URL(key).pathname;
    if (r.error) { F(`${name} cannot be opened (${CERT[r.error] || r.error})`); continue; }
    if (r.status !== 200) { F(`${name} answers with error ${r.status}`); continue; }
    if (new URL(r.url).hostname !== live.hostname || !/html/i.test(r.headers['content-type'] || '')) continue;
    const s = r.body.toString('utf8'); bodies.set(name, s);
    S.leftovers(name === '/' ? 'The home page' : name, s).forEach(F);
    if (/<title>Index of \//i.test(s)) listing = true;
    if (/(?:src|srcset|action)\s*=\s*["']http:\/\//i.test(s) || S.tags(s, 'link').some((a) => /stylesheet|icon/i.test(a.rel || '') && /^http:\/\//i.test(a.href || ''))) F(`${name} loads something over http, which browsers block`);
    for (const c of [].concat(r.headers['set-cookie'] || [])) if (!/;\s*secure/i.test(c)) W(`The cookie "${c.split('=')[0]}" is not marked Secure`);
    for (const a of S.tags(s, 'a')) { try { const u = new URL(a.href, r.url); if (u.hostname === live.hostname && /^https?:$/.test(u.protocol) && !/\.(pdf|zip|jpe?g|png|webp|avif|svg|mp4)$/i.test(u.pathname)) queue.push(u.href); } catch {} }
  }
  if (listing) F('The host shows folder contents to visitors. Turn off directory listing');
  P(`${bodies.size} page(s) opened${queue.length ? ' (stopped at ' + PAGES + ')' : ''}`);

  // 6. Is it the version we tested, and is there a backup of it?
  if (client) {
    const site = path.join(client, 'site');
    if (fs.existsSync(site)) {
      const norm = (b, f) => (/\.(html?|css|m?js|svg|xml|txt)$/i.test(f) ? Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n')) : b), missing = [], changed = [];
      const list = S.walk(site).filter((f) => !/(^|\/)(_headers|_redirects|\.[^/]+)$/.test(f)).slice(0, 200);
      for (const f of list) { const r = await follow(new URL('/' + f.split('/').map(encodeURIComponent).join('/'), live).href); if (r.status !== 200) { if (f !== '404.html') missing.push(f); } else if (!r.cut && !norm(r.body, f).equals(norm(fs.readFileSync(path.join(site, f)), f))) changed.push(f); }
      if (missing.length) F(`Not on the live site: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ` and ${missing.length - 8} more` : ''}. Upload the whole site folder again`);
      if (changed.length) W(`Different from the version we tested: ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ` and ${changed.length - 8} more` : ''}. Either an old version is live or the host changes the files`);
      if (!missing.length && !changed.length) P(`The live site is exactly the version we tested (${list.length} files compared)`);
    }
    const b = B.latest(client);
    if (!b) F('There is no working backup. Run: node office/app/tools/backup.js clients/<id>'); else if (!b.current) F(`The newest backup (${b.made.slice(0, 10)}) is older than the site. Make a new one`); else P(`Backup of this version exists and was restore-tested (${b.zip})`);
    if (b && b.current && !b.copies.length) notes.push('The backup is on this computer only: send the zip to the client with the handover, so a second copy exists.');
  } else notes.push('Run without a client folder, so the backup and "is this the tested version" were not checked.');

  // 7. The domain itself (custom domains only)
  if (!free && !/^[\d.]+$|^localhost$/.test(host)) {
    const txt = async (n) => { try { return (await dns.resolveTxt(n)).map((x) => x.join('')); } catch (e) { return /ENODATA|ENOTFOUND/.test(e.code) ? [] : null; } };
    const spf = await txt(base), dm = await txt('_dmarc.' + base);
    if (spf && dm) { const s1 = spf.some((x) => /^v=spf1/i.test(x)), d1 = dm.find((x) => /^v=DMARC1/i.test(x)); if (!s1 || !d1) W(`Others can send fake email in the client's name: ${[!s1 && 'no SPF', !d1 && 'no DMARC'].filter(Boolean).join(' and ')} record on ${base}. Tell the client; their email provider lists the exact lines`); else if (/p=none/i.test(d1)) notes.push('DMARC only watches (p=none); ask the email provider about "quarantine" later.'); else P('SPF and DMARC protect the client\'s email name'); }
  }
  return out();
}

function report(r, name) {
  return `# Live check — ${r.verdict}\n\n${name ? name + ' · ' : ''}${r.url} · ${r.when.slice(0, 16).replace('T', ' ')} UTC\n\n## Must fix (${r.fails.length})\n${r.fails.map((x) => '- ' + x).join('\n') || 'None.'}\n\n## Should fix (${r.warns.length})\n${r.warns.map((x) => '- ' + x).join('\n') || 'None.'}\n\n## Passed\n${r.passes.map((x) => '- ' + x).join('\n') || 'Nothing.'}\n${r.notes.length ? '\n## Notes\n' + r.notes.map((x) => '- ' + x).join('\n') + '\n' : ''}\nNot covered: whether a real form message arrives (send one yourself), the strength of the client's passwords and two-step login, and anything behind a login.\n`;
}
function save(client, r) {
  fs.mkdirSync(path.join(client, 'qa'), { recursive: true });
  fs.writeFileSync(path.join(client, 'qa', 'live-check.json'), JSON.stringify(r, null, 1)); fs.writeFileSync(path.join(client, 'qa', 'live-check.md'), report(r, path.basename(client)));
  fs.writeFileSync(path.join(client, 'live.json'), JSON.stringify({ url: r.url, lastCheck: r.when, verdict: r.verdict }, null, 1));
}
const savedUrl = (client) => { try { return JSON.parse(fs.readFileSync(path.join(client, 'live.json'), 'utf8')).url; } catch { return ''; } };
module.exports = { liveCheck, report, save, savedUrl };

if (require.main === module) (async () => {
  const a = process.argv.slice(2), opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : ''; };
  if (a.includes('--all')) {
    const base = path.resolve(__dirname, '..', '..', '..', 'clients'); let bad = 0, n = 0;
    for (const d of fs.readdirSync(base)) { const c = path.join(base, d), u = savedUrl(c); if (!u) continue; n++; const r = await liveCheck(u, { client: c }); save(c, r); if (r.fails.length) bad++; console.log(`${r.verdict}  ${u}  (${d})${r.fails.map((x) => '\n   MUST FIX  ' + x).join('')}`); }
    if (!n) console.log('No client has a saved live address yet.'); process.exit(bad ? 1 : 0);
  }
  const client = opt('--client') ? path.resolve(opt('--client')) : '', url = a.find((x, i) => !x.startsWith('--') && !(a[i - 1] || '').startsWith('--')) || (client && savedUrl(client));
  if (!url) { console.error('Usage: node office/app/tools/live-check.js <address> [--client clients/<id>]   or   --all'); process.exit(2); }
  const r = await liveCheck(url, { client, httpPort: opt('--http-port') });
  if (client) save(client, r);
  console.log(a.includes('--json') ? JSON.stringify(r, null, 1) : report(r)); process.exit(r.fails.length ? 1 : 0);
})();
