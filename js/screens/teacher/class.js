// The teacher area, first page: the class list, and below it what belongs to the whole class.

import { LATEST_ROUNDS, needsTeacher, nextStep } from '../../game/advice.js';
import { ROUNDS_FOR_A_DAY, practiceDays } from '../../game/homework.js';
import { isWeak, startOfWeek, summarise } from '../../game/stats.js';
import { label } from '../../music/notes.js';
import { T } from '../../strings/teacher.js';
import { h } from '../../ui/dom.js';
import { avatar, icon } from '../../ui/pictures.js';
import { copySheet } from './copy.js';
import { button, newsLine, page, storageWarning, toggle } from './parts.js';
import { pasteSheet } from './results.js';

export function classPage(ctx, { students, rounds, settings, news }) {
  const add = style => button(T.addStudent, 'plus', () => ctx.go('teacher', { adding: true }), style);
  const actions = [
    button(T.pianoConnection, 'cable', () => ctx.go('listen', { back: 'teacher' }), 'quiet'),
    students.length > 0 && add(),
  ];
  const lock = button(T.lock, 'lock', () => ctx.go('who'), 'quiet'); // app.js then asks the next person for the PIN
  lock.setAttribute('aria-label', T.leave);
  lock.dataset.back = ''; // the Back button of the phone locks too, see js/ui/back.js
  const title = h('h1', {}, T.classTitle, students.length > 0 && h('small', {}, T.classSize(students.length)));

  return page({ back: lock, title, actions },
    storageWarning(ctx.store).el,
    news && newsLine(news),
    students.length ? classList(ctx, students, rounds) : emptyClass(add('big')),
    students.length > 0 && pasteSheet(ctx),
    h('div', { class: 'class-sheets' },
      copySheet(ctx, { students, rounds, lastCopyAt: settings.lastCopyAt }),
      // With one child there is nobody to compare with, and the children never see a scoreboard.
      students.length > 1 && scoreboardSheet(ctx.store, settings)));
}

const emptyClass = addButton =>
  h('section', { class: 'sheet empty' },
    h('div', { class: 'empty-animals' }, ['horse', 'camel', 'sheep'].map(id => avatar(id, { size: 96 }))),
    h('h2', {}, T.nobody),
    h('p', {}, T.nobodyHelp),
    addButton);

const scoreboardSheet = (store, { scoreboardOff }) =>
  h('section', { class: 'sheet' },
    h('h2', {}, T.scoreboardTitle),
    toggle(T.scoreboardOn, !scoreboardOff, on => store.saveSettings({ scoreboardOff: !on })),
    h('p', { class: 'soft' }, T.scoreboardHelp));

// ------------------------------------------------ the class list

// Why should the teacher look at this child first? A few words for each kind of step in
// js/game/advice.js that needs the teacher. The student's own page says more.
const REASONS = {
  'no-practice': ({ lastPlayed }) => (lastPlayed ? T.noNewRounds : T.neverPlayed),
  stuck: ({ levelId }) => T.next.stuck(levelId),
  'mix-up': ({ asked, played, prefer }) => T.next.mixUp(label(asked, prefer), label(played, prefer)),
};

function classList(ctx, students, rounds) {
  const now = Date.now();
  const rows = students.map(student => {
    const own = rounds.filter(round => round.studentId === student.id);
    const step = nextStep(student, own, now);
    const reason = needsTeacher(step) && REASONS[step.kind](step);
    const open = () => ctx.go('teacher', { studentId: student.id });
    return { reason, el: pupilRow({ student, rounds: own, reason, now, open }) };
  });
  // The students came sorted by name, and both parts keep that order.
  const first = rows.filter(({ reason }) => reason);
  const others = rows.filter(({ reason }) => !reason);
  const list = part => part.length > 0 && h('ul', {}, part.map(({ el }) => h('li', {}, el)));

  // On a wide screen the headings stand once at the top. On a phone each number has its own.
  const headings = h('div', { class: 'pupil pupil-headings', 'aria-hidden': 'true' },
    [T.name, T.level, T.thisWeek, T.firstTryShort, T.lastRound].map(text => h('span', {}, text)));

  return h('section', { class: 'sheet class-list' },
    headings,
    first.length > 0 && h('h2', {}, T.needYouFirst),
    list(first),
    first.length > 0 && others.length > 0 && h('h2', {}, T.everybodyElse),
    list(others),
    h('p', { class: 'soft' }, T.practiceDayHelp(ROUNDS_FOR_A_DAY)));
}

function pupilRow({ student, rounds, reason, now, open }) {
  const { accuracy, notes } = summarise(rounds.slice(-LATEST_ROUNDS));
  const { lastPlayed } = summarise(rounds);
  const days = practiceDays(rounds, startOfWeek(new Date(now)));
  const fact = (heading, value, mark) => h('span', { class: `fact ${mark || ''}` }, h('small', {}, heading), h('span', {}, value));

  return h('button', { type: 'button', class: 'pupil', onclick: open },
    h('span', { class: 'pupil-name' },
      avatar(student.avatar, { size: 52 }),
      h('span', {}, student.name, reason && h('small', {}, reason))),
    fact(T.level, student.openLevel),
    fact(T.thisWeek, [icon(days > 0 ? 'sun' : 'sun-empty', { size: 22 }), T.days(days)], days === 0 && 'none'),
    fact(T.firstTryShort, notes ? T.percent(accuracy) : T.nothing, isWeak({ asked: notes, accuracy }) && 'weak'),
    fact(T.lastRound, lastPlayed ? T.day(lastPlayed) : T.never, !lastPlayed && 'none'));
}
