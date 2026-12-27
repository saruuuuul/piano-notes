// The end of a round. It always feels good: stars, points, a happy animal, and what to try next.

import { LEVELS, levelById } from '../game/levels.js';
import { noteStats } from '../game/stats.js';
import { label, look, whiteKeys, isBlack } from '../music/notes.js';
import { T } from '../strings/student.js';
import { backButton } from '../ui/back.js';
import { cue } from '../ui/cue.js';
import { h, s } from '../ui/dom.js';
import { avatar, icon } from '../ui/pictures.js';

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
  const { student, sound } = ctx;
  const level = levelById(levelId);
  const next = LEVELS.find(({ id }) => id === levelId + 1 && id <= student.openLevel);

  // The notes that needed another try, hardest first, shown the way they were asked.
  const toPractise = noteStats([round])
    .filter(note => note.accuracy < 1)
    .slice(0, NOTES_TO_PRACTISE)
    .map(({ midi }) => round.answers.find(answer => answer.midi === midi && (answer.misses > 0 || answer.hinted)));

  const card = answer => h('button', {
    class: 'practise-card paper', type: 'button', 'aria-label': T.hearNote(label(answer.midi, answer.prefer)), onclick: () => sound.play(answer.midi),
  },
    h('span', { class: 'practise-cue' }, cue({ ...answer, tint: level.tint })),
    littleKeys(answer.midi));

  const button = (kind, picture, text, action) => h('button', { class: `btn ${kind}`, type: 'button', onclick: action }, picture, text);
  const again = kind => button(kind, icon('again', { size: 26 }), T.again, () => ctx.go('practice', { levelId }));
  const goHome = () => ctx.go('home', { levelId });

  const el = h('section', { class: 'results' },
    h('div', { class: 'party', 'aria-hidden': 'true' }, Array.from({ length: 18 }, () => h('i', {}))),
    backButton(T.path, goHome),
    h('div', { class: 'seat' },
      h('div', { class: 'big-stars', role: 'img', 'aria-label': T.stars(round.stars) },
        [1, 2, 3].map(n => icon(n <= round.stars ? 'star' : 'star-empty'))),
      h('div', { class: 'sitter' }, avatar(student.avatar))),
    h('div', { class: 'lid' }),
    h('div', { class: 'front' },
      h('p', { class: 'score' }, icon('star', { size: 34 }), h('b', {}, round.points), h('span', { class: 'only-spoken' }, T.points(round.points))),
      unlocked && h('p', { class: 'unlocked' }, h('span', { class: 'disc' }, unlocked), T.newLevel(unlocked)),
      toPractise.length > 0 && h('div', { class: 'practise' }, h('h2', {}, T.practiseThese), h('div', { class: 'practise-cards' }, toPractise.map(card))),
      h('div', { class: 'next-steps' },
        next ? [again('quiet'), button('', icon('play', { size: 26 }), T.next, () => ctx.go('practice', { levelId: next.id }))]
          : [button('quiet', icon('back', { size: 26 }), T.path, goHome), again('')])));

  sound.finish(round.stars);
  return { el };
}
