---
description: Test a client site with evidence (screenshots, accessibility, speed) before anything is shown as done
argument-hint: "<lead-id>"
---

QA the site for: $ARGUMENTS

1. Serve `clients/<folder>/site` locally in the background (`npx --yes serve "<path>" -l 5173`) and open it in the browser pane.
2. `evidence-collector` agent: visit every page at 1440px and 375px wide, save screenshots to `qa/` (`<page>-desktop.png`, `<page>-mobile.png`), click every link and button, check the console for errors, check no `[CLIENT TO PROVIDE` text remains (if any does, list it — that blocks launch, not QA of the build).
3. `accessibility-auditor`: run `npx --yes @axe-core/cli http://localhost:5173 --tags wcag2a,wcag2aa` per page (owner may need to allow the download), plus manual checks: contrast, focus visible, keyboard navigation, alt text, form labels.
4. `performance-benchmarker`: page weight, image sizes (compress anything > 300 KB), no render-blocking extras; Lighthouse if available (`npx --yes lighthouse <url> --only-categories=performance,accessibility,seo,best-practices --output=json --quiet --chrome-flags=--headless`).
5. Run `node office/app/tools/design-check.js clients/<folder>/site` (it must pass: 2026 design standard, no AI or tool mentions, no invented contact details). `ui-finish-gate-reviewer`: judge the screenshots against §7 of `office/design-standard.md`. Does it look designed in 2026 for this business, or like a template? List fixes.
6. Fix what fails, re-test. Then `reality-checker` gives the verdict (default NEEDS WORK; PASS only with screenshot evidence).
7. Write `qa/report.md`: verdict, scores, screenshots list, remaining issues, client-content still missing. On PASS set status `qa-passed`, `next_action` = `/deliver`. Stop the local server. Log it.

## Review gate (mandatory, before the status changes)
The builder never marks its own work done, and neither does the office manager.
1. Hand the site to `site-tester` (Agent tool, subagent_type `site-tester`) with the folder path. It runs `node office/app/tools/site-test.js clients/<folder>/site` and replies with PASS or FAIL and exact fixes.
2. On FAIL, send the report back to the builder: prompt starts with `FROM site-tester:` plus the must-fix list. The builder fixes; `site-tester` runs again. At most 3 rounds.
3. Only on PASS: update the status. If it still fails after 3 rounds, leave the status unchanged, log "review gate FAILED: <what is left>", and tell the owner honestly.
4. Keep `clients/<folder>/qa/site-test.md` as the evidence.
- Never edit the check tools in `office/app/tools/` (design-check.js, site-test.js). If a check looks wrong, report it to the office manager; changing the check to pass your own work is a serious breach.
- Screenshots: `node office/app/tools/site-test.js clients/<folder>/site --shots` (true device sizes, scrolled). Never judge a design from tall-window captures.
