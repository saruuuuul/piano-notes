// Small pictures about practice that need no words.
//   whatToPlay  the homework: the number of a level, or the letters of the notes.
//   dots        one for each round of today. Three rounds make a practice day.
//   suns        one for each practice day of the homework.

import { ROUNDS_FOR_A_DAY } from '../game/homework.js';
import { NOTE_LOOK, label } from '../music/notes.js';
import { T } from '../strings/student.js';
import { h } from './dom.js';
import { icon } from './pictures.js';

// A phone has room for this many letters beside each other. If there are more, the last place says "+5".
const MOST_LETTERS = 4;

/** The homework in words, for people who hear the page. C in two octaves is one letter to the child. */
export const whatInWords = ({ levelId, notes }) => (levelId ? T.level(levelId) : lettersOf(notes).join(', '));

const lettersOf = notes => [...new Set(notes.map(midi => label(midi)))];

/** The disc of a level looks as on the path, a letter as its sticker on the keys. */
export function whatToPlay(homework) {
  const what = (...signs) => h('span', { class: 'what', role: 'img', 'aria-label': whatInWords(homework) }, signs);
  if (homework.levelId) return what(h('span', { class: 'disc' }, homework.levelId));

  const letters = lettersOf(homework.notes);
  const shown = letters.length > MOST_LETTERS ? letters.slice(0, MOST_LETTERS - 1) : letters;
  const more = letters.length - shown.length;
  const sign = letter => {
    const { hex, ink } = NOTE_LOOK[letter] ?? { hex: 'var(--ink)', ink: 'var(--ivory)' }; // black keys have no colour
    return h('span', { class: 'letter', style: { '--paint': hex, '--on-paint': ink } }, letter);
  };
  return what(shown.map(sign), more > 0 && h('span', { class: 'more' }, `+${more}`));
}

export const dots = done =>
  h('span', { class: 'dots', role: 'img', 'aria-label': T.today(done, ROUNDS_FOR_A_DAY) },
    Array.from({ length: ROUNDS_FOR_A_DAY }, (_, i) => h('i', { class: i < done && 'lit' })));

export const suns = (done, all) =>
  h('span', { class: 'suns', role: 'img', 'aria-label': T.suns(done, all) },
    Array.from({ length: all }, (_, i) => icon(i < done ? 'sun' : 'sun-empty')));
