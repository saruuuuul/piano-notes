// A password without letters: tap your three pictures in the right order.

import { PASSWORD_LENGTH } from '../store/shape.js';
import { T } from '../strings/student.js';
import { backButton } from '../ui/back.js';
import { h } from '../ui/dom.js';
import { PICTURES, avatar, picture } from '../ui/pictures.js';

const LOOK_MS = 700; // time to see the last picture, or the shake, before something happens

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export default async function password(ctx, { studentId }) {
  const student = (await ctx.store.listStudents()).find(one => one.id === studentId);
  let chosen = [];     // the pictures so far, in the order they were tapped
  let checking = false;
  let misses = 0;
  let left = false;

  const animal = h('div', { class: 'sitter' }, avatar(student.avatar));
  const places = h('div', { class: 'places' });
  const message = h('p', { class: 'message', 'aria-live': 'polite' }, T.yourPictures);

  const tiles = PICTURES.map(({ id, name }) =>
    h('button', { class: 'tile', type: 'button', 'data-picture': id, 'aria-label': name, onclick: () => tap(id) }, picture(id)));

  /** Show the chosen pictures in the three frames, and which tiles are taken. */
  function draw() {
    places.replaceChildren(...Array.from({ length: PASSWORD_LENGTH }, (_, i) => {
      const { name } = PICTURES.find(({ id }) => id === chosen[i]) ?? {};
      return h('span', { class: 'place', role: 'img', 'aria-label': T.picturePlace(i + 1, name) }, chosen[i] && picture(chosen[i]));
    }));
    for (const tile of tiles) tile.setAttribute('aria-pressed', chosen.includes(tile.dataset.picture));
  }

  async function tap(id) {
    if (checking) return;
    // The three pictures are always different, so a second tap on the same one means "oops, not that one".
    chosen = chosen.includes(id) ? chosen.filter(other => other !== id) : [...chosen, id];
    draw();
    if (chosen.length === PASSWORD_LENGTH) check();
  }

  async function check() {
    checking = true;
    const ok = await ctx.store.checkPictures(student.id, chosen);
    el.dataset.answer = ok ? 'yes' : 'no'; // a hop or a gentle shake, see student.css
    if (!ok) {
      misses++;
      message.textContent = misses < 2 ? T.notYours : T.askTeacher;
    }
    await wait(LOOK_MS);
    if (left) return;
    if (ok) {
      ctx.student = student;
      ctx.go('home');
      return;
    }
    delete el.dataset.answer;
    chosen = [];
    draw();
    checking = false;
  }

  draw();
  const el = h('section', { class: 'password' },
    backButton(T.back, () => ctx.go('who')),
    h('div', { class: 'greeting' }, h('h1', {}, T.hello(student.name)), animal, places, message),
    h('div', { class: 'tiles' }, tiles));

  return { el, leave() { left = true; } };
}
