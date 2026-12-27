// Draws one note on five lines.
//
// THE BIG IDEA: the drawing is measured in staff spaces, just like printed music. One unit is
// the gap between two lines, so every position is a simple number: the top line is y = 0 and
// the bottom line is y = 4. The browser stretches the finished drawing to any size.

import { GLYPHS } from '../music/glyphs.js';
import { NOTE_LOOK, isBlack, spell, staffStep } from '../music/notes.js';
import { s } from './dom.js';

// The page always leaves room for two extra lines above and one below. So the lines stay in
// exactly the same place from question to question and only the note moves.
const WIDTH = 10;
const TOP = -3;
const BOTTOM = 6.5;

const CLEF = {
  treble: { d: GLYPHS.trebleClef.d, y: 3 }, // curls around the G line
  bass: { d: GLYPHS.bassClef.d, y: 1 },     // its two dots sit around the F line
};

const NOTE_X = 5.9;
const NOTE_WIDTH = GLYPHS.notehead.width;
const STEM = 0.13;

const across = (y, from, to, thickness) => s('line', { x1: from, x2: to, y1: y, y2: y, 'stroke-width': thickness });

/** Short extra lines for notes that are too high or too low for the five lines. */
function ledgerLines(step) {
  const lines = [];
  for (let line = -2; line >= step; line -= 2) lines.push(line);
  for (let line = 10; line <= step; line += 2) lines.push(line);
  return lines.map(line => across(4 - line / 2, NOTE_X - 0.45, NOTE_X + NOTE_WIDTH + 0.45, 0.17));
}

/** The stem goes up on the right for low notes and down on the left for high ones. It always reaches the middle line. */
function stem(step, y) {
  const up = step < 4;
  const x = up ? NOTE_X + NOTE_WIDTH - STEM / 2 : NOTE_X + STEM / 2;
  const end = up ? Math.min(y - 3.5, 2) : Math.max(y + 3.5, 2);
  return s('line', { x1: x, x2: x, y1: y + (up ? -0.17 : 0.17), y2: end, 'stroke-width': STEM });
}

/**
 * A sheet-music drawing of one note.
 * @param {{midi: number, clef: 'treble'|'bass', prefer?: 'sharp'|'flat', tint?: boolean}} note
 *   tint = draw the note in its colour (white keys only, black keys have no colour)
 * @returns {SVGElement}
 */
export function staff({ midi, clef, prefer = 'sharp', tint = false }) {
  const step = staffStep(midi, clef, prefer);
  const y = 4 - step / 2;
  const { letter, accidental } = spell(midi, prefer);
  const needsLedger = step < -1 || step > 9;
  const signX = NOTE_X - (needsLedger ? 0.65 : 0.32) - (accidental ? GLYPHS[accidental].width : 0);
  const colour = tint && !isBlack(midi) ? NOTE_LOOK[letter].hex : 'currentColor';

  return s('svg', {
    // The label must not say which note it is: that is the question.
    class: 'staff', viewBox: `0 ${TOP} ${WIDTH} ${BOTTOM - TOP}`, role: 'img', 'aria-label': `A note on the ${clef} staff`,
    fill: 'currentColor', stroke: 'currentColor', 'stroke-width': 0,
  },
    [0, 1, 2, 3, 4].map(line => across(line, 0.2, WIDTH - 0.2, 0.13)),
    s('path', { d: CLEF[clef].d, transform: `translate(0.6 ${CLEF[clef].y})` }),
    ledgerLines(step),
    stem(step, y),
    // The dark edge keeps a yellow note readable on white paper.
    s('path', { d: GLYPHS.notehead.d, transform: `translate(${NOTE_X} ${y})`, fill: colour, 'stroke-width': colour === 'currentColor' ? 0 : 0.1 }),
    accidental && s('path', { d: GLYPHS[accidental].d, transform: `translate(${signX} ${y})` }));
}
