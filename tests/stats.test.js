import test from 'node:test';
import assert from 'node:assert/strict';
import { noteStats, playedInstead, summarise, leaderboard, startOfWeek, wasTinted } from '../js/game/stats.js';

const answer = (midi, extra) => ({ midi, cue: 'letter', clef: 'treble', ms: 1000, misses: 0, hinted: false, ...extra });
const round = (extra) => ({ id: 'r', studentId: 'a', levelId: 1, startedAt: 100, durationMs: 60_000, input: 'screen', points: 50, stars: 2, answers: [], ...extra });
const times = (n, value) => Array.from({ length: n }, () => value);

test('noteStats puts the weakest note first, across rounds', () => {
  const rounds = [
    round({ answers: [answer(60), answer(62, { misses: 1, ms: 3000 }), answer(64, { ms: 2000 })] }),
    round({ answers: [answer(60, { ms: 2000 }), answer(62), answer(65, { hinted: true })] }),
  ];
  assert.deepEqual(noteStats(rounds), [
    { midi: 65, asked: 1, firstTry: 0, accuracy: 0, avgMs: 1000 },
    { midi: 62, asked: 2, firstTry: 1, accuracy: 0.5, avgMs: 2000 },
    { midi: 64, asked: 1, firstTry: 1, accuracy: 1, avgMs: 2000 }, // as accurate as 60, but slower
    { midi: 60, asked: 2, firstTry: 2, accuracy: 1, avgMs: 1500 },
  ]);
  assert.deepEqual(noteStats([]), []);
});

test('summarise adds everything up', () => {
  const rounds = [
    round({ startedAt: 900, points: 30, durationMs: 90_000, answers: [answer(60, { cue: 'colour' }), answer(62, { cue: 'sheet', tint: true, misses: 2, ms: 4000 })] }),
    round({ startedAt: 500, points: 12, durationMs: 60_000, answers: [answer(60, { cue: 'sheet', tint: false, ms: 2000 }), answer(64, { cue: 'colour', hinted: true })] }),
  ];
  assert.deepEqual(summarise(rounds), {
    rounds: 2, notes: 4, accuracy: 0.5, minutes: 2.5, lastPlayed: 900,
    cues: {
      colour: { asked: 2, accuracy: 0.5, avgMs: 1000 },
      letter: { asked: 0, accuracy: 0, avgMs: 0 },
      tinted: { asked: 1, accuracy: 0, avgMs: 4000 },
      black: { asked: 1, accuracy: 1, avgMs: 2000 },
    },
    weakest: [],
  });
});

test('summarise of a student who never played has zeros, not NaN', () => {
  const nothing = { asked: 0, accuracy: 0, avgMs: 0 };
  assert.deepEqual(summarise([]), {
    rounds: 0, notes: 0, accuracy: 0, minutes: 0, lastPlayed: null,
    cues: { colour: nothing, letter: nothing, tinted: nothing, black: nothing }, weakest: [],
  });
});

test('summarise gives the four kinds of cards always in the same order', () => {
  assert.deepEqual(Object.keys(summarise([]).cues), ['colour', 'letter', 'tinted', 'black']);
});

test('summarise: an unfinished round is no round, but its notes and minutes count', () => {
  const unfinished = round({ startedAt: 900, unfinished: true, points: 0, stars: 0, durationMs: 30_000, answers: times(3, answer(62, { misses: 1 })) });
  const finished = round({ startedAt: 500, answers: [answer(60)] });
  const both = summarise([finished, unfinished]);
  assert.deepEqual([both.rounds, both.lastPlayed], [1, 500]);
  assert.deepEqual([both.notes, both.accuracy, both.minutes, both.weakest], [4, 0.25, 1.5, [62]]);
  assert.deepEqual(summarise([unfinished]).lastPlayed, null);
});

test('rounds of the first version: the level tells if a staff note had its colour', () => {
  const old = answer(64, { cue: 'sheet' });
  assert.equal(wasTinted(round({ levelId: 5 }), old), true);
  assert.equal(wasTinted(round({ levelId: 6 }), old), false);
  const { cues } = summarise([round({ levelId: 5, answers: [old] }), round({ levelId: 6, answers: [old, old] })]);
  assert.deepEqual([cues.tinted.asked, cues.black.asked], [1, 2]);
});

test('what the answer itself says about its colour is stronger than the level', () => {
  // Level 5 with the colours switched off, and homework that has no level at all.
  assert.equal(wasTinted(round({ levelId: 5 }), answer(64, { cue: 'sheet', tint: false })), false);
  assert.equal(wasTinted(round({ levelId: null }), answer(64, { cue: 'sheet', tint: true })), true);
  assert.equal(wasTinted(round({ levelId: null }), answer(64, { cue: 'sheet' })), false);
  for (const cue of ['colour', 'letter']) assert.equal(wasTinted(round({ levelId: 5 }), answer(64, { cue })), false, 'only notes on the staff');
});

test('weakest: at most three notes, asked three times or more, below 80%', () => {
  const missed = midi => answer(midi, { misses: 1 });
  const answers = [
    ...times(2, missed(59)), // always wrong, but only two tries
    ...times(4, answer(60)), missed(60), // exactly 80%
    ...times(3, missed(62)),
    ...times(2, missed(64)), answer(64),
    ...times(1, missed(65)), ...times(2, answer(65)),
    ...times(1, missed(67)), ...times(3, answer(67)), // weak, but the fourth in line
  ];
  assert.deepEqual(summarise([round({ answers })]).weakest, [62, 64, 65]);
  const only = midi => summarise([round({ answers: answers.filter(one => one.midi === midi) })]).weakest;
  assert.deepEqual([only(60), only(67)], [[], [67]], '80% is good, 75% is weak');
});

// ---------------------------------------------------------------- what was played instead

const miss = (midi, played, extra) => answer(midi, { misses: 1, played, ...extra });

test('playedInstead finds the wrong letter that came most often', () => {
  const answers = [miss(65, 69), miss(65, 67), answer(65), miss(65, 69), miss(60, 62), miss(60, 62), miss(60, 62)];
  assert.deepEqual(playedInstead([round({ answers })], 65), { played: 69, times: 2 });
  assert.deepEqual(playedInstead([round({ answers }), round({ answers })], 65), { played: 69, times: 4 }, 'over all rounds');
  assert.equal(playedInstead([round({ answers })], 72), null, 'another C than the one that went wrong');
});

test('playedInstead: once is a slip, and octave slips are the right letter', () => {
  assert.equal(playedInstead([], 65), null);
  assert.equal(playedInstead([round({ answers: [miss(65, 69), miss(65, 67)] })], 65), null);
  assert.equal(playedInstead([round({ answers: times(5, miss(65, 77, { misses: 0 })) })], 65), null);
  assert.deepEqual(playedInstead([round({ answers: [...times(5, miss(65, 53)), miss(65, 69), miss(65, 69)] })], 65), { played: 69, times: 2 });
});

test('playedInstead: the same letter in two octaves is one mistake, and the newest key is shown', () => {
  assert.deepEqual(playedInstead([round({ answers: [miss(65, 57), miss(65, 69)] })], 65), { played: 69, times: 2 });
});

test('playedInstead: of two equally common mistakes the newest one is shown', () => {
  const answers = [miss(65, 69), miss(65, 69), miss(65, 64), miss(65, 64)];
  assert.deepEqual(playedInstead([round({ answers })], 65), { played: 64, times: 2 });
});

test('playedInstead does not trust the microphone, and old rounds simply know nothing', () => {
  const answers = times(4, miss(65, 69));
  assert.equal(playedInstead([round({ input: 'mic', answers })], 65), null);
  for (const input of ['screen', 'midi', 'bluetooth']) assert.equal(playedInstead([round({ input, answers })], 65).times, 4, input);
  assert.equal(playedInstead([round({ answers: times(4, answer(65, { misses: 2 })) }), round({ answers: [] })], 65), null);
});

// ---------------------------------------------------------------- the scoreboard

const student = id => ({ id, name: id });

test('leaderboard: most points first, ties share a rank, no rounds comes last with 0', () => {
  const students = ['zero', 'ann', 'bob', 'cat', 'dan'].map(student);
  const rounds = [
    round({ studentId: 'ann', points: 40 }), round({ studentId: 'ann', points: 40 }),
    round({ studentId: 'bob', points: 120 }),
    round({ studentId: 'cat', points: 80 }),
    round({ studentId: 'dan', points: 10 }),
    round({ studentId: 'removed', points: 999 }),
  ];
  const rows = leaderboard(students, rounds).map(row => [row.student.id, row.points, row.rank]);
  assert.deepEqual(rows, [['bob', 120, 1], ['ann', 80, 2], ['cat', 80, 2], ['dan', 10, 4], ['zero', 0, 5]]);
  assert.deepEqual(students.map(s => s.id), ['zero', 'ann', 'bob', 'cat', 'dan'], 'the list handed in keeps its order');
});

test('leaderboard: `since` counts a round that starts at exactly that moment', () => {
  const rounds = [round({ startedAt: 999, points: 10 }), round({ startedAt: 1000, points: 20 }), round({ startedAt: 1001, points: 30 })];
  const [row] = leaderboard([student('a')], rounds, { since: 1000 });
  assert.equal(row.points, 50);
  assert.deepEqual(leaderboard([], rounds), []);
});

/** Three rounds on one day of December 2026 make a practice day. */
const fullDay = (studentId, day, extra) =>
  [1, 2, 3].map(minute => round({ studentId, startedAt: new Date(2026, 11, day, 16, minute).getTime(), points: 10, ...extra }));

test('leaderboard by days: practising often beats playing a lot on one day', () => {
  const students = ['zero', 'ann', 'bob', 'cat'].map(student);
  const rounds = [
    ...fullDay('ann', 21), ...fullDay('ann', 22),
    ...times(4, fullDay('bob', 21, { points: 90 })).flat(), // twelve rounds, but all on Monday
    ...fullDay('cat', 21), ...fullDay('cat', 23), ...fullDay('cat', 24).slice(1), // two rounds are no practice day
  ];
  const by = kind => leaderboard(students, rounds, { by: kind }).map(row => [row.student.id, row.days, row.points, row.rank]);
  assert.deepEqual(by('days'), [['ann', 2, 60, 1], ['cat', 2, 80, 1], ['bob', 1, 1080, 3], ['zero', 0, 0, 4]]);
  assert.deepEqual(by('points'), [['bob', 1, 1080, 1], ['cat', 2, 80, 2], ['ann', 2, 60, 3], ['zero', 0, 0, 4]]);
});

test('leaderboard by days looks only at this week', () => {
  const rounds = [...fullDay('a', 20), ...fullDay('a', 21), ...fullDay('a', 22)]; // Sunday, Monday, Tuesday
  const [row] = leaderboard([student('a')], rounds, { by: 'days', since: startOfWeek(new Date(2026, 11, 23)) });
  assert.deepEqual([row.days, row.points], [2, 60]);
});

test('leaderboard: unfinished rounds never count', () => {
  const rounds = [...fullDay('a', 21).slice(1), round({ unfinished: true, startedAt: new Date(2026, 11, 21, 17).getTime(), points: 0 })];
  const [row] = leaderboard([student('a')], rounds, { by: 'days' });
  assert.deepEqual([row.days, row.points], [0, 20]);
});

test('the week starts on Monday at midnight, also when today is Sunday or Monday', () => {
  const monday = new Date(2026, 11, 21).getTime();
  assert.equal(startOfWeek(new Date(2026, 11, 21, 0, 0, 0)), monday); // Monday, the first moment
  assert.equal(startOfWeek(new Date(2026, 11, 21, 23, 59)), monday);
  assert.equal(startOfWeek(new Date(2026, 11, 23, 12, 0)), monday); // Wednesday
  assert.equal(startOfWeek(new Date(2026, 11, 27, 23, 59, 59)), monday); // Sunday, the last moment
  assert.equal(startOfWeek(new Date(2026, 11, 28)), new Date(2026, 11, 28).getTime()); // next Monday
});

test('the week start works across a month and a year', () => {
  assert.equal(startOfWeek(new Date(2027, 0, 1)), new Date(2026, 11, 28).getTime());
});

test('the week start is a real midnight in a week when the clocks change', () => {
  const zone = process.env.TZ;
  process.env.TZ = 'Europe/Amsterdam';
  try {
    // Summer time begins on Sunday 29 March 2026, so that week is an hour short.
    const start = new Date(startOfWeek(new Date(2026, 2, 29, 15, 0)));
    assert.deepEqual([start.getDate(), start.getDay(), start.getHours()], [23, 1, 0]);
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});
