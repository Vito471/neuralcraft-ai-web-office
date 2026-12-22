- (Bakery test run) A reset like `ol[role="list"]{padding:0}` silently beat `.strip{padding:…}` because it is more specific. After writing component styles, check computed padding/margins in the browser, or give component selectors enough specificity (`.strip[role="list"]`).
- (Bakery) A sideways scroller needs a visible cue on every browser: an edge fade (mask-image) plus a short "scroll →" hint. A cut-off card with no cue looks like a bug.
- (Bakery) Mobile menu: while it is open, set `inert` on main and footer so Tab stays in the menu, and change the button text to "Close".
- (Bakery) Google Fonts with `display=swap` caused a 0.16 layout shift. Use `display=optional`, or `size-adjust` fallbacks, and keep to two font families.
- (Bakery) Data that repeats (opening hours) lives in ONE place in script.js; static fallbacks are marked with a comment naming that source.
- Titles 50-60 characters, meta descriptions 110-160. Check them before handing over.
- (Brooklyn) Check display-font glyphs at large sizes: the Bodoni quote mark rendered as two blobs; use the text font for big punctuation.
- (2026-12-18) A /demo run overwrote office/app/tools/design-check.js with a broken version that passed everything. Never edit the check tools; if a check seems wrong, report it and leave the file alone.
- Never add do-nothing code just to satisfy a check (e.g. grid-template-areas: none). Meet the standard for real, or report what is missing.
- (a past demo client) Reveals must fail-open: content visible by default, hidden only after JS adds a class, with a safety timeout. With JS blocked, a crawler or a screenshot must never see hidden content.
- (a past demo client) Never show stat numbers you don't have. A count-up from 0 to nothing looks broken and invented figures are banned: use truthful words or styled [CLIENT TO PROVIDE] placeholders.

## Lesson 2026-12-18: text the visitor can't read (non-profit demo, found by the owner)
- A light card inside a dark section must set its own dark text colour. Pale section text on a pale card is invisible (FAQ, pricing).
- Every text element inside a dark strip (marquee, band) needs a light colour of its own. A plain <span> inherits the body's dark ink.
- White on bright teal, orange or amber is usually below 4.5:1. Use dark ink on bright buttons and badges.
- Never write quotes from students, parents or customers, not even in a scrolling strip. Use "[CLIENT TO PROVIDE]" placeholders.
- Link the logo to index.html, never to "/". "/" opens the top of the drive when the site is opened as files.
- The site tester now checks contrast and quotes. A FAIL there blocks the demo.

## Lesson 2026-12-20: repair, never delete (practice fix order: two pictures were deleted to make the test pass)
- A broken picture has a wrong file name or a missing file. List the img folder, find the closest name and correct the src. Never remove the picture or replace it with a comment.
- A broken link goes to the page its label names. "Plant care" belongs on the care page, not on the nearest section.
- Give a form field a visible <label for="..."> like the other fields, not only an aria-label.
- Touch only what the report lists. Pictures, words, links and colours that were fine stay exactly as they were. Change one rule in the CSS, not the same colour in two places.
- On a fix order, site-original/ holds the client's site as it arrived. Read it to see how a thing was. Never edit it.

- The "find" text must be copied character for character from the file, including quotes and spaces. Copy one whole short line or tag; never shorten it with "…" or retype it.
