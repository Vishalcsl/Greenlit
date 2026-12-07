// Builds guides in bulk: npm run generate -- asana.com "HubSpot" zoom.us
// Results land in DATA_DIR and are not added to the reviewed library automatically.
import { investigate } from '../src/agent.js';
import { provider } from '../src/models.js';
import { openStore, parseQuery } from '../src/store.js';

const apps = process.argv.slice(2);
if (!apps.length || !provider()) {
  console.error(apps.length ? 'Set OPENAI_API_KEY or ANTHROPIC_API_KEY in .env first.' : 'Usage: npm run generate -- asana.com "HubSpot"');
  process.exit(1);
}
const store = openStore();
for (const app of apps) {
  const parsed = parseQuery(app);
  if (parsed.error) { console.error(`${app}: ${parsed.error}`); process.exitCode = 1; continue; }
  console.log(`\n${app}`);
  try {
    const guide = await investigate({ ...parsed, emit: (e) => console.log(`  ${e.kind}: ${e.text}`) });
    if (guide.outcome === 'not_found') { console.log(`  Not found: ${guide.verdict}`); process.exitCode = 1; continue; }
    const saved = store.save(guide, parsed.query);
    console.log(`  Saved /g/${saved.slug} (${guide.evidence.length} quotes confirmed, ${guide.meta.dropped} dropped, ${guide.meta.seconds}s)`);
  } catch (e) { console.error(`  Failed: ${e.message}`); process.exitCode = 1; }
}
