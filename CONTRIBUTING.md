# Contributing

Thank you for helping improve the AI Web Office. Improvements come back to the main project through
issues and pull requests on GitHub. Nothing is ever sent automatically: you choose what to share.

## Ways to help

- **Report a problem:** open an issue with the "Bug report" template.
- **Suggest or share an improvement:** open an issue with the "Improvement" template, for example a better
  agent rule, a new training lesson, a fix to a check, or a new pipeline step.
- **Send a pull request:** fork the repository, make your change on a branch, and open a pull request.

## Before you send anything

- **Never include your private records:** `office/business.md`, `office/memory.md`, `office/leads.csv`,
  `office/log.md`, `clients/`, `office/app/data/`, music, API keys or tokens. `.gitignore` keeps most of these out;
  please check your diff anyway.
- Write training lessons, examples and tests with made-up businesses. Use the placeholders
  `{{OWNER_NAME}}`, `{{STUDIO}}`, `{{OWNER_EMAIL}}`, `{{LANGUAGES}}` and `{{TAGLINE}}` instead of real names:
  the app fills them in from each user's `office/business.md`.
- Keep the hard rules in `CLAUDE.md`: the owner sends every message, no money handling, no logins on the
  owner's behalf, no invented claims, no AI tool names in client-facing work.
- If you improve an agent's training, run `node office/app/train.js <agent-id>` and mention the before and
  after scores in the pull request.

## Licence of contributions

The project is licensed under AGPL-3.0 (see `LICENSE` and `NOTICE.md`). By sending a contribution
(a pull request, a patch, or code or text posted in an issue), you agree that:

1. your contribution is published under AGPL-3.0;
2. you give the project owner a permanent, worldwide, royalty-free right to use your contribution and to
   relicense it under any other terms, including a fully permissive open-source licence or a commercial
   licence, for example if the project is later made fully open or sold;
3. you wrote it yourself, or you have the right to give it on these terms.

You keep the copyright in your own work. If you do not agree, please open an issue to discuss the idea instead
of sending code.
