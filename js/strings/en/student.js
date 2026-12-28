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

  // The homework card above the path
  homework: 'Homework',
  level: number => `Level ${number}`,
  today: (done, all) => `Today ${done} of ${all}`,
  suns: (done, all) => `${done} of ${all} suns`,
  dayDone: 'Done for today!',
  homeworkDone: 'Homework finished!',

  // Homework came by link (js/screens/letter.js)
  start: 'Start',
  homeworkIsHere: 'This homework is here already',
  forGrownUps: 'For grown-ups: open this link on the phone or tablet your child plays on. Everything stays on that device.',

  // "For my teacher": the way back (js/screens/send.js)
  forTeacher: 'For my teacher',
  rounds: rounds => (rounds === 1 ? '1 round' : `${rounds} rounds`),
  newestOnly: rounds => `Only the newest ${rounds} rounds fit into the link.`,
  showOrSend: 'Show this in the lesson, or send the link to your teacher. There is no name in it.',
  resultsMessage: 'Piano practice',
  playFirst: 'Play first! Then there is something to show here.',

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
  playYourPiece: 'Now play your piece on the piano',
  practiseThese: 'Practise these',
  hearNote: name => `Hear ${name}`,
  again: 'Again',
  next: 'Next',
  path: 'My path',

  // Scoreboard
  thisWeek: 'This week',
  allTime: 'All time',
  practiceDays: days => (days === 1 ? '1 practice day' : `${days} practice days`),
  sunRule: rounds => `${rounds} rounds in one day make a sun`,
  nobodyYet: 'No students yet',
};
