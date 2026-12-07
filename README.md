# Greenlit

**Know your OAuth launch date before you build.** Pick an app, answer one question, and see when real users can connect.

### [Open the live site →](https://greenlit-g50b.onrender.com)

The free server sleeps when idle, so the first visit can take up to a minute.

![The Gmail guide: one question changes the launch date, the timeline and the steps](docs/images/guide.png)

## Why it exists

Creating an OAuth app is easy. The trouble comes later: user limits, reviews and paid security checks that developers often
discover after they have built everything. Greenlit shows those first.

## What you get

- **A launch date** that changes with what your agent needs to do
- **One step at a time**, marked as work for your agent, for you or for the provider
- **A comparison** with Composio's ready-made app, when there is one
- **Help when you are stuck**, including a drafted message to the provider
- **Sources you can open**, with unknowns clearly marked

**Try these:** [Gmail](https://greenlit-g50b.onrender.com/g/gmail) (your choice changes the date),
[GitHub](https://greenlit-g50b.onrender.com/g/github) (no review) and
[LinkedIn](https://greenlit-g50b.onrender.com/g/linkedin) (approval not guaranteed).
Slack, Notion and Linear are ready too. Search for any other app and an AI agent researches it live, in two to three minutes.

## Run it yourself

You need Node 22.9 or newer.

```bash
npm ci
npm start
```

Open http://localhost:3000. The six ready-made guides need no key. For live search, copy `.env.example` to `.env`, add an
OpenAI or Anthropic key, and restart.

Run the tests with `npm test`, and re-check every cited page with `npm run verify`.

## How it works

```mermaid
flowchart LR
    A[Search for an app] --> B{Guide ready?}
    B -->|Yes| E[Open the guide]
    B -->|No| C[AI agent reads docs<br/>and tests endpoints]
    C --> D[Code checks<br/>every quote]
    D --> E
```

## Key decisions

- **Code checks the AI.** A quote must appear word for word on the page it cites, or it is dropped.
- **No guessed dates.** If no source gives a review time, the guide says "No date".
- **Agents never act in your name.** They read and test, but do not sign in, accept terms or create apps.
- **Six checked guides, not 100 unchecked ones.** A wrong answer can cost a developer weeks.

## Limitations

- Dates are estimates based on published review times. No real app was submitted for review.
- Live search has been tried on only a few apps. The check proves a quote exists, not that it was understood correctly.
- The ready-made guides were drafted with Claude Code, then put through the same checks.
- On the free server, guides made by live search disappear when it restarts.

## Read more

- [Greenlit in detail](docs/DETAILS.md): how it meets the brief, code map, all limitations and roadmap
- [Verification report](docs/VERIFICATION.md): what was checked and what changed
- [Original spec](docs/SPEC.md) and [third-party licences](docs/THIRD_PARTY_LICENSES.txt)
