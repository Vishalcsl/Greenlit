# Greenlit: product and engineering spec

Written before the build. The interface was later redesigned around a launch forecast and a
step player, so section names and the file list below are the original plan. The README describes what shipped.

## Hypothesis

Creating an OAuth app is usually the easy part. Developers get hurt by what comes *after* it: the cap on
users, the review, the paid assessment, the choice that can't be undone. They find out late because
provider docs are organised by feature, not by launch stage.

So a guide should answer one question first: **how far can I get today, and what stands between me and strangers connecting?**

Every guide splits the path into the same three milestones:

| Milestone | Meaning |
|---|---|
| 1. Your own account | OAuth works end to end for you |
| 2. Pilot users | A limited set of real users can connect |
| 3. Anyone | Strangers can connect without a cap or scary warning |

## Pain points found, and what we do about each

| Pain | Evidence | Product response |
|---|---|---|
| The gate appears late | Nov 2026: a Gmail agent builder finished Google verification, then learned a paid security assessment was next ([HN](https://news.ycombinator.com/item?id=50660286)) | Three milestones with hands-on time and waiting time shown separately, at the top |
| Nobody knows how long it takes | "Verification form submitted but no response", 48k views ([SO](https://stackoverflow.com/questions/52561945/google-oauth-developer-verification-form-submitted-but-no-response-from-google)) | Wait ranges carry a source. No source means "Unknown", never a guess |
| Dev mode quietly breaks | Repeated threads on refresh tokens dying after 7 days in Testing ([Google Ads API group](https://groups.google.com/g/adwords-api/c/vdrb2QMWXHQ)) | "What will catch you out" section |
| Small config errors, generic messages | `redirect_uri_mismatch`, 1.3M views ([SO](https://stackoverflow.com/questions/11485271/google-oauth-2-authorization-error-redirect-uri-mismatch)) | "If you get stuck" table: symptom, then action |
| Approval feels arbitrary | "LinkedIn denied my access to their API, it seems it is 'arbitrarily open'" ([HN](https://news.ycombinator.com/item?id=37945642)) | Requirements before you apply; what rejection costs; a drafted question to the provider |

## Criteria checklist

| Brief asks for | What we build |
|---|---|
| Look up an app | One search box: name or website. Library hit opens at once |
| Guide they can use and share | Server-rendered page at a stable URL, Markdown at `/g/<app>.md`, tickable steps |
| Know where to start and what next | Ordered steps with a "next step" pointer that moves as you tick |
| How easy or difficult | Rating plus a one-sentence verdict |
| Time and effort, including waits | Hands-on time and provider wait per milestone |
| Requirements and nuances | Requirements, "the choice that changes your timeline", "what will catch you out" |
| What an agent can do, where a human takes over | Every step is owned by **Agent**, **You** or **Provider**; copyable brief for a coding agent |
| How to proceed at a blocker | Symptom/action table; drafted provider email built from the open questions |
| Live agent for any app | Claude agent with search, page reading and OAuth probes; progress streamed live |
| Clear on tested / sourced / uncertain | Labels are computed by code. A quote must be found on the page it cites or it loses its label |
| A few varied real apps | GitHub, Linear, Notion, Slack, Gmail, LinkedIn |
| Check a sample | `npm run verify` re-reads every cited page; results and corrections in `docs/VERIFICATION.md` |
| Link, repo, README, no credentials | Render blueprint; `.env` ignored |

## Scope

**Building:** the list above, plus a searchable list of the OAuth toolkits in Composio's directory
(139 with a managed app, 548 bring-your-own) so the gap is visible.

**Cutting on purpose**

- All 100 guides. A batch command exists; unreviewed volume would undercut trust.
- Logging in to provider consoles. It needs real accounts and accepts terms on someone's behalf. The agent says where you take over.
- Registering clients, even where dynamic registration is open. That creates an identity at a third party. We detect it and leave the action to the developer.
- User accounts, a database, team features. Files and links are enough for this slice.

## Stack

Node 22+, the built-in HTTP server, server-rendered HTML, small vanilla JS. One dependency: `@anthropic-ai/sdk`.

```
server.js          routes, live progress stream, rate limits
src/net.js         safe page fetching (blocks private networks), HTML to text
src/probe.js       credential-free OAuth checks
src/guide.js       guide shape, validation, quote checking, evidence labels
src/agent.js       the Claude investigation loop
src/scout.js       fallback when there is no API key: evidence only, no judgement
src/store.js       library, generated guides, catalogue
src/render.js      HTML and Markdown
data/              catalogue and library guides
scripts/           verify, generate (batch)
test/              node:test
```

## Build order

1. Safe fetch and probes
2. Guide shape, quote check, labels
3. Six library guides through the same checks
4. Pages and sharing
5. Agent, fallback and live stream
6. Tests, verification report, README, deploy files
