---
description: Check a launched site from the outside — SSL, https redirect, security headers, private files, every page, tested version and backup
argument-hint: "<lead-id> <live address>"
---

Check the live site for: $ARGUMENTS

1. Only check sites we built or were asked to look after. The tool only opens normal pages and a few file names that must not exist; never go further than that (no logins, no guessing, no attack tools).
2. `site-tester` runs `node office/app/tools/live-check.js <address> --client clients/<folder>`. It writes `qa/live-check.md` and remembers the address in `live.json`.
3. On FAIL: say in plain words what is wrong and who fixes it. The files are ours (`frontend-developer`); SSL, "Force HTTPS", www and DNS are settings at the host or domain, so write the exact steps for the owner or client. Then check again.
4. Ask the owner to send one real message through the live form and confirm it arrived: no tool can prove that.
5. Status becomes `delivered` only when the live check says PASS. Log it.

Later: `node office/app/tools/live-check.js --all` checks every launched site again (certificates run out quietly).
