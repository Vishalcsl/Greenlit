// The guide: a launch forecast that answers "when?", a step player that answers "what now?",
// and a toolkit for everything you only need sometimes. Works without JavaScript as one stacked page.
import { DIFFICULTY, OWNERS, MILESTONES, KINDS } from './guide.js';
import { forecast, versus, signalAt, chart, defaultPath, isoDay, SIGNAL } from '../public/forecast.js';
import { esc, date, host, ext, plural, copyButton, layout, proof, bar, axis, legend, SIGNAL_ICON } from './html.js';
import { agentBrief, stepPrompt, followUp, providerEmail } from './text.js';
import { icon, mark } from './icons.js';
import { TOPICS } from './scout.js';

const sentences = (text) => text.split(/(?<=[.!?…])\s+(?=[A-Z“‘])/);
/** Safe inside a script tag: the only way out of one is "<". */
const dataBlock = (value) => `<script type="application/json" id="guide-data">${JSON.stringify(value).replace(/</g, '\\u003c')}</script>`;

function forecastSection(g, path, today) {
  const f = forecast(g, path, today);
  const c = chart(f);
  const last = g.milestones.at(-1);
  const options = g.decision ? `<fieldset class="choice"><legend>${esc(g.decision.question)}</legend>
${g.decision.options.map((o, i) => `<div class="option"><input type="radio" name="path" id="path-${i}" value="${i}"${i === path ? ' checked' : ''}><label for="path-${i}"><span class="dot" aria-hidden="true"></span>${esc(o.label)}</label>
<div class="effect"><p>${esc(o.effect)}</p>${proof(o, g)}</div></div>`).join('')}</fieldset>` : '';
  return `<section class="forecast" data-state="${f.state}" aria-labelledby="f-title">
<div class="ask">${options}<div class="start"><label for="start">Start date</label><input type="date" id="start" value="${today}" min="${today}"></div></div>
<div class="answer"><div id="f-answer"><p class="signal"><span class="signal-icon">${Object.entries(SIGNAL_ICON).slice(0, 3).map(([k, v]) => `<span class="is-${k}">${icon(v)}</span>`).join('')}</span><span id="f-signal">${SIGNAL[f.state]}</span></p>
<h2 id="f-title">${esc(f.title)}</h2><p id="f-detail">${esc(f.detail)}</p></div>
<div class="gantt"><div class="gantt-axis" id="f-axis">${axis(c.ticks)}</div>
<ol>${f.rows.map((r, i) => `<li data-row="${r.id}" class="${r.blocked ? 'blocked' : ''}"><b>${MILESTONES[r.id].title}</b>${bar(c.bars[i])}<span class="when">${esc(r.when)}</span><small class="cost">${esc(r.cost)}</small></li>`).join('')}</ol>
${legend}</div>
<details class="limits" data-base="${defaultPath(g)}"${path === defaultPath(g) ? '' : ' hidden'}><summary>${icon('info')}Limits at each stage${icon('down')}</summary>
<dl>${g.milestones.map((m) => `<div><dt>${MILESTONES[m.id].title}</dt><dd>${esc(m.note)}${proof(m, g)}</dd></div>`).join('')}</dl>
<p>Work times are our estimate. Review times are what the sources say${last.waitDays === null ? ', and here they say nothing' : ''}.</p></details></div></section>`;
}

const TIMES = { when: 'Users can connect', review: 'Provider review', work: 'Setup work, estimated' };
const TRADES = [['Name users see', 'Composio’s', 'Yours'], ['Rate limits', 'Shared with others', 'Your own'], ['Permissions', 'What its app allows', 'What you get approved']];

/** A traffic signal made of LEDs. Lit green means go; amber counts down; coral has no end. */
const signal = (side, name, s) => `<div class="light" data-light="${side}" data-state="${s.state}"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="lens" cx="100" cy="100" r="98"/><circle class="leds" cx="100" cy="100" r="91" mask="url(#led)"/><text x="100" y="104" mask="url(#led)" data-size="${s.text.length}">${s.text}</text></svg>
<p><strong>${name}</strong><span class="reading"><span class="sr" data-count>${/\d/.test(s.text) ? s.text : ''}</span> <span data-say>${esc(s.say)}</span></span></p></div>`;

/** The hero: what the ready-made app saves, in the same dates as the forecast above, next to what it costs you. */
function versusSection(g, managed, path, today) {
  const v = versus(g, path, today, today, managed.paths?.[path]);
  const now = signalAt(v, 0);
  const cell = (side, label, text, key) => `<td role="cell" data-label="${label}"${key ? ` data-${side}="${key}"` : ''}>${esc(text ?? '')}</td>`;
  const row = (side, name, i) => `<tr role="row"><th role="rowheader" scope="row">${name}</th>${Object.entries(TIMES).map(([k, label]) => cell(side, label, v[side][k], k)).join('')}${TRADES.map((t) => cell(side, t[0], t[i])).join('')}</tr>`;
  return `<section class="versus" data-covers="${v.covers}" aria-labelledby="v-title">
<div class="versus-say"><h2 id="v-title">${esc(v.title)}</h2>
<p class="if-covered">Use Composio’s ready-made ${esc(g.name)} app now and build yours alongside. Users reconnect once when you switch.</p><p id="v-note">${esc(v.note)}</p>
<div class="versus-go">${ext(managed.url, `${icon('open')}<span>Use Composio’s app</span>`, 'button go if-covered')}<a class="button line" href="#steps">${icon('down')}<span>Build my own</span></a></div></div>
<div class="race"><div class="housing">${signal('managed', 'Composio’s app', now.managed)}${signal('own', 'Your own app', now.own)}</div>
<div class="scrub"${v.race.total ? '' : ' hidden'}><label for="v-day">Drag to see the wait</label><output id="v-at" for="v-day">${esc(now.at)}</output><input type="range" id="v-day" min="0" max="${v.race.total}" value="0" aria-valuetext="${esc(now.at)}"></div></div>
<table role="table" class="if-covered" aria-label="Composio’s app and your own app compared"><thead role="rowgroup"><tr role="row"><td role="cell"></td>${[...Object.values(TIMES), ...TRADES.map((t) => t[0])].map((x) => `<th role="columnheader" scope="col">${x}</th>`).join('')}</tr></thead>
<tbody role="rowgroup">${row('managed', 'Composio’s app', 1)}${row('own', 'Your own app', 2)}</tbody></table>
<p class="versus-source">${ext('https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app', 'Source: Composio docs')}</p></section>`;
}

const managedNote = (g, managed) => {
  if (!managed || g.outcome === 'no_oauth') return '';
  return managed.ready
    ? `<p class="strip">${icon('test')}<span>Composio lists a ready-made ${esc(g.name)} app, so you can skip registration and review to start. ${ext(managed.url, 'Set it up')}</span></p>`
    : `<p class="strip">${icon('info')}<span>Composio lists ${esc(g.name)} as bring-your-own app, so you need these steps either way. ${ext('https://docs.composio.dev/toolkits/managed-auth', 'See the list')}</span></p>`;
};

/** The one button that moves this step forward, chosen by who owns it. */
function stepAction(g, s, i) {
  const open = s.url ? ext(s.url, `${icon('open')}<span>Open ${esc(host(s.url))}</span>`, `button${s.owner === 'you' ? '' : ' quiet'}`) : '';
  if (s.owner === 'you') return open;
  return `${copyButton(`copy-${i}`, s.owner === 'agent' ? 'Copy prompt for my agent' : 'Copy a follow-up message', 'button')}${s.owner === 'agent' ? open.replace(/Open [^<]+/, 'Read the docs') : ''}`;
}

function playerSection(g, path, url, today) {
  const { steps } = forecast(g, path, today);
  const first = steps[0];
  const shown = (i) => steps.includes(i);
  const warnings = g.steps.map(() => []);
  // A trap belongs on the first step that rests on the same evidence. The rest stay in the toolkit.
  for (const x of g.gotchas) {
    const i = g.steps.findIndex((s) => s.evidence.some((id) => id.startsWith('S') && x.evidence.includes(id)));
    if (i >= 0) warnings[i].push(x);
  }
  const group = (id) => {
    const rows = g.steps.map((s, i) => ({ s, i })).filter(({ s }) => s.milestone === id);
    return rows.length ? `<li class="leg" data-leg="${id}"${rows.some(({ i }) => shown(i)) ? '' : ' hidden'}><h3><span class="lamp">${icon('check')}</span>${MILESTONES[id].title}</h3>
<ol>${rows.map(({ s, i }) => `<li${shown(i) ? '' : ' hidden'}><a href="#step-${i}" data-go="${i}"${i === first ? ' aria-current="step"' : ''}><span class="num">${icon('check')}</span><span class="name">${esc(s.title)}</span><span class="who" title="${OWNERS[s.owner]}">${icon(s.owner)}</span></a></li>`).join('')}</ol></li>` : '';
  };
  return `<section id="steps" class="player" aria-labelledby="steps-h"><div class="section-head"><h2 id="steps-h">Set it up</h2>
<div class="progress"><span id="done-count">${plural(steps.length, 'step')}</span><svg class="meter" aria-hidden="true"><rect class="track" width="100%" height="100%" rx="4"/><rect id="meter" width="0" height="100%" rx="4"/></svg></div>
<p class="kept" id="kept" hidden><span id="kept-text">Saved in this browser</span><button type="button" class="button ghost" data-reset>${icon('again')}<span>Start over</span></button></p></div>
<div class="stage"><nav aria-label="Steps"><ol class="rail">${Object.keys(MILESTONES).map(group).join('')}</ol>
<ul class="who-key">${Object.entries(OWNERS).map(([k, v]) => `<li>${icon(k)}${v}</li>`).join('')}</ul></nav>
<div class="cards">${g.steps.map((s, i) => `<article class="step owner-${s.owner}${i === first ? ' on' : ''}" id="step-${i}" data-step="${i}"${shown(i) ? '' : ' hidden'}>
<p class="badge">${icon(s.owner)}${OWNERS[s.owner]}</p>
<h3 tabindex="-1">${esc(s.title)}</h3>
<ul class="todo">${sentences(s.detail).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
${warnings[i].map((x) => `<details class="trap"><summary>${icon('warn')}${esc(x.title)}${icon('down')}</summary><p>${esc(x.detail)}</p></details>`).join('')}
<div class="step-actions">${stepAction(g, s, i)}</div>
${proof(s, g)}
<div class="step-foot"><button type="button" class="button ghost" data-back>${icon('back')}<span>Back</span></button><button type="button" class="button go" data-done>${icon('check')}<span>Mark done</span></button></div>
${s.owner === 'you' ? '' : `<pre id="copy-${i}" hidden>${esc(s.owner === 'agent' ? stepPrompt(g, s, url) : followUp(g))}</pre>`}</article>`).join('')}
<article class="step finish" id="finish"><span class="finish-lamp">${icon('check')}</span><h3 tabindex="-1">All steps done</h3><p>Connect from an account that has never seen your app. If that works, you are live.</p><div class="step-actions"><button type="button" class="button quiet" data-reset>${icon('again')}<span>Start over</span></button></div></article></div></div></section>`;
}

const asks = (g) => Boolean(g.support || g.unknowns.length);
const contactButton = (g, label, className = 'button quiet') => `<button type="button" class="${className}" popovertarget="contact">${icon('ask')}<span>${label}</span></button>`;

const supportSite = (g) => g.support?.url || (g.domain ? `https://${g.domain}` : '');

/** A ready message, the address it goes to, and the provider's own door. We never send anything. */
function contactPanel(g) {
  const s = g.support;
  const text = providerEmail(g);
  const [subject, ...body] = text.split('\n');
  const mail = s?.email && `mailto:${s.email}?subject=${encodeURIComponent(subject.replace('Subject: ', ''))}&body=${encodeURIComponent(body.join('\n').trim())}`;
  const site = supportSite(g);
  const to = mail ? `<a href="mailto:${esc(s.email)}" id="contact-to">${esc(s.email)}</a>${copyButton('contact-to', 'Copy email', 'button ghost')}`
    : `<span class="to-form"><strong>${site ? ext(site, esc(site.replace(/^https:\/\/(www\.)?|\/$/g, ''))) : 'Their website'}</strong><small>${esc(s?.team ?? g.name)} ${s ? 'takes messages on this page. We found no published email.' : 'has no developer contact that we could find.'}</small></span>`;
  return `<div id="contact" class="contact" popover role="dialog" aria-labelledby="contact-h"><div class="contact-head"><h2 id="contact-h">Ask ${esc(s?.team ?? g.name)}</h2><button type="button" class="button ghost" popovertarget="contact" popovertargetaction="hide" aria-label="Close">${icon('close')}</button></div>
<div class="contact-to"><span class="to">${mail ? 'To' : 'Send through'}</span>${to}</div>
<label for="contact-text">Message. Fill in the [brackets].</label>
<textarea id="contact-text" rows="10" spellcheck="true">${esc(text)}</textarea>
<div class="step-actions">${mail ? `<a class="button" id="contact-mail" href="${esc(mail)}">${icon('open')}<span>Open in my email</span></a>` : ''}${copyButton('contact-text', 'Copy message', mail ? 'button quiet' : 'button')}${site ? ext(site, `${icon('open')}<span>${s ? 'Open their support page' : 'Open their site'}</span>`, 'button quiet') : ''}</div>
${s?.note ? `<p class="sub">${esc(s.note)}</p>` : ''}${s ? proof(s, g) : ''}</div>`;
}

/** The page ends on a person to ask, with the address in full view. */
function deskSection(g) {
  const { email } = g.support ?? {};
  const site = supportSite(g);
  return `<section class="desk" aria-labelledby="desk-h"><div><h2 id="desk-h">Ask ${esc(g.support?.team ?? g.name)}</h2>
<p class="address">${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : site ? ext(site, esc(host(site))) : ''}</p>${g.support?.note ? `<p>${esc(g.support.note)}</p>` : ''}</div>
${contactButton(g, 'Write the message', 'button')}</section>`;
}

/** After KokonutUI's Slide Text Button: on hover or focus the label rolls up and says what happens next. */
const rollLink = (href, ic, label, next, className = 'button quiet') => `<a class="${className} roll" href="${href}">${icon(ic)}<span class="roll-text"><span>${label}</span><span aria-hidden="true">${next}</span></span></a>`;

const fold = (name, title, body) => `<details name="${name}"><summary>${esc(title)}${icon('down')}</summary><div>${body}</div></details>`;

function toolkit(g) {
  const tests = g.probes.length ? `<h4>Tested by us</h4><p class="sub">Requests with a made-up client. We never signed in or submitted an app.</p><ul class="sources">${g.probes.map((p) => `<li><p>${esc(p.target)}</p><small>${esc(p.result)}${p.ok ? '' : ' Not used as support.'}</small></li>`).join('')}</ul>` : '';
  const byPage = Object.values(Object.groupBy(g.evidence, (e) => e.url));
  const tabs = [
    ['ready', 'ready', 'Have ready', g.requirements.length, () => `<ul class="checks">${g.requirements.map((x, i) => `<li><input type="checkbox" id="ready-${i}" data-ready><label for="ready-${i}">${esc(x.text)}</label>${proof(x, g)}</li>`).join('')}</ul>`],
    ['traps', 'warn', 'Watch out', g.gotchas.length, () => g.gotchas.map((x) => fold('traps', x.title, `<p>${esc(x.detail)}</p>${proof(x, g)}`)).join('')],
    ['stuck', 'help', 'I’m stuck', g.blockers.length, () => `<p class="sub">What are you seeing?</p>${g.blockers.map((x) => fold('stuck', x.symptom, `<p>${esc(x.action)}</p>${proof(x, g)}`)).join('')}`],
    ['ask', 'ask', 'Still unknown', g.unknowns.length, () => `<ul class="facts">${g.unknowns.map((u) => `<li><strong>${esc(u.question)}</strong><p>${esc(u.why)}</p></li>`).join('')}</ul>${contactButton(g, 'Put these in a message', 'button')}`],
    ['sources', 'proof', 'Sources', g.evidence.length + g.probes.filter((p) => p.ok).length, () => `${tests}${byPage.length ? '<h4>Quoted pages</h4>' : ''}${byPage.map((list) => fold('sources', list[0].title || host(list[0].url), `<ul class="sources">${list.map((e) => `<li><q>${esc(e.quote)}</q> <small>${KINDS[e.kind]}, ${date(e.checkedAt)}</small></li>`).join('')}</ul>${ext(list[0].url, 'Open the page')}`)).join('')}`],
  ].filter(([, , , count]) => count);
  if (!tabs.length) return '';
  return `<section class="toolkit" aria-labelledby="kit-h"><h2 id="kit-h">When you need it</h2>
<div class="tabs" data-tabs>${tabs.map(([id, ic, label, count], i) => `<a href="#${id}" id="tab-${id}"${i ? '' : ' class="on"'}>${icon(ic)}${label}<span class="count">${count}</span></a>`).join('')}</div>
${tabs.map(([id, , label, , body], i) => `<div class="panel${i ? '' : ' on'}" id="${id}"><h3>${label}</h3>${body()}</div>`).join('')}</section>`;
}

/** No model ran, so there is no forecast. Show which questions the docs answered and which they did not. */
function evidenceBoard(g) {
  const board = TOPICS.map(({ topic }) => ({ topic, hits: (g.findings ?? []).filter((f) => f.topic === topic) }));
  return `<section class="forecast" data-state="none"><div class="answer solo"><p class="signal"><span class="signal-icon">${icon('info')}</span>Evidence only</p>
<h2>${board.filter((b) => b.hits.length).length} of ${board.length} questions answered by the docs</h2><p>Nobody has judged these passages, so there is no date and no rating.</p></div></section>
<section aria-labelledby="found-h"><h2 id="found-h">What the docs say</h2><div class="board">${board.map(({ topic, hits }) => (hits.length
    ? `<details name="found"><summary>${icon('clear')}${topic}${icon('down')}</summary><div>${hits.map((f) => `<p><q>${esc(f.quote)}</q></p><p>${ext(f.url, esc(f.title || host(f.url)))}</p>`).join('')}</div></details>`
    : `<p class="missing">${icon('missing')}${topic}<span>Not found</span></p>`)).join('')}</div></section>
${g.docs?.length ? `<section aria-labelledby="docs-h"><h2 id="docs-h">Read these first</h2><ul class="facts">${g.docs.map((d) => `<li>${ext(d.url, esc(d.title))}</li>`).join('')}</ul></section>` : ''}`;
}

export function guidePage(g, { managed, url, fresh, path }) {
  const rated = g.outcome === 'oauth';
  const chosen = g.decision?.options[path] ? path : defaultPath(g);
  const today = isoDay(Date.now());
  const slim = rated && {
    name: g.name, milestones: g.milestones.map(({ id, handsOnMinutes, waitDays }) => ({ id, handsOnMinutes, waitDays })),
    decision: g.decision && { options: g.decision.options.map(({ plan, endsAt, skipSteps }) => ({ plan, endsAt, skipSteps })) },
    steps: g.steps.map(({ title, milestone }) => ({ title, milestone })), managed: managed?.paths,
  };
  return layout({
    title: rated ? `${g.name} OAuth app: launch date and setup` : `${g.name}: ${g.outcome === 'no_oauth' ? 'no third-party OAuth found' : 'OAuth evidence'}`,
    description: g.verdict, page: 'guide',
    body: `<div class="guide" data-slug="${esc(g.slug)}">
<header class="guide-head">${mark(g.slug, esc(g.name[0]))}<div><h1>${esc(g.name)}</h1><p>${rated ? `OAuth app setup: <strong>${DIFFICULTY[g.difficulty].label}</strong>` : g.outcome === 'no_oauth' ? 'No third-party OAuth found' : 'What we could find'}</p></div>
<div class="actions">${asks(g) ? contactButton(g, `Contact ${esc(g.name)}`) : ''}${g.steps.length ? copyButton(`brief-${g.decision ? chosen : 0}`, 'Copy plan for my agent') : ''}${copyButton('share-link', 'Copy link')}</div></header>
${rated ? forecastSection(g, chosen, today) : g.outcome === 'partial' ? evidenceBoard(g) : `<p class="lede">${esc(g.verdict)}</p>`}
${rated && managed?.ready ? versusSection(g, managed, chosen, today) : managedNote(g, managed)}
${g.steps.length ? playerSection(g, chosen, url, today) : ''}
${toolkit(g)}
${asks(g) ? deskSection(g) : ''}
<nav class="prov" aria-label="About this guide">${rollLink('/method', 'proof', 'How we check', 'See the method')}${rollLink(`/g/${esc(g.slug)}.md`, 'doc', 'Markdown version', 'Open as text')}${fresh ? rollLink(`/new?q=${encodeURIComponent(g.domain || g.name)}&amp;fresh=1`, 'again', 'Investigate again', 'Run a new check', 'button') : ''}</nav>
${asks(g) ? contactPanel(g) : ''}
<pre id="share-link" hidden>${esc(url)}</pre>
${g.steps.length ? (g.decision?.options ?? [null]).map((_, i) => `<pre id="brief-${i}" data-brief="${i}" hidden>${esc(agentBrief(g, url, i))}</pre>`).join('') : ''}
${slim ? dataBlock(slim) : ''}</div>`,
  });
}
