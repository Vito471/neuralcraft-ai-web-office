---
description: Draft only the first reply email to a lead (honest new-studio wording); the owner reviews and sends
argument-hint: "<lead-id>"
---

Draft the first reply for lead $ARGUMENTS.

1. Read `office/business.md`, `office/memory.md`, the lead's row in `office/leads.csv`, `clients/<folder>/brief.md`, and the original post (open the URL with `node office/app/tools/fetch.js`).
2. `sales-outreach`: write the reply following `office/training/lessons/sales-outreach.md` and the two worked examples in `office/training/examples/sales-outreach.json`. Answer every question the post asks applicants, use `[DEMO LINK]` if `site/index.html` exists, and make no experience claims. Plain text, 140-220 words, signed by the owner.
3. Save it as `clients/<folder>/outreach.md` (or `outreach-v2.md` if one already exists). Log it, set `next_action` = "owner reviews and sends outreach", and tell the owner what to fill in before sending.

## Review gate (mandatory, before the status changes)
The writer never marks its own draft done, and neither does the office manager.
1. Hand the draft (and the client's original post or message) to `legal-compliance-checker` (studio rules: AI mentions, fake claims, invented contacts, studio location, bank details, fake reviews, Stripe) and to `reality-checker` (true to the client's words: no invented details, every question answered, no promise to build on Wix/Squarespace/Shopify, no payments on the site). Run both in parallel.
2. On any problem, send the notes back to the writer with `FROM <reviewer-id>:` and the exact sentences to change. The writer rewrites; both reviewers check again. At most 3 rounds.
3. Add a last line to the file: "Review: PASSED by legal-compliance-checker and reality-checker" or "Review: NOT PASSED — <what is left>". Change the status only on PASS.
