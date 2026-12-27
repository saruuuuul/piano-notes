// The difficulty ladder, from the first three notes up to two hands and black keys.
// This is a plain table on purpose: change a row and the game changes. No other code to touch.
// Adding or removing a row takes more. Every level needs its own place on the path, in TALL and WIDE in
// js/screens/home.js, and a name in js/strings/en/names.js and mn/names.js. Saved students and rounds
// keep the old level numbers.
//
//   notes     the keys that can be asked for (MIDI numbers, 60 = middle C)
//   cues      how a note may be shown: 'colour', 'letter' or 'sheet'. They are mixed evenly.
//   tint      true = the note on the sheet music is drawn in its colour
//   guide     help on the on-screen keys. In the end the right key always glows, see HELP in practice.js:
//               'always'  stickers stay on the keys
//               'stuck'   no stickers, the right key glows after two mistakes or a long wait
//               'never'   no stickers, it glows only after five mistakes or a very long wait
//   keys      first and last key drawn on the screen
//   questions how many notes in one round, at most 40 (longer rounds do not fit into a link or a backup copy)
//   pace      seconds per note that still earn the full speed bonus
//   flats     true = a black key may be written as a flat as well as a sharp

import { whiteKeys } from '../music/notes.js';
import { N } from '../strings/names.js';

const range = (low, high) => Array.from({ length: high - low + 1 }, (_, i) => low + i);

const TABLE = [
  { id: 1, notes: whiteKeys(60, 64), cues: ['colour'], tint: true, guide: 'always', keys: [60, 72], questions: 8, pace: 5 },
  { id: 2, notes: whiteKeys(60, 67), cues: ['colour'], tint: true, guide: 'always', keys: [60, 72], questions: 10, pace: 5 },
  { id: 3, notes: whiteKeys(60, 67), cues: ['colour', 'letter'], tint: true, guide: 'always', keys: [60, 72], questions: 10, pace: 4.5 },
  { id: 4, notes: whiteKeys(60, 67), cues: ['colour', 'letter', 'sheet'], tint: true, guide: 'always', keys: [60, 72], questions: 12, pace: 4.5 },
  { id: 5, notes: whiteKeys(60, 72), cues: ['colour', 'letter', 'sheet'], tint: true, guide: 'stuck', keys: [60, 72], questions: 12, pace: 4 },
  { id: 6, notes: whiteKeys(60, 72), cues: ['letter', 'sheet'], tint: false, guide: 'stuck', keys: [60, 72], questions: 14, pace: 4 },
  { id: 7, notes: whiteKeys(60, 79), cues: ['letter', 'sheet'], tint: false, guide: 'stuck', keys: [60, 79], questions: 16, pace: 3.5 },
  { id: 8, notes: whiteKeys(48, 60), cues: ['letter', 'sheet'], tint: false, guide: 'stuck', keys: [48, 60], questions: 16, pace: 3.5 },
  { id: 9, notes: whiteKeys(48, 72), cues: ['letter', 'sheet', 'sheet'], tint: false, guide: 'never', keys: [48, 72], questions: 20, pace: 3 },
  { id: 10, notes: range(48, 72), cues: ['letter', 'sheet', 'sheet'], tint: false, guide: 'never', keys: [48, 72], questions: 20, pace: 2.5, flats: true },
];

/** The table, with the name of each level in the chosen language. */
export const LEVELS = TABLE.map(level => ({ ...level, name: N.levels[level.id] }));

export const levelById = id => LEVELS.find(level => level.id === id);

/** The same level with letter cards in place of colour cards. */
export const withLetterCards = level => ({ ...level, cues: level.cues.map(cue => (cue === 'colour' ? 'letter' : cue)) });

/**
 * The same level for a child who should read without colours: letter cards and black notes.
 * The stickers on the keys may stay, because each one also shows its letter.
 */
export const withoutColours = level => ({ ...withLetterCards(level), tint: false });

/** The level as this student plays it. The teacher can switch the colours off for one child. */
export function levelFor(student, levelId) {
  const level = levelById(levelId);
  return student.coloursOff ? withoutColours(level) : level;
}
