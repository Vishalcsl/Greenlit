import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicAddress, parsePublicUrl, htmlToText } from '../src/net.js';
import { quoteOnPage, finaliseGuide, validateGuide, pageStore, formatDays, formatMinutes } from '../src/guide.js';
import { forecast, versus, signalAt, chart, visitorDay } from '../public/forecast.js';
import { parseQuery, slugify } from '../src/store.js';
import { excerpt } from '../src/agent.js';
import { draft, PAGE, URL_A } from './fixture.js';

const pages = () => { const p = pageStore(); p.add(URL_A, PAGE); return p; };

test('private and local addresses are refused', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) assert.equal(isPublicAddress(ip), false, ip);
  assert.equal(isPublicAddress('93.184.216.34'), true);
  for (const url of ['file:///etc/passwd', 'ftp://example.com', 'https://user:pass@example.com', 'http://localhost:3000']) assert.throws(() => parsePublicUrl(url), undefined, url);
});

test('scripts are dropped when a page is turned into text', () => {
  const text = htmlToText('<p>Hello&nbsp;there &amp; welcome</p><script>alert(1)</script>');
  assert.match(text, /Hello.there & welcome/);
  assert.doesNotMatch(text, /alert/);
});

test('a quote counts only when the page really says it', () => {
  assert.ok(quoteOnPage('Review takes 5 business days  on average', PAGE.text));
  assert.ok(!quoteOnPage('Review takes 3 business days on average', PAGE.text));
  assert.ok(!quoteOnPage('Review', PAGE.text), 'short fragments prove nothing');
});

test('labels come from checked evidence, not from the writer', () => {
  const raw = draft();
  raw.evidence.push({ id: 'S2', kind: 'documented', url: URL_A, quote: 'Every app is approved within one hour.' });
  raw.steps[0].evidence = ['S2', 'T9'];
  raw.steps[1].evidence = ['T1'];
  const { guide, rejected } = finaliseGuide(raw, { pages: pages(), probes: [{ id: 'T1', ok: true, target: 'x', result: 'y' }, { id: 'T2', ok: false, target: 'x', result: 'z' }] });
  assert.deepEqual(rejected.map((e) => e.id), ['S2']);
  assert.deepEqual(guide.steps[0].kinds, ['estimate'], 'a false quote and an invented test leave only judgement');
  assert.deepEqual(guide.steps[1].kinds, ['tested']);
  assert.deepEqual(guide.milestones[2].kinds, ['documented']);
});

test('a wait time without a source becomes unknown', () => {
  const raw = draft();
  raw.milestones[2].evidence = ['T1']; // a live endpoint says nothing about review time
  const { guide } = finaliseGuide(raw, { pages: pages(), probes: [{ id: 'T1', ok: true, target: 'x', result: 'y' }] });
  assert.equal(guide.milestones[2].waitDays, null);
  assert.equal(formatDays(guide.milestones[2].waitDays), 'Unknown');
  assert.equal(forecast(guide, undefined, '2026-12-07').state, 'unknown');
});

test('a forum cannot pass as provider documentation', () => {
  for (const url of ['https://stackoverflow.com/q/1', 'https://forum.example.com/t/1']) {
    const store = pageStore();
    store.add(url, { ...PAGE, url });
    const raw = draft();
    raw.evidence[0].url = url;
    assert.equal(finaliseGuide(raw, { pages: store }).guide.evidence[0].kind, 'reported');
  }
});

test('unsafe links are removed', () => {
  const raw = { ...draft(), startUrl: 'javascript:alert(1)' };
  raw.steps[0].url = 'http://127.0.0.1/admin';
  const { guide } = finaliseGuide(raw, { pages: pages() });
  assert.equal(guide.startUrl, '');
  assert.equal(guide.steps[0].url, '');
});

test('malformed drafts are explained, not accepted', () => {
  assert.deepEqual(validateGuide(draft()), []);
  const raw = draft();
  delete raw.verdict;
  raw.steps[0].owner = 'robot';
  assert.match(validateGuide(raw).join(), /verdict: missing.*owner: must be one of/);
  const swapped = draft();
  swapped.milestones[0].handsOnMinutes = [60, 10];
  assert.match(validateGuide(swapped).join(), /low, high/);
});

test('app names and websites are understood', () => {
  assert.equal(parseQuery('https://www.Notion.so/product').domain, 'notion.so');
  assert.deepEqual(parseQuery('  Google   Drive '), { query: 'Google Drive', domain: null });
  for (const bad of ['', '???', 'x'.repeat(121), 'http://127.0.0.1/', 'http://localhost']) assert.ok(parseQuery(bad).error, bad);
  assert.equal(slugify('Café & Co.'), 'cafe-and-co');
});

test('times read naturally', () => {
  assert.equal(formatMinutes([30, 60]), '30–60 min');
  assert.equal(formatMinutes([576, 1632]), '1–3 working days');
  assert.equal(formatDays([0, 0]), 'None');
  assert.equal(formatDays([28, 42]), '4–6 weeks');
});

test('long pages keep the part that was asked for', () => {
  const text = `${'a '.repeat(20000)}approval takes ten days${' b'.repeat(20000)}`;
  assert.match(excerpt(text, ['approval']), /approval takes ten days/);
});

test('the choice changes the date, the steps and how far you get', () => {
  const raw = draft();
  raw.decision = { question: 'Which?', options: [
    { label: 'Main', effect: '', evidence: [] },
    { label: 'Fast', effect: '', evidence: ['S1'], plan: [{ id: 'public', handsOnMinutes: [30, 60], waitDays: [0, 0] }], skipSteps: [2] },
    { label: 'Unsourced', effect: '', evidence: [], plan: [{ id: 'public', handsOnMinutes: [30, 60], waitDays: [1, 1] }] },
    { label: 'Private', effect: '', evidence: ['S1'], endsAt: 'pilot' },
  ] };
  assert.deepEqual(validateGuide(raw), []);
  const { guide } = finaliseGuide(raw, { pages: pages() });
  const on = (i) => forecast(guide, i, '2026-12-07', '2026-12-07');
  assert.match(on(0).title, /Anyone can connect by 14 Dec/);
  assert.equal(on(1).title, 'Anyone can connect today');
  assert.deepEqual(on(1).steps, [0, 1]);
  assert.equal(on(2).state, 'unknown', 'a wait without a source gives no date');
  assert.match(on(3).title, /Your chosen group/);
  raw.decision.options[0].skipSteps = [9];
  assert.match(validateGuide(raw).join(), /skipSteps/);
});

test('long work skips weekends', () => {
  const raw = draft();
  raw.milestones[0].handsOnMinutes = [480, 5 * 480];
  raw.milestones[2].waitDays = [0, 0];
  const { guide } = finaliseGuide(raw, { pages: pages() });
  assert.match(forecast(guide, undefined, '2026-12-10', '2026-12-10').title, /by 17 Dec/);
});

test('a contact without a source is never shown, and an address must be quoted', () => {
  const made = (support) => finaliseGuide({ ...draft(), support }, { pages: pages() }).guide.support;
  const base = draft().support;
  assert.equal(made(base).url, 'https://example.com/help');
  assert.equal(made({ ...base, evidence: [] }), null);
  assert.equal(made({ ...base, url: 'javascript:alert(1)' }), null);
  assert.equal(made({ ...base, email: 'guess@example.com' }).email, '');
  assert.equal(made(null), null);
});

test('the comparison shows only a saving the forecast supports', () => {
  const on = (waitDays, known) => {
    const raw = draft();
    raw.milestones[2].waitDays = waitDays;
    return versus(finaliseGuide(raw, { pages: pages() }).guide, 0, '2026-12-07', '2026-12-07', known);
  };
  assert.equal(on([7, 7]).title, 'Start up to 7 days sooner');
  const wait = on([7, 7]);
  assert.deepEqual([0, 3, 7].map((d) => signalAt(wait, d).own.text), ['7', '4', 'GO']);
  assert.match(signalAt(wait, 3).own.say, /is reviewing/);
  assert.equal(signalAt(on(null), 0).own.state, 'unknown');
  assert.equal(on([0, 0]).title, 'Save up to 2 hours of setup');
  assert.equal(on(null).title, 'Skip a review with no end date');
  const none = on([7, 7], { covers: false, note: 'No.' });
  assert.equal(none.title, 'This path needs your own app');
  assert.deepEqual(none.managed, {}, 'no saving is claimed');
});

test('dates follow the day of the visit', () => {
  const seen = (day) => { const f = forecast(draft(), undefined, day, day); return [chart(f).ticks[0].label, chart(f).ticks[1].label, f.rows.at(-1).end - f.start]; };
  const [a, b] = [seen('2026-12-07'), seen('2026-12-15')];
  assert.equal(a[0], 'Today');
  assert.equal(b[0], 'Today');
  assert.notEqual(a[1], b[1]);
  assert.equal(chart(forecast(draft(), undefined, '2026-12-20', '2026-12-15')).ticks[0].label, '20 Dec');
  const now = Date.parse('2026-12-15T20:00:00Z');
  assert.equal(visitorDay('2026-12-16', now), '2026-12-16', 'already tomorrow in India');
  for (const bad of ['2026-12-07', 'x', null]) assert.equal(visitorDay(bad, now), '2026-12-15');
});
