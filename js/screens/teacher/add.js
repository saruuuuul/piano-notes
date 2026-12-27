// The teacher area: add a student, then show the three secret pictures.

import { T } from '../../strings/teacher.js';
import { h } from '../../ui/dom.js';
import { AVATARS, avatar, icon } from '../../ui/pictures.js';
import { askToKeepData } from './copy.js';
import { animalChooser, backToClass, button, nameField, page, picturesInOrder, storageWarning } from './parts.js';

export function addPage(ctx, students) {
  const warning = storageWarning(ctx.store);

  // Start with an animal nobody has yet, so the children can tell each other apart.
  const taken = students.map(student => student.avatar);
  let animal = (AVATARS.find(({ id }) => !taken.includes(id)) ?? AVATARS[0]).id;

  const name = nameField('');
  const missing = h('p', { class: 'field-help', role: 'status' }, T.nameHelp);

  async function add(event) {
    event.preventDefault();
    if (!name.value.trim()) {
      missing.textContent = T.nameMissing;
      missing.classList.add('strong');
      return name.focus();
    }
    event.submitter.disabled = true; // a double tap must not add the student twice
    const { student, pictures } = await ctx.store.addStudent({ name: name.value, avatar: animal });
    warning.refresh();
    askToKeepData();
    const heading = h('h2', { tabindex: -1 }, T.picturesFor(student.name));
    sheet.replaceChildren(
      h('div', { class: 'new-student' },
        avatar(student.avatar, { size: 96 }),
        heading,
        h('p', {}, T.picturesHelp),
        picturesInOrder(pictures),
        h('p', { class: 'soft' }, T.picturesLater),
        h('div', { class: 'buttons' },
          button(T.addAnother, 'plus', () => ctx.go('teacher', { adding: true }), 'quiet'),
          button(T.done, 'tick', () => ctx.go('teacher')))));
    heading.focus(); // the button that had the focus is gone
    window.scrollTo(0, 0);
  }

  const sheet = h('section', { class: 'sheet' },
    h('form', { class: 'add-form', onsubmit: add },
      h('label', { for: 'student-name' }, T.nameLabel),
      name,
      missing,
      h('span', { class: 'field-title' }, T.animalLabel),
      animalChooser(animal, id => { animal = id; }),
      h('button', { type: 'submit', class: 'btn' }, icon('plus'), T.add)));

  return page({ back: backToClass(ctx), title: h('h1', {}, T.addStudent) }, warning.el, sheet);
}
