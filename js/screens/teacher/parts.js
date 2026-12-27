// The parts that the pages of the teacher area share: the room, the buttons, the secret pictures.

import { T } from '../../strings/teacher.js';
import { backButton } from '../../ui/back.js';
import { h } from '../../ui/dom.js';
import { AVATARS, PICTURES, avatar, icon, picture } from '../../ui/pictures.js';

// The statistics look at the newest rounds only. What was hard in autumn may be easy in spring.
export const LATEST_ROUNDS = 20;
const LONGEST_NAME = 24;

/** The room: a wall with the title, and below it a wooden desk with sheets of paper. */
export function page({ back, title, portrait, actions }, ...sheets) {
  return h('div', { class: 'desk' },
    h('header', { class: 'desk-wall' },
      back,
      portrait,
      title,
      h('div', { class: 'desk-actions' }, actions)),
    h('div', { class: 'desk-top' }, sheets));
}

export const backToClass = ctx => backButton(T.back, () => ctx.go('teacher'));

/** Says plainly that nothing can be saved. Call refresh() after every save, because it can change. */
export function storageWarning(store) {
  const el = h('p', { class: 'warning', role: 'status' }, T.notSaved);
  const refresh = () => { el.hidden = store.persistent; };
  refresh();
  return { el, refresh };
}

export const button = (text, iconName, onclick, style = '') =>
  h('button', { type: 'button', class: `btn ${style}`, onclick }, iconName && icon(iconName), text);

/** The three secret pictures, large and numbered, because the order matters. */
export const picturesInOrder = pictures =>
  h('ol', { class: 'secret' }, pictures.map(id =>
    h('li', {}, picture(id, { size: 120 }), h('span', {}, PICTURES.find(one => one.id === id).name))));

/** The twelve animals as big round buttons. Only one of them can be chosen. */
export function animalChooser(chosen, onChoose) {
  const buttons = AVATARS.map(({ id, name }) =>
    h('button', {
      type: 'button', class: 'animal', 'aria-label': name, title: name, 'aria-pressed': String(id === chosen),
      onclick(event) {
        buttons.forEach(one => one.setAttribute('aria-pressed', String(one === event.currentTarget)));
        onChoose(id);
      },
    }, avatar(id, { size: 64 })));
  return h('div', { class: 'animals', role: 'group', 'aria-label': T.animalLabel }, buttons);
}

export const nameField = value =>
  h('input', { class: 'field', id: 'student-name', type: 'text', maxlength: LONGEST_NAME, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', value });

export const starRow = (stars, all = 3) =>
  h('span', { class: 'star-row', role: 'img', 'aria-label': T.stars(stars) },
    Array.from({ length: all }, (_, i) => icon(i < stars ? 'star' : 'star-empty', { size: 20 })));
