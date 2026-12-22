# Changelog

All notable changes to the AI Web Office. Dates are in YYYY-MM-DD.

## Unreleased

Fixed
- **Office report** (`/office`) in free mode: the local model could make up the numbers. Code now counts everything from the
  lead tracker, the log and the invoice files. It takes about a second and works without the local model.
  In a terminal: `node office/app/report.js`.

## 0.3.0 — 2026-12-22

**Security: please update from 0.2.0 or older.** In those versions a harmful page opened in the website preview could
read the office's records and start jobs. Previews now run on their own port (4748), and the office refuses requests
that come from any other page or address. If you cannot update yet, only preview sites you trust.

New
- `/security <id>`: the last gate before launch. It looks for secrets, private files, unsafe forms, risky scripts and
  leftover placeholders, writes security headers for the common hosts, tests every page with those headers on, and
  makes a backup that is unpacked again and compared.
- `/live-check <id> <address>`: checks a launched site from the outside: certificate, https, headers, private files,
  every page, mail records, and whether the live files are the tested ones. `--all` checks every launched site.
- Both run without any model. Buttons for them are on each lead's card in the app.
- New sites get a spam trap in the contact form and their own "page not found" page.

Fixed
- A malformed web address could stop the office server and lose the running job.
- **Stop** now ends a full site build after its current step and leaves the old site alone.
- Desks no longer show "working" long after a job has ended.
- `restart-server.cmd` also restarts an office that was started with `npm start`.
- Clear messages when the command-line tool or the local model is missing.
- Small contact pages no longer get the form twice.
- Links on leads open only if they are web links.

Changed
- The worked examples and tests in `office/training/` use made-up posts and businesses only.
- `START-HERE.md` is rewritten for the current office.

## 0.2.0 — 2026-12-22

- Full site builds in free mode: `/build <id>` on the local model now runs step by step. The ux-architect plans the
  pages, the ui-designer picks colour, type and pattern, the content-creator writes each section, the compliance and
  reality checkers review the words, and code assembles the site. A design check, a new content check (empty sections,
  leftover markers, repeated sentences) and the site tester grade it, with repair rounds when the test fails.
- An earlier site in the client folder is kept in `site-before-build/` when a new build replaces it.
- An exam for every agent: 21 new ones, with code-checked answers.
- Fixed: the README said 32 specialist agents; there are 31, plus the office manager.

## 0.1.0 — 2026-12-22 (first public preview, work in progress)

- 3D office on a Manhattan floor over Central Park: walking, nine department rooms, live hand-offs between agents,
  floor plan, day and night light, office music from your own files.
- The full pipeline from finding leads to the invoice: 12 commands (`/find-leads` to `/invoice`).
- 31 specialist agents with the studio's rules built in.
- Free local brain (Ollama, `office-brain`) with an optional cloud brain.
- Review gates: code checks, compliance checker, reality checker, and a site tester in a real browser.
- Training: lessons, worked examples, per-agent tests and an end-to-end marketplace exam.
- First-run setup (`npm run setup`), fresh records for every new copy, studio details read from one file.
- Launchers: `Start AI Office.cmd` (Windows) and `start.sh` (macOS, Linux), plus npm scripts.
