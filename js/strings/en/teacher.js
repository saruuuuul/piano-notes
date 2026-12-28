// Every word on the teacher's screens (gate, teacher) and on the "how do you play" screen (listen).
// Sentences with a value in them are functions, because in another language the value may belong in
// another place. The Mongolian words are in js/strings/mn/. Change both, or `npm test` complains.

const LOCALE = 'en-GB'; // how dates are written

/** "1 round", "2 rounds" */
const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;

const DAY_MS = 24 * 60 * 60 * 1000;
const midnight = ms => new Date(ms).setHours(0, 0, 0, 0);

/** "Today", "Yesterday", "3 days ago", and after a week the date. The year only when it is another one. */
function day(ms) {
  // Rounding, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((midnight(Date.now()) - midnight(ms)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  const thisYear = new Date(ms).getFullYear() === new Date().getFullYear();
  return new Date(ms).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: thisYear ? undefined : 'numeric' });
}

export default {
  back: 'Back',

  // ------------------------------------------------------------ the teacher's PIN
  gate: {
    title: 'Teacher',
    create: 'Make a teacher PIN',
    createWhy: 'Choose a PIN you do not use anywhere else. It is only a children\'s lock on this device.',
    again: 'Enter the same PIN again',
    againWhy: 'Write it down too. A forgotten PIN cannot be looked up.',
    different: 'Those two were not the same. Let us start again: choose 4 digits.',
    enter: 'Enter your PIN',
    wrong: 'That is not the PIN. Please try again.',
    digits: entered => `${entered} of 4 digits entered`,
    erase: 'Erase the last digit',
    forgot: 'Forgot the PIN?',
    forgotHelp: 'It cannot be looked up or changed here. The only way out is to delete this page\'s data in the browser settings. That also deletes all students and their scores.',
  },

  // ------------------------------------------------------------ the class
  lock: 'Lock',
  leave: 'Lock the teacher area and leave',
  classTitle: 'Your class',
  classSize: number => count(number, 'student'),
  addStudent: 'Add student',
  pianoConnection: 'Piano setup',
  notSaved: 'Nothing will be saved. This browser does not let the page store anything, or its storage is full. New students and scores are gone when this page is closed. A private window is the usual reason.',
  oneDevice: 'For now, students and scores stay in this browser on this one device. Other devices do not see them, and clearing the browser\'s data deletes them.',
  nobody: 'No students yet',
  nobodyHelp: 'Each student gets an animal and three secret pictures, so nobody has to type to get in.',

  name: 'Name',
  level: 'Level',
  thisWeek: 'This week',
  rounds: number => count(number, 'round'),
  firstTry: 'Right first time',
  firstTryShort: 'First try',
  lastPractised: 'Last practised',
  lastRound: 'Last round',
  never: 'Not yet',
  nothing: '–',
  percent: share => `${Math.round(share * 100)}%`,
  day,
  dayAndTime: ms => `${day(ms)}, ${new Date(ms).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`,

  // ------------------------------------------------------------ adding a student
  nameLabel: 'Name',
  nameHelp: 'The first name is enough.',
  nameMissing: 'Please type a name first.',
  animalLabel: 'Animal',
  add: 'Add',
  picturesFor: name => `The secret pictures of ${name}`,
  picturesHelp: 'Show these to the student now. They tap them in this order to get in: 1, 2, 3.',
  picturesLater: 'You can always look them up again on the student\'s page.',
  addAnother: 'Add another student',
  done: 'Done',

  // ------------------------------------------------------------ one student
  practice: 'Practice',
  minutes: 'Practice time',
  duration: minutes => (minutes < 1 ? 'Under 1 min' : `${Math.round(minutes)} min`),
  noRounds: 'No finished rounds yet',
  noRoundsHelp: name => `As soon as ${name} finishes a round, this page shows which notes need practice.`,
  latestRounds: number => (number === 1 ? 'From the only round so far' : `From the last ${number} rounds`),

  notesTitle: 'Which notes to practise',
  notesHelp: 'The number is how often, in percent, the note was right at the first try.',
  legendWeak: 'Needs practice (below 80)',
  legendGood: 'Knows it',
  legendFew: 'Asked fewer than 3 times',
  noteDetail: ({ name, asked, accuracy, seconds }) =>
    `${name}: right first time ${Math.round(accuracy * 100)} percent, asked ${count(asked, 'time')}, ${seconds} seconds on average`,
  noteNotAsked: name => `${name}: not asked yet`,
  weakestTitle: 'Practise these next',
  noWeakest: 'No weak notes at the moment.',
  weakNote: ({ firstTry, asked }) => `${firstTry} of ${asked} right`,

  cuesTitle: 'Colour, letters and sheet music',
  cues: { colour: 'Colour', letter: 'Letters', sheet: 'Sheet music' },
  cueAsked: number => `${count(number, 'note')}`,
  cueNotAsked: 'Not asked yet',
  secondsEach: ms => `${(ms / 1000).toFixed(1)} s each`,

  recentTitle: 'Recent rounds',
  levelName: ({ id, name }) => `${id}. ${name}`,
  stars: number => `${number} of 3 stars`,
  score: (right, all) => `${right} of ${all}`,
  inputs: { screen: 'Touch', midi: 'Cable', bluetooth: 'Bluetooth', mic: 'Microphone' },

  passwordTitle: 'Secret pictures',
  showPictures: 'Show the pictures',
  hidePictures: 'Hide',
  newPictures: 'Make new pictures',
  picturesRenewed: 'These are new. The old pictures do not work any more.',

  levelsTitle: 'Open levels',
  levelsHelp: 'Tap the highest level this student may play. Two stars on it open the next one by themselves.',
  levelButton: ({ id, name }) => `Open up to level ${id}, ${name}`,
  levelsOpen: ({ id, name }) => (id === 1 ? `Only level 1 is open: ${name}.` : `Levels 1 to ${id} are open. Highest: ${name}.`),

  profileTitle: 'Name and animal',
  save: 'Save',
  saved: 'Saved',

  remove: 'Remove student',
  removeTitle: name => `Remove ${name}?`,
  removeLoses: (rounds, stars) => `This deletes the account, ${count(rounds, 'round')}, ${count(stars, 'star')} and all practice results. It cannot be undone.`,
  removeYes: 'Remove for good',
  removeNo: 'Keep',

  // ------------------------------------------------------------ how do you play?
  listen: {
    title: 'How do you play?',
    choices: {
      screen: { name: 'Touch the screen', tip: 'No piano needed' },
      midi: { name: 'Piano with a cable', tip: 'Hears every key exactly' },
      bluetooth: { name: 'Connect by Bluetooth', tip: 'Pick the name that ends in "MIDI"' },
      mic: { name: 'Piano without a cable', tip: 'Listens with the microphone' },
    },
    notHere: 'Not in this browser',
    lastTime: 'Used last time. Tap to connect.',

    // What the test panel says when all is well.
    ready: {
      screen: 'Tap the keys here',
      midi: 'Play a key on your piano',
      bluetooth: 'Play a key on your piano',
      mic: 'Play one key on your piano',
    },
    connectedTo: name => `Connected: ${name}`,
    works: 'I hear you!',
    done: 'Done',

    // While the browser asks for permission or shows its list.
    busy: {
      screen: '',
      midi: 'Looking for your piano. If the browser asks, tap "Allow".',
      bluetooth: 'Switch on the piano and Bluetooth. Then tap the name that ends in "MIDI", for example "YDP-166 MIDI".',
      mic: 'If the browser asks, tap "Allow".',
    },

    // One plain sentence per way it can go wrong: what to do now.
    problems: {
      midi: {
        unsupported: 'This browser cannot hear a cable. On an iPhone or iPad, choose the microphone. Elsewhere, open this page in Chrome.',
        denied: 'The browser is not allowed to hear the piano. Tap the small sign beside the web address, allow MIDI devices, and choose the cable again.',
        'no-device': 'No piano found yet. Plug in the cable and switch the piano on. It is noticed by itself.',
        failed: 'The cable did not connect. Close other piano apps, unplug the cable, plug it in again and choose it once more.',
      },
      bluetooth: {
        unsupported: 'This browser cannot reach a piano by Bluetooth. Use Chrome on Android, Windows or Mac, or choose another way here.',
        denied: 'The browser is not allowed to use Bluetooth. Allow it (Android calls it "Nearby devices") in the settings for Chrome, and tap the button again.',
        'no-device': 'No piano was picked. Tap the button again and pick the name that ends in "MIDI".',
        failed: 'The piano did not answer. Switch it off and on, go closer, and tap the button again.',
      },
      mic: {
        unsupported: 'This page may not use a microphone here. Open it with an address that starts with https, in Chrome or Safari.',
        denied: 'The browser is not allowed to listen. Tap the small sign beside the web address, allow the microphone, and choose it again.',
        'no-device': 'No microphone found. Plug one in, or use a phone or tablet with one built in.',
        failed: 'The microphone did not start. Close other apps that use it, such as a video call, and choose it again.',
      },
    },
    bluetoothHelp: [
      'Is the piano missing from the list? Close other piano apps, such as Smart Pianist. They keep the piano for themselves.',
      'No list at all? In the Android settings for Chrome, allow "Nearby devices".',
      'Bluetooth not working today? The cable always works.',
    ],
    meanwhile: 'Until then, the keys on the screen work.',
    lost: {
      midi: 'The piano is gone. Check the cable and switch it on. It is noticed by itself.',
      bluetooth: 'The piano is gone. Switch it on again and stay close. I keep looking for it.',
      mic: 'The microphone stopped. Choose the microphone again.',
    },

    loudness: 'Loudness',
    micTips: 'Put the device close to the piano, in a quiet room. Play one key at a time.',
    privacy: 'The sound is only used on this device. It is never recorded and never sent.',

    // The tuning step. Cents are hundredths of the step from one key to the next.
    tune: {
      title: 'Tune to your piano',
      why: 'Older pianos often sound a little low. Play one key three times and I get used to yours.',
      start: 'Start',
      play: 'Play middle C, the glowing key',
      strikes: (heard, all) => `Heard ${heard} of ${all}`,
      onThePiano: 'Play it on the real piano, not here.',
      otherKey: heard => `That sounded like ${heard}. Middle C is the glowing key.`,
      otherOctave: 'That was a C, but not the middle one. Middle C is the glowing key.',
      tooFar: 'If that was middle C, this piano is too far out of tune for the microphone. Use the screen or a cable, and ask a piano tuner.',
      set: cents => {
        if (Math.abs(cents) < 5) return 'Your piano is well in tune. Nothing to correct.';
        return `Your piano sounds a little ${cents < 0 ? 'low' : 'high'} (${Math.abs(cents)} cents). I listen for that now.`;
      },
      again: 'Tune again',
      reset: 'Forget the tuning',
      cancel: 'Stop',
    },
  },
};
