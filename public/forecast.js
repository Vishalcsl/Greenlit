// The launch forecast. Runs on the server for the first paint and in the browser when a choice changes,
// so both always give the same dates. No imports, no DOM.

export const MILESTONES = {
  self: { title: 'Your own account', short: 'You', hint: 'OAuth works end to end for you' },
  pilot: { title: 'Pilot users', short: 'Pilot users', hint: 'A limited set of real users can connect' },
  public: { title: 'Anyone', short: 'Anyone', hint: 'Strangers can connect without a cap or warning' },
};
export const SIGNAL = { clear: 'No review', wait: 'Review ahead', unknown: 'No date published', none: 'Evidence only' };

const trim = (n) => String(Math.round(n * 10) / 10);
const span = (a, b, unit) => {
  const [x, y] = [trim(a), trim(b)];
  return x === y ? `${x} ${unit}${x === '1' ? '' : 's'}` : `${x}–${y} ${unit}s`;
};
export function formatMinutes([a, b]) {
  if (b === 0) return 'None';
  if (b <= 90) return a === b ? `${trim(a)} min` : `${trim(a)}–${trim(b)} min`;
  if (b <= 16 * 60) return span(a / 60, b / 60, 'hour');
  return span(Math.max(1, Math.round(a / 480)), Math.round(b / 480), 'working day');
}
export function formatDays(range) {
  if (!range) return 'Unknown';
  const [a, b] = range;
  if (b === 0) return 'None';
  if (b <= 14) return a === 0 ? `Up to ${span(b, b, 'day')}` : span(a, b, 'day');
  return a < 7 ? `Up to ${span(Math.round(b / 7), Math.round(b / 7), 'week')}` : span(Math.round(a / 7), Math.round(b / 7), 'week');
}

const DAY = 86_400_000;
const addDays = (t, n) => t + n * DAY;
/** Work inside one eight-hour day lands on the same date. After that, weekends are skipped. */
function addWork(t, minutes) {
  let left = Math.max(0, Math.ceil(minutes / 480) - 1);
  while (left > 0) { t += DAY; if (![0, 6].includes(new Date(t).getUTCDay())) left--; }
  return t;
}
/** Adds up work until the next wait, so three two-hour jobs fit in one day but three long ones do not. */
function clock(start) {
  let anchor = start;
  let minutes = 0;
  return {
    get now() { return addWork(anchor, minutes); },
    work(m) { minutes += m; },
    wait(days) { if (days) { anchor = addDays(this.now, days); minutes = 0; } },
  };
}
export const isoDay = (t) => new Date(t).toISOString().slice(0, 10);
/** The visitor's own date, if it can be one: time zones are never more than a day from the server. */
export const visitorDay = (asked, now = Date.now()) => (/^\d{4}-\d\d-\d\d$/.test(asked ?? '') && [-DAY, 0, DAY].some((d) => isoDay(now + d) === asked) ? asked : isoDay(now));
export const formatDate = (t, year = false) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC' });

/** The option whose plan is the guide's own milestones is the one to show first. */
export const defaultPath = (guide) => Math.max(0, guide.decision?.options.findIndex((o) => !o.plan?.length && !o.endsAt) ?? 0);

const REACH = ['self', 'pilot', 'public'];
/** One path through the guide: its stages after the choice, and the steps that still apply. */
export function pathFor(guide, index = defaultPath(guide)) {
  const option = guide.decision?.options[index];
  const last = REACH.indexOf(option?.endsAt ?? 'public');
  const stages = guide.milestones.map((m) => ({ ...m, ...option?.plan?.find((p) => p.id === m.id), reached: REACH.indexOf(m.id) <= last }));
  const skip = new Set(option?.skipSteps ?? []);
  return { stages, steps: guide.steps.map((_, i) => i).filter((i) => !skip.has(i)) };
}

export function forecast(guide, index, startIso, todayIso = isoDay(Date.now())) {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const on = (t) => (t === start && startIso === todayIso ? 'today' : formatDate(t));
  const { stages, steps } = pathFor(guide, index);
  const best = clock(start);
  const worst = clock(start);
  let lost = false;
  const rows = stages.map((s) => {
    const row = { id: s.id, title: MILESTONES[s.id].title, reached: s.reached, work: s.handsOnMinutes, wait: s.waitDays, from: worst.now };
    const stop = { ...row, unknown: s.reached, blocked: !s.reached };
    if (!s.reached || lost) return { ...stop, workEnd: row.from, end: row.from, when: s.reached ? 'No date' : 'Not on this path', cost: s.reached ? `${formatMinutes(s.handsOnMinutes)} work, wait unknown` : '' };
    best.work(s.handsOnMinutes[0]);
    worst.work(s.handsOnMinutes[1]);
    const workEnd = worst.now;
    lost = !s.waitDays;
    if (lost) return { ...stop, workEnd, end: workEnd, when: 'No date', cost: `${formatMinutes(s.handsOnMinutes)} work, wait unknown` };
    best.wait(s.waitDays[0]);
    worst.wait(s.waitDays[1]);
    const cost = [s.handsOnMinutes[1] && `${formatMinutes(s.handsOnMinutes)} work`, s.waitDays[1] && `${formatDays(s.waitDays).toLowerCase()} review`].filter(Boolean).join(', then ') || 'Nothing extra to do';
    const end = worst.now;
    return { ...row, workEnd, end, early: best.now, when: end === start ? on(end).replace('today', 'Today') : `By ${formatDate(end)}`, cost };
  });

  const reached = rows.filter((r) => r.reached);
  const last = reached.at(-1);
  const waits = reached.every((r) => r.wait) ? reached.reduce((t, r) => [t[0] + r.wait[0], t[1] + r.wait[1]], [0, 0]) : null;
  const state = lost || last.id === 'self' ? 'unknown' : waits[1] > 0 ? 'wait' : 'clear';
  const when = last.end === start ? (startIso === todayIso ? 'today' : `on ${formatDate(start)}`) : `by ${formatDate(last.end)}`;

  let title = `${last.id === 'public' ? 'Anyone can connect' : 'Your chosen group can connect'} ${when}`;
  // A low wait of zero means "up to", so it is not a best case worth promising.
  let detail = state === 'clear' ? `We found no ${guide.name} review on this path.`
    : waits?.[0] > 0 ? `${last.early < last.end ? `As early as ${formatDate(last.early)}. ` : ''}${guide.name}’s review is about ${formatDays(waits).toLowerCase()} of that.`
      : `${guide.name}’s review can take ${formatDays(waits).toLowerCase()}. It may be faster.`;
  let short = last.id === 'public' ? last.when : `${last.when}, limited`;
  if (last.id === 'self') { title = 'This path stops at your own account'; detail = 'We found no open route to take it further.'; short = 'Stops at you'; }
  else if (lost) { title = 'No launch date yet'; detail = `We found no published review time. Your own account works ${rows[0].end === start ? on(start) : `by ${formatDate(rows[0].end)}`}.`; short = 'No date'; }
  return { state, title, detail, short, rows, steps, start, isToday: startIso === todayIso };
}

export const TRADE_OFF = 'You can start on Composio’s app and build yours alongside. Users reconnect once when you switch.';
/**
 * What Composio's ready-made app saves on this path. Their docs say you connect right away and skip registration and review,
 * so the saving is everything the forecast counts for your own app. `known` is what we read about this path, if anything.
 */
export function versus(guide, index, startIso, todayIso, known) {
  const f = forecast(guide, index, startIso, todayIso);
  const reached = f.rows.filter((r) => r.reached);
  const last = reached.at(-1);
  const minutes = reached.reduce((t, r) => [t[0] + r.work[0], t[1] + r.work[1]], [0, 0]);
  const waits = reached.map((r) => r.wait);
  const open = !waits.every(Boolean);
  const review = open ? 'No published time' : formatDays(waits.reduce((t, w) => [t[0] + w[0], t[1] + w[1]], [0, 0]));
  const days = Math.round((last.end - f.start) / DAY);
  const covers = known?.covers ?? last.id !== 'self';
  const title = !covers ? 'This path needs your own app'
    : open ? 'Skip a review with no end date'
      : days > 0 ? `Start up to ${formatDays([days, days]).toLowerCase()} sooner` : `Save up to ${minutes[1] > 90 ? `${Math.ceil(minutes[1] / 60)} hours` : `${minutes[1]} minutes`} of setup`;
  // The race on the two signals: how long your own app takes, in the unit that fits.
  const day = (t) => Math.round((t - f.start) / DAY);
  const race = open || last.id === 'self' ? { unit: '', total: 0, stuck: open ? 'No end date published' : 'Stops at your own account' }
    : days > 0 ? { unit: 'day', total: days, phases: reached.flatMap((r) => [{ until: day(r.workEnd), who: 'you' }, { until: day(r.end), who: 'provider' }]) }
      : minutes[1] > 90 ? { unit: 'hour', total: Math.ceil(minutes[1] / 60) } : { unit: 'minute', total: minutes[1] };
  return {
    covers, title, race, start: f.start, isToday: f.isToday, name: guide.name,
    note: known?.note ?? (covers ? 'Check that its permissions cover what you need before you rely on it.' : 'We found no open route for this path.'),
    own: { when: last.id === 'self' ? 'Only you' : last.when, work: formatMinutes(minutes), review },
    managed: covers ? { when: startIso === todayIso ? 'Today' : formatDate(f.start), work: 'No app to set up', review: review === 'None' ? 'None' : 'Skipped' } : {},
  };
}

/** What both signals show after `value` days, hours or minutes. */
export function signalAt(v, value) {
  const { unit, total, stuck, phases = [] } = v.race;
  const left = Math.ceil(total - value);
  const count = (n) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const provider = phases.find((p) => p.until > value)?.who === 'provider';
  return {
    at: unit === 'day' ? (value ? `${formatDate(addDays(v.start, value))}, day ${value}` : v.isToday ? 'Today' : formatDate(v.start)) : unit ? (value ? `After ${count(value)} of work` : 'At the start') : '',
    managed: v.covers ? { state: 'clear', text: 'GO', say: value ? `Open for ${count(value)}` : 'Users can connect' } : { state: 'off', text: 'NO', say: 'Does not cover this path' },
    own: stuck ? { state: 'unknown', text: '?', say: stuck }
      : left > 0 ? { state: 'wait', text: String(left), say: `${unit}${left === 1 ? '' : 's'} left. ${provider ? `${v.name} is reviewing` : 'You are building'}` }
        : { state: 'clear', text: 'GO', say: 'Users can connect' },
  };
}

/** Bar positions as percentages of a shared axis. SVG accepts these directly, so no inline styles are needed. */
export function chart(f, days = Math.max(14, Math.ceil((((f.rows.filter((r) => r.reached).at(-1).end - f.start) / DAY) * 1.08) / 7) * 7)) {
  const pct = (t) => Math.min(100, ((t - f.start) / DAY / days) * 100);
  const bars = f.rows.map((r) => {
    const x = pct(r.from);
    const workW = r.blocked || (r.unknown && r.workEnd === r.from && r.from !== f.start && !r.work[1]) ? 0 : Math.max(1.6, pct(r.workEnd) - x);
    const waitX = x + workW;
    const waitW = r.blocked ? 0 : r.unknown ? 100 - waitX : r.wait?.[1] ? Math.max(1.6, pct(r.end) - waitX) : 0;
    return { x, workW, waitX, waitW, unknown: Boolean(r.unknown) };
  });
  const step = days <= 21 ? 7 : days <= 70 ? 14 : 28;
  const ticks = [];
  for (let d = 0; d <= days * 0.82; d += step) ticks.push({ x: (d / days) * 100, label: !d && f.isToday ? 'Today' : formatDate(addDays(f.start, d)) });
  return { bars, ticks, days };
}
