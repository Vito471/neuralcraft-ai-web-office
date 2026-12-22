---
description: Last gate before launch — security check, security headers, full site test with the headers on, and a restore-tested backup
argument-hint: "<lead-id>"
---

Security check before launch for: $ARGUMENTS

1. `site-tester` runs `node office/app/tools/security-check.js clients/<folder>/site --write --launch`. It looks for secrets, private files, unsafe forms, foreign scripts and leftovers, and writes the security headers (`site/_headers` for Netlify and Cloudflare Pages, `hosting/.htaccess` for Apache or cPanel hosts).
2. `site-tester` runs `node office/app/tools/site-test.js clients/<folder>/site` again: it opens every page with those headers on.
3. On FAIL: `FROM site-tester:` plus the must-fix list goes to `frontend-developer`. At most 3 rounds. Never loosen or delete a header to make a test pass without telling the owner why.
4. On PASS: `node office/app/tools/backup.js clients/<folder>`. It zips the site, unpacks it again and compares every file.
5. Write `clients/<folder>/qa/security.md`, log it, and tell the owner honestly: ready to launch or not. If a secret was found, say what kind and where, never the secret itself, and that its owner must replace it.
