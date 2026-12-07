// Entry point for every page. Each module checks whether its part of the page exists.
import { say, localDay, onNewDay } from './ui.js';
import './search.js';
import './player.js';
import './live.js';

// The home page is drawn with the server's date. If the visitor's is different, or becomes different, draw it again.
const board = document.getElementById('board');
async function redraw(day) {
  try {
    const page = new DOMParser().parseFromString(await (await fetch(`/?today=${day}`)).text(), 'text/html');
    for (const part of ['#board .launches', '.lookups .chips']) {
      const fresh = page.querySelector(part);
      if (fresh) document.querySelector(part)?.replaceWith(fresh);
    }
  } catch { /* offline: the dates stay as they were */ }
}
if (board) {
  if (board.dataset.day !== localDay()) redraw(localDay());
  onNewDay(redraw);
}

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-copy]');
  if (!button) return;
  const source = document.getElementById(button.dataset.copy);
  const label = button.querySelector('span');
  button.dataset.label ??= label.textContent;
  try {
    await navigator.clipboard.writeText(source.value ?? source.textContent);
    label.textContent = 'Copied';
    button.classList.add('copied');
    say('Copied');
  } catch {
    // Clipboard access can be blocked. Show the text so it can be copied by hand.
    source.hidden = false;
    source.scrollIntoView({ block: 'center' });
    if (source.select) source.select(); else getSelection().selectAllChildren(source);
    label.textContent = 'Press Ctrl+C';
    say('The text is selected. Copy it with your keyboard.');
  }
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { label.textContent = button.dataset.label; button.classList.remove('copied'); }, 2000);
});

// The email link carries whatever the message says now, not what it said when the page loaded.
const mail = document.getElementById('contact-mail');
document.getElementById('contact-text')?.addEventListener('input', ({ target }) => {
  if (!mail) return;
  const [, subject = '', body] = target.value.match(/^Subject: *(.*)\n([^]*)$/) ?? [null, '', target.value];
  mail.href = `${mail.href.split('?')[0]}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.trim())}`;
});
