// The question: a sheet of paper on the music stand that shows one note in one of three ways.

import { GLYPHS } from '../music/glyphs.js';
import { look, spell } from '../music/notes.js';
import { N } from '../strings/names.js';
import { h, s } from './dom.js';
import { staff } from './staff.js';

// A blob of wet paint. It is roundish like the stickers on the keys, so the two look related.
const BLOB = 'M52 7 C68 4 83 13 90 27 C98 42 95 58 88 72 C80 87 64 95 48 93 C31 92 15 84 8 68 C2 53 5 36 14 24 C23 12 37 9 52 7 Z';
const SHINE = 'M22 38 C25 27 33 20 44 18 C49 17 50 23 45 25 C36 28 31 33 29 41 C27 46 20 44 22 38 Z';

function paint({ midi }) {
  const { hex, colour } = look(midi);
  return s('svg', { viewBox: '-4 2 108 100', role: 'img', 'aria-label': N.colours[colour] },
    s('path', { d: BLOB, transform: 'translate(0 5)', fill: hex }),
    s('path', { d: BLOB, transform: 'translate(0 5)', fill: '#20180f', opacity: 0.3 }), // darker below, so the paint looks thick
    s('path', { d: BLOB, fill: hex }),
    [[96, 13, 6], [105, 24, 2.8], [5, 86, 4.5]].map(([cx, cy, r]) => s('circle', { cx, cy, r, fill: hex })), // drops
    s('path', { d: SHINE, fill: '#fff', opacity: 0.6 }));
}

// Where the sharp and flat signs go, up on the right of the letter. They are drawn, because
// many fonts do not have them.
const SIGN_PLACE = { sharp: '76 34', flat: '78 40' };

function bigLetter({ midi, prefer }) {
  const { letter, accidental } = spell(midi, prefer);
  const middle = accidental ? 40 : 50;
  return s('svg', { viewBox: '0 0 100 100', role: 'img', 'aria-label': accidental ? `${letter} ${N.accidentals[accidental]}` : letter },
    s('text', { x: middle, y: 86, 'text-anchor': 'middle', 'font-size': 104, 'font-weight': 900, fill: 'currentColor' }, letter),
    accidental && s('path', { d: GLYPHS[accidental].d, transform: `translate(${SIGN_PLACE[accidental]}) scale(20)`, fill: 'currentColor' }));
}

const DRAW = { colour: paint, letter: bigLetter, sheet: staff };

/**
 * The big card that asks for a note. It fills the box it is put in.
 * @param {{cue: 'colour'|'letter'|'sheet', midi: number, clef: string, prefer: string, tint: boolean}} question
 * @returns {HTMLElement}
 */
export const cue = question => h('div', { class: `cue cue-${question.cue} paper` }, DRAW[question.cue](question));
