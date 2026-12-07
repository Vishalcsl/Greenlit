import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openStore, parseQuery } from './src/store.js';
import { investigate, InvestigationError } from './src/agent.js';
import { provider } from './src/models.js';
import { scout } from './src/scout.js';
import { forecast, visitorDay } from './public/forecast.js';
import { homePage, guidePage, newPage, methodPage, errorPage, toMarkdown } from './src/render.js';

const readJson = (f) => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, f), 'utf8'));
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };
const STATIC = Object.fromEntries(fs.readdirSync(path.join(import.meta.dirname, 'public')).map((f) => [`/${f}`, TYPES[path.extname(f)]]));
const HEADERS = {
  'content-security-policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

/** Why the model could not finish, in words a visitor can act on. Never includes raw API error text. */
function fallbackReason(e) {
  if (e.status === 401 || e.status === 403) return 'The server’s AI key was rejected.';
  if (e.status === 429 || e.code === 'rate_limit_exceeded') return 'The AI service is at its limit right now.';
  if (e instanceof InvestigationError) return e.message;
  return 'The AI service could not complete this request.';
}

export function createApp({
  store = openStore(), live = Boolean(provider()), agent = investigate, collect = scout,
  perHour = Number(process.env.GENERATIONS_PER_HOUR) || 6, perDay = Number(process.env.GENERATIONS_PER_DAY) || 60,
  trustProxy = process.env.TRUST_PROXY === '1',
} = {}) {
  const jobs = new Map();
  const starts = []; // { ip, at }

  // Use the last forwarded address: the host's proxy adds it, so a visitor cannot fake it.
  const clientIp = (req) => (trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  // An evidence-only result should not block a full guide once the agent is available.
  const reusable = (guide) => guide && !(live && guide.outcome === 'partial');

  /** What the search box suggests: finished guides first, then every app in the directory. */
  function suggestions(today) {
    const guides = [...store.library(), ...store.generated()].map((g) => ({ name: g.name, slug: g.slug, note: g.outcome === 'oauth' ? forecast(g, undefined, today, today).short : 'Evidence only' }));
    const known = new Set(guides.map((g) => g.name.toLowerCase()));
    return [...guides, ...store.catalog.apps.filter((a) => !known.has(a.name.toLowerCase())).map((a) => ({ name: a.name }))];
  }

  function limitMessage(ip) {
    const now = Date.now();
    while (starts.length && now - starts[0].at > 86_400_000) starts.shift();
    if (starts.length >= perDay) return 'This server has reached its daily limit for new investigations. The ready-made guides still work.';
    if (starts.filter((s) => s.ip === ip && now - s.at < 3_600_000).length >= perHour) return `You can start ${perHour} investigations an hour. Please try again later.`;
    if ([...jobs.values()].filter((j) => !j.done).length >= 4) return 'Several investigations are already running. Try again in a minute.';
    return null;
  }

  async function runJob(job, parsed) {
    const emit = (event) => { job.events.push(event); job.listeners.forEach((fn) => fn(event)); };
    try {
      let guide = null;
      if (live) {
        try { guide = await agent({ ...parsed, emit }); } catch (e) {
          console.error(`Agent failed for ${parsed.query}:`, e.status ?? '', e.message);
          emit({ kind: 'caught', text: `${fallbackReason(e)} Collecting evidence without it instead.` });
        }
      }
      guide ??= await collect({ ...parsed, emit });
      if (guide.outcome === 'not_found') emit({ kind: 'failed', text: guide.verdict || 'We could not identify that app. Try its website address.' });
      else emit({ kind: 'done', slug: store.save(guide, parsed.query).slug });
    } catch (e) {
      console.error(e);
      emit({ kind: 'failed', text: 'The investigation stopped unexpectedly. Please try again.' });
    } finally {
      job.done = true;
      setTimeout(() => jobs.delete(job.id), 30 * 60_000).unref();
    }
  }

  async function startGuide(req, json) {
    // Requiring JSON means another site cannot start paid work from a visitor's browser.
    if (!req.headers['content-type']?.startsWith('application/json')) return json({ error: 'Send JSON' }, 415);
    let body;
    try {
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 2000) throw new Error('too large'); }
      body = JSON.parse(raw);
    } catch { return json({ error: 'Could not read that request.' }, 400); }
    const parsed = parseQuery(body?.query);
    if (parsed.error) return json({ error: parsed.error }, 400);

    const existing = body.fresh ? null : store.find(parsed);
    if (reusable(existing)) return json({ slug: existing.slug });
    const key = parsed.query.toLowerCase();
    const running = [...jobs.values()].find((j) => !j.done && j.key === key);
    if (running) return json({ job: running.id });
    const ip = clientIp(req);
    const limited = limitMessage(ip);
    if (limited) return json({ error: limited }, 429);

    starts.push({ ip, at: Date.now() });
    const job = { id: crypto.randomUUID(), key, events: [], listeners: new Set(), done: false };
    jobs.set(job.id, job);
    runJob(job, parsed);
    return json({ job: job.id }, 202);
  }

  function streamJob(job, res) {
    res.writeHead(200, { ...HEADERS, 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
    const write = (event) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
      if (event.kind === 'done' || event.kind === 'failed') res.end();
    };
    job.events.forEach(write); // replay, so a reload or reconnect loses nothing
    if (res.writableEnded) return;
    const beat = setInterval(() => res.write(': waiting\n\n'), 15_000);
    job.listeners.add(write);
    res.on('close', () => { clearInterval(beat); job.listeners.delete(write); });
  }

  return http.createServer(async (req, res) => {
    const send = (status, type, body, extra = {}) => { res.writeHead(status, { ...HEADERS, 'content-type': `${type}; charset=utf-8`, ...extra }); res.end(body); };
    const html = (body, status = 200) => send(status, 'text/html', body, { 'cache-control': 'no-cache' }); // dates change daily
    const json = (body, status = 200) => send(status, 'application/json', JSON.stringify(body));
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = url.pathname;
      const today = visitorDay(url.searchParams.get('today'));

      if (req.method === 'POST' && route === '/api/guides') return await startGuide(req, json);
      if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'Not supported' }, 405);

      if (route === '/') return html(homePage({ library: store.library(), generated: store.generated(), catalog: store.catalog, live, today }));
      if (Object.hasOwn(STATIC, route)) return send(200, STATIC[route], fs.readFileSync(path.join(import.meta.dirname, 'public', route)), { 'cache-control': 'no-cache' });
      if (route === '/apps.json') return json(suggestions(today));
      if (route === '/healthz') return json({ ok: true, live });
      if (route === '/method') return html(methodPage({ verification: readJson('data/verification.json'), corrections: readJson('data/corrections.json') }));

      if (route === '/new') {
        const raw = url.searchParams.get('q') ?? '';
        const fresh = url.searchParams.get('fresh') === '1';
        const parsed = parseQuery(raw);
        const existing = parsed.error || fresh ? null : store.find(parsed);
        if (reusable(existing)) { res.writeHead(302, { ...HEADERS, location: `/g/${existing.slug}` }); return res.end(); }
        return html(newPage({ query: parsed.query ?? raw, error: parsed.error, fresh, live }), parsed.error && raw ? 400 : 200);
      }

      const jobId = route.match(/^\/api\/jobs\/([\w-]+)$/)?.[1];
      if (jobId) {
        const job = jobs.get(jobId);
        return job ? streamJob(job, res) : json({ error: 'That investigation has expired.' }, 404);
      }

      const [, slug, format] = route.match(/^\/g\/([a-z0-9-]+)(\.md|\.json)?$/) ?? [];
      const guide = slug && store.get(slug);
      if (guide) {
        const proto = trustProxy ? (req.headers['x-forwarded-proto']?.split(',')[0] ?? 'https') : 'http';
        const context = { url: `${proto}://${req.headers.host}/g/${slug}`, managed: store.managed(guide), fresh: live || guide.source !== 'library', path: Number.parseInt(url.searchParams.get('path'), 10) };
        if (format === '.json') return json(guide);
        if (format === '.md') return send(200, 'text/markdown', toMarkdown(guide, context));
        return html(guidePage(guide, context));
      }
      if (slug) return html(errorPage('No guide at this link', 'It may have been removed. Search for the app to get a new one.'), 404);
      return html(errorPage('Page not found', 'Look up an app instead.'), 404);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) html(errorPage('Something went wrong', 'Please try again.'), 500);
      else res.end();
    }
  });
}

if (process.argv[1] === import.meta.filename) {
  const port = Number(process.env.PORT) || 3000;
  const ai = provider();
  createApp().listen(port, () => {
    console.log(`Greenlit is running at http://localhost:${port}`);
    console.log(ai ? `Live agent: on (${ai})` : 'Live agent: off. New apps get evidence only. Add OPENAI_API_KEY or ANTHROPIC_API_KEY to .env for full guides.');
  });
}
