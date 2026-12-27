// The names of things. Many are never printed: a screen reader says them for people who cannot see
// the picture. The Mongolian names are in js/strings/mn/. Change both, or `npm test` complains.

export default {
  animals: {
    cat: 'Cat', dog: 'Dog', rabbit: 'Rabbit', bear: 'Bear', fox: 'Fox', owl: 'Owl',
    frog: 'Frog', penguin: 'Penguin', panda: 'Panda', sheep: 'Sheep', horse: 'Horse', camel: 'Camel',
  },
  pictures: {
    star: 'Star', sun: 'Sun', moon: 'Moon', fish: 'Fish', flower: 'Flower',
    apple: 'Apple', car: 'Car', house: 'House', tree: 'Tree',
  },
  // The number is the `id` of the level in js/game/levels.js.
  levels: {
    1: 'Three colours', 2: 'Five colours', 3: 'Meet the letters', 4: 'Meet the staff', 5: 'All seven',
    6: 'Black ink', 7: 'Climb higher', 8: 'Left hand', 9: 'Both hands', 10: 'Sharps and flats',
  },
  // The left side is the `colour` of a note in js/music/notes.js.
  colours: {
    red: 'The colour red', orange: 'The colour orange', yellow: 'The colour yellow', green: 'The colour green',
    'light blue': 'The colour light blue', 'dark blue': 'The colour dark blue', violet: 'The colour violet',
  },
  accidentals: { sharp: 'sharp', flat: 'flat' },
  // This must not say which note it is: that is the question.
  staffs: { treble: 'A note on the treble staff', bass: 'A note on the bass staff' },
  piano: 'Piano keys',
};
