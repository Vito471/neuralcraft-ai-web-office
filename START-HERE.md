# Your AI Web Office: start here

The office runs on this PC. Your leads, client files and history stay in this folder, and the app only listens on 127.0.0.1, so nobody else can reach it. The agents think with a **free local model** on your graphics card (Ollama, model `office-brain`), so there is no cost per task. The only things that go on the web are the finished client websites.

## 1. One-time setup

1. Install the tools and create the local model: see "Requirements" and "Install" in `README.md`.
2. Start the office: double-click `Start AI Office.cmd` (Windows), run `./start.sh` (macOS, Linux), or run `npm start`. The first start asks for your studio's details.
3. Open `office/business.md` and fill in every `[...]`: prices, payment method and the kinds of businesses you want. Leads are searched worldwide, so no address is needed. Check yourself which payment services work in your country.
4. Optional: drag `clients/_sample-northgate-plumbing/site` onto https://app.netlify.com/drop to get a link for a sample site.

## 2. The 3D office

The app opens in a Manhattan office over Central Park. Every department is a room, every agent has a desk, and the desk screens show their real work. When work moves from one agent to the next, the agent gets up and walks over, and the message lands in **Conversations**.

| Key | What it does |
|---|---|
| W A S D, mouse | walk and look around (Shift runs, Esc frees the mouse, scroll zooms) |
| 1–9 | jump to a department |
| M | floor plan: see the whole floor from above |
| E | talk to an agent, or sit down |
| H / F | hide the panels / fullscreen |
| T | change the light |
| P / N | play music / next song (your own files, in `Music/`) |
| V | the simple 2D view, for slower PCs |

Click an agent to see everything it did.

## 3. The panels

- **Command box:** Find leads, Find on other sites, Qualify new and Office report, or pick a lead and press Build demo, Draft proposal or QA. You can also type any request, for example "find dentists in Dublin without a website". **Stop** ends a running job.
- **Pipeline:** your leads as a board from *new* to *paid*. Click a card for its files and the next steps, including **Security check** and **Check live site**.
- **Clients:** every client folder, with a website preview.
- **Activity / Office log:** every action with its time, and the office diary.
- **Training:** each agent's exam score and what it got wrong.

The server closes itself 10 minutes after you close the window, unless a job is still running.

## 4. Daily routine

| When | Button or command | What happens | What you do |
|---|---|---|---|
| Morning | **Find leads**, then **Qualify new** | New leads are found and scored | Look at the Pipeline |
| | **Office report** (`/office`) | Leads per stage, what waits on you, the next commands and open invoices, counted from your records (works without Ollama) | Work through "Waiting on you" |
| Good lead | **Build demo** (`/demo L-...`) | A free demo homepage | Preview it, put it online, paste the link back |
| | `/outreach L-...` or **Draft proposal** | A first reply or a proposal | **You** read, edit and send it |
| Client replies | Paste the reply into the command box | The lead is updated, an answer drafted | Send the answer |
| Client says yes | `/invoice L-... deposit` | Agreement and deposit invoice | Send both; tell the office when it is paid |
| | `/build L-...`, then **QA** | The full site, built and tested | Read every headline and promise, then show the client |
| Before launch | `/security L-...` | Security check, security headers, backup | Fill in what is still missing |
| Launch | `/invoice L-... final`, `/deliver L-...` | Final invoice, zip, handover, launch steps | Put the site online once it is paid |
| After launch | `/live-check L-... https://the-address` | The live site is checked from the outside | Send one real message through the form and see that it arrives |

`node office/app/tools/live-check.js --all` checks every launched site again. Once a month is a good habit.

**Leads every morning, automatically (Windows, optional):** create a daily task in Windows Task Scheduler that runs `office\app\daily-leads.cmd`. The PC and Ollama must be on.

## 5. Where leads come from

- **Classified ads** in big English-speaking cities: real, but mostly spam. Expect a few real leads per week.
- **Freelance marketplaces:** you apply yourself. Paste the job text and use Draft proposal.
- **Forums the office cannot open:** browse them yourself and paste promising posts into the command box.
- **Small businesses with no website or a bad one:** often the best source, for example "find salons in Zurich without a website".

## 6. Free or cloud brain?

Click the brain chip at the top right.

| | Free local (default) | Cloud (your own Claude plan) |
|---|---|---|
| Cost | free, no limits | uses your plan's limits |
| Good at | finding and scoring leads, replies, step-by-step site builds and fixes | custom designs, difficult proposals, long open-ended jobs |
| Watch out | it can guess or skip a step, so check its work | needs a sign-in (`claude auth login`) |

A graphics card with 8 GB or more is best. Models that do not fit on the card are much slower.

## 7. What the office remembers

Your chat with the office is one ongoing conversation. Lasting decisions (your details, likes and dislikes) are saved in `office/memory.md`, which the office reads before every job. You can edit that file. **New chat** starts a fresh conversation and keeps the memory.

## 8. Training the agents

Everything is in `office/training/`:

| Folder | What |
|---|---|
| `tests/<agent>.json` | exam questions with the right answer, never shown to the agent |
| `lessons/<agent>.md` | short rules learned from the agent's mistakes |
| `examples/<agent>.json` | worked examples shown to the agent before each question |
| `results/`, `history.jsonl` | the latest score and every past run |

- Press **Re-test** in the Training tab, or run `node office/app/train.js <agent>`. Add `--bare` to test without lessons and examples.
- When an agent gets something wrong, add a lesson or an example, and keep it only if the score goes up.
- Use made-up posts and businesses in training files if you plan to share your copy.

## 9. Design standard

Every demo and site follows `office/design-standard.md` and must pass:

```
node office/app/tools/design-check.js clients/<id>/site
```

## 10. The rules

You send every message and handle every payment and login. The office drafts, builds, tests and keeps the records. No studio address anywhere, no invented reviews or portfolio claims. The full rules are in `CLAUDE.md`.
