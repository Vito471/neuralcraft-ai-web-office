---
description: Package the finished site, write the handover, and prepare launch steps (owner deploys)
argument-hint: "<lead-id>"
---

Deliver the site for: $ARGUMENTS

1. Check `qa/report.md` says PASS and no `[CLIENT TO PROVIDE` text remains in `site/`. If not, stop and say what's missing.
2. Check the final invoice: per `office/business.md` the final 50% is due before launch/handover. If the owner hasn't marked it paid, prepare `/invoice <id> final` and hold the zip/launch until the owner confirms payment (the owner may override).
3. Create `clients/<folder>/<id>-site.zip` from `site/` (PowerShell `Compress-Archive`).
4. `technical-writer` agent: fill `handover.md` from `templates/handover.md` (accounts in the client's name, how to edit, Google steps, image credits).
5. Launch steps for the owner (the owner does logins):
   - Netlify: drag `site/` onto https://app.netlify.com/drop or, if `npx netlify` is already logged in, `npx --yes netlify-cli deploy --dir "<site path>" --prod`; then Domain settings → add the client's domain; or transfer the site to the client's own Netlify account.
   - Or Cloudflare Pages / the client's existing host: upload the zip contents.
6. `support-responder`: draft the delivery email to the client in `clients/<folder>/delivery-email.md` (live link, handover attached, how to ask for help).
7. Set status `delivered` once the owner confirms it's live. Log it.

## Review gate (mandatory, before the status changes)
The builder never marks its own work done, and neither does the office manager.
1. Hand the site to `site-tester` (Agent tool, subagent_type `site-tester`) with the folder path. It runs `node office/app/tools/site-test.js clients/<folder>/site` and replies with PASS or FAIL and exact fixes.
2. On FAIL, send the report back to the builder: prompt starts with `FROM site-tester:` plus the must-fix list. The builder fixes; `site-tester` runs again. At most 3 rounds.
3. Only on PASS: update the status. If it still fails after 3 rounds, leave the status unchanged, log "review gate FAILED: <what is left>", and tell the owner honestly.
4. Keep `clients/<folder>/qa/site-test.md` as the evidence.
