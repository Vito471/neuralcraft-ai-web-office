---
description: Create a deposit or final invoice for a client (owner sends it; owner marks it paid)
argument-hint: "<lead-id> <deposit|final|paid>"
---

Invoice action: $ARGUMENTS

- `deposit` / `final`:
  1. Read `office/business.md` (identity, currency, registration number, payment method) and the client's `proposal.md` for the total. If the payment method or name is still a `[...]` placeholder, stop and ask the owner to fill it in.
  2. Invoice number = `INV-<YYYY>-<NNN>`, continuing from the highest number found in any `clients/*/invoice-*.md`.
  3. `finance-tracker` agent: fill `templates/invoice.md` → `clients/<folder>/invoice-<n>.md` (deposit = 50% of total; final = total − deposit received). Also export a PDF if possible (owner may prefer to send the PDF).
  4. Append to `notes.md` and `office/log.md`. Tell the owner the invoice is ready to send. Never send it, never touch payment accounts.
- `paid`: the owner is confirming a payment arrived. Ask which invoice if unclear, mark it `PAID <date>` at the top of the invoice file, log it, and if it was the final invoice set lead status `paid`.

## Review gate (mandatory, before the status changes)
The writer never marks its own draft done, and neither does the office manager.
1. Hand the draft (and the client's original post or message) to `legal-compliance-checker` (studio rules: AI mentions, fake claims, invented contacts, studio location, bank details, fake reviews, Stripe) and to `reality-checker` (true to the client's words: no invented details, every question answered, no promise to build on Wix/Squarespace/Shopify, no payments on the site). Run both in parallel.
2. On any problem, send the notes back to the writer with `FROM <reviewer-id>:` and the exact sentences to change. The writer rewrites; both reviewers check again. At most 3 rounds.
3. Add a last line to the file: "Review: PASSED by legal-compliance-checker and reality-checker" or "Review: NOT PASSED — <what is left>". Change the status only on PASS.
