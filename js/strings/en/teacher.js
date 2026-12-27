// Every word on the teacher's screens (gate, teacher), on the "how do you play" screen (listen), and
// about links, which are a matter for grown-ups on both sides.
// Sentences with a value in them are functions, because in another language the value may belong in
// another place. The Mongolian words are in js/strings/mn/. Change both, or `npm test` complains.

const LOCALE = 'en-GB'; // how dates are written

/** "1 round", "2 rounds" */
const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;

const DAY_MS = 24 * 60 * 60 * 1000;
const midnight = ms => new Date(ms).setHours(0, 0, 0, 0);

/** The date. The year only when it is another one. */
function calendarDay(ms) {
  const thisYear = new Date(ms).getFullYear() === new Date().getFullYear();
  return new Date(ms).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: thisYear ? undefined : 'numeric' });
}

/** "Today", "Yesterday", "3 days ago", and after a week the date. */
function day(ms) {
  // Rounding, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((midnight(Date.now()) - midnight(ms)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return calendarDay(ms);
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
    forResults: 'Then you see the results that came with the link.',
    wrong: 'That is not the PIN. Please try again.',
    digits: entered => `${entered} of 4 digits entered`,
    erase: 'Erase the last digit',
    forgot: 'Forgot the PIN?',
    forgotHelp: 'It cannot be looked up or changed here. The only way out is to delete this page\'s data in the browser settings. That also deletes all students and their scores. If you have a backup copy, make a new PIN, open the copy, and everything is back.',
  },

  // ------------------------------------------------------------ the class
  lock: 'Lock',
  leave: 'Lock the teacher area and leave',
  classTitle: 'Your class',
  classSize: number => count(number, 'student'),
  addStudent: 'Add student',
  pianoConnection: 'Piano setup',
  notSaved: 'Nothing will be saved. This browser does not let the page store anything, or its storage is full. New students and scores are gone when this page is closed. A private window is the usual reason.',
  oneDevice: 'Students and scores are kept only in this browser on this one device. They do not go to other devices by themselves. If the browser\'s data is cleared or the device breaks, only a backup copy brings them back.',
  nobody: 'No students yet',
  nobodyHelp: 'Each student gets an animal and three secret pictures, so nobody has to type to get in.',

  name: 'Name',
  level: 'Level',
  thisWeek: 'This week',
  rounds: number => count(number, 'round'),
  firstTryShort: 'First try',
  lastRound: 'Last round',
  never: 'Not yet',
  days: number => count(number, 'day'),
  nothing: '–',
  percent: share => `${Math.round(share * 100)}%`,
  day,
  dayAndTime: ms => `${day(ms)}, ${new Date(ms).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`,

  // Children who need the teacher come first, each with a short reason. Then the others by name.
  needYouFirst: 'Look at these first',
  everybodyElse: 'Everybody else',
  // The words for the other reasons are in `next` below, because the student's page says the same.
  neverPlayed: 'No finished round yet',
  noNewRounds: 'No new rounds here',

  // ------------------------------------------------------------ the scoreboard and the backup copy
  scoreboardTitle: 'Scoreboard',
  scoreboardOn: 'Show it to the children',
  scoreboardHelp: 'When it is off, the trophy button is gone for every student. Stars and points stay.',

  copyTitle: 'Backup copy',
  // Stands on the page, and at the very beginning inside the file of a copy.
  copyNote: 'Private: a copy holds children\'s names, their secret pictures and their results. Keep it to yourself.',
  lastCopy: day => `Last copy: ${day}`,
  noCopyYet: 'No copy yet',
  copyIsDue: 'Please save one now.',
  saveCopy: 'Save a copy',
  copySaved: file => `Look for ${file} in your downloads. Keep it in a second place too, such as your own computer. A file that is only on this device is lost together with it.`,
  openCopy: 'Open a copy',
  copyAsk: 'Open this copy?',
  inTheFile: 'In the file',
  onThisDevice: 'On this device',
  copySavedAt: when => `Saved: ${when}`,
  copyReplaces: 'All students, rounds and settings here are deleted, and those from the copy take their place. This cannot be undone. Your PIN stays.',
  copyLacks: rounds => `${count(rounds, 'round')} here ${rounds === 1 ? 'is' : 'are'} not in the copy and will be gone.`,
  copyYes: 'Replace',
  copyNo: 'Keep what is here',
  copyOpened: 'The copy is open. Below is the class that was in it.',
  // The keys are the `reason` that js/store/store.js gives.
  copyProblems: {
    'not-a-copy': 'This file cannot be opened. It is not a copy from this app, or it is damaged. Nothing here has changed.',
    'too-new': 'This copy was made by a newer version of the app. Load this page again and try once more. Nothing here has changed.',
    'does-not-fit': 'The copy does not fit into the storage of this browser. If this is a private window, use a normal one and try again. Nothing here has changed.',
  },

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
  lessonTitle: 'Since the last lesson',
  homeworkGiven: ms => `Homework given: ${day(ms)}`,
  fromMonday: 'Without homework this counts from Monday.',
  practiceDays: 'Practice days',
  finishedRounds: 'Finished rounds',
  minutes: 'Practice time',
  duration: minutes => (minutes > 0 && minutes < 1 ? 'Under 1 min' : `${Math.round(minutes)} min`),
  homework: 'Homework',
  daysDone: (done, all) => `${done} of ${all} days`,
  practiceDayHelp: number => `A day counts once ${number} rounds are finished on it.`,

  // One of these stands under "Next step": first what to do, then why.
  next: {
    title: 'Next step',
    noPractice: 'No finished rounds lately',
    noPracticeWhy: lastPlayed =>
      `${lastPlayed === null ? 'There are none on this device yet.' : `The last one on this device: ${day(lastPlayed)}.`} If the student practises on another device, ask for the results.`,
    stuck: level => `Level ${level} is still too hard`,
    stuckWhy: 'The last rounds on it all gave fewer than two stars.',
    mixUp: (asked, played) => `Plays ${played} when ${asked} is asked`,
    mixUpWhy: 'The same mistake came up again and again lately. Practise both notes together.',
    coloursAlike: 'Some children find these two colours hard to tell apart. Without colours the app asks with letters and black notes.',
    coloursOff: 'Switch the colours off',
    needsColour: 'Time to read black notes',
    needsColourWhy: 'On the staff the coloured notes go well. The black ones often go wrong.',
    weakNotes: notes => `Practise ${notes}`,
    weakNotesWhy: 'This is what went wrong most often in the last rounds.',
    tooEarly: 'Too early to say',
    tooEarlyWhy: 'Several notes went wrong, but each was asked only once or twice. After one or two more rounds it is clear which notes to practise.',
    nextLevel: level => `Try level ${level}`,
    nextLevelWhy: 'No note is weak at the moment, and none of the last rounds was on the highest open level.',
    fine: 'Nothing needs special practice',
    fineWhy: 'No note stood out as weak in the last rounds.',
    waiting: 'Now it is the student\'s turn',
    waitingWhy: 'The homework is given. The next step appears here after the first finished round. If the student practises at home, tap "Send home" now.',
    waitingForResults: 'The homework went home. When the results come back, open them here and the next step appears.',
    suggestion: what => `Suggested homework: ${what}`,
    give: 'Give as homework',
  },

  // Homework goes to the family as a link.
  send: {
    button: 'Send home',
    title: 'Send the homework home',
    help: 'The family opens this link on the phone or tablet the child plays on, and taps "Start".',
    private: 'The link does not contain the name, the secret pictures or your PIN. It holds only the animal, the open level, the colour setting and the homework.',
    back: 'Before the next lesson, the child taps "For my teacher" and shows you the results or sends you a link back.',
    message: 'Piano homework',
  },

  giveHomework: 'Give homework',
  giveNewHomework: 'New homework',
  noHomework: 'No homework at the moment.',
  homeworkFor: days => `To practise on ${days} days`,
  removeHomework: 'Remove homework',
  removeHomeworkLoses: 'Remove this homework? Its suns disappear. The rounds and stars stay.',
  homeworkWhat: 'What to practise?',
  homeworkNotes: 'Notes',
  homeworkLevel: 'A level',
  homeworkNotesHelp: 'Tap the notes. Three or more make a better exercise.',
  chosenNotes: notes => `Chosen: ${notes}`,
  tooFewNotes: 'Choose at least two notes with different letters. With only one letter the answer would always be the same.',
  homeworkDays: 'On how many days?',
  homeworkReplaces: 'This takes the place of the homework from before, and the suns start again.',
  cancel: 'Cancel',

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
  weakestTitle: 'The weakest notes',
  noWeakest: 'No weak notes at the moment.',
  weakNote: ({ firstTry, asked }) => `${firstTry} of ${asked} right`,
  playedInstead: (played, times) => `${played} instead: ${count(times, 'time')}`,

  cuesTitle: 'Colour, letters and sheet music',
  cues: { colour: 'Colour', letter: 'Letters', tinted: 'Staff, coloured notes', black: 'Staff, black notes' },
  cueAsked: number => `${count(number, 'note')}`,
  cueNotAsked: 'Not asked lately',
  secondsEach: ms => `${(ms / 1000).toFixed(1)} s each`,

  recentTitle: 'Recent rounds',
  unfinished: 'Not finished',
  levelName: ({ id, name }) => `${id}. ${name}`,
  stars: number => `${number} of 3 stars`,
  score: (right, all) => `${right} of ${all}`,
  inputs: { screen: 'Touch', midi: 'Cable', bluetooth: 'Bluetooth', mic: 'Microphone' },

  passwordTitle: 'Secret pictures',
  showPictures: 'Show the pictures',
  hidePictures: 'Hide',
  newPictures: 'Make new pictures',
  picturesRenewed: 'These are new. The old pictures do not work any more.',
  noPictures: 'This student has no secret pictures. A tap on the animal is enough to get in.',
  givePictures: 'Give secret pictures',

  levelsTitle: 'Open levels',
  levelsHelp: 'Tap the highest level this student may play. Two stars on it open the next one by themselves.',
  levelButton: ({ id, name }) => `Open up to level ${id}, ${name}`,
  levelsOpen: ({ id, name }) => (id === 1 ? `Only level 1 is open: ${name}.` : `Levels 1 to ${id} are open. Highest: ${name}.`),

  colours: 'Colours',
  coloursHelp: 'When this is off, colour cards become letters and all notes on the staff are black.',

  profileTitle: 'Name and animal',
  save: 'Save',
  saved: 'Saved',

  remove: 'Remove student',
  removeTitle: name => `Remove ${name}?`,
  removeLoses: (rounds, stars) => `This deletes the account, ${count(rounds, 'round')}, ${count(stars, 'star')} and all practice results. It cannot be undone.`,
  removeYes: 'Remove for good',
  removeNo: 'Keep',

  // ------------------------------------------------------------ links: homework there, results back
  results: {
    title: 'Results from home',
    help: 'A child who practises at home sends you a link. Open it on this device, or copy the whole message and paste it here.',
    field: 'Paste the link here',
    open: 'See the results',
    noLink: 'There is no link from this app in this text. Copy the whole message and paste it again.',

    // Before anything is added
    number: 'Rounds',
    when: 'Practised',
    days: (first, last) => (day(first) === day(last) ? day(first) : `${calendarDay(first)}\u00a0– ${calendarDay(last)}`),
    notATest: 'These results show practice at home. They are not a test, and somebody may have helped.',
    added: rounds => `${count(rounds, 'round')} from home added.`,
    known: 'These results were here already, so nothing was added.',
  },

  link: {
    title: 'The link',
    share: 'Share',
    copy: 'Copy',
    copied: 'Copied. Now paste it into a chat and send it.',
    copyByHand: 'This browser does not let the app copy. The link is marked now, so please copy it by hand.',
    shareFailed: 'Sharing did not work here. Please use "Copy".',
  },

  // A link that does not belong here, or cannot be read.
  letter: {
    broken: 'This link cannot be read. Please ask for it again, and check the date on both devices.',
    unknownStudent: 'These results belong to a student who is not on this device. Please open the link on the teacher\'s device, where the homework was given.',
    ownResults: 'These results are for the teacher. Please send the link to your teacher. There is nothing to do here.',
    madeHere: 'This homework was given on this device. The link is for the family: please send it to them.',
    goOn: 'Go on',
  },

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
