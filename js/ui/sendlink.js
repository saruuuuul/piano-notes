// Give a letter to somebody as a link: homework to the family, or results to the teacher.
//
// THE RULE TO KNOW: a browser only shares or copies just after a tap, and it may still say no. So the
// link itself always stands on the page. Whoever can see it can copy it by hand.

import { T } from '../strings/teacher.js';
import { h } from './dom.js';
import { icon } from './pictures.js';

/** The address of this app with a letter behind the #. Whatever else was in the address is left out. */
const addressWith = letter => `${location.origin}${location.pathname}#${letter}`;

/**
 * @param {string} letter from js/share/letter.js
 * @param {string} text a few words that go with the link, so the chat message says what it is
 * @param {() => void} [onSent] called when the link was shared or copied, by a button or by hand
 */
export function sendLink(letter, text, onSent = () => {}) {
  const url = addressWith(letter);
  const field = h('input', { class: 'field', type: 'text', readonly: true, value: url, 'aria-label': T.link.title, onfocus: () => field.select(), oncopy: onSent });
  const message = h('p', { class: 'field-help', role: 'status' });
  const say = words => { message.textContent = words; };

  /** The phone's own list of apps and people. */
  async function share() {
    say('');
    try {
      await navigator.share({ title: text, text, url });
      onSent();
    } catch (error) {
      if (error.name !== 'AbortError') say(T.link.shareFailed); // AbortError only means: changed their mind
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      onSent();
      say(T.link.copied);
    } catch {
      // The new way is missing or forbidden here. Try the old way, which copies what is marked.
      field.focus();
      field.select();
      say(document.execCommand('copy') ? T.link.copied : T.link.copyByHand);
    }
  }

  const canShare = Boolean(navigator.share); // phones, tablets and some computers
  const button = (name, words, onclick, style) => h('button', { type: 'button', class: `btn ${style}`, onclick }, icon(name), words);
  return h('div', { class: 'send-link' },
    field,
    h('div', { class: 'buttons' },
      canShare && button('share', T.link.share, share, ''),
      button('copy', T.link.copy, copy, canShare ? 'quiet' : '')),
    message);
}
