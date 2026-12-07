# What was tested, corrected and not verified

Checked on 7 December 2026 (UTC). The same results appear in the app at `/method`.

## Library guides against real sources

`npm run verify` re-opens every cited page, looks for each quote word for word, and reruns the live endpoint tests.

| Guide | Quotes confirmed | Pages | Live tests conclusive |
|---|---|---|---|
| GitHub | 15 of 15 | 5 | 1 of 2 |
| Linear | 15 of 15 | 4 | 3 of 3 |
| Notion | 12 of 12 | 3 | 2 of 3 |
| Slack | 17 of 17 | 7 | 3 of 3 |
| Gmail | 22 of 22 | 6 | 2 of 2 |
| LinkedIn | 21 of 21 | 6 | 1 of 2 |

A live test is either a lookup of the provider's published OAuth settings, or a fake client and code sent to its
token endpoint. "Inconclusive" usually means the host publishes no settings. Those tests are shown but never used as support.

## What checking changed

| Expected | Found | Result |
|---|---|---|
| Notion reviews public integrations | Its guide says no review or listing is required | Rated self-serve. The warning moved to the installation scope, which cannot be changed later |
| GitHub OAuth app tokens are long-lived | New apps get eight-hour tokens by default | Added token refresh to the steps |
| Google sensitive-scope review takes 3 to 5 days (from a search summary) | Google's FAQ says 10 business days | Used the FAQ. Search snippets never count as evidence |
| Our Gmail quote was right | The script found it was paraphrased | Quote corrected |
| A failed token exchange returns an error status | Slack returns HTTP 200 with `ok: false`; GitHub returns 404 for an unknown client | Both guides warn about it |

## The evidence-only flow on apps outside the library

| Input | Result |
|---|---|
| `zoom.us` | 14 pages in about 3 seconds. Found the review process, a 3 to 4 business day response time for sharing private and beta apps, and token lifetime |
| `asana.com` | 14 pages in about 5 seconds. Found that review is needed only beyond your own organisation or for a directory listing |
| `airtable.com` | Endpoint tests, but only one useful passage |
| `todoist.com` | Endpoint tests, no passages. The page says so instead of filling the gap |
| A made-up name | Stops and asks for the web address |

## The interface

Checked in Chromium on 7 December 2026.

| Check | Result |
|---|---|
| Text contrast, light and dark | Lowest pair is 6.1 to 1 (4.5 is the AA minimum) |
| Keyboard only | Search, choice, steps and tabs all work, with a visible focus ring |
| Widths 320, 375, 768 and 1024 | No sideways scrolling on five page types |
| No JavaScript | Every step and source is readable; the choice does not change the date |
| Reduced motion | Handled in code, not checked by eye |

## Not verified

- **Screen readers and other browsers.** Roles and announcements follow the standard patterns, but nobody has listened to them.
- **The live agent against a real model.** Its loop, quote checks, corrections and failure handling pass tests with a scripted model. No API key was available during the build, so guide quality, speed and cost on a real run are unmeasured.
- **Provider consoles.** No apps were created, no clients registered and no reviews submitted. Menu names come from docs.
- **Actual review times.** Wait times are what providers publish. LinkedIn publishes none, so its guide says "No date".
- **Google's security assessment cost.** No official figure was found, so none is given.
- **Work estimates.** Hands-on times are judgement and are labelled that way.
- **Support replies and Composio's app.** We opened each provider's support page but sent no messages. What Composio's app covers was read from its docs, not tested with a connection.
- **Meaning.** The script proves a quote exists. It cannot prove the guide read it correctly.
