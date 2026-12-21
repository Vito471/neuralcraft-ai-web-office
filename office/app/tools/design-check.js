// Design + text gate for a client site (see office/design-standard.md).
//   node office/app/tools/design-check.js clients/<id>/site [--json]
// Exit code 0 = pass, 1 = fail. It checks only what code can measure; a person (or ui-finish-gate-reviewer)
// still judges taste from screenshots.
const fs = require('fs');
const path = require('path');

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (f.name !== 'node_modules' && !f.name.startsWith('.')) walk(p, out); }
    else out.push(p);
  }
  return out;
}

function check(siteDir) {
  const files = walk(siteDir);
  const text = files.filter((f) => /\.(html?|css|js|json|xml|txt|svg|md|webmanifest)$/i.test(f)).map((f) => ({ f: path.relative(siteDir, f), s: fs.readFileSync(f, 'utf8') }));
  const html = text.filter((x) => /\.html?$/i.test(x.f));
  const css = text.filter((x) => /\.css$/i.test(x.f)).map((x) => x.s).join('\n') + html.map((x) => (x.s.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || []).join('\n')).join('\n');
  const js = text.filter((x) => /\.js$/i.test(x.f)).map((x) => x.s).join('\n') + html.map((x) => (x.s.match(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/gi) || []).join('\n')).join('\n');
  const index = html.find((x) => /^index\.html?$/i.test(x.f));
  const fails = [], warns = [], passes = [];
  const must = (ok, msg, hint) => (ok ? passes.push(msg) : fails.push(hint ? `${msg} — ${hint}` : msg));
  const should = (ok, msg, hint) => (ok ? passes.push(msg) : warns.push(hint ? `${msg} — ${hint}` : msg));

  // 1. Never mention AI / tools
  const AI = /\b(claude|anthropic|chat ?gpt|openai|ai[- ]assistant|generated (?:by|with) (?:ai|an ai)|made (?:by|with) ai|copilot|midjourney|ollama|qwen)\b/i;
  const aiHits = text.filter((x) => AI.test(x.s)).map((x) => `${x.f}: "${x.s.match(AI)[0]}"`);
  must(!aiHits.length, 'No AI or tool mentions', aiHits.join('; '));

  // 2. Invented contact details we know are wrong
  const FAKE = /neuralcraft@studio\.com|neuralcraft\.studio|example\.com|@email\.com|555-\d{4}|lorem ipsum/i;
  const fakeHits = text.filter((x) => FAKE.test(x.s)).map((x) => `${x.f}: "${x.s.match(FAKE)[0]}"`);
  must(!fakeHits.length, 'No invented emails, domains, phone numbers or lorem ipsum', fakeHits.join('; '));

  // 3. Old-style patterns
  const OLD = [
    [/jquery/i, 'jQuery'], [/bootstrap(\.min)?\.(css|js)/i, 'Bootstrap'], [/font-?awesome/i, 'Font Awesome'],
    [/slick|owl\.carousel|swiper/i, 'carousel library'], [/<table[^>]*>(?![\s\S]*<th)/i, 'table layout'], [/\bfloat\s*:\s*(left|right)/i, 'float layout'],
    [/welcome to (our|the) (website|site)/i, '"Welcome to our website"'],
  ];
  const all = text.map((x) => x.s).join('\n');
  for (const [re, name] of OLD) must(!re.test(all), `No ${name}`);
  const dashed = (css.match(/dashed/gi) || []).length;
  must(dashed <= 2, 'No wireframe-style dashed placeholder boxes', `${dashed} "dashed" borders found; style placeholders into the design (design-standard.md §5)`);
  const yellowPh = /\.ph[^{]*\{[^}]*background[^;]*(#fff[3-9a-f]|#fef|yellow|#fde|#ffe|#fff8)/i.test(css);
  must(!yellowPh, 'Placeholders are not yellow highlight boxes');

  // 4. Big expressive type: the largest font-size in CSS
  let maxRem = 0;
  for (const m of css.matchAll(/font-size\s*:\s*([^;}{]+)/gi)) {
    for (const v of m[1].matchAll(/([\d.]+)\s*(rem|px|vw)/g)) {
      const n = parseFloat(v[1]); const rem = v[2] === 'px' ? n / 16 : v[2] === 'vw' ? n * 14.4 / 16 : n;
      if (rem > maxRem && rem < 30) maxRem = rem;
    }
  }
  for (const m of css.matchAll(/--[\w-]+\s*:\s*clamp\(([^;]+)\)/gi)) for (const v of m[1].matchAll(/([\d.]+)\s*rem/g)) { const n = parseFloat(v[1]); if (n > maxRem && n < 30) maxRem = n; }
  must(maxRem >= 4, `Display type is big (largest ≈ ${maxRem.toFixed(1)}rem)`, 'the hero heading should reach at least 4rem (64px) on desktop');

  // 5. Modern features (need most of them)
  const MODERN = [
    [/clamp\(/i, 'fluid type with clamp()'], [/oklch\(|color-mix\(/i, 'oklch() / color-mix() colour'], [/container-type|@container/i, 'container queries'],
    [/text-wrap\s*:\s*(balance|pretty)/i, 'text-wrap: balance'], [/animation-timeline|IntersectionObserver/i, 'scroll-driven reveals'],
    [/view-transition|startViewTransition/i, 'view transitions'], [/prefers-reduced-motion/i, 'reduced-motion support'],
    [/prefers-color-scheme|color-scheme/i, 'colour scheme support'], [/:has\(/i, ':has() selector'], [/grid-template-areas|subgrid/i, 'named grid areas / subgrid'],
    [/backdrop-filter/i, 'glass / backdrop-filter'], [/@property/i, '@property'], [/(radial|conic|linear)-gradient/i, 'gradients / depth'],
    [/@keyframes/i, 'motion (@keyframes)'], [/aspect-ratio/i, 'aspect-ratio'], [/letter-spacing\s*:\s*-/i, 'tight display letter-spacing'],
  ];
  const src = css + '\n' + js + '\n' + html.map((x) => x.s).join('\n');
  const have = MODERN.filter(([re]) => re.test(src)).map(([, n]) => n);
  const missing = MODERN.filter(([re]) => !re.test(src)).map(([, n]) => n);
  must(have.length >= 11, `Modern CSS features: ${have.length}/${MODERN.length}`, `missing: ${missing.join(', ')}`);
  must(/prefers-reduced-motion/i.test(src), 'Respects prefers-reduced-motion');

  // 6. Layout variety: not a grid of identical cards everywhere
  if (index) {
    const sections = (index.s.match(/<section\b/gi) || []).length;
    should(sections >= 4, `Page has ${sections} sections`);
    const grids = (css.match(/repeat\(\s*(3|auto-fit|auto-fill)/gi) || []).length;
    const bento = /grid-(row|column)\s*:\s*span|grid-template-areas|span\s+2/i.test(css);
    must(bento, 'Has a bento / asymmetric grid (tiles of different sizes)', grids ? `${grids} uniform card grids and no spanning tiles` : '');
    const fontFams = new Set([...css.matchAll(/font-family\s*:\s*([^;]+)/gi)].map((m) => m[1].split(',')[0].trim().replace(/['"]/g, '').toLowerCase()).filter((f) => !/^var\(|inherit|system-ui|sans-serif|serif|monospace/.test(f)));
    should(fontFams.size <= 3, `${fontFams.size} font families`, 'use at most two families');
    const ph = (index.s.match(/class="[^"]*\bph\b/gi) || []).length;
    const bracket = (index.s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').match(/\[(CLIENT|PLACEHOLDER|YOUR|FIRM|PHONE|EMAIL|ATTORNEY|PRACTICE)[^\]]*\]/g) || []).length;
    should(bracket <= 3, `Visible [BRACKET] placeholders: ${bracket}`, 'show placeholders as styled sample text with class="ph" (design-standard.md §5); keep the list in the PLACEHOLDERS comment');
    should(ph === 0 || /PLACEHOLDERS:/i.test(index.s), 'Placeholder list comment present', 'add <!-- PLACEHOLDERS: … --> at the top of index.html');
  } else fails.push('No index.html at the site root');

  // 7. Basics (SEO / a11y / weight)
  if (index) {
    const s = index.s;
    must(/<html[^>]+lang=/i.test(s), 'html lang set');
    must(/name="viewport"/i.test(s), 'viewport meta');
    must(/name="description"/i.test(s), 'meta description');
    should(/property="og:title"/i.test(s), 'Open Graph tags');
    should(/application\/ld\+json/i.test(s), 'JSON-LD');
    const h1 = (s.match(/<h1\b/gi) || []).length; must(h1 === 1, `exactly one h1 (found ${h1})`);
    const imgs = s.match(/<img\b[^>]*>/gi) || []; const noAlt = imgs.filter((i) => !/\balt=/i.test(i)).length;
    must(!noAlt, 'all images have alt text', `${noAlt} without alt`);
  }
  const codeKB = Math.round(text.filter((x) => /\.(css|js)$/i.test(x.f)).reduce((a, x) => a + Buffer.byteLength(x.s), 0) / 1024);
  should(codeKB <= 150, `CSS+JS weight ${codeKB} KB`);
  should(files.some((f) => /sitemap\.xml$/i.test(f)) && files.some((f) => /robots\.txt$/i.test(f)), 'sitemap.xml + robots.txt');

  return { site: siteDir, pass: !fails.length, fails, warns, passes, modern: have.length, maxRem: +maxRem.toFixed(2) };
}

module.exports = { check };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) { console.error('Usage: node office/app/tools/design-check.js <site folder>'); process.exit(2); }
  const r = check(path.resolve(dir));
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r, null, 1)); process.exit(r.pass ? 0 : 1); }
  console.log(`\nDesign check: ${r.pass ? 'PASS ✅' : 'FAIL ❌'}  (${dir})\n`);
  for (const f of r.fails) console.log('  ✗ ' + f);
  for (const w of r.warns) console.log('  ! ' + w);
  console.log(`  ✓ ${r.passes.length} checks passed`);
  process.exit(r.pass ? 0 : 1);
}
