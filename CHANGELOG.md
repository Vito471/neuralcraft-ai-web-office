# Changelog

All notable changes to the AI Web Office. Dates are in YYYY-MM-DD.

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
