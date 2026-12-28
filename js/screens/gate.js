// The door to the teacher area: a PIN of 4 digits. The first time, the teacher makes one up.
// It has its own number pad, because the keyboard of a phone on its side covers the whole screen.
// A link with results stops here first. After the PIN it goes on to the letter.

import { T } from '../strings/teacher.js';
import { backButton } from '../ui/back.js';
import { h } from '../ui/dom.js';
import { icon } from '../ui/pictures.js';

const PIN_LENGTH = 4;
/** So you see the fourth dot fill before the screen changes. */
const SHORT_PAUSE_MS = 220;

/**
 * @param {object} ctx
 * @param {{letter?: string}} params a letter with results that waits behind this door
 */
export default async function gate(ctx, { letter } = {}) {
  const isNew = !(await ctx.store.hasTeacher());
  let digits = '';
  let firstPin = null; // only when making a PIN: what was entered the first time
  let busy = false;
  let gone = false;

  const title = h('h2');
  const message = h('p', { class: 'gate-message', role: 'status' });
  const dots = h('div', { class: 'gate-dots', role: 'img' });

  function say(heading, text) {
    title.textContent = heading;
    message.textContent = text;
  }

  function showDots() {
    dots.setAttribute('aria-label', T.gate.digits(digits.length));
    dots.replaceChildren(...Array.from({ length: PIN_LENGTH }, (_, i) =>
      h('span', { class: i < digits.length ? 'gate-dot full' : 'gate-dot' })));
  }

  function shake() {
    dots.classList.remove('shake');
    dots.offsetWidth; // makes the browser notice, so the same animation can run again
    dots.classList.add('shake');
  }

  function open() {
    ctx.teacherOk = true;
    if (letter) ctx.go('letter', { letter });
    else ctx.go('teacher');
  }

  async function makePin(pin) {
    if (firstPin === null) {
      firstPin = pin;
      say(T.gate.again, T.gate.againWhy);
    } else if (firstPin === pin) {
      await ctx.store.setTeacherPin(pin);
      open();
    } else {
      firstPin = null;
      say(T.gate.create, T.gate.different);
      shake();
    }
  }

  async function checkPin(pin) {
    if (await ctx.store.checkTeacherPin(pin)) return open();
    say(T.gate.enter, T.gate.wrong);
    shake();
  }

  async function press(digit) {
    if (busy) return;
    digits += digit;
    showDots();
    if (digits.length < PIN_LENGTH) return;

    busy = true;
    await new Promise(resolve => setTimeout(resolve, SHORT_PAUSE_MS));
    if (gone) return;
    const pin = digits;
    digits = '';
    await (isNew ? makePin(pin) : checkPin(pin));
    showDots();
    busy = false;
  }

  function erase() {
    if (busy) return;
    digits = digits.slice(0, -1);
    showDots();
  }

  // The number keys of a computer work too.
  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (/^[0-9]$/.test(event.key)) press(event.key);
    if (event.key === 'Backspace') erase();
  }
  window.addEventListener('keydown', onKeyDown);

  const digitKey = digit => h('button', { type: 'button', class: 'gate-key', onclick: () => press(digit) }, digit);

  say(isNew ? T.gate.create : T.gate.enter, isNew ? T.gate.createWhy : letter ? T.gate.forResults : '');
  showDots();

  const el = h('div', { class: 'desk gate' },
    h('header', { class: 'desk-wall' },
      backButton(T.back, () => ctx.go('who')),
      h('h1', {}, T.gate.title)),
    h('div', { class: 'desk-top' },
      h('section', { class: 'sheet gate-sheet' },
        h('div', { class: 'gate-words' },
          h('span', { class: 'gate-lock' }, icon('lock', { size: 34 })),
          title,
          message,
          dots,
          !isNew && h('details', { class: 'gate-forgot' }, h('summary', {}, T.gate.forgot), h('p', {}, T.gate.forgotHelp))),
        h('div', { class: 'gate-pad' },
          ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digitKey),
          h('span'),
          digitKey('0'),
          h('button', { type: 'button', class: 'gate-key', 'aria-label': T.gate.erase, onclick: erase }, icon('back', { size: 28 }))))));

  return {
    el,
    leave() {
      gone = true;
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
