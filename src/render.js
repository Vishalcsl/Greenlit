// Server-rendered pages, so a shared link works anywhere, plus Markdown for agents and wikis.
import { DIFFICULTY, OWNERS, MILESTONES, KINDS, formatMinutes, formatDays, totals } from './guide.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const ext = (url, html) => `<a href="${esc(url)}" rel="noopener nofollow" target="_blank">${html}</a>`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function layout({ title, description, body, page = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
<script src="/app.js" defer></script>
</head>
<body data-page="${page}">
<a class="skip" href="#main">Skip to content</a>
<header class="top"><a class="brand" href="/"><span class="lamp" aria-hidden="true"></span>Greenlit</a>
<nav><a href="/#library">Guides</a><a href="/method">How we check</a></nav></header>
<main id="main">${body}</main>
<footer class="foot"><p>Providers change their rules. Each guide shows when its sources were last checked. Confirm anything that decides your launch date.</p></footer>
</body>
</html>`;
}

const searchForm = (value = '', autofocus = false) => `<form class="search" action="/new" method="get" role="search">
<label for="q">App name or website</label>
<div><input id="q" name="q" value="${esc(value)}" placeholder="Asana, or asana.com" maxlength="120" required autocomplete="off" autocapitalize="off" spellcheck="false"${autofocus ? ' autofocus' : ''}><button>Get the guide</button></div>
</form>`;

const pill = (d) => `<span class="pill ${esc(d)}" title="${esc(DIFFICULTY[d].hint)}">${DIFFICULTY[d].label}</span>`;

/** A milestone is "open" when nobody has to approve you to reach it. */
const stageState = (m) => (!m.waitDays ? 'unknown' : m.waitDays[1] === 0 ? 'open' : 'wait');

const card = (g) => `<li><a class="card" href="/g/${esc(g.slug)}">
<span class="card-head"><strong>${esc(g.name)}</strong>${g.outcome === 'oauth' ? pill(g.difficulty) : `<span class="pill unrated">${g.outcome === 'no_oauth' ? 'No OAuth' : 'Evidence only'}</span>`}</span>
<span class="card-line">${esc(g.challenge ?? g.verdict)}</span>
${g.outcome === 'oauth' ? `<span class="mini">${g.milestones.map((m) => `<span class="${stageState(m)}"><b>${MILESTONES[m.id].title}</b>${m.waitDays?.[1] === 0 ? 'No wait' : m.waitDays ? formatDays(m.waitDays) : 'Wait unknown'}</span>`).join('')}</span>` : ''}
</a></li>`;

export function homePage({ library, generated, catalog, live }) {
  const managed = catalog.apps.filter((a) => a.managed).length;
  return layout({
    title: 'Greenlit: how long until anyone can connect?',
    description: 'Look up an app. See how far you get today, what the provider will ask for, and how long you will wait for OAuth approval.',
    page: 'home',
    body: `<section class="hero">
<h1>How long until anyone can connect?</h1>
<p class="lede">Creating an OAuth app takes minutes. Opening it to strangers can take months. Look up an app to see the whole path before you commit to it.</p>
${searchForm('', true)}
<p class="hint">${live ? 'No guide yet? An agent investigates it while you watch, usually in a few minutes.' : 'No guide yet? We collect the evidence live. Full guides for new apps need an API key on this server.'}</p>
</section>
<section id="library"><h2>Ready to use</h2>
<p class="sub">${plural(library.length, 'app')}, each with a different obstacle. A script re-read every quoted source on ${date(library[0]?.probes[0]?.checkedAt ?? Date.now())}.</p>
<ul class="cards">${library.map(card).join('')}</ul></section>
${generated.length ? `<section><h2>Investigated on request</h2><p class="sub">Produced automatically and checked by code, not by a person.</p><ul class="cards">${generated.slice(0, 12).map(card).join('')}</ul></section>` : ''}
<section id="catalog"><h2>Find another app</h2>
<p class="sub">Composio’s directory lists ${catalog.apps.length} toolkits that use OAuth. ${managed} come with a ready-made OAuth app. For the other ${catalog.apps.length - managed}, you bring your own.</p>
<label class="filter" for="filter">Filter the list</label><input id="filter" type="search" placeholder="Start typing" autocomplete="off">
<ul class="catalog" tabindex="0" aria-label="OAuth toolkits">${catalog.apps.map((a) => `<li data-name="${esc(a.name.toLowerCase())}"><a href="/new?q=${encodeURIComponent(a.name)}">${esc(a.name)}</a>${a.managed ? '<span>ready-made app</span>' : ''}</li>`).join('')}</ul>
<p id="no-match" class="sub" hidden>Not in the directory. You can still search for it at the top.</p></section>`,
  });
}

const refs = (item) => `<span class="refs">${item.kinds.map((k) => `<span class="kind ${k}">${KINDS[k]}</span>`).join('')}${item.evidence.map((id) => `<a href="#${esc(id)}" aria-label="Evidence ${esc(id)}">${esc(id)}</a>`).join('')}</span>`;

function trackSection(g) {
  const t = totals(g);
  const wait = !t.wait ? 'Total wait is unknown, because we found no published time for part of it.'
    : t.wait[1] === 0 ? 'We found no provider approval to wait for.' : `Waiting on the provider: ${formatDays(t.wait).toLowerCase()}.`;
  return `<section class="track" aria-label="Path to launch"><ol>${g.milestones.map((m) => `<li class="${stageState(m)}">
<h2>${MILESTONES[m.id].title}</h2>
<dl><div><dt>Your work</dt><dd>${formatMinutes(m.handsOnMinutes)}</dd></div><div><dt>Waiting</dt><dd>${formatDays(m.waitDays)}</dd></div></dl>
<p>${esc(m.note)}</p>${refs(m)}</li>`).join('')}</ol>
<p class="totals"><strong>${wait}</strong> Your own work: about ${formatMinutes(t.handsOn)}. Work times are our estimate. Waiting times come from the sources shown.</p></section>`;
}

const managedNote = (g, managed) => {
  if (managed === undefined || g.outcome === 'no_oauth') return '';
  return managed
    ? `<aside class="note good"><strong>Need users connected this week?</strong> Composio’s directory lists a ready-made OAuth app for ${esc(g.name)}. You can start on it and move to your own later; users reconnect once when you do. Your own app gives you your name on the consent screen, your own scopes and your own rate limits. ${ext('https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app', 'Compare the two')}</aside>`
    : `<aside class="note"><strong>You will need your own app.</strong> Composio’s directory lists ${esc(g.name)} as bring-your-own, so this work applies even if Composio handles the rest. ${ext('https://docs.composio.dev/toolkits/managed-auth', 'See the directory')}</aside>`;
};

function stepsSection(g) {
  const count = (o) => g.steps.filter((s) => s.owner === o).length;
  const provider = count('provider') ? ` ${plural(count('provider'), 'step')} ${count('provider') === 1 ? 'is' : 'are'} waiting on someone else.` : '';
  return `<section id="steps"><h2>What to do</h2>
<p class="sub">An agent can do ${plural(count('agent'), 'step')}. ${plural(count('you'), 'step')} ${count('you') === 1 ? 'needs' : 'need'} you.${provider} Ticks are saved in this browser.</p>
<ol class="steps">${g.steps.map((s, i) => `<li class="step" data-step="${i}">
${i === 0 || g.steps[i - 1].milestone !== s.milestone ? `<h3 class="stage">To reach: ${MILESTONES[s.milestone].title.toLowerCase()}</h3>` : ''}
<div class="step-body"><input type="checkbox" id="step-${i}" aria-describedby="step-d-${i}"><div>
<p class="step-title"><label for="step-${i}">${esc(s.title)}</label><span class="owner ${s.owner}">${OWNERS[s.owner]}</span></p>
<p id="step-d-${i}">${esc(s.detail)}</p>
<p class="step-foot">${s.url ? ext(s.url, `Open ${esc(host(s.url))}`) : ''}${refs(s)}</p></div></div></li>`).join('')}</ol></section>`;
}

const listSection = (id, title, items, row) => (items.length ? `<section id="${id}"><h2>${title}</h2><ul class="facts">${items.map((x) => `<li>${row(x)}${refs(x)}</li>`).join('')}</ul></section>` : '');

function evidenceSection(g) {
  if (!g.evidence.length && !g.probes.length) return '';
  const tests = g.probes.length ? `<h3>What we tested</h3><p class="sub">Live requests with no account and a made-up client. We did not sign in to ${esc(g.name)}, create an app or submit anything for review.</p>
<ul class="evidence">${g.probes.map((p) => `<li id="${esc(p.id)}"><b>${esc(p.id)}</b><div><p>${esc(p.target)}: ${esc(p.result)}</p><small>${p.ok ? 'Conclusive' : 'Inconclusive, not used as support'} · ${date(p.checkedAt)}</small></div></li>`).join('')}</ul>` : '';
  const sources = g.evidence.length ? `<h3>What the sources say</h3><p class="sub">Each passage was found word for word on the page. That proves it was there, not that we read it correctly, so open the ones that matter to you.</p>
<ul class="evidence">${g.evidence.map((e) => `<li id="${esc(e.id)}"><b>${esc(e.id)}</b><div><blockquote>${esc(e.quote)}</blockquote><small>${KINDS[e.kind]} · ${ext(e.url, esc(e.title || host(e.url)))} · ${date(e.checkedAt)}</small></div></li>`).join('')}</ul>` : '';
  return `<section id="sources"><h2>Evidence</h2>${tests}${sources}</section>`;
}

function provenance(g) {
  if (g.source === 'library') return `Library guide. Researched with an AI agent, then every quote and test re-run by script on ${date(g.probes[0].checkedAt)}.`;
  if (g.meta.mode === 'scout') return `Collected automatically on ${date(g.createdAt)} from ${plural(g.meta.pagesRead, 'page')}. No AI judgement was applied.`;
  const fixes = [
    g.meta.corrected ? `${plural(g.meta.corrected, 'quote')} failed the first check and went back for correction` : '',
    g.meta.dropped ? `${plural(g.meta.dropped, 'quote')} could not be confirmed and ${g.meta.dropped === 1 ? 'was' : 'were'} removed` : '',
  ].filter(Boolean).join('; ');
  return `Written by an agent on ${date(g.createdAt)} in about ${Math.max(1, Math.round(g.meta.seconds / 60))} min after opening ${plural(g.meta.pagesRead, 'page')}. Quotes checked by code, not reviewed by a person.${fixes ? ` ${fixes}.` : ''}`;
}

export function providerEmail(g) {
  return `Subject: Questions before we submit our OAuth app

Hello ${g.name} developer team,

We are building [your product], an AI agent that lets users connect their own ${g.name} account through OAuth. We expect to request these scopes: [scopes].

Before we apply, could you confirm:

${g.unknowns.map((u, i) => `${i + 1}. ${u.question}`).join('\n')}

Our app name is [app name] and our client ID is [client ID].

Thank you,
[Name, role, company]`;
}

export function agentBrief(g, url) {
  const by = (o) => g.steps.filter((s) => s.owner === o).map((s) => `- ${s.title}. ${s.detail}${s.url ? ` (${s.url})` : ''}`).join('\n');
  return `Help me get a ${g.name} OAuth app ready for users. The full guide with sources is at ${url}.md

Do these yourself, in this repository:
${by('agent') || '- Nothing yet. Help me prepare for the steps below.'}

Stop and hand these back to me, telling me exactly what to enter:
${by('you') || '- None'}
${g.gotchas.length ? `\nDesign around these:\n${g.gotchas.map((x) => `- ${x.title}. ${x.detail}`).join('\n')}\n` : ''}
Rules: read the client ID and secret from environment variables. Never ask me to paste a secret into this chat or commit one. If something does not match the guide, stop and tell me what you saw.`;
}

const copyButton = (target, label) => `<button type="button" data-copy="${target}">${label}</button>`;

export function guidePage(g, { managed, url, fresh }) {
  const rated = g.outcome === 'oauth';
  const title = rated ? `${g.name} OAuth app: setup and approval` : `${g.name}: ${g.outcome === 'no_oauth' ? 'no third-party OAuth found' : 'OAuth evidence'}`;
  const decision = g.decision ? `<section id="decision"><h2>The choice that changes your timeline</h2><p class="question">${esc(g.decision.question)}</p><ul class="options">${g.decision.options.map((o) => `<li><h3>${esc(o.label)}</h3><p>${esc(o.effect)}</p>${refs(o)}</li>`).join('')}</ul></section>` : '';
  const findings = g.findings?.length ? `<section id="found"><h2>What the docs say</h2><ul class="evidence plain">${g.findings.map((f) => `<li><div><h3>${esc(f.topic)}</h3><blockquote>${esc(f.quote)}</blockquote><small>${ext(f.url, esc(f.title || host(f.url)))}</small></div></li>`).join('')}</ul></section>` : '';
  const docs = g.docs?.length ? `<section><h2>Start reading here</h2><ul class="facts">${g.docs.map((d) => `<li>${ext(d.url, esc(d.title))}</li>`).join('')}</ul></section>` : '';
  const unknowns = g.unknowns.length ? `<section id="unknown"><h2>What we could not confirm</h2><ul class="facts">${g.unknowns.map((u) => `<li><h3>${esc(u.question)}</h3><p>${esc(u.why)}</p></li>`).join('')}</ul>
<details><summary>Ask ${esc(g.name)} directly: a drafted message</summary><pre id="provider-email">${esc(providerEmail(g))}</pre>${copyButton('provider-email', 'Copy message')}</details></section>` : '';
  const again = fresh ? `<section class="again"><h2>Something out of date?</h2><p class="sub">Run a new investigation. It ${g.source === 'library' ? 'is saved separately, so you can compare it with this guide' : 'replaces this version at the same link'}.</p><a class="button quiet" href="/new?q=${encodeURIComponent(g.domain || g.name)}&amp;fresh=1">Investigate ${esc(g.name)} again</a></section>` : '';
  return layout({
    title, description: g.verdict, page: 'guide',
    body: `<article data-slug="${esc(g.slug)}">
<header class="guide-head"><p class="crumb">${esc(g.domain)}</p><h1>${esc(g.name)}${rated ? pill(g.difficulty) : ''}</h1>
<p class="lede">${esc(g.verdict)}</p>
${g.steps.length ? '<p class="next" id="next" hidden></p>' : ''}
<div class="actions">${rated && g.startUrl ? `<a class="button" href="${esc(g.startUrl)}" rel="noopener nofollow" target="_blank">Create the app at ${esc(host(g.startUrl))}</a>` : ''}
${g.steps.length ? copyButton('agent-brief', 'Copy brief for your coding agent') : ''}${copyButton('share-link', 'Copy link')}<a href="/g/${esc(g.slug)}.md">Markdown</a></div></header>
${rated ? trackSection(g) : ''}
${managedNote(g, managed)}
${decision}
${listSection('ready', 'Have this ready', g.requirements, (x) => `<p>${esc(x.text)}</p>`)}
${g.steps.length ? stepsSection(g) : ''}
${listSection('gotchas', 'What will catch you out', g.gotchas, (x) => `<h3>${esc(x.title)}</h3><p>${esc(x.detail)}</p>`)}
${listSection('stuck', 'If you get stuck', g.blockers, (x) => `<h3>${esc(x.symptom)}</h3><p>${esc(x.action)}</p>`)}
${findings}${docs}${unknowns}
${evidenceSection(g)}
<p class="prov">${esc(provenance(g))} <a href="/method">How we check</a></p>
${again}
<pre id="share-link" hidden>${esc(url)}</pre>${g.steps.length ? `<pre id="agent-brief" hidden>${esc(agentBrief(g, url))}</pre>` : ''}
</article>`,
  });
}

export function newPage({ query, error, fresh, live }) {
  const ask = `<section class="hero"><h1>Which app?</h1>${error && query ? `<p class="error" role="alert">${esc(error)}</p>` : ''}${searchForm(query, true)}</section>`;
  const lede = live
    ? 'The agent is reading the provider’s docs, testing its OAuth endpoints and checking its own quotes. This usually takes a few minutes. You can leave this page and come back.'
    : 'Collecting evidence from the provider’s docs and OAuth endpoints. This takes about a minute.';
  return layout({
    title: query && !error ? `Investigating ${query}` : 'Investigate an app', description: 'Live OAuth investigation', page: 'new',
    body: error || !query ? ask : `<section class="hunt" data-query="${esc(query)}" data-fresh="${fresh ? 1 : ''}"><h1>Investigating ${esc(query)}</h1>
<p class="lede">${lede}</p>
<p id="status">Starting…</p><ol id="log" class="log" aria-live="polite"></ol>
<div id="failed" hidden><p class="error" role="alert"></p>${searchForm(query)}</div>
<noscript><p class="error">Live investigation needs JavaScript. The ready-made guides work without it.</p></noscript></section>`,
  });
}

export function methodPage({ verification, corrections }) {
  const total = (k) => verification.guides.reduce((n, g) => n + g[k], 0);
  return layout({
    title: 'How Greenlit checks its guides', description: 'What we test, what sources support, and what we cannot verify.',
    body: `<article class="prose"><h1>How we check</h1>
<p class="lede">The agent writes the guide. Code decides what counts as evidence.</p>
<section><h2>What the labels mean</h2>
<dl class="legend">
<dt><span class="kind tested">Tested</span></dt><dd>We sent a live request and saw this. These are endpoint checks with a made-up client. No provider account was used.</dd>
<dt><span class="kind documented">Documented</span></dt><dd>The provider’s own page says it, and a script found the exact passage there.</dd>
<dt><span class="kind reported">Reported</span></dt><dd>A developer or third party says it, and the passage was found there.</dd>
<dt><span class="kind estimate">Our judgement</span></dt><dd>No direct source. Useful advice, but treat it as an opinion.</dd></dl>
<p>A waiting time with no source is shown as Unknown, whatever the agent wrote.</p></section>
<section><h2>Latest check of the library</h2>
<p>On ${date(verification.checkedAt)} a script re-read ${total('pages')} pages and confirmed ${total('confirmed')} of ${total('quotes')} quotes.</p>
<div class="scroll"><table><thead><tr><th>Guide</th><th>Quotes confirmed</th><th>Pages</th><th>Live tests</th></tr></thead><tbody>${verification.guides.map((g) => `<tr><td><a href="/g/${esc(g.slug)}">${esc(g.name)}</a></td><td>${g.confirmed} of ${g.quotes}</td><td>${g.pages}</td><td>${g.probes.filter((p) => p.ok).length} of ${g.probes.length} conclusive</td></tr>`).join('')}</tbody></table></div></section>
<section><h2>What checking changed</h2><ul class="facts">${corrections.map((c) => `<li><h3>${esc(c.title)}</h3><p>${esc(c.detail)}</p></li>`).join('')}</ul></section>
<section><h2>What this does not prove</h2>
<ul class="facts"><li>A quote can be real and still be misread. The script checks words, not meaning.</li><li>We did not create apps in provider consoles or go through a review. Screens may differ from the docs.</li><li>Published review times are what providers say, not what developers get.</li><li>Pages that need JavaScript or a login cannot be read, so some providers will come back thin.</li></ul></section></article>`,
  });
}

export const errorPage = (title, message) => layout({ title, description: message, body: `<section class="hero"><h1>${esc(title)}</h1><p class="lede">${esc(message)}</p>${searchForm()}</section>` });

// ---- Markdown -------------------------------------------------------------

export function toMarkdown(g, { url, managed }) {
  const cite = (x) => ` _(${x.kinds.map((k) => KINDS[k]).join(', ')}${x.evidence.length ? `: ${x.evidence.join(', ')}` : ''})_`;
  const bullets = (title, items, f) => (items.length ? `\n## ${title}\n\n${items.map((x) => `- ${f(x)}`).join('\n')}\n` : '');
  const out = [`# ${g.name}: OAuth app setup and approval\n\n${g.verdict}\n\nSource: ${url}  \n${provenance(g)}\n`];
  if (g.outcome === 'oauth') {
    const rows = g.milestones.map((m) => `| ${MILESTONES[m.id].title} | ${formatMinutes(m.handsOnMinutes)} | ${formatDays(m.waitDays)} | ${m.note.replace(/\|/g, '/')}${cite(m)} |`);
    out.push(`\n**Difficulty:** ${DIFFICULTY[g.difficulty].label}\n\n| Milestone | Your work (estimate) | Waiting | Notes |\n|---|---|---|---|\n${rows.join('\n')}\n`);
    if (managed) out.push(`\nComposio’s directory lists a ready-made OAuth app for ${g.name}, which you can start on while you set up your own.\n`);
  }
  if (g.decision) out.push(bullets(`The choice that changes your timeline: ${g.decision.question}`, g.decision.options, (o) => `**${o.label}:** ${o.effect}${cite(o)}`));
  out.push(bullets('Have this ready', g.requirements, (x) => x.text + cite(x)));
  if (g.steps.length) out.push(`\n## What to do\n\n${g.steps.map((s, i) => `${i + 1}. [ ] **${s.title}** (${OWNERS[s.owner]}; to reach: ${MILESTONES[s.milestone].title.toLowerCase()})  \n   ${s.detail}${s.url ? ` ${s.url}` : ''}${cite(s)}`).join('\n')}\n`);
  out.push(bullets('What will catch you out', g.gotchas, (x) => `**${x.title}.** ${x.detail}${cite(x)}`));
  out.push(bullets('If you get stuck', g.blockers, (x) => `**${x.symptom}:** ${x.action}${cite(x)}`));
  out.push(bullets('What the docs say', g.findings ?? [], (f) => `**${f.topic}:** "${f.quote}" (${f.url})`));
  out.push(bullets('What we could not confirm', g.unknowns, (u) => `**${u.question}** ${u.why}`));
  out.push(bullets('Tests we ran', g.probes, (p) => `**${p.id}** ${p.target}: ${p.result}${p.ok ? '' : ' (inconclusive)'}`));
  out.push(bullets('Sources', g.evidence, (e) => `**${e.id}** "${e.quote}" (${e.url}, checked ${date(e.checkedAt)})`));
  return out.join('');
}
