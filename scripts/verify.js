// Re-opens every page the library cites, checks each quote is still there, reruns the live OAuth probes,
// and rebuilds data/library from data/drafts. Run it on a schedule to catch provider changes.
//   npm run verify              all guides
//   npm run verify -- slack     one guide
import fs from 'node:fs/promises';
import { readPage } from '../src/net.js';
import { probeDiscovery, probeToken } from '../src/probe.js';
import { pageStore, validateGuide, finaliseGuide } from '../src/guide.js';

const only = process.argv.slice(2);
const files = (await fs.readdir('data/drafts')).filter((f) => f.endsWith('.json') && (!only.length || only.includes(f.slice(0, -5))));
const report = [];
let problems = 0;

for (const file of files) {
  const slug = file.slice(0, -5);
  const { probePlan, category, challenge, ...raw } = JSON.parse(await fs.readFile(`data/drafts/${file}`, 'utf8'));
  const errors = validateGuide(raw);
  if (errors.length) { console.error(`${slug}: ${errors.join('; ')}`); problems++; continue; }

  const pages = pageStore();
  await Promise.all([...new Set(raw.evidence.map((e) => e.url))].map(async (url) => {
    try { pages.add(url, await readPage(url)); } catch (e) { console.error(`  ${slug}: ${url}: ${e.message}`); }
  }));
  const probes = [...await probeDiscovery(probePlan.hosts), await probeToken(probePlan.tokenEndpoint)];
  const { guide, rejected } = finaliseGuide(raw, { pages, probes });

  const usable = new Set([...guide.evidence, ...guide.probes.filter((p) => p.ok)].map((e) => e.id));
  const items = [...raw.milestones, ...(raw.decision?.options ?? []), ...raw.steps, ...raw.requirements, ...raw.gotchas, ...raw.blockers, ...(raw.support ? [raw.support] : [])];
  const cited = new Set(items.flatMap((x) => x.evidence));
  const dangling = [...cited].filter((id) => !usable.has(id) && !rejected.some((r) => r.id === id));
  const unused = raw.evidence.filter((e) => !cited.has(e.id)).map((e) => e.id);

  for (const r of rejected) console.error(`  ${slug} ${r.id}: ${r.problem}\n    "${r.quote}"\n    ${r.url}`);
  if (dangling.length) console.error(`  ${slug}: cited but unavailable: ${dangling.join(', ')}`);
  if (unused.length) console.error(`  ${slug}: never cited: ${unused.join(', ')}`);
  problems += rejected.length + dangling.length;

  report.push({ slug, name: guide.name, quotes: raw.evidence.length, confirmed: guide.evidence.length, pages: pages.count, probes: guide.probes.map(({ id, target, ok, result }) => ({ id, target, ok, result })) });
  console.log(`${slug}: ${guide.evidence.length}/${raw.evidence.length} quotes confirmed on ${pages.count} pages, ${guide.probes.filter((p) => p.ok).length}/${guide.probes.length} probes conclusive`);
  await fs.writeFile(`data/library/${slug}.json`, `${JSON.stringify({ slug, category, challenge, source: 'library', ...guide }, null, 1)}\n`);
}

if (!only.length) await fs.writeFile('data/verification.json', `${JSON.stringify({ checkedAt: new Date().toISOString(), guides: report }, null, 1)}\n`);
if (problems) {
  console.error(`\n${problems} problem(s). Affected claims lose their label in the published guide until the draft is fixed.`);
  process.exitCode = 1;
}
