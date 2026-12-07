// Every page except the guide itself: home, live investigation, method and errors.
import fs from 'node:fs';
import path from 'node:path';
import { KINDS } from './guide.js';
import { forecast, chart, defaultPath, isoDay } from '../public/forecast.js';
import { esc, date, plural, layout, searchForm, bar, axis, legend, SIGNAL_ICON } from './html.js';
import { icon, mark } from './icons.js';

export { guidePage } from './guide-page.js';
export { toMarkdown } from './text.js';

/** Drop a photo in public/ under one of these names and it replaces the drawn car. */
const HERO = ['hero.webp', 'hero.jpg', 'hero.png'].find((f) => fs.existsSync(path.join(import.meta.dirname, '../public', f))) ?? 'hero.svg';

const BOARD_DAYS = 98;
const ORDER = { clear: 0, wait: 1, unknown: 2 };

/** One row per app on the same calendar, so the difference is visible before any reading. */
function board(guides, today) {
  const rows = guides.filter((g) => g.outcome === 'oauth').map((g) => ({ g, path: defaultPath(g), f: forecast(g, undefined, today, today) }))
    .sort((a, b) => ORDER[a.f.state] - ORDER[b.f.state] || a.f.rows.at(-1).end - b.f.rows.at(-1).end);
  const { ticks } = chart(rows[0].f, BOARD_DAYS);
  return `<div class="launches"><div class="launch-axis">${axis(ticks)}</div><ul>${rows.map(({ g, f, path }) => {
    const bars = chart(f, BOARD_DAYS).bars;
    const stage = f.rows.findLastIndex((r) => r.reached);
    // Show the whole journey as one bar: work first, then the longest wait.
    const lost = bars.find((b) => b.unknown);
    const one = lost ? { ...bars[0], waitX: bars[0].x + bars[0].workW, waitW: 100 - bars[0].workW, unknown: true }
      : { x: 0, workW: bars[stage].waitW ? bars[stage].waitX : bars[stage].x + bars[stage].workW, waitX: bars[stage].waitX, waitW: bars[stage].waitW };
    return `<li data-state="${f.state}"><a href="/g/${esc(g.slug)}">${mark(g.slug, esc(g.name[0]))}<span class="app"><b>${esc(g.name)}</b><small>${esc(g.decision?.options[path].label ?? 'Standard setup')}</small></span>${bar(one)}<span class="tag">${icon(SIGNAL_ICON[f.state])}${esc(f.short)}</span></a></li>`;
  }).join('')}</ul>${legend}</div>`;
}

export function homePage({ library, generated, catalog, live, today = isoDay(Date.now()) }) {
  return layout({
    title: 'Greenlit: know your OAuth launch date before you start',
    description: 'Pick an app. See when anyone can connect to it through your OAuth app, then follow the steps.',
    page: 'home',
    body: `<section class="hero"><div class="hero-art"><img src="/${HERO}" alt="" width="1000" height="800"></div><h1><span>Know your OAuth</span> launch date</h1>
<p class="lede">See when real users can connect, before you build. Then follow the steps.</p>
${searchForm()}
<p class="hint">${icon('agent')}${live ? `Not listed? An agent investigates it live, for any of ${catalog.apps.length} OAuth apps or a web address.` : 'Not listed? We collect the evidence live. A full guide for a new app needs an API key on this server.'}</p></section>
<section id="board" class="grid-band" data-day="${today}" aria-labelledby="board-h"><div class="section-head"><h2 id="board-h">If you started today</h2><p>When anyone can connect, on the path shown. Open one to change it.</p></div>${board(library, today)}</section>
${generated.length ? `<section class="lookups" aria-labelledby="gen-h"><div class="section-head"><h2 id="gen-h">Looked up here</h2><p>Checked by code, not by a person.</p></div><ul class="chips">${generated.slice(0, 12).map((g) => `<li><a href="/g/${esc(g.slug)}">${mark(g.slug, esc(g.name[0]))}<b>${esc(g.name)}</b><small>${g.outcome === 'oauth' ? esc(forecast(g, undefined, today, today).short) : g.outcome === 'no_oauth' ? 'No OAuth' : 'Evidence only'}</small></a></li>`).join('')}</ul></section>` : ''}`,
  });
}

export function newPage({ query, error, fresh, live }) {
  const stages = [['search', 'Find the docs'], ['read', 'Read them'], ['probe', 'Test the endpoints'], ...(live ? [['check', 'Check every quote']] : [])];
  return layout({
    title: query && !error ? `Investigating ${query}` : 'Investigate an app', description: 'Live OAuth investigation', page: 'new',
    body: error || !query ? `<section class="hero"><h1>Which app?</h1>${searchForm(query, { error: query ? error : '' })}</section>`
      : `<section class="hunt" data-query="${esc(query)}" data-fresh="${fresh ? 1 : ''}"><header class="guide-head">${mark('', esc(query[0].toUpperCase()))}<div><h1>${esc(query)}</h1><p>${live ? 'Usually a few minutes. You can leave and come back.' : 'Collecting evidence. About a minute.'}</p></div><p id="status" class="clock">0:00</p></header>
<ol class="pipeline" id="pipeline">${stages.map(([id, label]) => `<li data-stage="${id}"><span class="lamp">${icon('check')}</span><b>${label}</b><small data-count>Waiting</small></li>`).join('')}</ol>
<div id="failed" hidden><p class="error" role="alert"></p>${searchForm(query, { label: 'Try a name or web address' })}</div>
<div class="feed"><h2>Live</h2><ol id="log" tabindex="0" aria-label="Activity"></ol></div>
<noscript><p class="error">Live lookup needs JavaScript. The ready-made guides work without it.</p></noscript></section>`,
  });
}

const MEANING = {
  tested: ['test', 'We sent a live request and saw it.'],
  documented: ['doc', 'The provider’s page says it, word for word.'],
  reported: ['ask', 'Someone else says it, word for word.'],
  estimate: ['info', 'No source. Treat it as our opinion.'],
};

export function methodPage({ verification, corrections }) {
  const total = (k) => verification.guides.reduce((n, g) => n + g[k], 0);
  return layout({
    title: 'How Greenlit checks its guides', description: 'What we test, what sources support, and what we cannot verify.', page: 'method',
    body: `<div class="method"><header class="hero"><h1>The agent writes. Code decides what counts.</h1></header>
<ol class="flow"><li>${icon('agent')}<b>Agent drafts</b><span>It reads the docs and copies quotes.</span></li><li>${icon('search')}<b>Code looks for each quote</b><span>The exact words must be on the page.</span></li><li>${icon('stop')}<b>No match, no claim</b><span>The quote goes back once, then is dropped.</span></li><li>${icon('missing')}<b>No source, no date</b><span>An unsupported wait becomes “No date”.</span></li></ol>
<section aria-labelledby="labels-h"><h2 id="labels-h">What each label means</h2><dl class="meanings">${Object.entries(MEANING).map(([k, [ic, text]]) => `<div><dt>${icon(ic)}${KINDS[k]}</dt><dd>${text}</dd></div>`).join('')}</dl></section>
<section aria-labelledby="latest-h"><div class="section-head"><h2 id="latest-h">${total('confirmed')} of ${total('quotes')} quotes confirmed</h2><p>${plural(total('pages'), 'page')} re-read on ${date(verification.checkedAt)}</p></div>
<div class="scroll" tabindex="0" role="region" aria-labelledby="latest-h"><table><thead><tr><th scope="col">Guide</th><th scope="col">Quotes found</th><th scope="col">Pages</th><th scope="col">Useful live tests</th></tr></thead><tbody>${verification.guides.map((g) => `<tr><th scope="row"><a href="/g/${esc(g.slug)}">${mark(g.slug, esc(g.name[0]))}${esc(g.name)}</a></th><td>${g.confirmed} of ${g.quotes}</td><td>${g.pages}</td><td>${g.probes.filter((p) => p.ok).length} of ${g.probes.length}</td></tr>`).join('')}</tbody></table></div></section>
<section aria-labelledby="fixed-h"><h2 id="fixed-h">What checking changed</h2><div class="board">${corrections.map((c) => `<details name="fixed"><summary>${icon('again')}${esc(c.title)}${icon('down')}</summary><div><p>${esc(c.detail)}</p></div></details>`).join('')}</div></section>
<section aria-labelledby="limits-h"><h2 id="limits-h">What this cannot prove</h2><ul class="facts"><li>That we read a quote correctly. The script checks words, not meaning.</li><li>That consoles match the docs. We created no apps and sent none for review.</li><li>That a review will be on time. These are published times.</li><li>Anything on pages that need JavaScript or a login.</li></ul></section></div>`,
  });
}

export const errorPage = (title, message) => layout({ title, description: message, body: `<section class="hero"><h1>${esc(title)}</h1><p class="lede">${esc(message)}</p>${searchForm()}</section>` });
