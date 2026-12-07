# Greenlit

Know your OAuth launch date before you build. Pick an app, answer one question, and see when real users can connect.
Then follow the steps one at a time, with the parts an agent can do marked.

![The Gmail guide: one question changes the launch date, the timeline and the steps](docs/images/guide.png)

**Live link:** _add after deploying_

## Run it

You need Node 22.9 or newer.

```bash
npm ci
npm start
```

Open http://localhost:3000. The six library guides work straight away.

For full live guides on any other app, copy `.env.example` to `.env`, set `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`, and restart. Without a
key, a new app still gets a real investigation, but only the evidence: no rating and no time estimate.

| Command | What it does |
|---|---|
| `npm test` | 28 tests; no key or network needed |
| `npm run verify` | Re-reads every page the library cites and rewrites the report at `/method` |
| `npm run generate -- asana.com "HubSpot"` | Builds guides in bulk (needs a key) |

**Deploy:** push to GitHub, then create a Render Blueprint from the repository. [`render.yaml`](render.yaml) has the
settings, and Render asks for the key. The blueprint has not been deployed yet.

## The problem

Creating an OAuth app is usually the easy part. Developers get hurt by the gate they find afterwards, because provider docs are
organised by feature and not by launch stage.

| Pain | Where it shows | What Greenlit does |
|---|---|---|
| The gate appears late | A Gmail agent builder finished Google verification, then learned a paid security assessment came next ([Hacker News](https://news.ycombinator.com/item?id=50660286)) | The launch forecast: three milestones on a calendar, with the review visible first |
| Nobody knows how long it takes | "Verification form submitted but no response", about 48k views ([Stack Overflow](https://stackoverflow.com/questions/52561945/google-oauth-developer-verification-form-submitted-but-no-response-from-google)) | Your work is a solid bar and their review a hatched one. No source means "No date" |
| Test mode quietly breaks | Refresh tokens that die after seven days ([Google Ads API group](https://groups.google.com/g/adwords-api/c/vdrb2QMWXHQ)) | A warning on the step it affects, and a "Watch out" tab |
| Small mistakes, vague errors | `redirect_uri_mismatch`, about 1.3M views ([Stack Overflow](https://stackoverflow.com/questions/11485271/google-oauth-2-authorization-error-redirect-uri-mismatch)) | "I'm stuck": pick what you are seeing, get the fix |
| Approval feels arbitrary | A developer denied LinkedIn access calls the API "arbitrarily open" ([Hacker News](https://news.ycombinator.com/item?id=37945642)) | Requirements up front, and a drafted question to the provider |

The need is wide. When checked, [Composio's managed auth directory](https://docs.composio.dev/toolkits/managed-auth)
listed 687 OAuth toolkits, and 548 of them need the developer's own app.

These threads show the pain exists, not how common it is. No developers were interviewed.

## The solution

Every guide answers one question first: **how far can I get today, and what stands between me and strangers connecting?**

1. **Your own account:** OAuth works end to end for you.
2. **Pilot users:** a limited group can connect.
3. **Anyone:** no cap and no warning screen.

A guide has five parts:

- **Forecast.** Pick what your agent does and a start date. Its light turns green (no review), amber (review ahead) or white
  (no date published), and the date, timeline and steps all change. For Gmail, "only sends it" is weeks faster than "reads it".
- **Step player.** One step on screen, with one main button: copy a prompt for your agent, open the provider's page, or
  copy a follow-up message. Progress is saved in your browser, with a button to start over.
- **Managed or own app.** Two traffic signals: Composio's ready-made app shows GO while yours counts down. Drag the date to see the wait.
  Below them is what you give up. If Composio's app does not cover your path, the signal says NO.
- **Contact button.** At the top of each guide: a drafted message and the provider's official email, or its support page where no email is published. You send it.
- **Toolkit.** What to have ready, traps, fixes, open questions and sources, opened only when you need them.

Each guide has a permanent link, which keeps the chosen path, and a Markdown version.

| Library guide | Why it is included |
|---|---|
| Linear, Notion, GitHub | No provider review, but each has its own trap |
| Slack | You can distribute today; reading history is throttled until a review that can take about 12 weeks |
| Gmail | The scope you choose decides between light verification and about six weeks plus a security assessment |
| LinkedIn | Approval is not guaranteed and no timeline is published |

### Key decisions

- **Code decides what counts as evidence.** The model cannot label a claim "Tested" or "Documented". A quote must appear word for
  word on a page the server opened, or it goes back for correction and is then dropped. A confident wrong answer costs a developer weeks.
- **The forecast is the product.** The date changes with the one choice that matters, and it uses the same code on the server and in the browser.
  Work inside a day does not move the date, longer work skips weekends, and waits use the longest published time.
- **An unsourced wait becomes "No date".** This applies to every option, not only the main path. "Ask them, here is the message" is more useful than a plausible number.
- **Every step has an owner:** agent, you or provider. A copyable brief gives a coding agent its steps and tells it where to stop.
- **Agents test without creating anything.** They look up published OAuth settings and send a fake code to the token endpoint. They never
  sign in, accept terms or register a client, because those act in the developer's name.
- **It suggests not building an app when that is faster.** If Composio lists a managed app, the guide shows the time it saves on
  your path, from the same forecast. What it covers was read by hand from Composio's docs into `data/managed.json` on 7 December 2026. See [the trade-offs](https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app).
- **Six checked guides, not 100 unchecked ones.** The batch command can fill the library, but each guide still needs a review.
- **It degrades honestly.** If the model is missing or fails, visitors get the raw evidence and are told that is all it is.

### How it works

```
name or website ─► library match? ─► open the guide
                        │ no
                        ▼
        AI agent: search, read pages, test endpoints, draft   (live log in the browser)
                        ▼
        code: check shape, quotes and test ids ─► send failures back
                        ▼
        labelled guide saved at /g/<app>
```

It is plain Node, server-rendered pages and one runtime dependency, the Anthropic SDK. Guides can be read without JavaScript. The agent loop is in this repository instead of a hosted agent
product because the server has to fetch the pages itself to check quotes against them. It runs on OpenAI (`gpt-6.2-sol`)
or Claude (`claude-opus-5-5`), whichever key is set, through one small interface in [`src/models.js`](src/models.js). Both do the web search; our server opens
every page that can be quoted. Set `MODEL` to change the model.

### Knowledge graph of the code

Six groups, found by [graphify](https://pypi.org/project/graphifyy/) from the real imports and calls. An arrow means "uses".

```mermaid
flowchart TD
    S["<b>Server and saved guides</b><br/>server.js, src/store.js"]
    A["<b>Agent and evidence rules</b><br/>src/agent.js, src/guide.js"]
    W["<b>Web research and safe fetching</b><br/>src/net.js, src/probe.js, src/scout.js"]
    P["<b>Page builder</b><br/>src/render.js, src/guide-page.js,<br/>src/html.js, src/icons.js"]
    F["<b>Launch forecast and text exports</b><br/>public/forecast.js, src/text.js"]
    B["<b>Interactive browser UI</b><br/>public/player.js, search.js, live.js, ui.js, app.js"]

    S -->|"investigate an app"| A
    S -->|"no key? evidence only"| W
    S -->|"show a page"| P
    A -->|"read pages, test endpoints"| W
    P -->|"dates and prompts"| F
    B -->|"same dates, live"| F
    P -.->|"HTML the browser wakes up"| B

    classDef green fill:#43d685,stroke:#0c1c15,color:#0c1c15
    classDef amber fill:#ffc23d,stroke:#0c1c15,color:#0c1c15
    classDef plain fill:#e8eeeb,stroke:#0c1c15,color:#0c1c15
    class F green
    class A amber
    class S,W,P,B plain
```

The dotted arrow is a page load, not an import. Smaller links are left out.

| I want to change… | Start at |
|---|---|
| How a date is worked out | `forecast()` in [`public/forecast.js`](public/forecast.js) |
| What counts as evidence | `finaliseGuide()` in [`src/guide.js`](src/guide.js) |
| What the agent does and its limits | `investigate()` in [`src/agent.js`](src/agent.js) |
| Which AI runs it | [`src/models.js`](src/models.js) |
| The guide page | `guidePage()` in [`src/guide-page.js`](src/guide-page.js), then `play()` in [`public/player.js`](public/player.js) |
| Home, live lookup, method pages | [`src/render.js`](src/render.js) |
| Routes and limits | `createApp()` in [`server.js`](server.js) |
| Which addresses may be fetched | [`src/net.js`](src/net.js) |

`forecast()` is the main bridge: the server, pages, Markdown and browser all depend on it, so test it first when you change it.

<details><summary>The full graph at commit 101e1b9: 173 nodes, 508 links, no import cycles</summary>

![Every function and file, coloured by group](docs/graph/graph.png)

Download [`docs/graph/graph.html`](docs/graph/graph.html) and open it to search and click through every function (it loads its
drawing library from unpkg.com). There is also a [report](docs/graph/GRAPH_REPORT.md) and the [raw data](docs/graph/graph.json).
It covers application code only, not tests, data or the bundled Motion file.

</details>

### Design

The look is a start line: a dark studio, powder-blue bodywork, white and racing orange. Orange marks what to do next. Green, amber and white
are the lights (clear, waiting, no date) and always come with an icon and words. The car in
`public/hero.webp` is an AI-generated image; without it, the page uses the drawing in `public/hero.svg`. Components are
written in plain HTML, CSS and JavaScript. The search box, tabs, live progress and sliding-label buttons follow patterns from [KokonutUI](https://kokonutui.com), and the
hatched timeline follows [bklit](https://bklit.com); both are React libraries, so no code was copied.

| Bundled ([licence texts](docs/THIRD_PARTY_LICENSES.txt)) | Licence |
|---|---|
| [Motion](https://motion.dev) 15.0.1, 14 KB, in `public/motion.js` | MIT |
| Atkinson Hyperlegible Next, in `public/atkinson.woff2` | SIL Open Font License 1.1 |
| Orbitron, in `public/orbitron.woff2` | SIL Open Font License 1.1 |
| Lucide icons and Simple Icons brand marks, in `src/icons.js` | ISC, CC0 |

## How it maps to the assignment

| The brief asks for | Where to see it |
|---|---|
| Look up an app, get a guide to use and share | Search on `/`; any `/g/<app>` page; its Copy link and Markdown options |
| Ease or difficulty | The forecast panel: the rating under the app's name, then the light and launch date |
| Time and effort, including approval waits | The forecast timeline: your work and their review, per milestone |
| Requirements and nuances | The question in the forecast, "Have ready" and "Watch out". Gmail is the best example |
| What an agent can do and where you take over | The owner on each step; "Copy prompt for my agent" and "Copy plan for my agent" |
| Where to start, what next, what if blocked | The step player, "I'm stuck", and the drafted provider email under "Still unknown" |
| A live agent for any app | Search for something outside the library (full guide needs a key) |
| Tested, sourced and uncertain kept apart | Labels that open to show the quote; "Still unknown" |
| A sample checked against reality | `/method` and [docs/VERIFICATION.md](docs/VERIFICATION.md): 102 quotes confirmed, plus what checking changed |
| No credentials in the submission | `.env` is ignored; the key is read from the environment |

## Limitations

- The redesign was checked by script and by eye, not with users or a screen reader.
- A forecast is an estimate. It leaves out time spent winning first users (Slack) and waiting for customers' admins (GitHub).
- **The live agent has only been tried on two apps.** On 7 December 2026, `gpt-6.2-sol` wrote guides for Asana (26 quotes confirmed) and Calendly (24) in about two minutes each, using 110,000 to 215,000 tokens. The first Calendly run called a missing approval step an unknown wait, so the instructions were corrected and it was run again. That is too few to judge quality. The Claude version has only been run with a scripted model.
- The six library guides were researched and drafted with Claude Code, not by the in-app agent. They went through the same quote and label checks.
- No provider app was created and no review submitted, so menu names come from docs.
- The script checks that a quote exists, not that it was read correctly.
- Pages that need JavaScript or a login cannot be read. Intuit's docs came back empty, for example.
- Generated guides are files. On Render's free plan they disappear on restart, which breaks shared links. `render.yaml` shows the paid disk option.
- Limits per visitor and per day are kept in memory and reset on restart.

## Roadmap (V2)

1. **Measure the agent.** Run it on the six library apps and score it against the checked guides.
2. **Real outcomes.** Let developers report submission and approval dates, and show actual waits beside published ones.
3. **Freshness.** Run the verification weekly and flag a guide when a cited passage changes.
4. **Grow to 100** by demand, with a person reviewing each guide.
5. **Assisted setup.** With the developer signed in and approving each action, let an agent fill in provider consoles.
6. **Connect to Composio.** Hand the finished client ID and secret straight to a custom auth config.

The success measure I would track is the share of developers who reach "Anyone" by the date the guide gave them.
