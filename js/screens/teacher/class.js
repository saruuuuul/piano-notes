// The teacher area, first page: the class list.

import { isWeak, startOfWeek, summarise } from '../../game/stats.js';
import { T } from '../../strings/teacher.js';
import { h } from '../../ui/dom.js';
import { avatar, icon } from '../../ui/pictures.js';
import { LATEST_ROUNDS, button, page, storageWarning } from './parts.js';

export function classPage(ctx, students, rounds) {
  const add = style => button(T.addStudent, 'plus', () => ctx.go('teacher', { adding: true }), style);
  const actions = [
    button(T.pianoConnection, 'cable', () => ctx.go('listen', { back: 'teacher' }), 'quiet'),
    students.length > 0 && add(),
  ];
  const lock = button(T.lock, 'lock', () => {
    ctx.teacherOk = false; // the next person needs the PIN again
    ctx.go('who');
  }, 'quiet');
  lock.setAttribute('aria-label', T.leave);
  lock.dataset.back = ''; // the Back button of the phone locks too, see js/ui/back.js
  const title = h('h1', {}, T.classTitle, students.length > 0 && h('small', {}, T.classSize(students.length)));

  return page({ back: lock, title, actions },
    storageWarning(ctx.store).el,
    students.length ? classList(ctx, students, rounds) : emptyClass(add('big')),
    h('p', { class: 'desk-note' }, icon('lock', { size: 20 }), T.oneDevice));
}

const emptyClass = addButton =>
  h('section', { class: 'sheet empty' },
    h('div', { class: 'empty-animals' }, ['horse', 'camel', 'sheep'].map(id => avatar(id, { size: 96 }))),
    h('h2', {}, T.nobody),
    h('p', {}, T.nobodyHelp),
    addButton);

function classList(ctx, students, rounds) {
  const monday = startOfWeek(new Date());

  // On a wide screen the headings stand once at the top. On a phone each number has its own.
  const headings = h('div', { class: 'pupil pupil-headings', 'aria-hidden': 'true' },
    [T.name, T.level, T.thisWeek, T.firstTryShort, T.lastRound].map(text => h('span', {}, text)));
  const fact = (heading, value, mark) => h('span', { class: `fact ${mark || ''}` }, h('small', {}, heading), h('span', {}, value));

  const rows = students.map(student => {
    const own = rounds.filter(round => round.studentId === student.id);
    const { accuracy, notes, lastPlayed } = summarise(own.slice(-LATEST_ROUNDS));
    const weekRounds = own.filter(round => round.startedAt >= monday).length;
    return h('li', {},
      h('button', { type: 'button', class: 'pupil', onclick: () => ctx.go('teacher', { studentId: student.id }) },
        h('span', { class: 'pupil-name' }, avatar(student.avatar, { size: 52 }), h('span', {}, student.name)),
        fact(T.level, student.openLevel),
        fact(T.thisWeek, T.rounds(weekRounds), weekRounds === 0 && 'none'),
        fact(T.firstTryShort, notes ? T.percent(accuracy) : T.nothing, isWeak({ asked: notes, accuracy }) && 'weak'),
        fact(T.lastRound, lastPlayed ? T.day(lastPlayed) : T.never, !lastPlayed && 'none')));
  });
  return h('section', { class: 'sheet class-list' }, headings, h('ul', {}, rows));
}
