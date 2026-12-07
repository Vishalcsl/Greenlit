// Evidence-only fallback, used when there is no API key or the model is unavailable.
// It finds the provider's docs, runs the same probes and pulls out the passages that matter.
// It does not rate or estimate, because that takes judgement this code does not have.
import { readPage } from './net.js';
import { probeDiscovery, probeToken } from './probe.js';

const MAX_PAGES = 14;
export const TOPICS = [
  { topic: 'Review and approval', re: /\b(app review|review process|submit (your|the) (app|integration|application)|must be (approved|reviewed|verified)|approval (process|is required)|before (it|your app) can be (published|used))\b/i },
  { topic: 'Waiting time', not: /token|session|code|trial/i, re: /\b(\d+\s*(-|–|to)\s*)?\d+\s+(business |working )?(days|weeks)\b.*\b(review|approv|verif|respon|process)|\b(review|approv|verif)\w*\b.*\b\d+\s+(business |working )?(days|weeks)\b/i },
  { topic: 'Limits before approval', not: /not limited to/i, re: /\b(limited to|up to|maximum of)\b.{0,50}\b(users|installs|installations|accounts|workspaces|test users)\b|\b(unverified|unlisted|unpublished|development mode|draft) (app|mode)/i },
  { topic: 'Creating the app', re: /\b(create|register) (an?|your|a new) ([\w.]+ ){0,3}(app|application|integration|client)\b/i },
  { topic: 'Redirect URLs', re: /\b(redirect|callback) ur[il]s?\b.*\b(must|exact|match|https|require)/i },
  { topic: 'Token lifetime', re: /\b(access|refresh) tokens?\b.*\b(expire|valid for|lifetime|lasts?)\b/i },
];
const INTERESTING = /oauth|authoriz|authentic|app-?review|publish|verif|marketplace|submit|getting-started|create-.*app|distribut/i;

async function tryRead(url) {
  try {
    const page = await readPage(url);
    return page.status < 400 && !page.thin ? page : null;
  } catch { return null; }
}

const registrable = (host) => host.split('.').slice(/\.(co|com|org|net)\.[a-z]{2}$/.test(host) ? -3 : -2).join('.');

export async function scout({ query, domain, emit = () => {} }) {
  const started = Date.now();
  const base = registrable(domain ?? `${query.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`);
  emit({ kind: 'note', text: `Looking for ${base} and its developer docs` });

  const starts = [`https://${base}/`, `https://developers.${base}/`, `https://developer.${base}/`, `https://docs.${base}/`, `https://${base}/developers`, `https://developers.${base}/llms.txt`, `https://docs.${base}/llms.txt`];
  const found = (await Promise.all(starts.map(tryRead)));
  if (!found.some(Boolean)) {
    return { outcome: 'not_found', name: query, domain: base, verdict: domain ? `We could not open ${base}. Check the address and try again.` : `We could not find a website for “${query}”. Try again with its web address, for example example.com.` };
  }

  const pages = new Map();
  const queue = new Map();
  const visit = (page) => {
    if (!page || pages.has(page.url)) return;
    pages.set(page.url, page);
    emit({ kind: 'read', text: page.title || page.url, url: page.url, ok: true });
    const mdLinks = [...page.text.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => ({ url: m[1], text: '' }));
    for (const l of [...page.links, ...(page.links.length ? [] : mdLinks)]) {
      let host = '';
      try { host = registrable(new URL(l.url).hostname); } catch { continue; }
      const score = (/oauth/i.test(l.url + l.text) ? 4 : 0) + (/review|publish|verif|submit|distribut/i.test(l.url + l.text) ? 4 : 0) + (INTERESTING.test(l.url + l.text) ? 1 : 0) - (/blog|legal|privacy|terms|login|signup|careers/i.test(l.url) ? 4 : 0);
      if (host === base && score > 0 && !pages.has(l.url)) queue.set(l.url, Math.max(score, queue.get(l.url) ?? 0));
    }
  };
  found.forEach(visit);
  while (queue.size && pages.size < MAX_PAGES && Date.now() - started < 45_000) {
    const next = [...queue].sort((a, b) => b[1] - a[1]).slice(0, Math.min(4, MAX_PAGES - pages.size)).map(([url]) => url);
    next.forEach((url) => queue.delete(url));
    (await Promise.all(next.map(tryRead))).forEach(visit);
  }

  const probes = await probeDiscovery([base, `api.${base}`, `auth.${base}`, `accounts.${base}`, `login.${base}`, `mcp.${base}`]);
  const tokenEndpoint = probes.find((p) => p.tokenEndpoint && !p.target.startsWith('mcp.'))?.tokenEndpoint;
  if (tokenEndpoint) probes.push(await probeToken(tokenEndpoint));
  probes.filter((p) => p.ok).forEach((p) => emit({ kind: 'probe', text: `${p.target}: ${p.result}`, ok: true }));

  const checkedAt = new Date().toISOString();
  const findings = [];
  const seen = new Set();
  for (const { topic, re, not } of TOPICS) {
    for (const page of [...pages.values()].filter((p) => !p.url.endsWith('llms.txt')).sort((a, b) => /oauth|review/i.test(b.url) - /oauth|review/i.test(a.url))) {
      const lines = page.text.split('\n');
      const line = lines.find((l) => l.length > 45 && l.length < 600 && !/[{}<>]|^\s*\||=>|":|\]\(http/.test(l) && re.test(l) && !not?.test(l) && !seen.has(l));
      if (!line) continue;
      seen.add(line);
      // "You only need a review if you:" is useless without the list that follows it.
      const rest = line.trim().endsWith(':') ? lines.slice(lines.indexOf(line) + 1).filter((l) => l.trim()).slice(0, 3) : [];
      findings.push({ topic, quote: [line, ...rest].map((l) => l.trim()).join(' ').slice(0, 400), url: page.url, title: page.title });
      if (findings.filter((f) => f.topic === topic).length === 2) break;
    }
  }
  const docs = [...pages.values()].filter((p) => /oauth/i.test(p.url + p.title)).slice(0, 5).map((p) => ({ url: p.url, title: p.title || p.url }));
  const missing = TOPICS.slice(0, 3).filter((t) => !findings.some((f) => f.topic === t.topic)).map((t) => t.topic.toLowerCase());
  const label = domain ? base.split('.')[0].replace(/^./, (c) => c.toUpperCase()) : query;

  return {
    outcome: 'partial', name: label, domain: base, difficulty: 'unrated', startUrl: docs[0]?.url ?? '',
    verdict: findings.length
      ? `We found ${findings.length} relevant passages in the provider’s own docs. This is evidence only: nobody has rated the difficulty or estimated the time.`
      : 'We reached the site but found no OAuth guidance in its public pages. Docs that need JavaScript or a login are not readable here.',
    milestones: [], decision: null, steps: [], requirements: [], gotchas: [], blockers: [],
    unknowns: [
      { question: 'Do we need approval before users outside our own account can connect, and is there a user limit until then?', why: 'This decides your launch date.' },
      { question: 'How long does that review usually take, and what most often causes a rejection?', why: missing.length ? `We did not find a clear statement on: ${missing.join(', ')}.` : 'Confirm that the passages we found are current.' },
    ],
    evidence: [], findings, docs,
    probes: probes.map((p, i) => ({ ...p, id: `T${i + 1}`, kind: 'tested', checkedAt })),
    meta: { mode: 'scout', seconds: Math.round((Date.now() - started) / 1000), pagesRead: pages.size, corrected: 0, dropped: 0 },
  };
}
