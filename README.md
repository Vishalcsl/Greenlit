# Greenlit

Look up any app and see how long it will take before strangers can connect to it through your OAuth app, what to do
next, and which parts an agent can do for you.

**Live link:** _add after deploying_

## Run it

You need Node 22.9 or newer.

```bash
npm ci
npm start
```

Open http://localhost:3000. The six library guides work straight away.

For full live guides on any other app, copy `.env.example` to `.env`, set `ANTHROPIC_API_KEY`, and restart. Without a
key, a new app still gets a real investigation, but only the evidence: no rating and no time estimate.

| Command | What it does |
|---|---|
| `npm test` | 20 tests; no key or network needed |
| `npm run verify` | Re-reads every page the library cites and rewrites the report at `/method` |
| `npm run generate -- asana.com "HubSpot"` | Builds guides in bulk (needs a key) |

**Deploy:** push to GitHub, then create a Render Blueprint from the repository. [`render.yaml`](render.yaml) has the
settings, and Render asks for the key. The blueprint has not been deployed yet.

## The problem

Creating an OAuth app is usually the easy part. Developers get hurt by the gate they find afterwards, because provider docs are
organised by feature and not by launch stage.

| Pain | Where it shows | What Greenlit does |
|---|---|---|
| The gate appears late | A Gmail agent builder finished Google verification, then learned a paid security assessment came next ([Hacker News](https://news.ycombinator.com/item?id=50660286)) | Splits every path into three milestones, with the gate visible at the top |
| Nobody knows how long it takes | "Verification form submitted but no response", about 48k views ([Stack Overflow](https://stackoverflow.com/questions/52561945/google-oauth-developer-verification-form-submitted-but-no-response-from-google)) | Shows your work and the provider's wait separately. No source means "Unknown" |
| Test mode quietly breaks | Refresh tokens that die after seven days ([Google Ads API group](https://groups.google.com/g/adwords-api/c/vdrb2QMWXHQ)) | "What will catch you out" section |
| Small mistakes, vague errors | `redirect_uri_mismatch`, about 1.3M views ([Stack Overflow](https://stackoverflow.com/questions/11485271/google-oauth-2-authorization-error-redirect-uri-mismatch)) | "If you get stuck": the symptom, then the action |
| Approval feels arbitrary | A developer denied LinkedIn access calls the API "arbitrarily open" ([Hacker News](https://news.ycombinator.com/item?id=37945642)) | Requirements up front, and a drafted question to the provider |

The need is wide. When checked, [Composio's managed auth directory](https://docs.composio.dev/toolkits/managed-auth)
listed 687 OAuth toolkits, and 548 of them need the developer's own app.

These threads show the pain exists, not how common it is. No developers were interviewed.

## The solution

Every guide answers one question first: **how far can I get today, and what stands between me and strangers connecting?**

1. **Your own account:** OAuth works end to end for you.
2. **Pilot users:** a limited group can connect.
3. **Anyone:** no cap and no warning screen.

Below that are the choice that most changes the timeline, ordered steps you can tick off, requirements, traps, and every source.
Each guide has a permanent link and a Markdown version.

| Library guide | Why it is included |
|---|---|
| Linear, Notion, GitHub | No provider review, but each has its own trap |
| Slack | You can distribute today; reading history is throttled until a review that can take about 12 weeks |
| Gmail | The scope you choose decides between light verification and about six weeks plus a security assessment |
| LinkedIn | Approval is not guaranteed and no timeline is published |

### Key decisions

- **Code decides what counts as evidence.** The model cannot label a claim "Tested" or "Documented". A quote must appear word for
  word on a page the server opened, or it goes back for correction and is then dropped. A confident wrong answer costs a developer weeks.
- **An unsourced wait becomes "Unknown".** "Ask them, here is the message" is more useful than a plausible number.
- **Every step has an owner:** agent, you or provider. A copyable brief gives a coding agent its steps and tells it where to stop.
- **Agents test without creating anything.** They look up published OAuth settings and send a fake code to the token endpoint. They never
  sign in, accept terms or register a client, because those act in the developer's name.
- **It suggests not building an app when that is faster.** If Composio lists a managed app, the guide says so and links
  [the trade-offs](https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app).
- **Six checked guides, not 100 unchecked ones.** The batch command can fill the library, but each guide still needs a review.
- **It degrades honestly.** If the model is missing or fails, visitors get the raw evidence and are told that is all it is.

### How it works

```
name or website ─► library match? ─► open the guide
                        │ no
                        ▼
        Claude: search, read pages, test endpoints, draft     (live log in the browser)
                        ▼
        code: check shape, quotes and test ids ─► send failures back
                        ▼
        labelled guide saved at /g/<app>
```

It is plain Node, server-rendered pages and one dependency, the Anthropic SDK. The agent loop is in this repository instead of a hosted agent
product because the server has to fetch the pages itself to check quotes against them. It uses `claude-opus-5-5`; if a safety
filter declines a request, the API may retry it on another Claude model. Set `MODEL` to change the main model.

| File | Job |
|---|---|
| [`server.js`](server.js) | Routes, live stream, limits |
| [`src/agent.js`](src/agent.js) | The investigation: tools, budget, instructions |
| [`src/guide.js`](src/guide.js) | Guide shape, quote checks, labels |
| [`src/scout.js`](src/scout.js) | The evidence-only fallback |
| [`src/net.js`](src/net.js), [`src/probe.js`](src/probe.js) | Safe page fetching and endpoint tests |
| [`src/render.js`](src/render.js), [`src/store.js`](src/store.js) | Pages and saved guides |

## How it maps to the assignment

| The brief asks for | Where to see it |
|---|---|
| Look up an app, get a guide to use and share | Search on `/`; any `/g/<app>` page; its Copy link and Markdown options |
| Ease or difficulty | Rating and one-sentence verdict at the top |
| Time and effort, including approval waits | The three milestones |
| Requirements and nuances | "The choice", requirements and traps. Gmail is the best example |
| What an agent can do and where you take over | The owner on each step; "Copy brief for your coding agent" |
| Where to start, what next, what if blocked | The next-step pointer, "If you get stuck", the drafted provider message |
| A live agent for any app | Search for something outside the library (full guide needs a key) |
| Tested, sourced and uncertain kept apart | Labels on every claim; "What we could not confirm" |
| A sample checked against reality | `/method` and [docs/VERIFICATION.md](docs/VERIFICATION.md): 93 quotes confirmed, plus what checking changed |
| No credentials in the submission | `.env` is ignored; the key is read from the environment |

## Limitations

- **The live agent has not run against a real model yet.** Its loop and checks pass tests with a scripted model. Quality, speed and cost are unmeasured.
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
