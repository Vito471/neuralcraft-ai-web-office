---
description: Package the finished site, write the handover, and prepare launch steps (owner deploys)
argument-hint: "<lead-id>"
---

Deliver the site for: $ARGUMENTS

1. Check `qa/report.md` says PASS and no `[CLIENT TO PROVIDE` text remains in `site/`. If not, stop and say what's missing.
2. Check the final invoice: per `office/business.md` the final 50% is due before launch/handover. If the owner hasn't marked it paid, prepare `/invoice <id> final` and hold the zip/launch until the owner confirms payment (the owner may override).
3. Run `/security <id>`: security check, security headers, the full site test with the headers on, and a restore-tested backup. Stop unless it says READY TO LAUNCH. The zip for the client is a copy of the newest one in `backups/`, saved as `clients/<folder>/<id>-site.zip`.
4. `technical-writer` agent: fill `handover.md` from `templates/handover.md` (accounts in the client's name, how to edit, Google steps, image credits).
5. Launch steps for the owner (the owner does logins):
   - Netlify: drag `site/` onto https://app.netlify.com/drop or, if `npx netlify` is already logged in, `npx --yes netlify-cli deploy --dir "<site path>" --prod`; then Domain settings → add the client's domain; or transfer the site to the client's own Netlify account.
   - Or Cloudflare Pages: upload the zip contents. `_headers` in the site folder works on both.
   - Or the client's existing Apache / cPanel host: upload the zip contents, then copy `hosting/.htaccess` into `public_html` (add to the one that is there, never replace it). Turn on the free SSL certificate (AutoSSL / Let's Encrypt).
   - At the domain: add the address with and without www. Two-step login on the hosting and domain accounts.
   - Right after launch: `/live-check <id> <live address>`. Fix every must-fix and run it again. Then the owner sends one real message through the form and confirms it arrived.
6. `support-responder`: draft the delivery email to the client in `clients/<folder>/delivery-email.md` (live link, handover attached, how to ask for help).
7. Set status `delivered` once `/live-check` says PASS and the owner confirms the form message arrived. Log it.

## Review gate (mandatory, before the status changes)
The builder never marks its own work done, and neither does the office manager.
1. Hand the site to `site-tester` (Agent tool, subagent_type `site-tester`) with the folder path. It runs `node office/app/tools/site-test.js clients/<folder>/site` and replies with PASS or FAIL and exact fixes.
2. On FAIL, send the report back to the builder: prompt starts with `FROM site-tester:` plus the must-fix list. The builder fixes; `site-tester` runs again. At most 3 rounds.
3. Only on PASS: update the status. If it still fails after 3 rounds, leave the status unchanged, log "review gate FAILED: <what is left>", and tell the owner honestly.
4. Keep `clients/<folder>/qa/site-test.md` as the evidence.
