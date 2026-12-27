// Run all tests with `npm test`. A test tells the computer what we expect and complains when the
// code gives something else, so you can change things without fear of breaking them.

import test from 'node:test';
import assert from 'node:assert/strict';
import { LETTERS, NOTE_LOOK, pitchClass, isBlack, spell, label, look, staffStep, whiteKeys, midiToHz, hzToMidi } from '../js/music/notes.js';
import { LEVELS, levelById } from '../js/game/levels.js';

test('middle C is 60 and every C has pitch class 0', () => {
  assert.deepEqual(spell(60), { letter: 'C', accidental: '', octave: 4 });
  assert.deepEqual([0, 24, 60, 72, 108].map(pitchClass), [0, 0, 0, 0, 0]);
  assert.equal(pitchClass(71), 11);
});

test('an octave has seven white and five black keys', () => {
  const octave = Array.from({ length: 12 }, (_, i) => 60 + i);
  assert.deepEqual(octave.filter(isBlack), [61, 63, 66, 68, 70]);
  assert.deepEqual(whiteKeys(60, 72).map(midi => spell(midi).letter), [...LETTERS, 'C']);
});

test('a black key has a sharp name and a flat name', () => {
  assert.deepEqual(spell(61, 'sharp'), { letter: 'C', accidental: 'sharp', octave: 4 });
  assert.deepEqual(spell(61, 'flat'), { letter: 'D', accidental: 'flat', octave: 4 });
  assert.deepEqual([61, 63, 66, 68, 70].map(midi => label(midi, 'sharp')), ['C♯', 'D♯', 'F♯', 'G♯', 'A♯']);
  assert.deepEqual([61, 63, 66, 68, 70].map(midi => label(midi, 'flat')), ['D♭', 'E♭', 'G♭', 'A♭', 'B♭']);
});

test('a white key keeps its name whichever way black keys are written', () => {
  for (const midi of whiteKeys(21, 108)) assert.deepEqual(spell(midi, 'flat'), spell(midi, 'sharp'));
});

test('the octave number changes at C, not at A', () => {
  assert.equal(spell(59).octave, 3);
  assert.equal(spell(60).octave, 4);
  assert.equal(spell(21).octave, 0); // the lowest key of a full piano is A0
});

test('treble staff: E4 on the bottom line, F5 on the top line, middle C on its own little line', () => {
  assert.equal(staffStep(64, 'treble'), 0);
  assert.equal(staffStep(77, 'treble'), 8);
  assert.equal(staffStep(60, 'treble'), -2);
  assert.equal(staffStep(62, 'treble'), -1);
  assert.equal(staffStep(79, 'treble'), 9);
});

test('bass staff: G2 on the bottom line, A3 on the top line, middle C one little line above', () => {
  assert.equal(staffStep(43, 'bass'), 0);
  assert.equal(staffStep(57, 'bass'), 8);
  assert.equal(staffStep(60, 'bass'), 10);
  assert.equal(staffStep(48, 'bass'), 3);
});

test('each clef sign points at its own note', () => {
  assert.equal(staffStep(67, 'treble'), 2); // the G clef curls around the second line: G4
  assert.equal(staffStep(53, 'bass'), 6); // the F clef's dots hug the fourth line: F3
});

test('a sharp sits where its letter sits, a flat one place higher', () => {
  assert.equal(staffStep(66, 'treble', 'sharp'), staffStep(65, 'treble'));
  assert.equal(staffStep(66, 'treble', 'flat'), staffStep(67, 'treble'));
});

test('white keys climb the staff one step at a time', () => {
  for (const clef of ['treble', 'bass']) {
    const steps = whiteKeys(36, 84).map(midi => staffStep(midi, clef));
    steps.slice(1).forEach((step, i) => assert.equal(step, steps[i] + 1));
  }
});

test('only white keys have a colour, and the seven colours differ', () => {
  assert.equal(look(60).colour, 'red');
  assert.equal(look(72), look(60));
  assert.equal(look(61), null);
  assert.equal(new Set(Object.values(NOTE_LOOK).map(note => note.hex)).size, 7);
});

test('frequencies: A4 is 440 Hz, an octave doubles, and the way back gives the same key', () => {
  assert.equal(midiToHz(69), 440);
  assert.equal(midiToHz(81), 880);
  assert.ok(Math.abs(midiToHz(60) - 261.63) < 0.01);
  for (let midi = 21; midi <= 108; midi++) assert.ok(Math.abs(hzToMidi(midiToHz(midi)) - midi) < 1e-9);
});

// These catch a slip when somebody edits the table of levels.
test('every level in the table can be played', () => {
  assert.deepEqual(LEVELS.map(level => level.id), LEVELS.map((_, i) => i + 1));
  assert.equal(levelById(3), LEVELS[2]);
  for (const level of LEVELS) {
    const where = `level ${level.id}`;
    const [low, high] = level.keys;
    assert.ok(level.notes.every(midi => midi >= low && midi <= high), `${where}: a note is outside the keys on screen`);
    assert.ok(!isBlack(low) && !isBlack(high), `${where}: the piano must begin and end with a white key`);
    assert.ok(new Set(level.notes.map(pitchClass)).size >= 2, `${where}: needs two different letters`);
    assert.ok(level.cues.length > 0 && level.cues.every(cue => ['colour', 'letter', 'sheet'].includes(cue)), where);
    assert.ok(['always', 'stuck', 'never'].includes(level.guide), where);
    assert.ok(level.pace > 0, where);
    assert.ok(level.questions > 0 && level.questions <= 40, `${where}: a round has 1 to 40 notes, see js/store/shape.js`);
  }
});
