// Entry point for every page. Each module checks whether its part of the page exists.
import { say } from './ui.js';
import './search.js';
import './player.js';
import './live.js';

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-copy]');
  if (!button) return;
  const source = document.getElementById(button.dataset.copy);
  const label = button.querySelector('span');
  button.dataset.label ??= label.textContent;
  try {
    await navigator.clipboard.writeText(source.textContent);
    label.textContent = 'Copied';
    button.classList.add('copied');
    say('Copied');
  } catch {
    // Clipboard access can be blocked. Show the text so it can be copied by hand.
    source.hidden = false;
    source.scrollIntoView({ block: 'center' });
    getSelection().selectAllChildren(source);
    label.textContent = 'Press Ctrl+C';
    say('The text is selected. Copy it with your keyboard.');
  }
  clearTimeout(button.timer);
  button.timer = setTimeout(() => { label.textContent = button.dataset.label; button.classList.remove('copied'); }, 2000);
});
