// The guide page: the forecast reacts to a choice, and the steps play one at a time.
import { forecast, versus, signalAt, chart, pathFor, MILESTONES, SIGNAL } from './forecast.js';
import { say, move, saved, localDay, onNewDay } from './ui.js';

const $ = (id) => document.getElementById(id);
const root = document.querySelector('.guide');
const data = $('guide-data');

if (root) tabs();
if (root && data) play(JSON.parse(data.textContent));

function play(guide) {
  const store = saved(`greenlit:${root.dataset.slug}`);
  const state = { done: [], ready: [], ...store.get() };
  let today = localDay();
  const radios = [...root.querySelectorAll('[name="path"]')];
  const start = $('start');
  const cards = [...root.querySelectorAll('.step[data-step]')];
  const links = [...root.querySelectorAll('[data-go]')];
  const finish = $('finish');
  const save = () => store.set(state);
  // Saved by title, so a regenerated guide does not tick the wrong step.
  const isDone = (i) => state.done.includes(guide.steps[i].title);
  const path = () => Number(radios.find((r) => r.checked)?.value ?? 0);
  let current = 0;
  let cleared = null; // what “Start over” removed, until the next change

  // ---- Forecast
  const pct = (x) => `${Math.round(x * 100) / 100}%`;
  function setBar(rect, x, width, animated) {
    const before = rect.getBoundingClientRect();
    rect.setAttribute('x', pct(x));
    rect.setAttribute('width', pct(width));
    const after = rect.getBoundingClientRect();
    if (animated && before.width && after.width) move(rect, { transform: [`translateX(${before.left - after.left}px) scaleX(${before.width / after.width})`, 'translateX(0px) scaleX(1)'] }, { duration: 0.28 });
  }
  let race = null;
  function drawSignals() {
    const day = $('v-day');
    const now = signalAt(race, Number(day.value));
    $('v-at').textContent = now.at;
    day.setAttribute('aria-valuetext', `${now.at}. Composio’s app: ${now.managed.say}. Your own app: ${/\d/.test(now.own.text) ? `${now.own.text} ` : ''}${now.own.say}`);
    for (const side of ['managed', 'own']) {
      const light = root.querySelector(`[data-light="${side}"]`);
      const s = now[side];
      light.dataset.state = s.state;
      const text = light.querySelector('text');
      text.textContent = s.text;
      text.dataset.size = s.text.length;
      light.querySelector('[data-count]').textContent = /\d/.test(s.text) ? s.text : '';
      light.querySelector('[data-say]').textContent = s.say;
    }
  }
  $('v-day')?.addEventListener('input', drawSignals);
  function drawForecast(animated) {
    const f = forecast(guide, path(), start.value || today, today);
    const c = chart(f);
    const panel = root.querySelector('.forecast');
    const changed = $('f-title').textContent !== f.title;
    panel.dataset.state = f.state;
    $('f-signal').textContent = SIGNAL[f.state];
    $('f-title').textContent = f.title;
    $('f-detail').textContent = f.detail;
    if (animated && changed) move($('f-answer'), { opacity: [0.2, 1], transform: ['translateY(6px)', 'translateY(0px)'] });
    f.rows.forEach((r, i) => {
      const li = panel.querySelector(`[data-row="${r.id}"]`);
      li.classList.toggle('blocked', Boolean(r.blocked));
      li.querySelector('.when').textContent = r.when;
      li.querySelector('.cost').textContent = r.cost;
      setBar(li.querySelector('.work'), c.bars[i].x, c.bars[i].workW, animated);
      const wait = li.querySelector('.wait');
      wait.classList.toggle('lost', c.bars[i].unknown);
      setBar(wait, c.bars[i].waitX, c.bars[i].waitW, animated);
    });
    const axis = $('f-axis').firstElementChild;
    axis.replaceChildren(...c.ticks.map((t) => {
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', pct(t.x));
      text.setAttribute('y', '13');
      text.textContent = t.label;
      return text;
    }));
    const limits = panel.querySelector('.limits');
    limits.hidden = Number(limits.dataset.base) !== path();
    const compared = root.querySelector('.versus');
    if (compared) {
      const v = versus(guide, path(), start.value || today, today, guide.managed?.[path()]);
      race = v;
      const day = $('v-day');
      day.parentElement.hidden = !v.race.total;
      day.max = v.race.total;
      day.value = 0;
      drawSignals();
      compared.dataset.covers = v.covers;
      $('v-title').textContent = v.title;
      $('v-note').textContent = v.note;
      for (const side of ['managed', 'own']) for (const [k, text] of Object.entries(v[side])) compared.querySelector(`[data-${side}="${k}"]`).textContent = text;
    }
    if (animated) say(`${f.title}. ${f.detail}`);
  }

  // ---- Steps
  const steps = () => pathFor(guide, path()).steps;
  function drawSteps() {
    const list = steps();
    const done = list.filter(isDone);
    cards.forEach((c, i) => {
      c.hidden = !list.includes(i);
      c.classList.toggle('on', i === current);
      c.querySelector('[data-back]').disabled = list.indexOf(i) === 0;
      c.querySelector('[data-done] span').textContent = isDone(i) ? 'Undo' : 'Mark done';
      c.classList.toggle('done', isDone(i));
    });
    finish.classList.toggle('on', current === -1);
    links.forEach((a, i) => {
      a.parentElement.hidden = !list.includes(i);
      a.classList.toggle('done', isDone(i));
      if (i === current) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
      a.setAttribute('aria-label', `${guide.steps[i].title}${isDone(i) ? ', done' : ''}`);
    });
    root.querySelectorAll('[data-leg]').forEach((leg) => {
      const mine = list.filter((i) => guide.steps[i].milestone === leg.dataset.leg);
      leg.hidden = !mine.length;
      const clear = mine.length > 0 && mine.every(isDone);
      if (clear && !leg.classList.contains('clear') && leg.dataset.seen) {
        move(leg.querySelector('.lamp'), { transform: ['scale(0.7)', 'scale(1.18)', 'scale(1)'] }, { duration: 0.4 });
        say(`${MILESTONES[leg.dataset.leg].title}: cleared`);
      }
      leg.classList.toggle('clear', clear);
      leg.dataset.seen = '1';
    });
    $('done-count').textContent = `${done.length} of ${list.length} done`;
    // Ticks come back on the next visit, so say where they came from and how to clear them.
    $('kept').hidden = !done.length && !cleared;
    $('kept-text').textContent = cleared ? 'Progress cleared' : 'Saved in this browser';
    $('kept').querySelector('button span').textContent = cleared ? 'Undo' : 'Start over';
    $('meter').setAttribute('width', pct((done.length / list.length) * 100));
  }
  /** direction: 1 forward, -1 back, 0 no motion (first paint and keyboard use). */
  function go(i, direction, focus = true) {
    current = i;
    drawSteps();
    const card = i === -1 ? finish : cards[i];
    if (direction) move(card, { opacity: [0, 1], transform: [`translateX(${direction * 16}px)`, 'translateX(0px)'] });
    if (focus) {
      card.querySelector('h3').focus({ preventScroll: true });
      if (card.getBoundingClientRect().top < 0) root.querySelector('.player').scrollIntoView({ block: 'start' });
    }
  }
  const nextOpen = () => steps().find((i) => !isDone(i)) ?? -1;

  root.querySelector('.player')?.addEventListener('click', (e) => {
    const pointer = e.detail > 0; // a keyboard press reports 0
    const link = e.target.closest('[data-go]');
    if (link) { e.preventDefault(); const i = Number(link.dataset.go); return go(i, pointer ? Math.sign(i - current) || 0 : 0); }
    const list = steps();
    if (e.target.closest('[data-back]')) return go(list[list.indexOf(current) - 1], pointer ? -1 : 0);
    if (e.target.closest('[data-reset]')) {
      const undo = cleared && e.target.closest('#kept');
      const before = undo ? null : { done: state.done, ready: state.ready };
      Object.assign(state, undo ? cleared : { done: [], ready: [] });
      cleared = before;
      save();
      drawReady();
      say(undo ? 'Progress restored' : 'Progress cleared');
      return go(undo ? nextOpen() : list[0], pointer ? -1 : 0, !e.target.closest('#kept'));
    }
    if (e.target.closest('[data-done]')) {
      cleared = null;
      const { title } = guide.steps[current];
      if (isDone(current)) { state.done = state.done.filter((t) => t !== title); save(); return drawSteps(); }
      state.done.push(title);
      save();
      const later = list.slice(list.indexOf(current) + 1).find((i) => !isDone(i));
      go(later ?? nextOpen(), pointer ? 1 : 0);
    }
  });

  // ---- Choice, start date, checklist
  function choose(animated) {
    const url = new URL(location.href);
    if (radios.length) url.searchParams.set('path', path());
    if (animated) { state.path = path(); save(); history.replaceState(null, '', url); }
    $('share-link').textContent = `${url.origin}${url.pathname}${url.search}`;
    const copy = root.querySelector('[data-copy^="brief"]');
    if (copy) copy.dataset.copy = `brief-${path()}`;
    drawForecast(animated);
    if (!steps().includes(current)) go(nextOpen(), 0, false); else drawSteps();
  }
  const shared = new URLSearchParams(location.search).has('path');
  if (!shared && radios[state.path]) radios[state.path].checked = true;
  // A start date that has passed, or was never chosen, means today.
  const setStart = () => { start.min = today; start.value = state.start > today ? state.start : today; };
  setStart();
  onNewDay((day) => { today = day; setStart(); drawForecast(false); });
  radios.forEach((r) => r.addEventListener('change', () => choose(true)));
  start.addEventListener('change', () => { if (start.value < today) start.value = today; state.start = start.value; save(); choose(true); });

  const boxes = [...root.querySelectorAll('[data-ready]')];
  const nameOf = (box) => box.labels[0].textContent;
  function drawReady() { boxes.forEach((box) => { box.checked = state.ready.includes(nameOf(box)); }); }
  drawReady();
  boxes.forEach((box) => {
    const name = nameOf(box);
    box.addEventListener('change', () => { state.ready = box.checked ? [...state.ready, name] : state.ready.filter((t) => t !== name); save(); });
  });

  const linked = Number(location.hash.match(/^#step-(\d+)$/)?.[1] ?? NaN);
  current = steps().includes(linked) ? linked : nextOpen();
  choose(false);
}

// ---- Toolkit tabs. Without JavaScript these stay as links to stacked sections.
function tabs() {
  const bar = root.querySelector('[data-tabs]');
  if (!bar) return;
  const all = [...bar.children];
  const panel = (t) => $(t.hash.slice(1));
  const select = (tab, focus) => {
    all.forEach((t) => {
      const on = t === tab;
      t.classList.toggle('on', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panel(t).classList.toggle('on', on);
    });
    if (focus) tab.focus();
  };
  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-labelledby', 'kit-h');
  all.forEach((t) => {
    t.setAttribute('role', 'tab');
    t.setAttribute('aria-controls', t.hash.slice(1));
    panel(t).setAttribute('role', 'tabpanel');
    panel(t).setAttribute('aria-labelledby', t.id);
    panel(t).tabIndex = 0;
  });
  bar.addEventListener('click', (e) => { const t = e.target.closest('a'); if (t) { e.preventDefault(); select(t); } });
  bar.addEventListener('keydown', (e) => {
    const i = all.indexOf(document.activeElement);
    const to = { ArrowRight: (i + 1) % all.length, ArrowLeft: (i - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); select(all[to], true); }
    if (e.key === ' ') { e.preventDefault(); select(all[i]); }
  });
  select(all.find((t) => t.hash === location.hash) ?? all[0]);
}
