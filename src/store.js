// Guides are plain JSON files. Library guides ship with the repository; generated ones go to DATA_DIR.
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const ALIASES = { 'google mail': 'gmail', 'mail.google.com': 'gmail', 'notion.com': 'notion', 'api.slack.com': 'slack' };

export const slugify = (s) => s.normalize('NFKD').toLowerCase().replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** Accepts "Notion", "notion.so" or "https://www.notion.so/product". */
export function parseQuery(input) {
  const query = String(input ?? '').replace(/\s+/g, ' ').trim();
  if (!query) return { error: 'Enter an app name or website.' };
  if (query.length > 120) return { error: 'That is too long. Enter just the app name or its website.' };
  if (!/[\p{L}\p{N}]/u.test(query)) return { error: 'Enter an app name or website, such as “Asana” or asana.com.' };
  if (/^https?:\/\//i.test(query) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(query)) {
    try {
      const { hostname } = new URL(/^https?:/i.test(query) ? query : `https://${query}`);
      if (!hostname.includes('.') || /^[\d.]+$|:/.test(hostname)) return { error: 'Enter a public website address.' };
      return { query: hostname.replace(/^www\./, ''), domain: hostname.replace(/^www\./, '') };
    } catch { return { error: 'That does not look like a valid web address.' }; }
  }
  return { query, domain: null };
}

const readDir = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => {
  try { return [JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))]; } catch (e) { console.error(`Skipping unreadable guide ${f}: ${e.message}`); return []; }
});

export function openStore({ dataDir = process.env.DATA_DIR || path.join(root, 'data/generated') } = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'data/catalog.json'), 'utf8'));
  const managedNotes = JSON.parse(fs.readFileSync(path.join(root, 'data/managed.json'), 'utf8')).apps;
  const guides = new Map();
  for (const g of [...readDir(dataDir), ...readDir(path.join(root, 'data/library'))]) guides.set(g.slug, g);
  const toolkit = (g) => catalog.apps.find((a) => a.slug.replace(/_/g, '') === slugify(g.name).replace(/-/g, ''));

  return {
    catalog,
    library: () => [...guides.values()].filter((g) => g.source === 'library'),
    generated: () => [...guides.values()].filter((g) => g.source !== 'library').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    get: (slug) => guides.get(slug),
    /** What Composio's directory says about this app, or undefined if it is not there. `paths` is what we read for each choice. */
    managed(g) {
      const t = toolkit(g);
      return t && { ready: t.managed, url: `https://docs.composio.dev/toolkits/${t.slug}`, paths: g.source === 'library' ? managedNotes[g.slug] : undefined };
    },
    find({ query, domain }) {
      const q = query.toLowerCase();
      const alias = ALIASES[q];
      if (alias) return guides.get(alias);
      const all = [...this.library(), ...this.generated()];
      if (domain) return all.find((g) => domain === g.domain || domain.endsWith(`.${g.domain}`) || g.askedAs?.includes(q));
      return all.find((g) => slugify(g.name) === slugify(query) || g.askedAs?.includes(q));
    },
    save(guide, askedAs) {
      let slug = slugify(guide.name) || slugify(guide.domain) || 'guide';
      const existing = guides.get(slug);
      if (existing?.source === 'library') slug = `${slug}-live`;
      else if (existing && existing.domain !== guide.domain) slug = slugify(`${guide.name} ${guide.domain}`);
      const saved = { ...guide, slug, source: 'generated', createdAt: new Date().toISOString(), askedAs: [...new Set([...(guides.get(slug)?.askedAs ?? []), askedAs.toLowerCase()])] };
      guides.set(slug, saved);
      try {
        const file = path.join(dataDir, `${slug}.json`);
        fs.writeFileSync(`${file}.tmp`, JSON.stringify(saved, null, 1));
        fs.renameSync(`${file}.tmp`, file);
      } catch (e) { console.error(`Guide ${slug} is only in memory: ${e.message}`); }
      return saved;
    },
  };
}
