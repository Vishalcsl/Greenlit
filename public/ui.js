// Small helpers the page modules share.
import { animate } from './motion.js';

export const say = (text) => { document.getElementById('say').textContent = text; };

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = [0.23, 1, 0.32, 1];
/** Motion explains a change. It is skipped for keyboard use and for people who asked for less of it. */
export function move(element, frames, options = {}) {
  if (calm.matches || document.hidden) return;
  animate(element, frames, { duration: 0.24, ease: EASE, ...options });
}

/** Saved in this browser only. Storage can be blocked, in which case nothing persists. */
export const saved = (key, area = 'localStorage') => ({
  get() { try { return JSON.parse(window[area].getItem(key)); } catch { return null; } },
  set(value) { try { if (value === null) window[area].removeItem(key); else window[area].setItem(key, JSON.stringify(value)); } catch { /* not saved */ } },
});

/** The visitor's date, not the server's. */
export const localDay = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
/** Runs when the date changes while a page is open, or when an old tab is opened again. */
export function onNewDay(run) {
  let day = localDay();
  const check = () => { const now = localDay(); if (now !== day && !document.hidden) { day = now; run(now); } };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  setInterval(check, 60_000);
}

export const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });
