// Everything the app knows about notes lives here, and none of it touches the screen.
//
// THE BIG IDEA: inside the app a note is just a number, the MIDI number.
// Middle C is 60, the key to its right (C sharp) is 61, the next one (D) is 62, and so on.
// A digital piano already sends these numbers. The microphone code works them out from sound.
// Colours, letters and sheet music are only different ways of SHOWING the same number.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

// Change a colour here and it changes everywhere: cue cards, key stickers and noteheads.
// `ink` is the colour that stays readable on top of `hex`.
export const NOTE_LOOK = {
  C: { hex: '#e5322d', ink: '#ffffff', colour: 'red' },
  D: { hex: '#f5871f', ink: '#2b1a08', colour: 'orange' },
  E: { hex: '#ffd21c', ink: '#2b1a08', colour: 'yellow' },
  F: { hex: '#3aa845', ink: '#ffffff', colour: 'green' },
  G: { hex: '#3cb9ea', ink: '#10212b', colour: 'light blue' },
  A: { hex: '#2f4fc0', ink: '#ffffff', colour: 'dark blue' },
  B: { hex: '#9447c2', ink: '#ffffff', colour: 'violet' },
};

// The 12 keys of one octave. Black keys have two names, so we keep both.
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Which of the 12 keys in an octave is this? C is 0, B is 11. Every C gives the same answer. */
export const pitchClass = midi => ((midi % 12) + 12) % 12;

/** Is this one of the black keys? */
export const isBlack = midi => SHARP_NAMES[pitchClass(midi)].length === 2;

/**
 * Give a note its written name.
 * @param {number} midi
 * @param {'sharp'|'flat'} [prefer] which name to use for a black key
 * @returns {{letter: string, accidental: ''|'sharp'|'flat', octave: number}}
 */
export function spell(midi, prefer = 'sharp') {
  const name = (prefer === 'flat' ? FLAT_NAMES : SHARP_NAMES)[pitchClass(midi)];
  return {
    letter: name[0],
    accidental: name[1] === '#' ? 'sharp' : name[1] === 'b' ? 'flat' : '',
    octave: Math.floor(midi / 12) - 1,
  };
}

/** The name a person reads, such as "C", "F♯" or "B♭". */
export function label(midi, prefer = 'sharp') {
  const { letter, accidental } = spell(midi, prefer);
  return letter + (accidental === 'sharp' ? '♯' : accidental === 'flat' ? '♭' : '');
}

/** The colours for a white key. Black keys have none, so this returns null for them. */
export const look = midi => (isBlack(midi) ? null : NOTE_LOOK[spell(midi).letter]);

// Sheet music counts letters, not keys: C to D is one step up the staff, whether or not
// there is a black key in between. So a staff position is "letters since C0".
const staffIndex = (letter, octave) => LETTERS.indexOf(letter) + 7 * octave;

// The bottom line of each staff: E4 in the treble clef and G2 in the bass clef.
const BOTTOM_LINE = { treble: staffIndex('E', 4), bass: staffIndex('G', 2) };

/**
 * How many half-gaps above the bottom line does the note sit?
 * 0 = on the bottom line, 1 = in the space above it, 8 = on the top line.
 * Middle C in the treble clef is -2, which is why it needs its own little line.
 */
export function staffStep(midi, clef = 'treble', prefer = 'sharp') {
  const { letter, octave } = spell(midi, prefer);
  return staffIndex(letter, octave) - BOTTOM_LINE[clef];
}

/** All white keys from low to high, both ends included. */
export function whiteKeys(low, high) {
  const keys = [];
  for (let midi = low; midi <= high; midi++) if (!isBlack(midi)) keys.push(midi);
  return keys;
}

/** MIDI number to frequency in hertz. A4 (69) is 440 Hz and 12 keys up doubles it. */
export const midiToHz = midi => 440 * 2 ** ((midi - 69) / 12);

/** Frequency to MIDI number. The answer has decimals: 60.5 is halfway between C and C sharp. */
export const hzToMidi = hz => 69 + 12 * Math.log2(hz / 440);
