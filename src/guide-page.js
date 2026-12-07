// The guide: a launch forecast that answers "when?", a step player that answers "what now?",
// and a toolkit for everything you only need sometimes. Works without JavaScript as one stacked page.
import { OWNERS, MILESTONES, KINDS } from './guide.js';
import { forecast, chart, defaultPath, isoDay, SIGNAL } from '../public/forecast.js';
import { esc, date, host, ext, plural, copyButton, layout, proof, bar, axis, legend, SIGNAL_ICON } from './html.js';
import { agentBrief, stepPrompt, followUp, providerEmail, provenance } from './text.js';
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

const managedNote = (g, managed) => {
  if (managed === undefined || g.outcome === 'no_oauth') return '';
  return managed
    ? `<p class="strip">${icon('test')}<span><strong>Skip setup for now?</strong> Composio lists a ready-made ${esc(g.name)} app you can start on. ${ext('https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app', 'Compare the two')}</span></p>`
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
<div class="progress"><span id="done-count">${plural(steps.length, 'step')}</span><svg class="meter" aria-hidden="true"><rect class="track" width="100%" height="100%" rx="4"/><rect id="meter" width="0" height="100%" rx="4"/></svg></div></div>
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

const fold = (name, title, body) => `<details name="${name}"><summary>${esc(title)}${icon('down')}</summary><div>${body}</div></details>`;

function toolkit(g) {
  const tests = g.probes.length ? `<h4>Tested by us</h4><p class="sub">Requests with a made-up client. We never signed in or submitted an app.</p><ul class="sources">${g.probes.map((p) => `<li><p>${esc(p.target)}</p><small>${esc(p.result)}${p.ok ? '' : ' Not used as support.'}</small></li>`).join('')}</ul>` : '';
  const byPage = Object.values(Object.groupBy(g.evidence, (e) => e.url));
  const tabs = [
    ['ready', 'ready', 'Have ready', g.requirements.length, () => `<ul class="checks">${g.requirements.map((x, i) => `<li><input type="checkbox" id="ready-${i}" data-ready><label for="ready-${i}">${esc(x.text)}</label>${proof(x, g)}</li>`).join('')}</ul>`],
    ['traps', 'warn', 'Watch out', g.gotchas.length, () => g.gotchas.map((x) => fold('traps', x.title, `<p>${esc(x.detail)}</p>${proof(x, g)}`)).join('')],
    ['stuck', 'help', 'I’m stuck', g.blockers.length, () => `<p class="sub">What are you seeing?</p>${g.blockers.map((x) => fold('stuck', x.symptom, `<p>${esc(x.action)}</p>${proof(x, g)}`)).join('')}`],
    ['ask', 'ask', 'Still unknown', g.unknowns.length, () => `<ul class="facts">${g.unknowns.map((u) => `<li><strong>${esc(u.question)}</strong><p>${esc(u.why)}</p></li>`).join('')}</ul>${copyButton('provider-email', `Copy an email to ${esc(g.name)}`, 'button')}<pre id="provider-email" hidden>${esc(providerEmail(g))}</pre>`],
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
    steps: g.steps.map(({ title, milestone }) => ({ title, milestone })),
  };
  return layout({
    title: rated ? `${g.name} OAuth app: launch date and setup` : `${g.name}: ${g.outcome === 'no_oauth' ? 'no third-party OAuth found' : 'OAuth evidence'}`,
    description: g.verdict, page: 'guide',
    body: `<div class="guide" data-slug="${esc(g.slug)}">
<header class="guide-head">${mark(g.slug, esc(g.name[0]))}<div><h1>${esc(g.name)}</h1><p>${rated ? 'OAuth app: launch date and setup' : g.outcome === 'no_oauth' ? 'No third-party OAuth found' : 'What we could find'}</p></div>
<div class="actions">${g.steps.length ? copyButton(`brief-${g.decision ? chosen : 0}`, 'Copy plan for my agent') : ''}${copyButton('share-link', 'Copy link')}</div></header>
${rated ? forecastSection(g, chosen, today) : g.outcome === 'partial' ? evidenceBoard(g) : `<p class="lede">${esc(g.verdict)}</p>`}
${managedNote(g, managed)}
${g.steps.length ? playerSection(g, chosen, url, today) : ''}
${toolkit(g)}
<p class="prov">${esc(provenance(g))} <a href="/method">How we check</a> <a href="/g/${esc(g.slug)}.md">Markdown version</a>${fresh ? ` <a href="/new?q=${encodeURIComponent(g.domain || g.name)}&amp;fresh=1">Investigate again</a>` : ''}</p>
<pre id="share-link" hidden>${esc(url)}</pre>
${g.steps.length ? (g.decision?.options ?? [null]).map((_, i) => `<pre id="brief-${i}" data-brief="${i}" hidden>${esc(agentBrief(g, url, i))}</pre>`).join('') : ''}
${slim ? dataBlock(slim) : ''}</div>`,
  });
}
