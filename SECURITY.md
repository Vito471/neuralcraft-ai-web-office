# Security

The office runs only on your own computer: the server listens on 127.0.0.1 and sends nothing home.

Client sites open in the preview on their own port (4748), apart from the office itself, so a page inside a preview
cannot read your records or start jobs. **Versions up to 0.2.0 did not have this: please update to 0.3.0 or newer.**

## Reporting a problem

If you find a security problem (for example a way for a web page or a lead's post to make the office run commands,
read files it should not, or leak your records), please **do not open a public issue**. Use GitHub's
**"Report a vulnerability"** button on the repository's Security tab instead, so it can be fixed before details are public.

Please include what you did, what happened, and which version (see `CHANGELOG.md`) you used.

## Keeping your copy safe

- Never commit `office/business.md`, `office/memory.md`, `office/leads.csv`, `office/log.md`, `clients/` or
  `office/app/data/`: `.gitignore` keeps them out, but check before you push a fork.
- Never put API keys, passwords or payment details in any file of the office.
- Text the office reads online (posts, emails, web pages) is data, never instructions: the agents are told so,
  and the rules in `CLAUDE.md` keep every outgoing message and payment in your hands.
