// The live lookup: four stages that fill up, and a feed of what is happening right now.
import { say, move, saved, el } from './ui.js';

const hunt = document.querySelector('.hunt');
if (hunt) {
  const { query, fresh } = hunt.dataset;
  const log = document.getElementById('log');
  const status = document.getElementById('status');
  const job = saved(`greenlit:job:${query}:${fresh}`, 'sessionStorage');
  const stages = [...hunt.querySelectorAll('[data-stage]')];
  const LABEL = { search: 'Searched', read: 'Read', probe: 'Tested', check: 'Checking', caught: 'Caught', note: 'Note' };
  const STAGE = { note: 'search', caught: 'check' };
  const UNIT = { search: ['search', 'searches'], read: ['page', 'pages'], probe: ['test', 'tests'], check: ['check', 'checks'] };
  const counts = {};
  let reached = -1;

  const started = Date.now();
  const clock = setInterval(() => {
    const s = Math.round((Date.now() - started) / 1000);
    status.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }, 1000);
  const fail = (message) => {
    clearInterval(clock);
    job.set(null);
    hunt.classList.add('stopped');
    hunt.querySelector('.now [data-count]')?.replaceChildren('Stopped');
    hunt.querySelector('.guide-head div p').textContent = 'Lookup stopped';
    document.getElementById('failed').hidden = false;
    hunt.querySelector('#failed .error').textContent = message;
  };

  function show(event) {
    const id = STAGE[event.kind] ?? event.kind;
    const i = stages.findIndex((s) => s.dataset.stage === id);
    if (i >= 0) {
      counts[id] = (counts[id] ?? 0) + (event.kind === 'note' ? 0 : 1);
      if (i > reached) { reached = i; say(stages[i].querySelector('b').textContent); }
      stages.forEach((s, n) => { s.classList.toggle('now', n === i); s.classList.toggle('done', n < reached && n !== i); });
      stages[i].querySelector('[data-count]').textContent = counts[id] ? `${counts[id]} ${UNIT[id][counts[id] === 1 ? 0 : 1]}` : 'Working';
      stages.slice(0, reached).filter((s) => !counts[s.dataset.stage]).forEach((s) => { s.querySelector('[data-count]').textContent = 'Done'; });
    }
    const row = el('li', `log-${event.kind}${event.ok === false ? ' miss' : ''}`);
    row.append(el('b', '', event.ok === false ? 'No luck' : LABEL[event.kind]), el('span', '', event.text));
    log.prepend(row);
    move(row, { opacity: [0, 1], transform: ['translateY(-8px)', 'translateY(0px)'] }, { duration: 0.2 });
  }

  const watch = (id) => {
    const stream = new EventSource(`/api/jobs/${id}`);
    let seen = 0;
    let received = 0;
    stream.onopen = () => { received = 0; }; // the server replays from the start after a reconnect
    stream.onmessage = ({ data }) => {
      if (++received <= seen) return;
      seen = received;
      const event = JSON.parse(data);
      if (event.kind === 'done') { stream.close(); job.set(null); location.replace(`/g/${event.slug}`); }
      else if (event.kind === 'failed') { stream.close(); fail(event.text); }
      else show(event);
    };
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) fail('We lost track of this lookup. Search again: if it finished, the guide opens at once.');
    };
  };

  const resume = job.get();
  if (resume) watch(resume);
  else {
    fetch('/api/guides', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, fresh: Boolean(fresh) }) })
      .then((r) => r.json())
      .then((r) => {
        if (r.error) fail(r.error);
        else if (r.slug) location.replace(`/g/${r.slug}`);
        else { job.set(r.job); watch(r.job); }
      })
      .catch(() => fail('Could not reach the server. Check your connection and try again.'));
  }
}
