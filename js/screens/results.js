// The end of a round. It always feels good: stars, points, a happy animal, and what to try next.
//
// With homework there is one more moment. After the third round of today the sun comes up behind the
// animal, and the screen says "done": now it is time for the real piano, not for one more round.

import { homeworkProgress } from '../game/homework.js';
import { LEVELS } from '../game/levels.js';
import { noteStats, wasTinted } from '../game/stats.js';
import { label, look, whiteKeys, isBlack } from '../music/notes.js';
import { T } from '../strings/student.js';
import { backButton } from '../ui/back.js';
import { cue } from '../ui/cue.js';
import { h, s } from '../ui/dom.js';
import { avatar, icon } from '../ui/pictures.js';
import { dots, suns } from '../ui/progress.js';

const NOTES_TO_PRACTISE = 2;

/** One octave of small keys with one key painted: "it is this one". */
function littleKeys(midi) {
  const first = midi - (midi % 12);
  const whites = whiteKeys(first, first + 11);
  const paint = key => (key === midi ? look(midi)?.hex ?? 'var(--brass)' : isBlack(key) ? 'var(--ink)' : '#fff');
  const blacks = whites.filter(key => key < first + 11 && isBlack(key + 1)).map(key => key + 1);
  return s('svg', { class: 'little-keys', viewBox: '0 0 70 26', 'aria-hidden': 'true' },
    whites.map((key, i) => s('rect', { x: i * 10 + 0.5, y: 0, width: 9, height: 25, rx: 1.4, fill: paint(key) })),
    blacks.map(key => s('rect', { x: whites.indexOf(key - 1) * 10 + 7, y: 0, width: 6, height: 15, rx: 1, fill: paint(key), stroke: 'var(--ink)', 'stroke-width': 0.8 })));
}

export default async function results(ctx, { round, unlocked, levelId }) {
  const { student, sound, store } = ctx;

  // Was this round homework? Then `progress` counts it already, because it is saved.
  const { homework } = student;
  const progress = round.homeworkId && round.homeworkId === homework?.id
    && homeworkProgress(homework, await store.listRounds(student.id), Date.now());
  const done = progress && (progress.todayDone || progress.allDone);

  // The level after this one, if it is open. Homework stays with its own notes until today is done.
  // Chosen notes belong to no level (null), so nothing comes after them.
  const next = !progress && levelId !== null && LEVELS.find(({ id }) => id === levelId + 1 && id <= student.openLevel);

  // The notes that needed another try, hardest first, shown the way they were asked.
  const toPractise = noteStats([round])
    .filter(note => note.accuracy < 1)
    .slice(0, NOTES_TO_PRACTISE)
    .map(({ midi }) => round.answers.find(answer => answer.midi === midi && (answer.misses > 0 || answer.hinted)));

  const card = answer => h('button', {
    class: 'practise-card paper', type: 'button', 'aria-label': T.hearNote(label(answer.midi, answer.prefer)), onclick: () => sound.play(answer.midi),
  },
    h('span', { class: 'practise-cue' }, cue({ ...answer, tint: wasTinted(round, answer) })),
    littleKeys(answer.midi));

  const button = (kind, picture, text, action) => h('button', { class: `btn ${kind}`, type: 'button', onclick: action }, picture, text);
  const again = kind => button(kind, icon('again', { size: 26 }), T.again,
    () => ctx.go('practice', progress ? { homework: true } : { levelId }));
  const goHome = () => ctx.go('home', { levelId });

  /** The yellow button is what we suggest, the quiet one is the other choice. */
  function nextSteps() {
    if (done) return [again('quiet'), button('', icon('back', { size: 26 }), T.path, goHome)];
    if (next) return [again('quiet'), button('', icon('play', { size: 26 }), T.next, () => ctx.go('practice', { levelId: next.id }))];
    return [button('quiet', icon('back', { size: 26 }), T.path, goHome), again('')];
  }

  const doneForToday = () => h('div', { class: 'day-done paper' },
    h('h2', {}, progress.allDone ? T.homeworkDone : T.dayDone),
    suns(progress.days, progress.of),
    h('p', {}, T.playYourPiece));

  const el = h('section', { class: 'results' },
    h('div', { class: 'party', 'aria-hidden': 'true' }, Array.from({ length: 18 }, () => h('i', {}))),
    backButton(T.path, goHome),
    h('div', { class: 'seat' },
      h('div', { class: 'big-stars', role: 'img', 'aria-label': T.stars(round.stars) },
        [1, 2, 3].map(n => icon(n <= round.stars ? 'star' : 'star-empty'))),
      h('div', { class: 'sitter' }, done && icon('sun'), avatar(student.avatar))),
    h('div', { class: 'lid' }),
    h('div', { class: 'front' },
      h('p', { class: 'score' }, icon('star', { size: 34 }), h('b', {}, round.points), h('span', { class: 'only-spoken' }, T.points(round.points))),
      unlocked && h('p', { class: 'unlocked' }, h('span', { class: 'disc' }, unlocked), T.newLevel(unlocked)),
      // When today is done there is only one message. The missed notes come back tomorrow.
      done ? doneForToday()
        : toPractise.length > 0 && h('div', { class: 'practise' }, h('h2', {}, T.practiseThese), h('div', { class: 'practise-cards' }, toPractise.map(card))),
      h('div', { class: 'next-steps' }, nextSteps(), progress && !done && dots(progress.today))));

  sound.finish(round.stars);
  return { el };
}
