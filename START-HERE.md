# Your AI Web Office — start here

The office runs on this PC. The app, your leads, client files and history all stay in this folder, and the app only listens on 127.0.0.1, so nobody else can reach it. By default the agents think with a **free local AI model** on your graphics card (Ollama, model `office-brain` = Qwen 3.5 9B with a 64k context): no cost, no limits. You can switch to Claude for hard jobs. The only things that go "on the web" are the finished client websites, because their customers need to visit them.

## 1. One-time setup (10 minutes)
1. Keep the **Ollama** app running (it starts with Windows; you'll see its icon in the tray). The model `office-brain` is already created. To rebuild it: `ollama create office-brain -f office/models/office-brain.Modelfile`. The Claude sign-in (`claude auth login`) is only needed for the Claude brain, and it's already done.
2. Fill in every `[...]` in `office/business.md`: studio name, email, languages, prices and business types. For payments, open a free **Payoneer** account yourself (check which payment services work in your country) and write how clients pay you. Leads are searched worldwide; no address is needed anywhere.
3. Optional: drag `clients/_sample-northgate-plumbing/site` onto https://app.netlify.com/drop to get a link for your sample portfolio site.

## 2. The Office app
Double-click **AI Web Office** on your desktop (or `Start AI Office.cmd` in this folder). It opens as its own window.

- **Office floor**: every agent has a desk, grouped into rooms (Sales & leads, Design studio, Build room, QA lab, Finance & client care, Research desk). A desk glows green and shows a speech bubble with what the agent is doing right now. Each hand-off flies from desk to desk as an envelope. Click a desk to see everything that agent did.
- **Conversations**: every task message and report between agents (Office Manager → Frontend Developer, Evidence Collector → Frontend Developer via Office Manager, …). Tick "hand-offs only" to hide the manager's chatter.
- **Command bar**: Find leads, Qualify new, Office report, or pick a lead and press Build demo / Draft proposal / QA. Or type any instruction ("find dentists in Dublin without a website") and press **Send to office**. The Stop button ends a running job.
- **Pipeline**: your leads as a board from *new* to *paid*. Click a card for details, its files, and one-click next steps.
- **Activity / Clients / Office log**: every action with time, every client folder with a **website preview** button, and the office diary.

Work you do in the Claude desktop app (Code tab, this folder) also shows up live in the Office app. The server closes itself 10 minutes after you close the window, unless a job is still running.

## The 3D office world
The app opens fullscreen on **🌐 Office world**: a small floating island with the Front Desk hub in the middle and one glass room per department. Every agent sits at a desk; a green ring and a glowing monitor mean they are working, and their speech bubble says on what. Each hand-off flies from desk to desk as a light orb with its title, and also lands in **Conversations**.

- Drag to turn, scroll to zoom, right-drag to move. Click a room to fly in, click an agent to see what it did.
- Keys: **0** whole office, **1–7** rooms, **F** fullscreen on/off, **H** hide/show panels, **V** switch to the old 2D floor.
- **Follow action** (on by default) moves the camera to each new hand-off, but only when you have not touched the view for 8 seconds.
- Pipeline, Activity, Clients and Office log open as panels over the world.

## The office remembers

Your chat with the office is **one ongoing conversation**. Each message continues the previous one. If the conversation can't continue (a new day, a brain switch, or a long chat on the free model), the office is given the last few messages. Lasting decisions (your details, the studio name, likes and dislikes) are saved in `office/memory.md`, which the office reads before every job and adds to when you decide something. You can edit that file yourself. **🧹 New chat** (next to Send) starts a fresh conversation but keeps `office/memory.md`.

## Design standard

Every demo and site follows `office/design-standard.md` (the 2026 design standard: one big idea per client, huge type, bento layouts, motion, no 2015 templates, no wireframe placeholder boxes) and must pass:

```
node office/app/tools/design-check.js clients/<id>/site
```

The check also fails any site that mentions Claude, AI or other tools, or uses invented contact details.

## Departments

Front desk · Sales & leads · Design studio · **SEO & content** (copy, blog articles, SEO, monthly reports, translation) · Build room · QA lab · **Studio marketing** (the studio's own LinkedIn, social media and portfolio) · Finance & client care (invoices, **pricing**, **keeping monthly clients happy**, legal checks, support) · Research desk.

Useful commands: `/outreach <lead-id>` drafts an honest first reply (free mode uses the trained agent). `/trial <lead-id>` does a free trial task (for example optimising an article plus prioritising an SEO audit) so a lead can judge our work.

## Training the free agents (🎓 Training tab)

The free agents learn from **tests with known right answers** plus **lessons** and **worked examples**, all in `office/training/`:

| Folder | What |
|---|---|
| `tests/<agent>.json` | Test questions with the right answer (real Craigslist posts, contact details removed, plus a few marked `synthetic`). Never shown to the agent. |
| `lessons/<agent>.md` | Short rules learned from the agent's mistakes. Added to the agent's instructions on every call. |
| `examples/<agent>.json` | Worked examples (question + right answer) shown to the agent before each new question. |
| `results/`, `history.jsonl` | Latest score per agent and every past run. |

- Open the **🎓 Training** tab to see each agent's score, its score before training, and every test (✓/✗ with the agent's answer and the right one). **▶ Re-test** runs the tests again (about 2 minutes, free).
- From a terminal: `node office/app/train.js` (all agents), `node office/app/train.js deal-strategist`, or add `--bare` to test without lessons and examples.
- To train further, ask Claude: *"train the agents"*. Claude looks at the failed tests, adds a lesson or example, and keeps it only if the score goes up. Add a test whenever an agent gets a real lead wrong.
- Trained so far (2026-12-18): Lead judge 78% → 97% (it used to skip every real website job), Deal strategist 70% → 100%, Discovery coach 75% → 100%, Sales outreach 11% → 100% (it claimed "we specialize" in every reply), Content creator 0% → 100% (SEO titles too long, studio name in client titles), Support responder 63% → 100% (called a request for references a scam, dropped the signature, asked for call details already given).

## 3. Free brain or Claude?
Click the brain chip at the top right of the app (**Free local · office-brain**).

| | Free local (default) | Claude plan |
|---|---|---|
| Cost | Free, unlimited | Included in Pro, but uses your plan limits |
| Speed | 1–3 min for small jobs, longer for big ones | About as fast, or faster on big jobs |
| Good at | Lead search, sorting and scoring, reports, drafts, small edits | Building and fixing full websites, careful QA, tricky proposals |
| Watch out | Sometimes skips steps or guesses, so check its work. Web search uses the office's free search tool | — |

In free mode, **Find leads** and **Qualify new** run as small, fixed steps: the office's own code reads Craigslist gig pages city by city and skips obvious spam, then the local model judges one post at a time (Offer & Lead-Gen Strategist: is it a paid, remote website job?) and scores each new lead (Deal Strategist, then Discovery Coach questions for 6+). This takes about 1–2 minutes and is reliable. Other buttons and typed requests run the full agent office on the local model, which is weaker at long jobs. The rules every free agent gets are in `office/agent-rules.md`.

To make the free agents better, improve their instructions: the agent files in `.claude/agents/`, the steps in `.claude/commands/`, and the rules in `CLAUDE.md`. Short, concrete steps work best for a small model.
Bigger local models need more video memory. Your RTX 3060 (12 GB) runs 9B models fully on the card; the 30B Qwen3-Coder spills into normal RAM and was far too slow (over 10 minutes for a tiny task).

## 4. Daily routine
| When | Office app button, or type in Claude | What happens | What you do |
|---|---|---|---|
| Morning | automatic 8:00 (Windows Task Scheduler, free brain; PC must be on), or **Find leads** | New leads found worldwide (a different region each day) and scored | Glance at the Pipeline |
| | **Office report** (`/office`) | What's waiting on you | Work through "Waiting on you" |
| Good lead | **Build demo** (`/demo L-...`) | Free demo homepage built | Preview it in Clients; put it on Netlify Drop and paste the link back |
| | **Draft proposal** (`/propose L-... <demo link>`) | Outreach message + proposal drafted | **You** read, edit and send it (Copy text button in the file viewer) |
| Client replies | Paste their reply into "Send to office" | Lead updated, answer drafted | Send the answer |
| Client says yes | `/invoice L-... deposit` | Agreement + deposit invoice | Send both via Payoneer; tell the office when paid (`/invoice L-... paid`) |
| | `/build L-...` then **QA** | Full site built and tested with screenshots | Review, send preview to client |
| Ready to launch | `/invoice L-... final`, then `/deliver L-...` | Final invoice, zip, handover, launch steps | Send invoice; deploy once paid |

## 5. Where leads come from (worldwide)
- **Craigslist gigs** in big English-speaking cities (London, Dublin, Toronto, Sydney, New York…): real but mostly spam, so expect a few real leads per week.
- **Reddit (r/forhire, r/slavelabour)**: Claude **cannot** open Reddit. Browse it yourself and paste promising posts into "Send to office".
- **Upwork / Freelancer / PeoplePerHour / Malt**: you apply yourself (they pay out to Payoneer); paste the job text and use Draft proposal.
- **Small businesses with no or bad website, anywhere**: usually your best source, e.g. "find salons in Zurich and cafés in Melbourne without a website", then Build demo for the best ones.

## 6. Rules the office follows
You send every message and handle every payment and login. Claude drafts, builds, tests and keeps the records. No studio address anywhere, no fake reviews or portfolio claims. See `CLAUDE.md` for the full rules.
