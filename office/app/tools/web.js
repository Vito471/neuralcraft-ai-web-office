// Free web search and page reading, shared by the office tools and pipelines. No API keys.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const ent = (s) => String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&lsaquo;|&rsaquo;/g, '').replace(/&#(\d+);/g, (_, d) => String.fromCharCode(d));
const strip = (s) => ent(String(s).replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, ms = 15000) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(ms) });
  return r;
}

async function ddg(q, n) {
  const r = await get('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q));
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const html = await r.text();
  const out = [];
  const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<\/div>\s*<\/div>)/g;
  let m;
  while ((m = re.exec(html)) && out.length < n) {
    let url = m[1].replace(/&amp;/g, '&');
    const u = /[?&]uddg=([^&]+)/.exec(url);
    if (u) url = decodeURIComponent(u[1]);
    if (url.startsWith('//')) url = 'https:' + url;
    if (/duckduckgo\.com\/y\.js|ad_domain/.test(url)) continue;
    out.push({ title: strip(m[2]), url, snippet: strip(m[3] || '') });
  }
  return out;
}

// Bing wraps links as bing.com/ck/a?...&u=a1<base64url>; unwrap them.
function unwrapBing(href) {
  try {
    const u = new URL(href.replace(/&amp;/g, '&'));
    const p = u.searchParams.get('u');
    if (u.hostname.endsWith('bing.com') && p && p.startsWith('a1')) return Buffer.from(p.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  } catch {}
  return href.replace(/&amp;/g, '&');
}
async function bing(q, n) {
  const r = await get('https://www.bing.com/search?setlang=en&q=' + encodeURIComponent(q));
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const html = await r.text();
  const out = [];
  for (const block of html.split('<li class="b_algo"').slice(1)) {
    const a = /<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
    if (!a) continue;
    const p = /<p[^>]*>([\s\S]*?)<\/p>/.exec(block);
    out.push({ title: strip(a[2]), url: unwrapBing(a[1]), snippet: strip(p ? p[1] : '') });
    if (out.length >= n) break;
  }
  return out;
}

// Search the web. Honors "site:domain" by dropping results from other sites.
async function search(q, n = 10) {
  const site = (/site:([^\s"]+)/.exec(q) || [])[1];
  const keep = (rs) => (site ? rs.filter((r) => { try { return new URL(r.url).hostname.endsWith(site.replace(/^www\./, '')); } catch { return false; } }) : rs);
  // Search engines sometimes answer bots with unrelated junk: keep only results that mention the query.
  const words = q.replace(/site:\S+/g, '').toLowerCase().match(/[a-z\u00c0-\u024f]{4,}/g) || [];
  const relevant = (rs) => (words.length ? rs.filter((r) => words.some((w) => (r.title + ' ' + r.snippet + ' ' + r.url).toLowerCase().includes(w))) : rs);
  let res = [];
  try { res = relevant(keep(await ddg(q, n))); } catch {}
  if (!res.length) { await sleep(800); try { res = relevant(keep(await bing(q, n))); } catch {} }
  return res;
}

// Read a page as plain text. Returns { url, status, title, text } (text cut to max).
async function read(url, max = 12000) {
  let r;
  try { r = await get(url, 20000); } catch (e) { return { url, status: 0, title: '', text: '', error: e.message }; }
  const type = r.headers.get('content-type') || '';
  if (!/html|text|json|xml/.test(type)) return { url: r.url, status: r.status, title: '', text: '', error: 'not a text page' };
  const html = await r.text();
  const title = strip((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || '');
  let body = html.replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/section|\/article)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
  body = ent(body).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  return { url: r.url, status: r.status, title, text: body.slice(0, max), html };
}

module.exports = { search, read, sleep, strip };
