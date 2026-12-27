// Every word a student can see or hear (screen readers read the button names aloud).
// Sentences with a value in them are small functions, because other languages put the words in a
// different order. The Mongolian words are in js/strings/mn/. Change both, or `npm test` complains.
//
// Keep the words few and simple: a six-year-old has to manage without reading them.

export default {
  // Who is playing?
  appName: 'Piano notes',
  who: 'Who is playing?',
  justPlay: 'Just play',
  guest: 'Guest',
  teacher: 'Teacher',
  addStudents: 'Teacher: add students',

  // Picture password
  hello: name => `Hello, ${name}!`,
  yourPictures: 'Tap your 3 pictures',
  picturePlace: (place, name) => `Picture ${place}: ${name ?? 'empty'}`,
  notYours: 'Not quite. Try again!',
  askTeacher: 'Forgot them? Ask your teacher.',

  // The path with ten stops
  back: 'Back',
  scores: 'Scoreboard',
  howYouPlay: way => `How you play: ${way}. Tap to change`,
  ways: { screen: 'Screen', midi: 'Cable', bluetooth: 'Bluetooth', mic: 'Microphone' },
  stop: (number, name, stars) => `Level ${number}, ${name}, ${stars} of 3 stars`,
  closedStop: number => `Level ${number}, still closed`,

  // Practice
  leave: 'Stop and go back',
  soundOn: 'Turn the sound on',
  soundOff: 'Turn the sound off',
  progress: (done, total) => `${done} of ${total} notes`,
  points: points => (points === 1 ? '1 point' : `${points} points`),
  plus: points => `+${points}`,
  getReady: 'Get ready!',
  connecting: 'Looking for your piano',
  connectingMic: 'Turning on the microphone',
  noPiano: 'No piano yet. Play here!',
  noMic: 'I cannot hear. Play here!',
  pianoGone: 'Piano gone. Play here!',
  turn: 'Turn me for bigger keys',
  play: 'Play',
  tryAgain: 'Try again',
  right: 'Right!',
  another: 'Try another key',
  higher: 'Higher',
  lower: 'Lower',
  lookHere: 'Look at the glowing key',

  // Results
  stars: stars => (stars === 1 ? '1 star!' : `${stars} stars!`),
  newLevel: number => `Level ${number} is open!`,
  practiseThese: 'Practise these',
  hearNote: name => `Hear ${name}`,
  again: 'Again',
  next: 'Next',
  path: 'My path',

  // Scoreboard
  thisWeek: 'This week',
  allTime: 'All time',
  nobodyYet: 'No students yet',
};
