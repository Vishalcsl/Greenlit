// The guide shape, and the rule the product rests on: the writer proposes evidence,
// this file decides what counts. Nothing the model says can mark a claim as tested or documented.
import { parsePublicUrl } from './net.js';
import { MILESTONES } from '../public/forecast.js';

export { MILESTONES, formatMinutes, formatDays } from '../public/forecast.js';

export const DIFFICULTY = {
  easy: { label: 'Self-serve', hint: 'No provider approval before strangers can connect' },
  moderate: { label: 'Some waiting', hint: 'A routine review or checklist, usually days' },
  hard: { label: 'Long review', hint: 'Weeks of review, an assessment, or both' },
  gated: { label: 'Approval not guaranteed', hint: 'The provider chooses who gets access' },
  unrated: { label: 'Not rated', hint: 'Not enough evidence to rate' },
};
export const OWNERS = { agent: 'Agent can do it', you: 'You take over', provider: 'Provider decides' };
export const KINDS = { tested: 'Tested', documented: 'Documented', reported: 'Reported', estimate: 'Our judgement' };

const ids = { type: 'array', items: { type: 'string' }, description: 'Evidence ids (S1, S2…) or probe ids (T1, T2…) that support this. Empty if it is your judgement.' };
const str = (description) => ({ type: 'string', description });
const obj = (properties, optional = []) => ({
  type: 'object', additionalProperties: false, properties, required: Object.keys(properties).filter((k) => !optional.includes(k)),
});
const list = (items, description) => ({ type: 'array', items, description });
const RANGE_OR_NULL = { anyOf: [{ type: 'array', items: { type: 'number' } }, { type: 'null' }] };

export const GUIDE_SCHEMA = obj({
  outcome: { type: 'string', enum: ['oauth', 'no_oauth', 'not_found'], description: 'no_oauth: the app is real but has no third-party OAuth. not_found: you could not identify the app.' },
  name: str('Product name as the provider writes it'),
  domain: str('Main website hostname, e.g. notion.so'),
  verdict: str('One sentence, under 30 words: how far the developer gets on their own, and what stands between them and strangers connecting.'),
  difficulty: { type: 'string', enum: Object.keys(DIFFICULTY), description: Object.entries(DIFFICULTY).map(([k, v]) => `${k}: ${v.hint}`).join('. ') },
  startUrl: str('The page where the developer creates the OAuth app'),
  milestones: list(obj({
    id: { type: 'string', enum: Object.keys(MILESTONES) },
    handsOnMinutes: { type: 'array', items: { type: 'number' }, description: '[low, high] minutes of work to reach this milestone from the previous one' },
    waitDays: { anyOf: [{ type: 'array', items: { type: 'number' } }, { type: 'null' }], description: '[low, high] calendar days waiting on the provider. [0,0] if the provider’s setup guide reaches this point with no approval step. null if there is a review but no source states its length. Never guess.' },
    note: str('What you can do at this point, and the limit you will hit. Under 40 words.'),
    evidence: ids,
  }), 'Exactly three: self, pilot, public'),
  decision: { anyOf: [obj({
    question: str('The choice that most changes the timeline, e.g. which scope or app type'),
    options: list(obj({
      label: str('The answer in under 6 words, as the developer would say it'),
      effect: str('What it does to time, cost or limits. Under 30 words.'),
      evidence: ids,
      endsAt: { type: 'string', enum: Object.keys(MILESTONES), description: 'Only if this option can never reach public: the last milestone it reaches' },
      plan: list(obj({ id: { type: 'string', enum: ['pilot', 'public'] }, handsOnMinutes: { type: 'array', items: { type: 'number' } }, waitDays: RANGE_OR_NULL }), 'Only if this option changes the times in milestones. Leave it out of the option that milestones describes. Same rules for waitDays.'),
      skipSteps: { type: 'array', items: { type: 'number' }, description: 'Positions in steps, counted from 0, that this option makes unnecessary' },
    }, ['endsAt', 'plan', 'skipSteps'])),
  }), { type: 'null' }] },
  steps: list(obj({
    title: str('Imperative, under 10 words'),
    milestone: { type: 'string', enum: Object.keys(MILESTONES) },
    owner: { type: 'string', enum: Object.keys(OWNERS), description: 'agent: a coding agent can finish it without the provider account. you: needs a login, identity, legal or a judgement call. provider: waiting on them.' },
    detail: str('Exactly what to do, with field names and menu paths from the docs. Under 70 words.'),
    url: str('Where to do it, or empty string'),
    evidence: ids,
  }), '5 to 10 steps in order, across all milestones'),
  requirements: list(obj({ text: str('Something to have ready before applying'), evidence: ids })),
  gotchas: list(obj({ title: str('Under 10 words'), detail: str('What happens and how to avoid it. Under 50 words.'), evidence: ids }), 'Limits, irreversible choices, token expiry, hidden costs'),
  blockers: list(obj({ symptom: str('What the developer sees'), action: str('What to do next'), evidence: ids })),
  unknowns: list(obj({ question: str('A question phrased to the provider that the sources do not answer'), why: str('Why it matters to the plan') })),
  support: { anyOf: [obj({
    team: str('The provider’s team that answers developers, e.g. Slack Developer Support'),
    url: str('Their contact form or support page'),
    email: str('Only if a quote you cite contains this exact address. Otherwise empty string.'),
    note: str('What to pick or know when you get there. Under 25 words, or empty string.'),
    evidence: ids,
  }), { type: 'null' }], description: 'Where a developer asks the provider a question about their app. null if no page you opened says. Never guess an address.' },
  evidence: list(obj({
    id: str('S1, S2, …'),
    kind: { type: 'string', enum: ['documented', 'reported'], description: 'documented: the provider’s own page. reported: forum, blog or third party.' },
    url: str('A page you opened with read_page'),
    quote: str('Copied character for character from that page, one continuous passage of 20 to 300 characters, no ellipsis'),
  })),
});

/** Small JSON Schema checker covering only what GUIDE_SCHEMA uses. */
export function schemaErrors(schema, value, path = 'guide') {
  if (schema.anyOf) return schema.anyOf.some((s) => !schemaErrors(s, value, path).length) ? [] : [`${path}: wrong shape`, ...schemaErrors(schema.anyOf[0], value, path)];
  if (schema.type === 'null') return value === null ? [] : [`${path}: must be null`];
  if (schema.type === 'array') return Array.isArray(value) ? value.flatMap((v, i) => schemaErrors(schema.items, v, `${path}[${i}]`)) : [`${path}: must be a list`];
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${path}: must be an object`];
    return [
      ...schema.required.filter((k) => !(k in value)).map((k) => `${path}.${k}: missing`),
      ...Object.keys(value).filter((k) => !(k in schema.properties)).map((k) => `${path}.${k}: not a known field`),
      ...Object.entries(schema.properties).flatMap(([k, s]) => (k in value ? schemaErrors(s, value[k], `${path}.${k}`) : [])),
    ];
  }
  if (typeof value !== schema.type || (schema.type === 'number' && !Number.isFinite(value))) return [`${path}: must be a ${schema.type}`];
  if (schema.enum && !schema.enum.includes(value)) return [`${path}: must be one of ${schema.enum.join(', ')}`];
  return [];
}

export function validateGuide(raw) {
  const errors = schemaErrors(GUIDE_SCHEMA, raw);
  if (errors.length || raw.outcome !== 'oauth') return errors;
  if (raw.milestones.map((m) => m.id).join() !== 'self,pilot,public') errors.push('guide.milestones: must be exactly self, pilot, public in that order');
  const options = raw.decision?.options ?? [];
  if (options.some((o) => o.skipSteps?.some((i) => !Number.isInteger(i) || i < 0 || i >= raw.steps.length))) errors.push('guide.decision.options.skipSteps: must be positions in steps, counted from 0');
  for (const m of [...raw.milestones, ...options.flatMap((o) => o.plan ?? [])]) {
    for (const key of ['handsOnMinutes', 'waitDays']) {
      const r = m[key];
      if (r && (r.length !== 2 || r[0] < 0 || r[0] > r[1])) errors.push(`guide.milestones.${m.id}.${key}: must be [low, high]`);
    }
  }
  if (raw.steps.length < 3) errors.push('guide.steps: needs at least 3 steps');
  return errors;
}

const normalise = (s) => s.normalize('NFKC').toLowerCase()
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
  .replace(/\s+/g, ' ').replace(/\s+([.,;:)])/g, '$1').trim();

export function quoteOnPage(quote, pageText) {
  const q = normalise(quote);
  return q.length >= 20 && normalise(pageText).includes(q);
}

const COMMUNITY = /^(forums?|community|discuss|discourse)\.|(^|\.)(reddit\.com|news\.ycombinator\.com|stackoverflow\.com|stackexchange\.com|medium\.com|dev\.to|groups\.google\.com|hackernoon\.com|quora\.com|x\.com|twitter\.com|substack\.com)$/i;
const safeUrl = (u) => { try { return parsePublicUrl(u).href; } catch { return ''; } };
const pageKey = (u) => { try { const x = new URL(u); x.hash = ''; return x.href.replace(/\/$/, ''); } catch { return u; } };

/** Looks up a page by any address it was requested at or redirected to. */
export function pageStore() {
  const map = new Map();
  return {
    add(requested, page) { map.set(pageKey(requested), page); map.set(pageKey(page.url), page); },
    get: (url) => map.get(pageKey(url)),
    get count() { return new Set(map.values()).size; },
  };
}

export function checkEvidence(evidence, pages) {
  return evidence.map((e) => {
    const page = pages.get(e.url);
    let problem = null;
    if (!page) problem = 'this page was never opened';
    else if (page.status >= 400) problem = `the page returned HTTP ${page.status}`;
    else if (!quoteOnPage(e.quote, page.text)) problem = 'these exact words are not on the page';
    let host = '';
    try { host = new URL(e.url).hostname; } catch { /* handled as a problem above */ }
    return { ...e, kind: COMMUNITY.test(host) ? 'reported' : e.kind, title: page?.title ?? '', verified: !problem, problem };
  });
}

/**
 * Turns a draft into a publishable guide. Unverified quotes and unknown ids are removed,
 * labels are derived from what is left, and any wait time without support becomes "unknown".
 */
export function finaliseGuide(raw, { pages, probes = [], checkedAt = new Date().toISOString() }) {
  const checked = checkEvidence(raw.evidence, pages);
  const tests = probes.map((p, i) => ({ ...p, id: p.id ?? `T${i + 1}`, kind: 'tested', checkedAt }));
  const good = new Map([...checked.filter((e) => e.verified).map((e) => [e.id, e]), ...tests.filter((t) => t.ok).map((t) => [t.id, t])]);
  const support = (item) => {
    const evidence = [...new Set(item.evidence)].filter((id) => good.has(id));
    const kinds = [...new Set(evidence.map((id) => good.get(id).kind))];
    return { ...item, evidence, kinds: kinds.length ? kinds : ['estimate'] };
  };
  // A probe shows an endpoint is alive. It says nothing about how long a review takes.
  const sourced = (x) => x.kinds.some((k) => k === 'documented' || k === 'reported');
  const milestones = raw.milestones.map((m) => { const s = support(m); return { ...s, waitDays: sourced(s) ? s.waitDays : null }; });
  const option = (o) => { const s = support(o); return { ...s, ...(o.plan && { plan: o.plan.map((p) => ({ ...p, waitDays: sourced(s) ? p.waitDays : null })) }) }; };
  // A wrong contact wastes days, so one without a source is dropped, and an address must be in the quote itself.
  const contact = (c) => {
    const s = c && support(c);
    if (!s || !sourced(s) || !safeUrl(s.url)) return null;
    const quoted = s.evidence.some((id) => good.get(id).quote?.toLowerCase().includes(s.email.toLowerCase()));
    return { ...s, url: safeUrl(s.url), email: /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(s.email) && quoted ? s.email : '' };
  };
  const guide = {
    ...raw,
    startUrl: safeUrl(raw.startUrl),
    milestones,
    decision: raw.decision && { ...raw.decision, options: raw.decision.options.map(option) },
    steps: raw.steps.map((s) => ({ ...support(s), url: safeUrl(s.url) })),
    requirements: raw.requirements.map(support),
    gotchas: raw.gotchas.map(support),
    blockers: raw.blockers.map(support),
    support: contact(raw.support),
    evidence: checked.filter((e) => e.verified).map(({ problem, verified, ...e }) => ({ ...e, checkedAt })),
    probes: tests,
  };
  return { guide, rejected: checked.filter((e) => !e.verified) };
}
