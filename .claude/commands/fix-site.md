---
description: Repair an existing client website (broken layout, links, buttons, pictures, text) without changing anything else
argument-hint: "<lead-id>"
---

Fix the client's site for: $ARGUMENTS

The folder is `clients/<folder>/`. `site/` is the copy we repair. `site-original/` is the client's site as it arrived: never edit it.

1. Read `brief.md`. If `site-original/` is missing, copy `site/` to `site-original/` first.
2. Hand the folder to `site-tester`. It runs `node office/app/tools/site-test.js clients/<folder>/site` and replies with the must-fix list.
3. Hand the list to `frontend-developer`. Start the prompt with `FROM site-tester:`. Give the path of `qa/site-test.md` and copy the must-fix lines word for word. Don't add your own guesses about the cause. Add this rule: "Repair, never delete. Keep the design, the words, the pictures and the links. Touch only what the list names."
4. Hand it back to `site-tester` with `FROM frontend-developer:`. It tests again and compares every page with `site-original/`.
   A verdict counts only when the tester ran after the last change. Never reuse an older report or an earlier message.
5. On FAIL, repeat steps 3 and 4 with the new list, at most 3 rounds.
6. Report: the last verdict from `qa/site-test.md`, what was repaired, and what is left. If it still fails, say so. Add one line to `office/log.md`.

Never edit the check tools in `office/app/tools/`.
