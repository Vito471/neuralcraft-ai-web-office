# QA report — SAMPLE Northgate Plumbing (fictional portfolio concept)

Date: 2026-12-17 · Verdict: **PASS as a demo** (not launchable: it is a sample with placeholders by design)

| Check | Result |
|---|---|
| Desktop 1440px render | OK: hero, services grid, why-us, areas, contact all lay out correctly |
| Mobile 375px render | OK: no horizontal overflow (page width = 375), sticky call button shows |
| Mobile menu | OK: opens/closes, aria-expanded toggles |
| In-page links | OK: 0 broken anchors |
| Form | OK: every field labelled; local preview shows confirmation, Netlify Forms markup ready for deploy |
| Images without alt | 0 (site uses inline SVG icons, no photos) |
| Console errors | none |
| Page weight | ~20 KB total (HTML+CSS+JS), no external requests |
| Contrast | orange buttons use #b8520f (white text ≈ 4.9:1, passes AA) |
| Placeholders | `[CLIENT TO PROVIDE]`/`[PHONE]`/`[TOWN]` remain on purpose; reviews section has no invented quotes |

Not run in this test: axe-core and Lighthouse CLI (need a one-time `npx` download; `/qa` runs them on real client sites).
