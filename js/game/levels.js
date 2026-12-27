// The difficulty ladder, from the first three notes up to two hands and black keys.
// This is a plain table on purpose: change a row and the game changes. No other code to touch.
// Adding or removing a row takes more. Every level needs its own place on the path, in TALL and WIDE in
// js/screens/home.js, and saved students and rounds keep the old level numbers.
//
//   notes     the keys that can be asked for (MIDI numbers, 60 = middle C)
//   cues      how a note may be shown: 'colour', 'letter' or 'sheet'. They are mixed evenly.
//   tint      true = the note on the sheet music is drawn in its colour
//   guide     help on the on-screen keys:
//               'always'  stickers stay on the keys
//               'stuck'   nothing at first, the right key glows after a mistake or a long wait
//               'never'   no help
//   keys      first and last key drawn on the screen
//   questions how many notes in one round
//   pace      seconds per note that still earn the full speed bonus
//   flats     true = a black key may be written as a flat as well as a sharp

import { whiteKeys } from '../music/notes.js';

const range = (low, high) => Array.from({ length: high - low + 1 }, (_, i) => low + i);

export const LEVELS = [
  { id: 1, name: 'Three colours', notes: whiteKeys(60, 64), cues: ['colour'], tint: true, guide: 'always', keys: [60, 72], questions: 8, pace: 5 },
  { id: 2, name: 'Five colours', notes: whiteKeys(60, 67), cues: ['colour'], tint: true, guide: 'always', keys: [60, 72], questions: 10, pace: 5 },
  { id: 3, name: 'Meet the letters', notes: whiteKeys(60, 67), cues: ['colour', 'letter'], tint: true, guide: 'always', keys: [60, 72], questions: 10, pace: 4.5 },
  { id: 4, name: 'Meet the staff', notes: whiteKeys(60, 67), cues: ['colour', 'letter', 'sheet'], tint: true, guide: 'always', keys: [60, 72], questions: 12, pace: 4.5 },
  { id: 5, name: 'All seven', notes: whiteKeys(60, 72), cues: ['colour', 'letter', 'sheet'], tint: true, guide: 'stuck', keys: [60, 72], questions: 12, pace: 4 },
  { id: 6, name: 'Black ink', notes: whiteKeys(60, 72), cues: ['letter', 'sheet'], tint: false, guide: 'stuck', keys: [60, 72], questions: 14, pace: 4 },
  { id: 7, name: 'Climb higher', notes: whiteKeys(60, 79), cues: ['letter', 'sheet'], tint: false, guide: 'stuck', keys: [60, 79], questions: 16, pace: 3.5 },
  { id: 8, name: 'Left hand', notes: whiteKeys(48, 60), cues: ['letter', 'sheet'], tint: false, guide: 'stuck', keys: [48, 60], questions: 16, pace: 3.5 },
  { id: 9, name: 'Both hands', notes: whiteKeys(48, 72), cues: ['letter', 'sheet', 'sheet'], tint: false, guide: 'never', keys: [48, 72], questions: 20, pace: 3 },
  { id: 10, name: 'Sharps and flats', notes: range(48, 72), cues: ['letter', 'sheet', 'sheet'], tint: false, guide: 'never', keys: [48, 72], questions: 20, pace: 2.5, flats: true },
];

export const levelById = id => LEVELS.find(level => level.id === id);
