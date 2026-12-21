---
description: Draft the outreach message and proposal for a lead (owner reviews and sends)
argument-hint: "<lead-id> [demo URL]"
---

Draft outreach + proposal for: $ARGUMENTS

1. Read `office/business.md` (packages, prices, signature, payment terms), the lead row, `brief.md`, and any demo in `site/`. If business.md still has `[...]` placeholders for name, prices or signature, stop and ask the owner to fill them first.
2. `proposal-strategist` agent: write `clients/<folder>/proposal.md` from `templates/proposal.md` — pick the right package, use the client's own words, real timeline, exact prices from business.md. No invented stats, testimonials or portfolio.
3. `sales-outreach` agent: write `clients/<folder>/outreach.md` from `templates/outreach.md` for the right channel (reply to their post, email, or contact form). Short, specific, no hype; include the demo link if one was given; include the opt-out line for cold email.
4. Set status `proposal-ready`, `next_action` = "owner sends outreach.md". Log it.
5. Show the owner the outreach text in full so they can copy it, and say exactly where to send it. If the owner asks, create a **Gmail draft** (never send). When the owner says it was sent, set status `sent` and log the date.

## Review gate (mandatory, before the status changes)
The writer never marks its own draft done, and neither does the office manager.
1. Hand the draft (and the client's original post or message) to `legal-compliance-checker` (studio rules: AI mentions, fake claims, invented contacts, studio location, bank details, fake reviews, Stripe) and to `reality-checker` (true to the client's words: no invented details, every question answered, no promise to build on Wix/Squarespace/Shopify, no payments on the site). Run both in parallel.
2. On any problem, send the notes back to the writer with `FROM <reviewer-id>:` and the exact sentences to change. The writer rewrites; both reviewers check again. At most 3 rounds.
3. Add a last line to the file: "Review: PASSED by legal-compliance-checker and reality-checker" or "Review: NOT PASSED — <what is left>". Change the status only on PASS.
