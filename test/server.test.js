import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';
import { openStore } from '../src/store.js';
import { finaliseGuide, pageStore } from '../src/guide.js';
import { draft, PAGE, URL_A } from './fixture.js';

const pages = pageStore();
pages.add(URL_A, PAGE);
const made = () => ({ ...finaliseGuide(draft(), { pages }).guide, meta: { mode: 'agent', model: 'test', seconds: 1, pagesRead: 1, corrected: 0, dropped: 0 } });

async function serve(t, options = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'greenlit-'));
  const app = createApp({ store: openStore({ dataDir }), live: true, agent: async () => made(), collect: async () => { throw new Error('not expected'); }, perHour: 50, perDay: 50, trustProxy: false, ...options });
  await new Promise((r) => app.listen(0, r));
  t.after(() => { app.closeAllConnections(); app.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://localhost:${app.address().port}`;
  const get = (p) => fetch(base + p, { redirect: 'manual' });
  const ask = (query, extra = {}) => fetch(`${base}/api/guides`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, ...extra }) });
  const events = async (job) => (await (await get(`/api/jobs/${job}`)).text()).split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
  return { base, dataDir, get, ask, events };
}

test('library guides open by name or website and can be shared', async (t) => {
  const { get, ask } = await serve(t);
  for (const slug of ['github', 'linear', 'notion', 'slack', 'gmail', 'linkedin']) {
    const html = await (await get(`/g/${slug}`)).text();
    for (const part of ['Your own account', 'Pilot users', 'Anyone', 'Agent can do it', 'You take over']) assert.ok(html.includes(part), `${slug}: ${part}`);
    for (const part of ['popovertarget="contact"', 'Open their support page', 'Composio’s app', 'Start over']) assert.ok(html.includes(part), `${slug}: ${part}`);
    const { support } = await (await get(`/g/${slug}.json`)).json();
    assert.ok(html.includes(support.email ? `mailto:${support.email}?` : 'We found no published email'), `${slug}: where the message goes`);
    assert.doesNotMatch(html, /Researched with an AI agent/);
    assert.equal((await get(`/g/${slug}.md`)).status, 200);
    assert.equal((await (await get(`/g/${slug}.json`)).json()).slug, slug);
  }
  assert.equal((await (await ask('https://www.notion.so')).json()).slug, 'notion');
  assert.equal((await get('/new?q=Slack')).headers.get('location'), '/g/slack');
  for (const p of ['/', '/method', '/healthz', '/style.css', '/app.js', '/forecast.js', '/motion.js', '/atkinson.woff2', '/apps.json']) assert.equal((await get(p)).status, 200, p);
});

test('a new app is investigated, streamed, saved and escaped', async (t) => {
  const { get, ask, events, dataDir } = await serve(t, { agent: async ({ emit }) => { emit({ kind: 'read', text: 'Docs', ok: true }); return made(); } });
  const { job } = await (await ask('Acme')).json();
  const log = await events(job);
  assert.deepEqual(log.map((e) => e.kind), ['read', 'done']);
  assert.deepEqual(await events(job), log, 'a reconnect replays everything');
  const html = await (await get(`/g/${log[1].slug}`)).text();
  assert.ok(html.includes('Acme &lt;b&gt;') && !html.includes('Acme <b>'));
  assert.ok(openStore({ dataDir }).get(log[1].slug), 'it survives a restart');
  assert.equal((await (await ask('acme')).json()).slug, log[1].slug, 'asking again reuses it');
});

test('if the model fails, evidence is collected instead', async (t) => {
  const scout = { ...made(), name: 'Acme', outcome: 'partial', difficulty: 'unrated', milestones: [], steps: [], evidence: [], findings: [], docs: [], meta: { mode: 'scout', seconds: 1, pagesRead: 1, corrected: 0, dropped: 0 } };
  const { ask, events, get } = await serve(t, { agent: async () => { throw new Error('secret upstream text'); }, collect: async () => scout });
  const log = await events((await (await ask('Acme')).json()).job);
  assert.deepEqual(log.map((e) => e.kind), ['caught', 'done']);
  assert.doesNotMatch(JSON.stringify(log), /secret upstream/);
  assert.equal((await get(`/g/${log[1].slug}`)).status, 200);
});

test('an unknown app ends with advice, not a guide', async (t) => {
  const { ask, events } = await serve(t, { agent: async () => ({ outcome: 'not_found', verdict: 'Add the website.' }) });
  assert.deepEqual(await events((await (await ask('zzz')).json()).job), [{ kind: 'failed', text: 'Add the website.' }]);
});

test('bad requests and limits', async (t) => {
  const { base, get, ask } = await serve(t, { perHour: 1 });
  assert.equal((await fetch(`${base}/api/guides`, { method: 'POST', body: '{"query":"x"}' })).status, 415);
  assert.equal((await ask('')).status, 400);
  assert.equal((await ask('One')).status, 202);
  const limited = await ask('Two');
  assert.equal(limited.status, 429);
  assert.match((await limited.json()).error, /1 investigation/);
  for (const p of ['/nope', '/g/nope', '/g/..%2f..%2fpackage', '/api/jobs/nope']) assert.equal((await get(p)).status, 404, p);
});
