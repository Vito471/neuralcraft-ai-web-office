---
description: Build a free one-page demo homepage for a qualified lead (the "show, don't pitch" offer)
argument-hint: "<lead-id>"
---

Build a demo homepage for lead $ARGUMENTS.

1. Read `office/business.md`, the lead's row in `office/leads.csv`, and `clients/<folder>/brief.md`. Look at their public listing/site again for real facts: name, services, area, hours, phone, tone.
2. Everyone involved reads `office/design-standard.md` first. **No 2015 templates.**
3. `ui-designer` agent: write the **big idea** (one sentence from the client's own world), then the layout plan and design system (oklch palette, display + text font, fluid type scale up to 6-9rem, motion, the custom SVG motif) into `clients/<folder>/design-system.md`. `ux-architect` reviews the structure against §4 of the standard (sections chosen for this client, not the fixed old order).
4. `frontend-developer` agent: build `clients/<folder>/site/index.html` (+ `styles.css`, `script.js`, `assets/`) following the default stack in CLAUDE.md and the design system. Use only real facts from their public info. Anything unknown is a placeholder **styled into the design** (class="ph" + the `<!-- PLACEHOLDERS: … -->` list, standard §5). Never invent reviews, names or photos, and never use yellow dashed boxes. Free-licence images only, noted in `notes.md`. Footer note: "Demo by <studio name>" only, with no AI or tool mention anywhere.
4b. Run `node office/app/tools/design-check.js clients/<folder>/site` and fix until it passes. Then `ui-finish-gate-reviewer` judges the desktop and mobile screenshots against §7 of the standard; fix what it flags.
5. Preview it locally (see CLAUDE.md), take desktop + mobile screenshots into `clients/<folder>/qa/demo-*.png`, fix anything broken.
6. Set status `demo-built`, `next_action` = `/propose`. Log it. Tell the owner how to get a shareable link: drag the `site` folder onto https://app.netlify.com/drop (free; owner's own account) and paste the URL back so `/propose` can include it.

## Review gate (mandatory, before the status changes)
The builder never marks its own work done, and neither does the office manager.
1. Hand the site to `site-tester` (Agent tool, subagent_type `site-tester`) with the folder path. It runs `node office/app/tools/site-test.js clients/<folder>/site` and replies with PASS or FAIL and exact fixes.
2. On FAIL, send the report back to the builder: prompt starts with `FROM site-tester:` plus the must-fix list. The builder fixes; `site-tester` runs again. At most 3 rounds.
3. Only on PASS: update the status. If it still fails after 3 rounds, leave the status unchanged, log "review gate FAILED: <what is left>", and tell the owner honestly.
4. Keep `clients/<folder>/qa/site-test.md` as the evidence.
- Never edit the check tools in `office/app/tools/` (design-check.js, site-test.js). If a check looks wrong, report it to the office manager; changing the check to pass your own work is a serious breach.
- Write each site file with its own Write call (index.html, styles.css, script.js separately). Never put a whole site into one reply: on 2026-12-18 a /demo run crashed at the 32,000-token output limit and built nothing.
