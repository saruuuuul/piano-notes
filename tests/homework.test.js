import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAYS_TO_CHOOSE, ROUNDS_FOR_A_DAY, canBeHomework, homeworkLevel, homeworkProgress, isHomeworkRound, practiceDays, withCompany,
} from '../js/game/homework.js';
import { LEVELS, levelById, withoutColours } from '../js/game/levels.js';
import { createRound } from '../js/game/round.js';
import { isBlack, pitchClass } from '../js/music/notes.js';

/** Random numbers that are the same on every run, so a test never fails "sometimes". */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOMEWORK = { id: 'homework-1', givenAt: 0, days: 4, levelId: 5 };
const at = (day, hour = 16, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const round = (startedAt, extra) => ({ id: `r${startedAt}`, homeworkId: 'homework-1', startedAt, stars: 2, points: 50, answers: [], ...extra });
/** Enough rounds for a practice day. */
const fullDay = day => [1, 2, 3].map(minute => round(at(day, 16, minute)));

// ---------------------------------------------------------------- how much is done

test('a practice day is a calendar day with three finished rounds', () => {
  assert.equal(ROUNDS_FOR_A_DAY, 3);
  assert.equal(practiceDays([]), 0);
  assert.equal(practiceDays(fullDay(21).slice(1)), 0, 'two rounds are not enough');
  assert.equal(practiceDays(fullDay(21)), 1);
  assert.equal(practiceDays([...fullDay(21), ...fullDay(21)]), 1, 'six rounds on one day are still one day');
  assert.equal(practiceDays([...fullDay(23), ...fullDay(21), round(at(22))]), 2);
});

test('unfinished rounds make no practice day', () => {
  const [first, ...others] = fullDay(21);
  assert.equal(practiceDays([{ ...first, unfinished: true }, ...others]), 0);
  assert.equal(practiceDays([{ ...first, unfinished: true }, ...fullDay(21)]), 1);
});

test('practice days are counted from a moment on, and that moment itself counts', () => {
  const rounds = [...fullDay(20), ...fullDay(22)];
  assert.equal(practiceDays(rounds, at(20, 16, 1)), 2);
  assert.equal(practiceDays(rounds, at(20, 16, 2)), 1);
  assert.equal(practiceDays(rounds, at(23)), 0);
});

test('a day ends at midnight here, not in Greenwich', () => {
  const zone = process.env.TZ;
  process.env.TZ = 'Asia/Ulaanbaatar'; // eight hours ahead, so 07:00 here is still yesterday there
  try {
    assert.equal(practiceDays([round(at(21, 7)), round(at(21, 12)), round(at(21, 20))]), 1);
    assert.equal(practiceDays([round(at(21, 23, 58)), round(at(22, 0, 1)), round(at(22, 0, 5))]), 0);
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

test('homework: every round fills a dot, the third one fills the sun, more changes nothing', () => {
  const progress = count => homeworkProgress(HOMEWORK, Array.from({ length: count }, (_, i) => round(at(21, 16, i))), at(21, 20));
  assert.deepEqual(progress(0), { today: 0, todayDone: false, days: 0, of: 4, allDone: false });
  assert.deepEqual(progress(2), { today: 2, todayDone: false, days: 0, of: 4, allDone: false });
  assert.deepEqual(progress(3), { today: 3, todayDone: true, days: 1, of: 4, allDone: false });
  assert.deepEqual(progress(7), { today: 3, todayDone: true, days: 1, of: 4, allDone: false });
});

test('homework: the dots are empty again the next morning, the suns stay', () => {
  const rounds = [...fullDay(21), ...fullDay(22), round(at(22, 17))];
  assert.deepEqual(homeworkProgress(HOMEWORK, rounds, at(23, 8)), { today: 0, todayDone: false, days: 2, of: 4, allDone: false });
});

test('homework: other rounds, unfinished rounds and rounds of the old version do not count', () => {
  const others = [
    ...fullDay(21).map(one => ({ ...one, homeworkId: 'homework-0' })),
    ...fullDay(21).map(one => ({ ...one, unfinished: true })),
    ...fullDay(21).map(({ homeworkId, ...old }) => old),
  ];
  assert.equal(homeworkProgress(HOMEWORK, others, at(21, 20)).today, 0);
  assert.equal(homeworkProgress(HOMEWORK, others, at(21, 20)).days, 0);
});

test('homework: done after the chosen number of days, and more days stay "4 of 4"', () => {
  const after = days => homeworkProgress(HOMEWORK, days.flatMap(fullDay), at(28));
  assert.equal(after([21, 22, 24]).allDone, false);
  assert.deepEqual(after([21, 22, 24, 25]), { today: 0, todayDone: false, days: 4, of: 4, allDone: true });
  assert.deepEqual(after([21, 22, 24, 25, 26, 27]), { today: 0, todayDone: false, days: 4, of: 4, allDone: true });
});

test('a level from the path counts as homework only when it is that level', () => {
  assert.equal(isHomeworkRound(HOMEWORK, 5), true);
  assert.equal(isHomeworkRound(HOMEWORK, 4), false);
  assert.equal(isHomeworkRound({ id: 'h', givenAt: 0, days: 4, notes: [60, 62] }, 5), false);
  // A round with chosen notes has no level, and neither has this homework. They are still not "the same".
  for (const nothing of [null, undefined]) {
    assert.equal(isHomeworkRound({ id: 'h', givenAt: 0, days: 4, notes: [60, 62] }, nothing), false);
    assert.equal(isHomeworkRound(nothing, 5), false);
    assert.equal(isHomeworkRound(nothing, nothing), false);
  }
});

// ---------------------------------------------------------------- which notes

test('homework needs two different letters', () => {
  for (const notes of [[], [60], [60, 72], [48, 60, 72], [61, 73]]) assert.equal(canBeHomework(notes), false, `${notes}`);
  for (const notes of [[60, 62], [60, 61], [61, 63], [60, 72, 74]]) assert.equal(canBeHomework(notes), true, `${notes}`);
});

test('a lonely note gets the next white key as company', () => {
  const table = [
    [[60], [60, 62]], [[64], [64, 65]], [[61], [61, 62]], [[48], [48, 50]],
    [[79], [77, 79]], [[78], [78, 79]], [[72, 60], [60, 62, 72]],
  ];
  for (const [notes, expected] of table) assert.deepEqual(withCompany(notes), expected, `${notes}`);
});

test('company always makes homework possible and comes from the keys of the levels', () => {
  for (let midi = 21; midi <= 108; midi++) {
    const notes = withCompany([midi]);
    assert.ok(canBeHomework(notes), `${midi}`);
    const [neighbour] = notes.filter(note => note !== midi);
    assert.ok(neighbour >= 48 && neighbour <= 79 && !isBlack(neighbour), `${midi} got ${neighbour}`);
  }
});

test('notes that need no company, or that do not exist, come back unchanged', () => {
  for (const notes of [[], [69, 65], [60, 61, 72]]) {
    assert.deepEqual(withCompany(Object.freeze(notes)), notes);
  }
});

// ---------------------------------------------------------------- what the child plays

const student = (homework, extra) => ({ id: 'a', openLevel: 4, stars: {}, coloursOff: false, homework: { ...HOMEWORK, levelId: undefined, ...homework }, ...extra });

test('homework with a level is that level, in the colours of the student', () => {
  assert.deepEqual(homeworkLevel(student({ levelId: 3 })), levelById(3));
  assert.deepEqual(homeworkLevel(student({ levelId: 3 }, { coloursOff: true })), withoutColours(levelById(3)));
});

test('homework with notes has 12 questions and borrows the rest from the highest open level', () => {
  const { cues, tint, guide, pace } = levelById(4);
  assert.deepEqual(homeworkLevel(student({ notes: [62, 65, 67] })),
    { id: null, name: '', notes: [62, 65, 67], cues, tint, guide, keys: [60, 72], questions: 12, pace });
  const plain = homeworkLevel(student({ notes: [62, 65, 67] }, { coloursOff: true }));
  assert.deepEqual([plain.cues, plain.tint], [['letter', 'letter', 'sheet'], false]);
});

test('the keyboard goes from a C to a C or a G and always shows at least an octave', () => {
  const table = [
    [[60, 62], [60, 72]], [[71, 74], [60, 79]], [[59, 60], [48, 60]], [[60, 76], [60, 79]],
    [[55, 57], [48, 60]], [[48, 79], [48, 79]], [[72, 74], [72, 84]], [[61, 63], [60, 72]], [[53, 66], [48, 67]],
  ];
  for (const [notes, keys] of table) assert.deepEqual(homeworkLevel(student({ notes })).keys, keys, `${notes}`);
});

test('colour cards become letter cards where a colour card could not ask for the notes', () => {
  const cues = (openLevel, notes) => homeworkLevel(student({ notes }, { openLevel })).cues;
  assert.deepEqual(cues(1, [60, 62]), ['colour']);
  assert.deepEqual(cues(4, [60, 61]), ['letter', 'letter', 'sheet'], 'one white letter: a colour card would have to repeat it');
  assert.deepEqual(cues(4, [60, 72, 61]), ['letter', 'letter', 'sheet'], 'two white keys, but only one letter');
  assert.deepEqual(cues(4, [60, 62, 61]), ['colour', 'letter', 'sheet'], 'the other cards ask for the black key');
  assert.deepEqual(cues(1, [60, 62, 61]), ['letter'], 'with only colour cards the black key would never come');
  assert.equal(homeworkLevel(student({ notes: [60, 61] })).tint, true, 'the notes on the staff keep their colours');
});

// Awkward on purpose. If any question could not be asked, the round would stop with an error.
const AWKWARD = {
  'one white and one black key': [60, 61],
  'one white and one black key at the top': [78, 79],
  'two black keys': [61, 63],
  'all black keys': [49, 51, 54, 56, 58, 61, 63, 66, 68, 70, 73, 75, 78],
  'the lowest and the highest note': [48, 79],
  'the lowest and highest key of a real piano': [21, 108],
  'one letter in three octaves and a black key': [48, 60, 72, 61],
  'two white keys and one black key': [60, 62, 61],
  'a weak note with its company': withCompany([79]),
  'every key': Array.from({ length: 32 }, (_, i) => 48 + i),
};

for (const [name, notes] of Object.entries(AWKWARD)) {
  test(`homework with ${name}: every question can be asked and every note comes up`, () => {
    for (const { id: openLevel } of LEVELS) {
      for (const coloursOff of [false, true]) {
        const level = homeworkLevel(student({ notes }, { openLevel, coloursOff }));
        const asked = new Set();
        for (let seed = 0; seed < 100; seed++) {
          const game = createRound({ level, random: seeded(seed) });
          game.start(0);
          let before = null;
          while (game.current) {
            const { midi, cue } = game.current;
            assert.ok(notes.includes(midi), `level ${openLevel} asked for ${midi}`);
            assert.ok(midi >= level.keys[0] && midi <= level.keys[1], 'the key is on the screen');
            assert.ok(cue !== 'colour' || !isBlack(midi), 'black keys have no colour');
            if (before) assert.ok(pitchClass(midi) !== pitchClass(before.midi) || cue !== before.cue, 'two cards in a row look the same');
            before = game.current;
            asked.add(midi);
            assert.equal(game.press(midi, 0).result, 'right');
            game.next(0);
          }
          const summary = game.summary({ studentId: 'a', input: 'screen', startedAt: 1, homeworkId: 'homework-1' });
          assert.deepEqual([summary.levelId, summary.stars, summary.answers.length], [null, 3, 12]);
        }
        assert.deepEqual([...asked].sort((a, b) => a - b), [...notes].sort((a, b) => a - b), `open level ${openLevel}, colours off: ${coloursOff}`);
      }
    }
  });
}

test('the teacher can choose 3, 4 or 5 days', () => assert.deepEqual(DAYS_TO_CHOOSE, [3, 4, 5]));
