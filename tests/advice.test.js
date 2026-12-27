import test from 'node:test';
import assert from 'node:assert/strict';
import { needsTeacher, nextStep, sinceLesson, weakestNow } from '../js/game/advice.js';
import { canBeHomework, homeworkLevel } from '../js/game/homework.js';
import { LEVELS, levelById } from '../js/game/levels.js';
import { createRound } from '../js/game/round.js';

// 21 December 2026 is a Monday. Unless a test says otherwise, it is Tuesday evening.
const at = (day, hour = 16, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const NOW = at(22, 20);

const student = extra => ({ id: 'a', openLevel: 6, stars: {}, createdAt: at(1), coloursOff: false, homework: null, ...extra });
const homework = extra => ({ id: 'homework-1', givenAt: at(21, 12), days: 4, notes: [60, 62], ...extra });
const round = extra => ({ id: 'r', studentId: 'a', levelId: 6, startedAt: at(22), durationMs: 60_000, input: 'screen', points: 50, stars: 3, answers: [], ...extra });
const times = (n, value) => Array.from({ length: n }, () => value);

const right = (midi, extra) => ({ midi, cue: 'letter', clef: 'treble', prefer: 'sharp', ms: 1000, misses: 0, hinted: false, ...extra });
const wrong = (midi, played, extra) => right(midi, { misses: 1, ...(played && { played }), ...extra });
const coloured = { cue: 'sheet', tint: true };
const black = { cue: 'sheet', tint: false };

/** The step for one round with these answers. */
const stepFor = (answers, { child, ...extra } = {}) => nextStep(student(child), [round({ answers, ...extra })], NOW);

/** Run a test in another time zone. */
function inZone(name, run) {
  const before = process.env.TZ;
  process.env.TZ = name;
  try {
    run();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}

// ---------------------------------------------------------------- since the last lesson

test('since the lesson: without homework it starts on Monday', () => {
  const rounds = [
    round({ startedAt: at(20) }), // Sunday
    ...[1, 2, 3].map(minute => round({ startedAt: at(21, 0, minute) })), // just after midnight
    round({ startedAt: at(22), unfinished: true, points: 0, stars: 0 }),
  ];
  assert.deepEqual(sinceLesson(student(), rounds, NOW), { since: at(21, 0), days: 1, rounds: 3, minutes: 4, homework: null });
});

test('since the lesson: with homework it starts when that was given', () => {
  const own = student({ homework: homework({ givenAt: at(14, 17) }) });
  const rounds = [
    round({ startedAt: at(14, 16) }), // in the lesson itself, before the homework
    round({ startedAt: at(14, 17), homeworkId: 'homework-1' }),
    ...[1, 2, 3].map(minute => round({ startedAt: at(16, 9, minute), homeworkId: 'homework-1' })),
    ...[1, 2, 3].map(minute => round({ startedAt: at(17, 9, minute) })), // something else
    round({ startedAt: at(22, 19), homeworkId: 'homework-1' }),
  ];
  assert.deepEqual(sinceLesson(own, rounds, NOW), {
    since: at(14, 17), days: 2, rounds: 8, minutes: 8,
    homework: { today: 1, todayDone: false, days: 1, of: 4, allDone: false },
  });
});

test('since the lesson: a student from the first version, and one who never played', () => {
  const { homework: none, coloursOff, ...old } = student();
  assert.deepEqual(sinceLesson(old, [], NOW), { since: at(21, 0), days: 0, rounds: 0, minutes: 0, homework: null });
});

test('since the lesson: Monday is a real midnight in the week when the clocks change', () => {
  inZone('Europe/Amsterdam', () => {
    const sunday = new Date(2026, 2, 29, 12).getTime(); // summer time began that night
    assert.equal(sinceLesson(student(), [], sunday).since, new Date(2026, 2, 23).getTime());
  });
});

// ---------------------------------------------------------------- 1. no practice

const kindAt = (child, rounds, now) => nextStep(student(child), rounds, now).kind;

test('no-practice: nothing since the homework, after two whole days', () => {
  const given = { homework: homework({ givenAt: at(21, 17) }) };
  const before = [round({ startedAt: at(21, 16) })]; // that was in the lesson
  assert.equal(kindAt(given, before, at(21, 18)), 'fine', 'the day it was given');
  assert.equal(kindAt(given, before, at(23, 16, 59)), 'fine');
  assert.equal(kindAt(given, before, at(23, 17)), 'no-practice');
  assert.deepEqual(nextStep(student(given), before, at(23, 17)),
    { kind: 'no-practice', lastPlayed: at(21, 16), homework: null, childsTurn: true });
  assert.equal(kindAt(given, [...before, round({ startedAt: at(21, 17) })], at(23, 17)), 'fine', 'one round is enough');
});

test('no-practice: homework that went home gets a week, because nothing can arrive before the results do', () => {
  const given = { homework: homework({ givenAt: at(14, 17), sentHome: true }) };
  assert.equal(nextStep(student(given), [], at(17, 17)).childsTurn, true);
  assert.equal(kindAt(given, [], at(17, 17)), 'fine', 'after three days');
  assert.equal(kindAt(given, [], at(20, 23, 59)), 'fine', 'the evening before the next lesson');
  assert.equal(kindAt(given, [], at(21, 16)), 'no-practice', 'the next lesson begins an hour before the homework was given');
});

test('no-practice: an unfinished round is not enough', () => {
  const child = { homework: homework({ givenAt: at(21, 12) }) };
  const rounds = [round({ startedAt: at(22), unfinished: true, points: 0, stars: 0 })];
  assert.deepEqual(nextStep(student(child), rounds, at(23)), { kind: 'no-practice', lastPlayed: null, homework: null, childsTurn: true });
});

test('no-practice: without homework nobody asked the child to practise, so only a whole week counts', () => {
  const sunday = [round({ startedAt: at(20, 23, 59) })];
  assert.equal(kindAt({}, sunday, at(26, 23, 59)), 'fine');
  assert.equal(kindAt({}, sunday, at(27, 0)), 'no-practice');
});

test('no-practice: a new student gets a week as well', () => {
  const isNew = { createdAt: at(16, 15) };
  assert.equal(kindAt(isNew, [], at(22, 23, 59)), 'fine');
  assert.equal(kindAt(isNew, [], at(23, 0)), 'no-practice');
});

test('no-practice: homework that was done long ago does not hide it either', () => {
  const child = { homework: homework({ givenAt: at(1), days: 3 }) };
  const rounds = [2, 3, 4].flatMap(day => [1, 2, 3].map(minute => round({ startedAt: at(day, 16, minute), homeworkId: 'homework-1' })));
  assert.equal(kindAt(child, rounds, at(10)), 'fine');
  assert.deepEqual(nextStep(student(child), rounds, at(20)), { kind: 'no-practice', lastPlayed: at(4, 16, 3), homework: null, childsTurn: false });
});

test('no-practice: homework after a long holiday starts the days again', () => {
  const child = { homework: homework({ givenAt: at(22, 12) }) };
  assert.equal(kindAt(child, [round({ startedAt: at(1) })], NOW), 'fine');
  assert.equal(kindAt(child, [round({ startedAt: at(1) })], at(24, 12)), 'no-practice');
});

test('no-practice: two days are two days, also when the clocks change', () => {
  inZone('Europe/Amsterdam', () => {
    const spring = hour => new Date(2026, 2, 30, hour).getTime(); // the night before Sunday the 29th is an hour short
    const givenInSpring = { createdAt: 0, homework: homework({ givenAt: new Date(2026, 2, 28, 17).getTime() }) };
    assert.equal(kindAt(givenInSpring, [], spring(16)), 'fine');
    assert.equal(kindAt(givenInSpring, [], spring(17)), 'no-practice', 'after 47 hours');

    const autumn = (hour, minute) => new Date(2026, 9, 26, hour, minute).getTime(); // and here it is an hour longer
    const givenInAutumn = { createdAt: 0, homework: homework({ givenAt: new Date(2026, 9, 24, 17).getTime() }) };
    assert.equal(kindAt(givenInAutumn, [], autumn(16, 30)), 'fine', 'after 48 hours and a half');
    assert.equal(kindAt(givenInAutumn, [], autumn(17, 0)), 'no-practice');
  });
});

// ---------------------------------------------------------------- 2. stuck

const oneStar = extra => round({ levelId: 6, stars: 1, ...extra });

test('stuck: three rounds on the open level without two stars', () => {
  assert.deepEqual(nextStep(student({ stars: { 5: 2, 6: 1 } }), times(3, oneStar()), NOW),
    { kind: 'stuck', levelId: 6, homework: { levelId: 5 }, childsTurn: false });
  assert.equal(kindAt({}, times(2, oneStar()), NOW), 'fine', 'two tries say nothing yet');
  assert.equal(kindAt({}, [...times(3, oneStar()), oneStar({ stars: 2 })], NOW), 'fine', 'the last try went well');
});

test('stuck: other levels and unfinished rounds neither help nor hurt', () => {
  const between = [round({ levelId: 3 }), round({ levelId: null, homeworkId: 'x' }), oneStar({ unfinished: true, stars: 0, points: 0 })];
  assert.equal(kindAt({}, [oneStar(), oneStar(), ...between], NOW), 'fine');
  assert.equal(kindAt({}, [oneStar(), oneStar(), ...between, oneStar(), ...between], NOW), 'stuck');
});

test('stuck: not when the level went well before', () => {
  assert.equal(kindAt({ stars: { 6: 2 } }, times(3, oneStar()), NOW), 'fine');
});

test('stuck: the homework is the weakest notes, if there are any', () => {
  const answers = [...times(3, wrong(65)), ...times(3, wrong(69)), ...times(9, right(60))];
  assert.deepEqual(nextStep(student(), times(3, oneStar({ answers })), NOW).homework, { notes: [65, 69] });
});

test('stuck: below level 1 there is no level, so the child plays it again', () => {
  const rounds = times(3, oneStar({ levelId: 1 }));
  assert.deepEqual(nextStep(student({ openLevel: 1 }), rounds, NOW).homework, { levelId: 1 });
});

test('stuck: after some homework the level gets a new chance', () => {
  const child = { homework: homework({ givenAt: at(21, 12) }) };
  const before = times(3, oneStar({ startedAt: at(20) }));
  const practice = round({ levelId: null, homeworkId: 'homework-1' });
  assert.equal(kindAt(child, before, NOW), 'stuck', 'nothing has changed yet');
  assert.equal(kindAt(child, [...before, practice], NOW), 'fine');
  assert.equal(kindAt(child, [...before, practice, ...times(2, oneStar())], NOW), 'fine');
  assert.equal(kindAt(child, [...before, practice, ...times(3, oneStar())], NOW), 'stuck');
});

test('stuck: what went wrong in colour does not count after the colours were switched off', () => {
  const answers = [right(60, { cue: 'colour' }), right(62)];
  const rounds = times(3, oneStar({ levelId: 3, answers }));
  assert.equal(kindAt({ openLevel: 3 }, rounds, NOW), 'stuck');
  assert.equal(kindAt({ openLevel: 3, coloursOff: true }, rounds, NOW), 'fine');
  const plain = times(3, oneStar({ levelId: 3, answers: [right(60), right(62)] }));
  assert.equal(kindAt({ openLevel: 3, coloursOff: true }, plain, NOW), 'stuck');
});

// ---------------------------------------------------------------- 3. a mix-up

test('mix-up: the same wrong letter three times', () => {
  const answers = [wrong(65, 69), wrong(65, 69), right(65), wrong(65, 69)];
  assert.deepEqual(stepFor(answers),
    { kind: 'mix-up', asked: 65, played: 69, prefer: 'sharp', colours: false, homework: { notes: [65, 69] }, childsTurn: false });
  assert.notEqual(stepFor(answers.slice(1)).kind, 'mix-up', 'two times');
  assert.notEqual(stepFor([wrong(65, 69), wrong(65, 69), wrong(65, 67)]).kind, 'mix-up', 'different letters');
});

test('mix-up: only the last eight answers to that letter count, in all octaves', () => {
  const mistakes = times(3, wrong(65, 69));
  assert.equal(stepFor([...mistakes, ...times(5, right(65))]).kind, 'mix-up');
  assert.notEqual(stepFor([...mistakes, ...times(5, right(65)), right(77)]).kind, 'mix-up', 'it goes well now');
  assert.equal(stepFor([...mistakes, ...times(20, right(60))]).kind, 'mix-up', 'other letters do not change that');
});

test('mix-up: only the latest twenty rounds count', () => {
  const old = round({ answers: times(3, wrong(65, 69)) });
  assert.equal(kindAt({}, [old, ...times(19, round())], NOW), 'mix-up');
  assert.equal(kindAt({}, [old, ...times(20, round())], NOW), 'fine');
});

test('mix-up: the microphone is not trusted, octave slips are no mistake, old answers know nothing', () => {
  const answers = times(3, wrong(65, 69));
  assert.notEqual(stepFor(answers, { input: 'mic' }).kind, 'mix-up');
  for (const input of ['screen', 'midi', 'bluetooth']) assert.equal(stepFor(answers, { input }).kind, 'mix-up', input);
  assert.equal(stepFor(times(8, right(65, { played: 53 }))).kind, 'fine');
  assert.equal(stepFor(times(8, wrong(65))).kind, 'weak-notes');
});

test('mix-up: a black key beside the white one is a slip of the finger', () => {
  assert.equal(stepFor(times(4, wrong(65, 66))).kind, 'weak-notes');
  const forgotTheSharp = stepFor(times(3, wrong(66, 65, { prefer: 'flat' })), { child: { openLevel: 10 } });
  assert.deepEqual([forgotTheSharp.kind, forgotTheSharp.asked, forgotTheSharp.played, forgotTheSharp.prefer], ['mix-up', 66, 65, 'flat']);
  assert.equal(stepFor(times(3, wrong(66, 68)), { child: { openLevel: 10 } }).kind, 'mix-up', 'one black key for another');
});

test('mix-up: unfinished rounds count too', () => {
  const rounds = [round(), round({ unfinished: true, stars: 0, points: 0, answers: times(3, wrong(65, 69)) })];
  assert.equal(kindAt({}, rounds, NOW), 'mix-up');
});

test('mix-up: of two mix-ups the commoner one is shown', () => {
  const { asked } = stepFor([...times(3, wrong(65, 69)), ...times(4, wrong(60, 64)), ...times(3, wrong(67, 71))]);
  assert.equal(asked, 60);
});

test('mix-up: the homework stays between C3 and G5, and above middle C for a child who knows no lower note', () => {
  const homeworkFor = (played, others = []) => stepFor([...times(3, wrong(65, played)), ...others]).homework.notes;
  assert.deepEqual(homeworkFor(33), [65, 69], 'an A far down the piano');
  assert.deepEqual(homeworkFor(57), [65, 69]);
  assert.deepEqual(homeworkFor(105), [65, 69], 'and one far up');
  assert.deepEqual(homeworkFor(57, [right(50)]), [65, 69], 'the nearest A, also for a child who knows the left hand');
  const inLeftHand = played => stepFor(times(3, wrong(53, played, { clef: 'bass' }))).homework.notes;
  assert.deepEqual([inLeftHand(57), inLeftHand(81), inLeftHand(33)], [[53, 57], [53, 57], [53, 57]]);
  // Middle C is far from G, but on the first levels the C above it is still a new note.
  const takesCforG = others => stepFor([...times(3, wrong(67, 60)), ...others]).homework.notes;
  assert.deepEqual(takesCforG([]), [60, 67]);
  assert.deepEqual(takesCforG([right(72)]), [67, 72], 'this child knows the high C');
});

test('mix-up: a child who plays all kinds of wrong keys is guessing', () => {
  const kind = (...others) => stepFor([...times(3, wrong(65, 69)), ...others.map(played => wrong(65, played))]).kind;
  assert.equal(kind(60, 62), 'mix-up', 'three of five wrong keys were an A');
  assert.equal(kind(60, 62, 64), 'weak-notes', 'only half of them');
  assert.equal(kind(53, 53, 53, 66), 'mix-up', 'another octave and a slip to a black key are no other letters');
});

test('mix-up: colours that some children cannot tell apart', () => {
  const colours = (asked, played, extra) => stepFor(times(4, wrong(asked, played, extra))).colours;
  for (const [asked, played] of [[60, 65], [65, 60], [62, 65], [77, 62], [69, 71], [71, 57]]) {
    assert.equal(colours(asked, played, { cue: 'colour' }), true, `${asked} and ${played}`);
    assert.equal(colours(asked, played, coloured), true);
    assert.equal(colours(asked, played, { cue: 'letter' }), false, 'a letter has no colour');
    assert.equal(colours(asked, played, black), false);
  }
  for (const [asked, played] of [[60, 62], [65, 69], [64, 65]]) assert.equal(colours(asked, played, { cue: 'colour' }), false);
});

test('mix-up: half of the mistakes in colour is enough to think of the colours', () => {
  const inColour = wrong(60, 65, { cue: 'colour' });
  assert.equal(stepFor([inColour, inColour, wrong(60, 65), wrong(60, 65)]).colours, true);
  assert.equal(stepFor([inColour, wrong(60, 65), wrong(60, 65)]).colours, false);
});

test('mix-up: colours that look alike come before "stuck", and no homework until they are off', () => {
  // The child also takes C for D, and even more often. The colours are still the thing to talk about.
  const answers = [...times(4, wrong(60, 62, { cue: 'colour' })), ...times(3, wrong(65, 62, { cue: 'colour' })), right(64, { cue: 'colour' })];
  const rounds = [oneStar({ levelId: 2 }), oneStar({ levelId: 2 }), oneStar({ levelId: 2, answers })];
  const step = nextStep(student({ openLevel: 2 }), rounds, NOW);
  assert.deepEqual([step.kind, step.asked, step.colours, step.homework], ['mix-up', 65, true, null]);
  assert.equal(needsTeacher(step), true);
  // One tap on "Colours off" changes the advice at once: the same notes, now with letters.
  const after = nextStep(student({ openLevel: 2, coloursOff: true }), rounds, NOW);
  assert.deepEqual(after, { kind: 'weak-notes', notes: [60, 65], homework: { notes: [60, 62, 65] }, childsTurn: false });
});

// ---------------------------------------------------------------- 4. needs the colour

const staffNotes = [60, 62, 64, 65, 67];
const readsInColour = staffNotes.map(midi => right(midi, coloured));
const failsInBlack = staffNotes.map((midi, i) => (i < 2 ? right(midi, black) : wrong(midi, null, black)));

test('needs-colour: coloured notes go well and black ones do not', () => {
  assert.deepEqual(stepFor([...readsInColour, ...failsInBlack]), { kind: 'needs-colour', homework: { levelId: 6 }, childsTurn: false });
});

test('needs-colour: the limits', () => {
  const fits = (...answers) => stepFor(answers.flat()).kind === 'needs-colour';
  assert.equal(fits(readsInColour.slice(1), failsInBlack), false, 'four coloured notes are not enough');
  assert.equal(fits(readsInColour, failsInBlack.slice(1)), false, 'four black notes are not enough');
  assert.equal(fits(readsInColour, failsInBlack, times(2, right(60, black))), true, '4 of 7 is below 60%');
  assert.equal(fits(readsInColour, failsInBlack, times(2, right(60, black)), right(62, black), right(62, black), wrong(62, null, black)), false, '6 of 10 is not');
  assert.equal(fits(readsInColour.slice(1), wrong(60, null, coloured), failsInBlack), true, '4 of 5 is 80%');
  assert.equal(fits(readsInColour, times(2, wrong(60, null, coloured)), failsInBlack), false, '5 of 7 is less');
});

test('needs-colour: letter cards do not count as reading', () => {
  assert.notEqual(stepFor([...readsInColour, ...failsInBlack.map(answer => ({ ...answer, cue: 'letter' }))]).kind, 'needs-colour');
});

test('needs-colour: new notes are hard because they are new, not because they are black', () => {
  const leftHand = [48, 50, 52, 53, 55, 57].map(midi => wrong(midi, null, { ...black, clef: 'bass' }));
  assert.notEqual(stepFor([...readsInColour, ...leftHand], { child: { openLevel: 8 } }).kind, 'needs-colour');
  const higher = [69, 71, 72, 74, 76].map(midi => wrong(midi, null, black));
  assert.notEqual(stepFor([...readsInColour, ...higher], { child: { openLevel: 8 } }).kind, 'needs-colour', 'new notes on the same staff');
  const middleCBelow = times(5, wrong(60, null, { ...black, clef: 'bass' }));
  assert.equal(stepFor([...readsInColour, ...middleCBelow], { child: { openLevel: 8 } }).kind, 'weak-notes');
});

test('needs-colour: works with rounds of the first version, where only the level knows the colours', () => {
  const old = ({ tint, ...answer }) => answer;
  const rounds = [round({ levelId: 5, answers: readsInColour.map(old) }), round({ levelId: 6, answers: failsInBlack.map(old) })];
  assert.equal(kindAt({}, rounds, NOW), 'needs-colour');
});

test('needs-colour: the homework is the first open level where the child sees black notes', () => {
  const homeworkOf = child => stepFor([...readsInColour, ...failsInBlack], { child }).homework;
  assert.deepEqual(homeworkOf({ openLevel: 9 }), { levelId: 6 });
  assert.equal(homeworkOf({ openLevel: 5 }), null, 'the teacher closed level 6 again');
  assert.deepEqual(homeworkOf({ openLevel: 5, coloursOff: true }), { levelId: 4 }, 'without colours level 4 is black already');
  assert.equal(homeworkOf({ openLevel: 3, coloursOff: true }), null, 'no staff before level 4');
});

// ---------------------------------------------------------------- 5. weak notes

test('weak-notes: up to three, the weakest first, and as homework from low to high', () => {
  const answers = [...times(3, wrong(67)), ...times(2, wrong(60)), right(60), wrong(64), right(64), right(64), wrong(62), ...times(3, right(62))];
  assert.deepEqual(stepFor(answers), { kind: 'weak-notes', notes: [67, 60, 64], homework: { notes: [60, 64, 67] }, childsTurn: false });
});

test('weak-notes: a lonely note gets company that the child knows', () => {
  const company = (midi, child) => stepFor(times(3, wrong(midi)), { child }).homework.notes;
  assert.deepEqual(company(65, { openLevel: 4 }), [64, 65]);
  assert.deepEqual(company(67, { openLevel: 4 }), [65, 67], 'A comes later, on level 5');
  assert.deepEqual(company(74, { openLevel: 8 }), [72, 74], 'from an earlier level, because level 8 is far below');
  assert.deepEqual(company(62, { openLevel: 10 }), [60, 62], 'a white key, although black ones are nearer');
});

test('weak-notes: with one kind of card there are three letters, so they cannot simply take turns', () => {
  const lettersFor = (child, answers) => stepFor(answers, { child }).homework.notes;
  const two = [...times(3, wrong(60)), ...times(3, wrong(67))];
  assert.deepEqual(lettersFor({ openLevel: 2 }, two), [60, 62, 67]);
  assert.deepEqual(lettersFor({ openLevel: 3 }, two), [60, 67], 'colour and letter cards');
  assert.deepEqual(lettersFor({ openLevel: 3, coloursOff: true }, two), [60, 62, 67], 'only letter cards');
  assert.deepEqual(lettersFor({ openLevel: 1 }, times(3, wrong(64))), [60, 62, 64]);
});

test('weak-notes: what goes well since the homework is not weak any more', () => {
  const child = student({ homework: homework({ notes: [60, 62] }) });
  const before = round({ startedAt: at(20), answers: [60, 62, 67].flatMap(midi => times(20, wrong(midi))) });
  const weakestAfter = (answers, own = child) => weakestNow(own, [before, round({ answers })]).sort((a, b) => a - b);
  assert.deepEqual(weakestAfter([]), [60, 62, 67]);
  assert.deepEqual(weakestAfter(times(2, right(60))), [60, 62, 67], 'two answers are too few to change that');
  assert.deepEqual(weakestAfter([...times(3, right(60)), ...times(3, wrong(62))]), [62, 67], 'only C is learned');
  assert.deepEqual(weakestAfter(times(3, right(60)), student()), [60, 62, 67], 'without homework everything counts');
});

// ---------------------------------------------------------------- 6. too early, the next level, fine, and the order

test('too-early: many mistakes, but no note was asked often enough', () => {
  const once = staffNotes.map((midi, i) => (i < 3 ? wrong(midi) : right(midi)));
  assert.deepEqual(stepFor(once), { kind: 'too-early', homework: null, childsTurn: false });
  assert.equal(stepFor(staffNotes.map((midi, i) => (i < 1 ? wrong(midi) : right(midi)))).kind, 'fine', '4 of 5 is good');
  assert.equal(stepFor([wrong(60), wrong(62)]).kind, 'fine', 'two answers say nothing at all');
});

test('next-level: all goes well, but never on the highest open level', () => {
  const easy = round({ levelId: 1, answers: staffNotes.map(midi => right(midi)) });
  assert.deepEqual(nextStep(student(), [easy], NOW), { kind: 'next-level', levelId: 6, homework: { levelId: 6 }, childsTurn: false });
  assert.equal(kindAt({}, [easy, round()], NOW), 'fine', 'it was tried');
  assert.equal(kindAt({}, [round(), ...times(20, easy)], NOW), 'next-level', 'but that was long ago');
  assert.equal(kindAt({ openLevel: 1 }, [easy], NOW), 'fine');
});

test('fine: everything goes well, or there is nothing to say yet', () => {
  const fine = { kind: 'fine', homework: null, childsTurn: false };
  assert.deepEqual(stepFor(staffNotes.map(midi => right(midi))), fine);
  assert.deepEqual(nextStep(student({ createdAt: NOW }), [], NOW), fine, 'a new student');
});

test('very old rounds without details, and students of the first version', () => {
  const { homework: none, coloursOff, ...old } = student();
  assert.equal(nextStep(old, times(30, round()), NOW).kind, 'fine');
  assert.deepEqual(nextStep(old, times(30, oneStar()), NOW).homework, { levelId: 5 });
});

test('the first rule that fits wins', () => {
  const stuckRounds = times(3, oneStar());
  // On another level, so that the three tries on the open level stay the latest there.
  const mixedUp = round({ levelId: 4, answers: times(3, wrong(71, 72)) });
  const inColour = round({ levelId: 4, answers: readsInColour });
  const inBlack = round({ levelId: 4, answers: [...failsInBlack, ...times(3, wrong(69))] });
  const all = [...stuckRounds, mixedUp, inColour, inBlack];
  assert.equal(kindAt({}, all, at(30)), 'no-practice');
  assert.equal(kindAt({}, all, NOW), 'stuck');
  assert.equal(kindAt({}, all.slice(1), NOW), 'mix-up');
  assert.equal(kindAt({}, [inColour, inBlack], NOW), 'needs-colour');
  assert.equal(kindAt({}, [inBlack], NOW), 'weak-notes');
  assert.equal(kindAt({}, [round({ levelId: 4, answers: [wrong(60), wrong(62), wrong(64)] })], NOW), 'too-early');
  assert.equal(kindAt({}, [inColour], NOW), 'next-level');
  assert.equal(kindAt({}, [inColour, round()], NOW), 'fine');
});

// ---------------------------------------------------------------- homework that is there already

test('the homework that the child is busy with is not suggested again', () => {
  const answers = times(3, wrong(65, 69));
  const since = round({ answers });
  const suggestion = notes => nextStep(student({ homework: homework({ notes }) }), [since], NOW).homework;
  assert.equal(suggestion([65, 69]), null);
  assert.equal(suggestion([60, 65, 69]), null, 'it is a part of it');
  assert.deepEqual(suggestion([60, 65]), { notes: [65, 69] });
});

test('the same goes for homework with a level', () => {
  const child = levelId => student({ homework: homework({ notes: undefined, levelId }) });
  const rounds = times(3, oneStar());
  assert.equal(nextStep(child(5), rounds, NOW).homework, null);
  assert.deepEqual(nextStep(child(6), rounds, NOW).homework, { levelId: 5 });
});

test('homework that is done may be given again', () => {
  const child = student({ homework: homework({ givenAt: at(15), days: 3, notes: [65, 69] }) });
  const day = (date, answers = []) => [1, 2, 3].map(minute => round({ startedAt: at(date, 16, minute), homeworkId: 'homework-1', answers }));
  const twoDays = [...day(16), ...day(17, [wrong(65, 69)])];
  assert.deepEqual([nextStep(child, twoDays, at(19)).kind, nextStep(child, twoDays, at(19)).homework], ['mix-up', null]);
  assert.deepEqual(nextStep(child, [...twoDays, ...day(18)], at(19)).homework, { notes: [65, 69] });
});

// ---------------------------------------------------------------- who needs the teacher

test('no practice, stuck and a mix-up need the teacher, the rest can wait', () => {
  const needs = ['no-practice', 'stuck', 'mix-up', 'needs-colour', 'weak-notes', 'fine'].filter(kind => needsTeacher({ kind, childsTurn: false }));
  assert.deepEqual(needs, ['no-practice', 'stuck', 'mix-up']);
});

test('on the day of the homework it is the turn of the child, two days later the teacher is needed again', () => {
  const child = student({ homework: homework({ givenAt: at(21, 17), notes: [65, 69] }) });
  const before = round({ startedAt: at(21, 16), answers: times(3, wrong(65, 69)) });
  const waiting = nextStep(child, [before], at(21, 18));
  assert.deepEqual([waiting.kind, waiting.homework, waiting.childsTurn, needsTeacher(waiting)], ['mix-up', null, true, false]);
  const gaveUp = round({ startedAt: at(21, 19), unfinished: true, points: 0, stars: 0 });
  assert.equal(nextStep(child, [before, gaveUp], NOW).childsTurn, true, 'a round that was not finished changes nothing');
  assert.equal(nextStep(child, [before, round({ startedAt: at(21, 17) })], NOW).childsTurn, false);
  assert.equal(needsTeacher(nextStep(child, [before], at(23, 17))), true, 'no practice');

  // The child practised and still mixes them up: that is for the next lesson.
  const still = nextStep(child, [before, round({ answers: times(3, wrong(65, 69)) })], NOW);
  assert.deepEqual([still.kind, still.childsTurn, needsTeacher(still)], ['mix-up', false, true]);
});

// ---------------------------------------------------------------- every suggestion can be played

test('every homework that is suggested can be given and played', () => {
  const wrongs = [21, 33, 48, 52, 60, 61, 65, 69, 71, 79, 90, 108];
  let suggestions = 0;
  for (const { id: openLevel } of LEVELS) {
    for (const coloursOff of [false, true]) {
      const child = student({ openLevel, coloursOff });
      for (const asked of levelById(openLevel).notes) {
        for (const played of wrongs) {
          const answers = times(3, wrong(asked, played));
          const step = nextStep(child, [round({ answers })], NOW);
          if (!step.homework) continue;
          const { notes } = step.homework;
          suggestions++;
          assert.ok(canBeHomework(notes), `${notes}`);
          assert.ok(notes.every(midi => midi >= 48 && midi <= 79), `${notes}`);
          assert.ok(notes.includes(asked), `${asked} is in ${notes}`);
          const level = homeworkLevel({ ...child, homework: homework({ notes }) });
          const game = createRound({ level });
          game.start(0);
          while (game.current) {
            game.press(game.current.midi, 0);
            game.next(0);
          }
          assert.equal(game.answered, 12);
        }
      }
    }
  }
  assert.ok(suggestions > 1000, `${suggestions}`);
});
