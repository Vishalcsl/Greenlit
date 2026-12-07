// Pieces every page shares: the shell, the search box, the evidence disclosure and the forecast bars.
import { KINDS } from './guide.js';
import { icon } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const date = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
export const ext = (url, html, className = '') => `<a${className && ` class="${className}"`} href="${esc(url)}" rel="noopener nofollow" target="_blank">${html}<span class="sr"> (opens in a new tab)</span></a>`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const copyButton = (target, label, className = 'button quiet') => `<button type="button" class="${className}" data-copy="${target}">${icon('copy')}<span>${label}</span></button>`;

/** Which of the three signal states something is in. Always paired with words, never colour alone. */
export const SIGNAL_ICON = { clear: 'clear', wait: 'provider', unknown: 'warn', none: 'info' };

export function layout({ title, description, body, page = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#131315">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preload" href="/atkinson.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/orbitron.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<script src="/app.js" type="module"></script>
</head>
<body data-page="${page}">
<a class="skip" href="#main">Skip to content</a>
<header class="top"><a class="brand" href="/"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8"/><circle cx="16" cy="16" r="7"/></svg>Greenlit</a>
<nav aria-label="Main"><a href="/#board">Guides</a><a class="pill" href="/method">How we check${icon('next')}</a></nav></header>
<main id="main" tabindex="-1">${body}</main>
<footer class="foot">Providers change their rules. Confirm anything that decides your launch date.</footer>
<svg class="defs" aria-hidden="true"><defs><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="hatch-base" width="7" height="7"/><rect class="hatch-line" width="3" height="7"/></pattern><pattern id="led-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="2" fill="#fff"/></pattern><mask id="led" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="url(#led-dots)"/></mask></defs></svg>
<p id="say" class="sr" role="status"></p>
</body>
</html>`;
}

export const searchForm = (value = '', { label = 'App name or website', error = '' } = {}) => `<form class="search" action="/new" method="get" role="search">
<label for="q">${label}</label>
<div class="search-box">${icon('search')}<input id="q" name="q" value="${esc(value)}" maxlength="120" required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="asana.com"${error ? ' aria-invalid="true" aria-describedby="q-error"' : ''}><button class="button">See the date</button>
<ul id="q-list" role="listbox" aria-label="Apps" hidden></ul></div>
${error ? `<p class="error" id="q-error" role="alert">${esc(error)}</p>` : ''}</form>`;

/** "Documented, 2 sources" that opens to show the exact words. */
export function proof(item, g) {
  const found = item.evidence.map((id) => g.evidence.find((e) => e.id === id) ?? g.probes.find((p) => p.id === id)).filter(Boolean);
  const label = item.kinds.map((k) => KINDS[k]).join(' + ');
  if (!found.length) return `<p class="proof none">${icon('info')}${label}</p>`;
  return `<details class="proof"><summary>${icon('proof')}${label}<span class="sr">: show ${plural(found.length, 'source')}</span>${icon('down')}</summary>
<ul>${found.map((e) => `<li>${e.quote ? `<q>${esc(e.quote)}</q> ${ext(e.url, esc(host(e.url)))}` : `${esc(e.target)}: ${esc(e.result)}`}</li>`).join('')}</ul></details>`;
}

const n = (x) => `${Math.round(x * 100) / 100}%`;
export const bar = ({ x, workW, waitX, waitW, unknown }) => `<svg class="bar" aria-hidden="true"><rect class="work" x="${n(x)}" width="${n(workW)}" y="0" height="100%" rx="4"/><rect class="wait${unknown ? ' lost' : ''}" x="${n(waitX)}" width="${n(waitW)}" y="0" height="100%" rx="4"/></svg>`;
export const axis = (ticks) => `<svg class="axis" aria-hidden="true">${ticks.map((t) => `<text x="${n(t.x)}" y="13">${esc(t.label)}</text>`).join('')}</svg>`;
export const legend = `<ul class="legend"><li><i class="key work"></i>Your work</li><li><i class="key wait"></i>Their review</li><li><i class="key lost"></i>No published time</li></ul>`;
