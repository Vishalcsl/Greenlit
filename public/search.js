// Search suggestions: finished guides first, then the app directory. The form works without this.
import { say, el, localDay } from './ui.js';

const input = document.getElementById('q');
const list = document.getElementById('q-list');
if (input && list) {
  let apps = null;
  let loaded = '';
  let active = -1;
  const load = async () => { if (loaded !== localDay()) { apps = null; loaded = localDay(); } apps ??= fetch(`/apps.json?today=${loaded}`).then((r) => r.json()).catch(() => []); return apps; };
  const options = () => [...list.children];
  const href = (a) => (a.slug ? `/g/${a.slug}` : `/new?q=${encodeURIComponent(a.name)}`);

  const close = () => { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const highlight = (i) => {
    active = i;
    options().forEach((o, n) => o.setAttribute('aria-selected', String(n === i)));
    if (i < 0) return input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-activedescendant', options()[i].id);
    options()[i].scrollIntoView({ block: 'nearest' });
  };
  const show = async () => {
    const term = input.value.trim().toLowerCase();
    const all = await load();
    if (term !== input.value.trim().toLowerCase() || document.activeElement !== input) return; // typed on while loading
    const rank = (a) => (a.name.toLowerCase().startsWith(term) ? 0 : 1) + (a.slug ? 0 : 2);
    const hits = (term ? all.filter((a) => a.name.toLowerCase().includes(term)) : all.filter((a) => a.slug)).sort((a, b) => rank(a) - rank(b)).slice(0, 7);
    list.replaceChildren(...hits.map((a, i) => {
      const li = el('li', a.slug ? 'has-guide' : '');
      li.id = `q-${i}`;
      li.setAttribute('role', 'option');
      li.dataset.href = href(a);
      li.append(el('b', '', a.name), el('small', '', a.slug ? a.note : 'Look it up live'));
      return li;
    }));
    highlight(-1);
    list.hidden = !hits.length;
    input.setAttribute('aria-expanded', String(hits.length > 0));
    if (term) say(hits.length ? `${hits.length} suggestions` : 'No suggestions. Press Enter to look it up live.');
  };

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'q-list');
  input.setAttribute('aria-expanded', 'false');
  input.addEventListener('input', show);
  input.addEventListener('click', show);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) { show(); return; }
      const n = options().length;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      highlight(active < 0 && step < 0 ? n - 1 : (active + step + n) % n);
    } else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); close(); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); location.href = options()[active].dataset.href; }
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the field
  list.addEventListener('click', (e) => { const o = e.target.closest('li'); if (o) location.href = o.dataset.href; });
}
