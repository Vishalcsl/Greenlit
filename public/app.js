// Copy buttons
document.querySelectorAll('[data-copy]').forEach((button) => {
  const label = button.textContent;
  button.addEventListener('click', async () => {
    const source = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(source.textContent);
      button.textContent = 'Copied';
    } catch {
      // Clipboard access can be blocked. Show the text so it can be copied by hand.
      source.hidden = false;
      source.scrollIntoView({ block: 'center' });
      getSelection().selectAllChildren(source);
      button.textContent = 'Selected below';
    }
    setTimeout(() => { button.textContent = label; }, 2500);
  });
});

// Step progress, kept in this browser
const article = document.querySelector('article[data-slug]');
if (article && article.querySelector('.step')) {
  const key = `greenlit:${article.dataset.slug}`;
  const steps = [...article.querySelectorAll('.step')];
  const name = (s) => s.querySelector('label').textContent;
  const ticked = (s) => s.querySelector('input').checked;
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(key)) || []; } catch { /* storage blocked or bad data */ }
  // Saved by title, so a regenerated guide does not tick the wrong step.
  steps.forEach((s) => { s.querySelector('input').checked = saved.includes(name(s)); });
  const next = document.getElementById('next');
  const refresh = () => {
    const open = steps.filter((s) => !ticked(s));
    steps.forEach((s) => { s.classList.toggle('done', ticked(s)); s.classList.toggle('current', s === open[0]); });
    next.hidden = false;
    next.replaceChildren();
    if (open[0]) {
      const link = document.createElement('a');
      link.href = `#step-${open[0].dataset.step}`;
      link.textContent = name(open[0]);
      next.append(open.length === steps.length ? 'Start here: ' : `${steps.length - open.length} of ${steps.length} done. Next: `, link);
    } else next.append('All steps done. Connect from a fresh account to confirm it works.');
  };
  article.addEventListener('change', () => {
    try { localStorage.setItem(key, JSON.stringify(steps.filter(ticked).map(name))); } catch { /* progress will not persist */ }
    refresh();
  });
  refresh();
}

// Catalogue filter
const filter = document.getElementById('filter');
if (filter) {
  const rows = [...document.querySelectorAll('.catalog li')];
  filter.addEventListener('input', () => {
    const term = filter.value.trim().toLowerCase();
    let shown = 0;
    rows.forEach((r) => { r.hidden = !r.dataset.name.includes(term); shown += !r.hidden; });
    document.getElementById('no-match').hidden = shown > 0;
  });
}

// Live investigation
const hunt = document.querySelector('.hunt');
if (hunt) {
  const { query, fresh } = hunt.dataset;
  const log = document.getElementById('log');
  const status = document.getElementById('status');
  const LABEL = { search: 'Searched', read: 'Read', probe: 'Tested', check: 'Checking', caught: 'Caught', note: 'Note' };
  const jobKey = `greenlit:job:${query}:${fresh}`;
  const session = {
    get: () => { try { return sessionStorage.getItem(jobKey); } catch { return null; } },
    set: (id) => { try { if (id) sessionStorage.setItem(jobKey, id); else sessionStorage.removeItem(jobKey); } catch { /* storage blocked */ } },
  };

  const started = Date.now();
  const clock = setInterval(() => {
    const s = Math.round((Date.now() - started) / 1000);
    status.textContent = `Working for ${s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`}`;
  }, 1000);
  const fail = (message) => {
    clearInterval(clock);
    session.set(null);
    status.textContent = 'Stopped';
    hunt.classList.add('stopped');
    const box = document.getElementById('failed');
    box.hidden = false;
    box.querySelector('.error').textContent = message;
  };

  const watch = (job) => {
    const stream = new EventSource(`/api/jobs/${job}`);
    let seen = 0;
    let received = 0;
    stream.onopen = () => { received = 0; }; // the server replays from the start after a reconnect
    stream.onmessage = ({ data }) => {
      if (++received <= seen) return;
      seen = received;
      const event = JSON.parse(data);
      if (event.kind === 'done') {
        stream.close();
        session.set(null);
        location.replace(`/g/${event.slug}`);
      } else if (event.kind === 'failed') {
        stream.close();
        fail(event.text);
      } else {
        const row = document.createElement('li');
        row.className = `log-${event.kind}${event.ok === false ? ' miss' : ''}`;
        const tag = document.createElement('b');
        tag.textContent = event.ok === false ? 'No luck' : LABEL[event.kind];
        const text = document.createElement('span');
        text.textContent = event.text;
        row.append(tag, text);
        log.append(row);
      }
    };
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) fail('We lost track of this investigation. Search again: if it finished, the guide opens at once.');
    };
  };

  const resume = session.get();
  if (resume) watch(resume);
  else {
    fetch('/api/guides', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, fresh: Boolean(fresh) }) })
      .then((r) => r.json())
      .then((r) => {
        if (r.error) fail(r.error);
        else if (r.slug) location.replace(`/g/${r.slug}`);
        else { session.set(r.job); watch(r.job); }
      })
      .catch(() => fail('Could not reach the server. Check your connection and try again.'));
  }
}
