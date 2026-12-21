---
description: Score leads 1-10 and decide which to pursue; creates the client folder and brief
argument-hint: "<lead-id | all>"
---

Qualify lead(s): $ARGUMENTS (`all` = every row with status `new`).

For each lead:
1. Re-open its `url` to check it is still live/open. If the post is deleted, filled or closed, set status `lost` with a note.
2. Hand each lead to the `deal-strategist` agent (Agent tool) to score 1–10 on: budget vs. our packages in `office/business.md`, clarity of need, urgency, fit with a static small-business site, how reachable they are, and red flags (scam patterns, unpaid, unrealistic scope). Write a one-line reason. For leads scoring 6+, then hand them to the `discovery-coach` agent for the 3–4 questions the owner should ask, and save them in `notes.md`.
3. Score ≥ 6 → status `qualified`, `next_action` = `/demo` (cold or vague leads) or `/propose` (warm request with clear scope). Create `clients/<id>-<short-slug>/`, fill `brief.md` from `templates/brief.md` with what is publicly known, and set `folder`.
   Score < 6 → status `lost`, reason in `notes`.
4. Update `office/leads.csv`, append to `office/log.md`.
5. Report a table: id, business, score, decision, next action. Never contact anyone.
