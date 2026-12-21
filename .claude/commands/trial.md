---
description: Do a free trial task for a lead (e.g. optimise one article + prioritise their SEO audit) so they can judge our work
argument-hint: "<lead-id>"
---

Free trial for lead $ARGUMENTS. Its purpose: the lead judges our real work, because the studio is new with no track record to show.

1. Read `office/business.md`, `office/memory.md`, the lead's row in `office/leads.csv`, and `clients/<folder>/brief.md`, `outreach.md` and `notes.md`. The material the lead sent (article text, audit export, screenshots) is saved by the owner in `clients/<folder>/trial/input/`. If that folder is empty, stop and tell the owner exactly what to save there.
2. `content-creator` + `seo-specialist` (in parallel where possible):
   - **Article:** format and optimise the article without changing its legal or factual meaning. Use one H1 and a clean H2/H3 structure, short paragraphs, 3–5 internal-link suggestions (marked `[LINK: page to choose]` when their site map is unknown), image and alt-text suggestions, a meta title (≤ 60 characters) and a meta description (≤ 155 characters). Save it as `trial/article-optimised.html` (ready to paste into the WordPress code editor) and `trial/article-notes.md` (what changed and why).
   - **Audit:** read their Ahrefs or SEMrush export and write `trial/audit-priorities.md`: the top 10 fixes ranked by impact and effort, each with what it is, why it matters and how to fix it in WordPress. Use only issues that appear in their export; never invent numbers.
3. `analytics-reporter`: a one-page `trial/summary.md` written for the client, in plain English.
4. `sales-outreach`: draft the reply to send with the trial (`trial/reply.md`). Keep it short, link the files, and propose the next step (month-to-month, price from `pricing-analyst`). Signed by the owner; no AI or tool mentions.
5. Run `node office/app/tools/design-check.js` only if a site was changed. Log it, set `next_action` = "owner sends trial", and tell the owner which files to attach and send from their own Gmail.

Hard rules: the owner sends everything; never log in to the client's WordPress or SEO tools; no invented results; no AI or tool mentions in anything the client sees.

## Review gate (mandatory, before the status changes)
The writer never marks its own draft done, and neither does the office manager.
1. Hand the draft (and the client's original post or message) to `legal-compliance-checker` (studio rules: AI mentions, fake claims, invented contacts, studio location, bank details, fake reviews, Stripe) and to `reality-checker` (true to the client's words: no invented details, every question answered, no promise to build on Wix/Squarespace/Shopify, no payments on the site). Run both in parallel.
2. On any problem, send the notes back to the writer with `FROM <reviewer-id>:` and the exact sentences to change. The writer rewrites; both reviewers check again. At most 3 rounds.
3. Add a last line to the file: "Review: PASSED by legal-compliance-checker and reality-checker" or "Review: NOT PASSED — <what is left>". Change the status only on PASS.
