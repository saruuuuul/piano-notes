// The first screen: find your own animal on the shelf and tap it.

import { LEVELS } from '../game/levels.js';
import { LANGUAGES, language, setLanguage } from '../strings/language.js';
import { T } from '../strings/student.js';
import { h } from '../ui/dom.js';
import { AVATARS, avatar, icon } from '../ui/pictures.js';

/** Go to the student's own path, past the picture password if there is one. */
export function enter(ctx, student) {
  if (student.locked) return ctx.go('password', { studentId: student.id });
  // At home, where the student came with a homework link, there is no picture password.
  ctx.student = student;
  ctx.go('home');
}

export default async function who(ctx) {
  ctx.student = null;
  // Nobody is playing now, so nobody should be listened to. Starting a level turns the microphone on again.
  if (ctx.input.kind === 'mic') ctx.input.use('screen');
  const students = await ctx.store.listStudents();

  // The guest borrows an animal that no student has, so nobody looks like somebody else.
  const free = AVATARS.find(({ id }) => !students.some(student => student.avatar === id)) ?? AVATARS[0];

  function playAsGuest() {
    ctx.student = { id: 'guest', name: T.guest, avatar: free.id, openLevel: LEVELS.length, stars: {} };
    ctx.go('home');
  }

  const onShelf = student => h('li', {},
    h('button', { class: 'toy', type: 'button', onclick: () => enter(ctx, student) },
      h('span', { class: 'sitter' }, avatar(student.avatar)),
      // A long name gets smaller letters, see .name-tag in student.css.
      h('span', { class: 'name-tag', style: { '--letters': [...student.name].length } }, student.name)));

  // Nobody here yet: a few animals wait on the shelf, only to say hello.
  const decoration = ['fox', 'camel', 'rabbit'].map(id => h('li', { 'aria-hidden': 'true' },
    h('span', { class: 'toy' }, h('span', { class: 'sitter' }, avatar(id)))));

  // The way to the other language, written in that language, so whoever needs it can read it.
  const otherLanguages = Object.entries(LANGUAGES).filter(([code]) => code !== language).map(([code, name]) =>
    h('button', { class: 'btn quiet language-door', type: 'button', lang: code, onclick: () => setLanguage(code) }, name));

  const empty = students.length === 0;
  return {
    el: h('section', { class: `who ${empty ? 'first-time' : ''}` },
      h('h1', {}, empty ? T.appName : T.who),
      h('ul', { class: 'shelf' }, empty ? decoration : students.map(onShelf)),
      h('div', { class: 'doors' },
        h('button', { class: 'btn guest-door', type: 'button', onclick: playAsGuest },
          h('span', { class: 'sitter' }, avatar(free.id)), T.justPlay),
        h('button', { class: 'btn quiet teacher-door', type: 'button', onclick: () => ctx.go('gate') },
          icon('teacher', { size: 28 }), empty ? T.addStudents : T.teacher),
        otherLanguages)),
  };
}
