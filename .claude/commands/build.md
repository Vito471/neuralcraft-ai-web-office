---
description: Build the full client website after the deal is won (deposit invoiced)
argument-hint: "<lead-id>"
---

Build the full site for: $ARGUMENTS

Pre-checks: lead status must be `won` (agreement accepted). If no deposit invoice exists yet, run the `/invoice <id> deposit` steps first and remind the owner the build starts when they confirm the deposit is paid — unless the owner says to start anyway.

1. Read `brief.md`, `proposal.md` (this is the scope — build exactly that, no extras), `agreement.md`, `notes.md` (client content and feedback), and the demo in `site/` if any.
2. Set status `building`.
3. Everyone reads `office/design-standard.md`. `ux-architect`: sitemap and page structure for the package; extend the demo's design system and its big idea (no template pages).
4. `ui-designer` + `frontend-developer` (`rapid-prototyper` for speed; `cms-developer` only if the proposal says WordPress): build every page into `site/`, reusing the shared CSS. Client content replaces placeholders; anything still missing stays as a visible `[CLIENT TO PROVIDE …]` and goes on a list for the owner.
5. `seo-specialist`: titles, meta descriptions, headings, `LocalBusiness` JSON-LD with real details only, Open Graph tags, `sitemap.xml`, `robots.txt`, image alt text.
6. Contact form: Netlify Forms markup by default (works when deployed on Netlify) with a `mailto:` fallback.
7. Remove the "Demo by" note. Run `node office/app/tools/design-check.js clients/<folder>/site` until it passes. Log progress, then run the `/qa` steps.

## Review gate (mandatory, before the status changes)
The builder never marks its own work done, and neither does the office manager.
1. Hand the site to `site-tester` (Agent tool, subagent_type `site-tester`) with the folder path. It runs `node office/app/tools/site-test.js clients/<folder>/site` and replies with PASS or FAIL and exact fixes.
2. On FAIL, send the report back to the builder: prompt starts with `FROM site-tester:` plus the must-fix list. The builder fixes; `site-tester` runs again. At most 3 rounds.
3. Only on PASS: update the status. If it still fails after 3 rounds, leave the status unchanged, log "review gate FAILED: <what is left>", and tell the owner honestly.
4. Keep `clients/<folder>/qa/site-test.md` as the evidence.
- Never edit the check tools in `office/app/tools/` (design-check.js, site-test.js). If a check looks wrong, report it to the office manager; changing the check to pass your own work is a serious breach.
- Write each site file with its own Write call; never put a whole site into one reply (output limit).
