// The teacher area: results that a child sends from home. They come as a link. The teacher taps it on
// this device, or pastes it into the box on the class page. Then js/screens/letter.js reads it, and
// here the teacher sees whose rounds they are before anything is added.

import { letterIn } from '../../share/letter.js';
import { T } from '../../strings/teacher.js';
import { h } from '../../ui/dom.js';
import { avatar } from '../../ui/pictures.js';
import { backToClass, button, page } from './parts.js';

/** The box on the class page. The whole chat message may go in: the link is found inside it. */
export function pasteSheet(ctx) {
  const message = h('p', { class: 'field-help', role: 'status' });
  const field = h('input', { class: 'field', id: 'results-link', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });

  function open(event) {
    event.preventDefault();
    const letter = letterIn(field.value);
    if (letter) return ctx.go('letter', { letter });
    message.textContent = T.results.noLink;
    message.classList.add('strong');
    field.select();
  }

  return h('section', { class: 'sheet' },
    h('h2', {}, T.results.title),
    h('p', {}, T.results.help),
    h('form', { class: 'paste', onsubmit: open },
      h('label', { for: 'results-link' }, T.results.field),
      field,
      h('button', { type: 'submit', class: 'btn quiet' }, T.results.open),
      message));
}

/**
 * Whose rounds, how many, and from which days. The name comes from this device, because no link contains one.
 * @param {object} ctx
 * @param {object} student
 * @param {object[]} rounds only those that are not here yet
 * @param {number} openLevel the highest open level on the child's device
 */
export function resultsPage(ctx, student, rounds, openLevel) {
  const moments = rounds.map(round => round.startedAt);
  const fact = (heading, value) => h('div', {}, h('dt', {}, heading), h('dd', {}, value));

  const add = button(T.add, 'plus', async () => {
    add.disabled = true; // a double tap would do no harm, but it would say "0 rounds added"
    const { added } = await ctx.store.addRounds(student.id, rounds, openLevel);
    ctx.go('teacher', { studentId: student.id, news: T.results.added(added) });
  });

  return page({ back: backToClass(ctx), title: h('h1', {}, T.results.title) },
    h('section', { class: 'sheet new-results' },
      h('h2', {}, avatar(student.avatar, { size: 72 }), student.name),
      h('dl', { class: 'numbers' },
        fact(T.results.number, rounds.length),
        fact(T.results.when, T.results.days(Math.min(...moments), Math.max(...moments)))),
      h('p', { class: 'soft' }, T.results.notATest),
      h('div', { class: 'buttons' }, add, button(T.cancel, null, () => ctx.go('teacher'), 'plain'))));
}
