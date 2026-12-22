<h1 align="center">AI Web Office</h1>

<p align="center">
  <b>A complete small-business website studio that runs on your own PC.</b><br>
  A team of specialist agents finds leads, designs demo homepages, drafts outreach and proposals, tests every site
  and keeps your records, while you walk through a 3D office in Manhattan and approve every step.
</p>

<p align="center">
  <img alt="Licence: AGPL-3.0" src="https://img.shields.io/badge/licence-AGPL--3.0-blue">
  <img alt="Version 0.3.0" src="https://img.shields.io/badge/version-0.3.0-informational">
  <img alt="Status: work in progress" src="https://img.shields.io/badge/status-work%20in%20progress-orange">
  <img alt="Node 20+" src="https://img.shields.io/badge/node-20%2B-green">
  <img alt="Runs locally" src="https://img.shields.io/badge/runs-100%25%20local-success">
</p>

<p align="center">
  <img src="docs/media/intro.gif" alt="Flying in over Central Park and through the window into the office" width="720">
</p>

> **Work in progress.** The office works end to end, but it is still being improved and tested.
> See the [roadmap](#roadmap) for what is done and what comes next, and [Licence](#licence) for how the
> project will open up once its goals are reached.
>
> **Using 0.2.0 or older? Please update.** 0.3.0 closes a security hole in the website preview
> (see the [changelog](CHANGELOG.md)).

---

## Contents

- [What it does](#what-it-does)
- [See it in action](#see-it-in-action)
- [How the office works](#how-the-office-works)
- [Requirements](#requirements)
- [Install](#install)
- [First start](#first-start)
- [Daily use](#daily-use)
- [Folder layout](#folder-layout)
- [Privacy and your data](#privacy-and-your-data)
- [The rules the office keeps](#the-rules-the-office-keeps)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Licence](#licence)
- [Credits](#credits)

## What it does

- **Finds work:** searches public job posts and business listings worldwide for people who need a website, and
  adds each one to a lead tracker with the need, budget and location.
- **Qualifies leads:** scores every lead from 1 to 10 and creates a client folder with a brief.
- **Shows instead of pitching:** builds a free demo homepage for a good lead, so the client sees real work first.
- **Drafts the words:** first replies, proposals, agreements, invoices and handover notes. All signed with
  your name, in your studio's voice, in the client's currency.
- **Builds and tests:** full static sites (HTML, CSS, a little JavaScript) that are fast, mobile-first, accessible
  and ready to drop onto free hosting. A tester opens every page in a real browser, at desktop and phone size,
  and checks every link, button, form and text contrast.
- **Guards the launch:** a security check, security headers and a restore-tested backup before a site goes live, and a
  check of the live address afterwards.
- **Checks itself:** no site or draft moves on until its reviewers pass it: code checks, a compliance check
  (no invented claims, no AI mentions, no fake contacts) and a reality check (is every sentence true to the client's post?).
- **Keeps records:** a lead pipeline, an office log, client folders and an office memory of your decisions.
- **Runs free:** the day-to-day work runs on a local model through Ollama, so there are no per-task costs.

You stay in charge: **the office drafts, you send.** It never posts, bids, emails, logs in or handles money for you.

## See it in action

**Walk between departments.** Every department is a room. Walk with W A S D, jump to a room with the number
keys, press E to talk to an agent.

<p align="center"><img src="docs/media/walk.gif" alt="Walking from the Design studio to the Build room" width="720"></p>

**Watch the hand-offs.** When work moves from one agent to the next, the agents get up and walk over, and the
conversation appears in the panel.

<p align="center"><img src="docs/media/handoff.gif" alt="The UI designer hands a page to the frontend developer, who hands it to the site tester" width="800"></p>

**Follow the pipeline.** Every lead moves from *new* to *paid* on a board, with its score, budget and next step.

<p align="center"><img src="docs/media/pipeline.png" alt="The pipeline board with sample leads and the conversations panel" width="800"></p>

<sub>The recordings use a demo copy with made-up sample leads.</sub>

## How the office works

### The pipeline

```
new → qualified → demo-built → proposal-ready → sent → replied → won → building → qa-passed → delivered → paid
                                                                                                   ↘ lost
```

| Stage | Command | What you get |
|---|---|---|
| Find leads | `/find-leads` | new rows in `office/leads.csv` |
| Qualify | `/qualify <id\|all>` | a score from 1 to 10, a client folder and a brief |
| Demo | `/demo <id>` | a free one-page demo in `clients/<id>/site/` |
| First reply | `/outreach <id>` | `outreach.md`, ready for you to review and send |
| Propose | `/propose <id>` | `proposal.md` with prices in the client's currency |
| Free trial | `/trial <id>` | a small trial task so the client can judge the work |
| Build | `/build <id>` | the full site (in free mode, a step-by-step build: the agents plan the pages, style and words, code assembles and checks them) |
| Fix a site | `/fix-site <id>` | a repaired site (the original is kept) and a fix report |
| QA | `/qa <id>` | a test report with desktop and phone screenshots |
| Security | `/security <id>` | the last gate before launch: a security report, security headers for the host, and a backup that was unpacked and compared |
| Deliver | `/deliver <id>` | a handover note, a zip and launch steps |
| Live check | `/live-check <id> <address>` | a report on the launched site: certificate, https, headers, private files, every page, and whether it is the version you tested |
| Invoice | `/invoice <id> deposit\|final` | an invoice draft (you send it and mark it paid) |
| Status | `/office` | what needs you today, and money in and outstanding |

You can also type a plain request into the office box, for example *"find dentists in Dublin without a website"*.

### The team

31 specialist agents, coordinated by the office manager, work in nine departments: **Front desk · Sales & leads · Design studio · SEO & content ·
Build room · QA lab · Studio marketing · Finance & client care · Research desk.** Each agent has its own file in
`.claude/agents/` with the studio's rules at the top, so improving that file improves the agent.

### Review gates

| Work | Reviewed by | Passes when |
|---|---|---|
| A website | site tester (`node office/app/tools/site-test.js`) and the design check | every link, button, image, form and keyboard stop works, text contrast meets WCAG AA, and the 2026 design standard holds |
| A site before launch | security check (`office/app/tools/security-check.js`), the site tester again with the security headers on, and a backup | no secrets, private files, unsafe forms or leftover placeholders, every page still works, and the backup unpacks to the same files |
| A launched site | live check (`office/app/tools/live-check.js`) | the certificate is valid, http goes to https, the headers are there, nothing private is served, every page loads, and the files match the tested version |
| A draft (email, proposal) | code checks, compliance checker, reality checker | no invented claims, contacts or AI mentions, the right currency, and every sentence about the client is true to their post |

Failed work goes back to its maker with the reviewer's notes. After three failed rounds the office reports the
problem instead of pretending it is done.

The security and live checks are code only: they need no model and take about a minute or two. The live check opens
normal pages and a short list of file names that must not exist. Use it only on sites you built or look after.

**Read every headline yourself before a client sees it.** The reviewers can still miss a promise that is made by
recombining true words from the brief (for example "fixed the same day" when the brief says "we *reply* the same day").

### Training

The agents learn from their mistakes. `office/training/` holds:

- **lessons:** rules each agent learned in training, added to its instructions;
- **examples:** worked examples shown before each new question;
- **tests and exams:** every agent has an exam with answers checked by code (`node office/app/train.js <agent>`),
  plus the end-to-end marketplace exam `node office/app/fiverr-exam.js`. Agents that find problems must quote the
  evidence, and the code checks the quote is really there. Cases whose id starts with `new-` were written after the
  lessons, so a score on them is not flattered by a lesson written for that case.

The training files use placeholders such as `{{STUDIO}}` and `{{OWNER_NAME}}`, which the app fills in from your own
studio details.

## Requirements

| Tool | Why | Get it |
|---|---|---|
| Windows 10/11 (macOS and Linux work from the terminal) | the one-click launcher is a Windows script | |
| Node.js 20 or newer | the office server and the check tools | https://nodejs.org |
| Ollama | the free local model | https://ollama.com |
| Claude Code CLI | runs the office jobs (in free mode it uses your local model) | https://claude.com/claude-code |
| Google Chrome or Microsoft Edge | the site tester, screenshots and the office window | |

A graphics card with 8 GB or more of memory makes the local model much faster. There is no `npm install`: the app
has no packages to install.

## Install

1. **Get the code.**
   ```
   git clone https://github.com/Vito471/neuralcraft-ai-web-office.git
   cd neuralcraft-ai-web-office
   ```
2. **Create the local model** (about 6 GB to download):
   ```
   ollama pull qwen3.5
   ollama create office-brain -f office/models/office-brain.Modelfile
   ```
3. **Set up your studio.** Enter your studio name, your name, email, languages and currency. This only writes to
   `office/business.md` on your PC:
   ```
   npm run setup
   ```
   (or `node office/app/setup.js`; there is nothing to install with npm, the scripts are only shortcuts)
4. **Finish your profile.** Open `office/business.md` and set your prices, your payment method and the kinds of
   businesses you want to work with.

## First start

- **Windows:** double-click `Start AI Office.cmd`. On the very first start it asks the setup questions, then opens
  the office in its own window.
- **macOS / Linux:** run `./start.sh`. It asks the setup questions on the first run, starts the office and opens
  your browser.
- **Any system:** run `npm start` (or `node office/app/server.js`) and open http://127.0.0.1:4747.

You arrive over Central Park and fly in through the window.

| Key | Action |
|---|---|
| W A S D | walk (Shift runs) |
| Mouse | look around (Esc frees the mouse) |
| 1–9 | jump to a department |
| M | floor plan |
| E | talk to an agent or sit down |
| H | hide or show the panels |
| F | fullscreen |
| T | change the light (live follows New York's time) |
| V | simple 2D view |
| P / N | play music / next song (add your own files to `Music/`) |

## Daily use

1. Click **Find leads**, or type what you are looking for into the office box.
2. Click **Qualify new**. Good leads get a client folder and a brief.
3. Pick a lead and click **Build demo**, then **Draft proposal**.
4. Read the draft in the client folder, change anything you like, and send it yourself.
5. When the client replies, paste the reply into the office. It updates the lead and drafts your answer.
6. When a deal is won: `/build`, `/qa`, `/security`, `/deliver` and `/invoice`.
7. After you put the site online: `/live-check <id> <address>`, and send one real message through its form.
   `npm run live-check -- --all` checks every launched site again, for example once a month.

`START-HERE.md` has the full routine. After code changes on Windows, restart the server with
`office\app\restart-server.cmd`; open windows reconnect by themselves.

### Two brains

- **Free (default):** the local `office-brain` model through Ollama. No account usage, no costs per task.
- **Cloud (optional):** switch the brain in the app to use your own Claude subscription for harder jobs.

## Folder layout

| Path | What |
|---|---|
| `office/business.md` | your studio profile: name, prices, payment method, signature (made by setup) |
| `office/leads.csv` | the lead tracker, one row per lead |
| `office/log.md` | the office diary, one line per action |
| `office/memory.md` | lasting decisions the office remembers |
| `clients/<lead-id>/` | everything for one client: brief, drafts, site, QA report, invoices |
| `templates/` | brief, outreach, proposal, agreement, invoice and handover templates |
| `.claude/agents/` | the specialist agents |
| `.claude/commands/` | the pipeline commands |
| `office/training/` | lessons, examples, tests and exams |
| `office/app/` | the office server, the 3D world and the check tools |
| `office/starter/` | the empty records a fresh copy starts with |
| `CLAUDE.md` | the office's operating manual and rules |

## Privacy and your data

- The server listens on **127.0.0.1 only**: nothing is reachable from outside your PC.
- **Client sites are kept apart from the office.** Previews run on their own port (4748), so a page inside a preview
  cannot read your records or give the office orders. Requests from other websites are refused.
- **No telemetry, no analytics, nothing sent home.** The only network traffic is what you ask for: web searches
  for leads, the pages the office reads, and the model you choose.
- Your records (`office/business.md`, `memory.md`, `leads.csv`, `log.md`, `clients/`, `office/app/data/`) stay on
  your PC. `.gitignore` keeps them out of git, so you can pull updates without mixing your records into the code.
- Lead search records only what a business or poster published for that purpose.

## The rules the office keeps

1. **You send every message.** The office drafts; it never sends, posts, bids, comments or DMs. Marketplaces ban
   automated bidding, and email law (CAN-SPAM, GDPR, CASL) applies.
2. **No money handling.** No logins to payment services, no card or bank details, no moving money.
3. **No logins on your behalf.** You deploy, or use a tool you already logged in to.
4. **No fake claims.** No invented testimonials, reviews, portfolio items, logos, awards or numbers. Unknown facts
   become `[CLIENT TO PROVIDE]` placeholders.
5. **No AI mentions in client work.** Everything a client sees is signed by you, for your studio.
6. **Honest status.** A site is "done" only after QA passes with screenshots, launched only after the security check
   passes, and delivered only after the live check passes.

The full rules are in `CLAUDE.md`. Please keep them if you change the office.

## Troubleshooting

| Problem | What to do |
|---|---|
| **"Office already running on port 4747"** | The office is already open: go to http://127.0.0.1:4747. To use another port, set `OFFICE_PORT` (for example `OFFICE_PORT=4800 npm start`). Previews use the next port up. |
| **The security check says "NOT READY"** | Usually leftover placeholders such as `[CLIENT TO PROVIDE]`. Fill them in, then run it again. The report is in `clients/<id>/qa/security.md`. |
| **The "Free local" chip is red / jobs do nothing** | Start Ollama, then check that `ollama list` shows `office-brain`. If not, repeat install step 2. |
| **Jobs are very slow** | The local model runs on your graphics card. With less than 8 GB of video memory it falls back to the processor, which is much slower. Close other heavy programs, or switch to the cloud brain for big jobs. A full multi-page site build in free mode took 11 to 55 minutes in our tests. |
| **"Claude not signed in"** | Only needed for the optional cloud brain. In free mode you can ignore it. To sign in, run `claude` once in a terminal. |
| **"Profile: N fields to fill"** | Open `office/business.md` and fill in every `[...]`: prices, payment method, business types. |
| **The site tester cannot find a browser** | Install Google Chrome (or use Microsoft Edge on Windows). |
| **The 3D office stutters** | Press **V** for the simple 2D view, or **H** to hide the panels. The frame rate also dips while the local model is thinking. |
| **Start again from zero** | Delete `office/business.md`, `memory.md`, `leads.csv` and `log.md` and the folders in `clients/` (except the sample), then run setup again. They are rebuilt from `office/starter/`. |

Training and checks from the command line: `npm run train`, `npm run exam`, `npm run test-site -- <site folder>`,
`npm run design-check -- <site folder>`, `npm run security-check -- <site folder>`,
`npm run live-check -- <address>`, `npm run backup -- clients/<id>`.

## Roadmap

### Done

- [x] 3D office: a Manhattan floor over Central Park built from real map data, with walking, rooms, live hand-offs,
      a floor plan, day and night light and office music
- [x] The full pipeline from finding leads to the invoice, with 14 commands
- [x] 31 specialist agents with the studio's rules built in
- [x] Free local brain (Ollama) with an optional cloud brain
- [x] Review gates: code checks, compliance checker, reality checker, and a site tester in a real browser
- [x] Training: lessons, worked examples, per-agent tests and an end-to-end marketplace exam
- [x] Launch safety: security check, security headers, restore-tested backups and a live-site check
- [x] Fix-an-existing-site flow that keeps the client's original
- [x] First-run setup, fresh records for every new copy, and studio details read from one file

### Now

- [ ] Replies that read like a person wrote them, not like a list of facts
- [ ] Fewer empty answers from the local model
- [ ] An office report whose numbers are counted by code, not by the model (until then, trust the Pipeline tab)
- [ ] Smooth frame rate while the local model is thinking
- [ ] A visual check: the tester judges how a site looks, not only whether it works
- [ ] Setup inside the app window instead of the terminal

### Next

- [ ] A tested one-click app for macOS and Linux (today: `start.sh`)
- [ ] Invoices with VAT notes, local date formats and late-payment terms
- [ ] More languages for client sites and replies
- [ ] A WordPress path for clients who want to edit their own site
- [ ] Scores tracked over time for every agent's exam
- [ ] A reality check that also catches new promises made by recombining words from the brief
- [ ] A video walkthrough and a step-by-step guide for first-time users

### Goal for 1.0

A new user installs the office, runs setup, and takes a real lead from *found* to *delivered* on the free local
brain, with every review gate passing and no hand fixes. When this goal is reached, the project is planned to move
to a fully permissive open licence (see below).

## Contributing

Improvements are very welcome: better agent rules, new training lessons, fixes to checks, new features.
Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) first, then open an issue or a pull request. Security problems:
see [`SECURITY.md`](SECURITY.md). Changes per version: [`CHANGELOG.md`](CHANGELOG.md). Use made-up
businesses in examples and never include real client details.

## Licence

**AGPL-3.0 for now.** Copyright (C) 2026 NeuralCraft. See [`LICENSE`](LICENSE) and [`NOTICE.md`](NOTICE.md).

What this means while the project is a work in progress:

- You may use, study, change and share the office.
- If you share a changed version, or run one for other people over a network, you must publish your complete
  source code under AGPL-3.0 too. Nobody can take the project, improve it and turn it into a closed product.

What is planned:

- **Fully open later:** when the 1.0 goal above is reached, the owner plans to release the project under a fully
  permissive licence, so anyone can use it freely.
- **Commercial licence or acquisition:** a company that wants to use the office under other terms, or to buy the
  project, is welcome to get in touch through the GitHub profile that publishes this repository.
- Contributions are accepted on terms that make this possible: see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Credits

- Agent definitions based on [agency-agents](https://github.com/msitarzewski/agency-agents) (MIT).
- 3D engine: [three.js](https://threejs.org) (MIT).
- Map data: **NYC Open Data** · **© OpenStreetMap contributors** (ODbL). This credit stays visible in the app.

Details in [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
