---
description: Show the office dashboard — pipeline counts, what needs the owner today, money in and outstanding
---

Give the owner a short status of the office.

1. Run `node office/app/report.js`. It counts everything from `office/leads.csv`, `office/log.md` and the invoice files. Use its numbers as they are: never count or estimate them yourself.
2. Hand that report to the `project-shepherd` agent (Agent tool) to add at most three sentences of advice, true to the report. Then show the owner the report with the advice. It covers:
   - Pipeline counts by status.
   - **Waiting on you** (the owner): messages to review/send, replies to paste in, payments to confirm, business.md fields still empty, launches to do. Oldest first, each with the exact file and action.
   - **Claude can do next**: leads to qualify, demos to build, QA to run — with the command to type.
   - Money: invoices sent and unpaid (amount, days outstanding), paid this month.
   - Stale items: `sent` with no reply after 5 days → suggest one follow-up; anything untouched for 14 days → suggest `lost`.
3. Keep it to one screen. Don't change any files except appending one line to `office/log.md`.
