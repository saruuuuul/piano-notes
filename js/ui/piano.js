// The piano on the screen. It draws the keys, reports presses and shows right, wrong and hint.
// It makes no sound and knows no rules: practice.js decides what a press means.

import { isBlack, label, look, spell, whiteKeys } from '../music/notes.js';
import { N } from '../strings/names.js';
import { h } from './dom.js';
import { icon } from './pictures.js';

// On a real piano the black keys do not sit exactly over the gap between two white keys.
// Number = how far the middle of the black key is from the gap, in white-key widths.
const BLACK_SHIFT = { C: -0.1, D: 0.1, F: -0.14, G: 0, A: 0.14 };

// A black key has no colour of its own. Its sticker looks like the ivory of the white keys.
const BLACK_KEY_STICKER = { hex: 'var(--ivory)', ink: 'var(--ink)' };

const spokenName = midi => {
  const { letter, accidental, octave } = spell(midi);
  return [letter, N.accidentals[accidental], octave].filter(Boolean).join(' ');
};

/**
 * Build a piano that fills its container.
 * @param {{low: number, high: number, onPress: (midi: number) => void, stickers?: boolean}} options
 *   low, high = first and last key, both white. stickers = a coloured letter on each white key, all the time
 */
export function createPiano({ low, high, onPress, stickers = false }) {
  const whites = whiteKeys(low, high);
  const keys = new Map();
  const touched = new Set(); // keys pressed with a finger or mouse whose "click" is still to come

  function makeKey(midi) {
    const black = isBlack(midi);
    // Place = white keys to the left of this one. A black key hangs on the gap after the white key below it.
    const place = black ? whites.indexOf(midi - 1) + 1 + BLACK_SHIFT[spell(midi).letter] : whites.indexOf(midi);
    const paint = look(midi) ?? BLACK_KEY_STICKER;

    const key = h('button', {
      type: 'button',
      class: black ? 'key black' : 'key white',
      'data-midi': midi,
      'aria-label': spokenName(midi),
      style: { '--place': place },

      // pointerdown answers the moment the finger lands, for each finger separately, so chords work.
      onpointerdown(event) {
        if (event.button !== 0) return;
        event.preventDefault();
        key.classList.add('held');
        touched.add(midi);
        onPress(midi);
      },
      onpointerup: () => key.classList.remove('held'),
      onpointerleave: () => key.classList.remove('held'),

      // The browser also sends a click: after a touch (already counted, skip it), for Enter or
      // Space (detail is 0) and from a screen reader (no pointerdown came first).
      onclick(event) {
        if (event.detail === 0 || !touched.has(midi)) {
          down(midi);
          onPress(midi);
        }
        touched.delete(midi);
      },
      // Holding Enter must not play the note again and again.
      onkeydown: event => event.repeat && event.preventDefault(),
      // A long press must not open a menu.
      oncontextmenu: event => event.preventDefault(),
    },
      h('span', { class: 'sticker', 'aria-hidden': 'true', style: { '--paint': paint.hex, '--on-paint': paint.ink } }, label(midi)),
      icon('tick'));
    return key;
  }

  for (let midi = low; midi <= high; midi++) keys.set(midi, makeKey(midi));

  const el = h('div', { class: stickers ? 'piano with-stickers' : 'piano', role: 'group', 'aria-label': N.piano, style: { '--whites': whites.length } }, [...keys.values()]);

  // A note from the real piano can be outside the keys we draw. Then there is nothing to show.
  const show = (midi, state) => {
    const key = keys.get(midi);
    if (!key) return;
    delete key.dataset.state;
    key.offsetWidth; // makes the browser notice the change, so the same animation can run again
    key.dataset.state = state;
  };

  /** Dip a key for a moment, for notes that come from the real piano or the keyboard. */
  function down(midi) {
    const key = keys.get(midi);
    if (!key) return;
    key.classList.add('down');
    clearTimeout(key.liftTimer);
    key.liftTimer = setTimeout(() => key.classList.remove('down'), 180);
  }

  return {
    el,
    down,
    /** The whole key turns green and gets a tick. Stays until clear(). */
    right: midi => show(midi, 'right'),
    /**
     * The key shakes, gets a dashed edge and shows its letter: "this one is A". Stays until clear().
     * `prefer` = is a black key called sharp or flat now? As on the card, or they cannot be compared.
     */
    wrong(midi, prefer) {
      const sticker = keys.get(midi)?.querySelector('.sticker');
      if (sticker) sticker.textContent = label(midi, prefer);
      show(midi, 'wrong');
    },
    /** The key glows and bounces: "press me". Stays until clear(). */
    hint: midi => show(midi, 'hint'),
    /** Back to a normal keyboard, ready for the next question. */
    clear: () => keys.forEach(key => delete key.dataset.state),
  };
}
