# Studio design standard (2026)

Every demo and client site we make must look like it was designed **this year, for this one client**: never like a template from 2015. Read this before planning, designing, building or reviewing any site. `node office/app/tools/design-check.js <site folder>` checks the measurable parts and must pass before QA.

## 1. The test: "Could this be any other business?"

If you swap the business name and the site still works for a competitor, it fails. Each site needs **one big idea** taken from the client's own world: their street, trade, tools, materials, history or customers. Write it down in one sentence before designing, for example:

- Brooklyn law firm → "Brownstone stoops and the Brooklyn Bridge cables: steady, local, plain-spoken law."
- Bakery → "Flour dust and morning light: warm, hand-made, 6 a.m."
- Plumber → "Blueprints and copper pipe: precise, fast, no mess."

Colour, type, shapes, motion and layout all come from that idea.

## 2. What makes a site look old (never do these)

- The stacked template order: hero (text left, photo right) → 3 or 6 identical cards → About → Reviews → Contact → footer.
- Small, timid headings (h1 under ~56px on desktop) and everything centred in a narrow column.
- Grids of identical boxes with a small icon, a title and two lines of text.
- Beige or grey backgrounds with thin borders everywhere, and no depth, light or texture.
- Stock-photo heroes, carousels and sliders, "Welcome to our website", "Lorem ipsum".
- Bootstrap, jQuery, Font Awesome, and float or table layouts.
- **Placeholders shown as big yellow dashed boxes.** They make the page look like a wireframe (see section 5).
- No motion at all, or cheap motion (everything fading up the same way).

## 3. What a 2026 site has

**Typography leads the design.**
- Display headings are huge and expressive: `clamp()` from ~2.75rem on phones up to 6–9rem on desktop, tight letter-spacing (-0.02 to -0.05em) and `text-wrap: balance`.
- Use one characterful display face (variable font where possible) with one clean text face; at most two families, loaded with `font-display: swap`.
- Mix weights and sizes inside one headline, put key words in italic or colour, and use oversized numerals for steps and stats.

**Layout is editorial, not a template.**
- Asymmetric grids, a **bento grid** (tiles of different sizes) for services, overlaps, full-bleed bands, sticky side titles, horizontal scroll strips, split screens.
- Sections differ in rhythm: one dense, one airy, one full-bleed.
- Use CSS grid with named areas or subgrid, and container queries (`container-type`) so components adapt to their box, not only to the screen.

**Colour has depth.**
- Define colours in `oklch()` with a strong brand accent and a deep "ink" colour.
- Mesh or radial gradients, subtle grain or noise (an SVG filter or a tiny data-URI), glass panels (`backdrop-filter`) used sparingly, soft glows.
- Light and dark mode both designed (`color-scheme` and `prefers-color-scheme`), or one bold dark theme done well.
- Contrast stays WCAG 2.2 AA.

**Motion is purposeful and light.**
- Scroll-driven reveals (CSS `animation-timeline: view()` with an IntersectionObserver fallback), a sticky header that shrinks, hover states that respond (magnetic buttons, underline sweeps, tilt on cards), and a moving element in the hero (marquee of services, a slowly drifting gradient, an animated SVG line drawing from the big idea).
- Add page or section view transitions where useful (`@view-transition`, `document.startViewTransition`).
- Always respect `prefers-reduced-motion: reduce`.

**Details people notice.**
- Custom SVG art and icons drawn for the big idea, never clip-art icon packs.
- A visible focus style that fits the brand, `::selection` colours, smooth anchor scrolling, a sticky mobile call/book bar.
- Use `:has()` and `@property` where they add polish (for example animated gradients, or a form that reacts when filled).

**Still fast and accessible.**
- No frameworks, under ~150 KB of CSS+JS, images in AVIF/WebP with width and height set, and no layout shift.
- Semantic HTML, one h1, alt text, and every target at least 44px.

## 4. Structure for a one-page demo

Choose sections from the client's real need. Don't use the old fixed order. A strong default:

1. **Hero statement:** one huge sentence about the client's customer (not "Welcome"), the main action button, and a living visual (gradient, SVG, marquee). No stock photo.
2. **Proof strip:** real facts only (years, areas, languages, response time) as big numerals, or marked placeholders.
3. **What we do:** a bento grid with one big tile for the main service and smaller tiles for the rest.
4. **How it works:** 3–4 numbered steps with oversized numerals, often on a dark band.
5. **The people / the place:** an editorial split with a large quote-style statement (their words, or a placeholder) and space for real photos.
6. **Questions** (an accordion with `<details>`) when the trade has common worries.
7. **Big closing call to action:** full-bleed, and the boldest colour on the page.
8. **Footer:** compact, with the area served and links.

## 5. Placeholders that don't ruin the design

Rule 6 still applies: never invent facts, names, reviews, prices or photos. But **placeholders must be styled into the design**:

- Put text placeholders in the real typography with a subtle marker: `<span class="ph" title="Client to provide">Your firm name</span>`, styled with a thin dotted underline in the accent colour. The page still reads like a real site.
- Photo slots become designed art (a duotone gradient, the big-idea SVG pattern, or a soft blurred shape) with a small corner tag "Photo: client to provide". Never a big empty yellow box.
- Keep the full list of placeholders in a comment at the top of `index.html` (`<!-- PLACEHOLDERS: … -->`) and in `notes.md`, so nothing is missed at handover. In the HTML source, every placeholder element has `class="ph"`.
- Reviews: never invent them. Show a designed "Reviews will appear here once the client approves them" tile, or leave the section out of the demo.

## 6. Never put AI or studio-tool mentions on a site

No "Claude", "AI assistant", "Anthropic", "generated by AI", "ChatGPT" or similar anywhere: visible text, alt text, meta tags, comments, file names or console logs. The only credit allowed on a demo is the small footer line "Demo by <studio name>"; remove it in the full build.

## 7. Review checklist (ui-finish-gate-reviewer and QA)

- [ ] One-sentence big idea written in `design-system.md`, and visible in the hero.
- [ ] The swap test passes: it could not be a competitor's site with the name changed.
- [ ] The desktop h1 is at least 64px, expressive, and uses `text-wrap: balance`.
- [ ] No section is a grid of identical icon cards, and no yellow dashed wireframe boxes appear.
- [ ] At least one bento or asymmetric layout, one full-bleed band, and one moving element.
- [ ] Reduced motion, dark or light, keyboard focus and mobile (375px) all checked with screenshots.
- [ ] `design-check.js` passes and no AI or tool mention appears anywhere.
