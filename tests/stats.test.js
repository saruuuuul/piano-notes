import test from 'node:test';
import assert from 'node:assert/strict';
import { noteStats, summarise, leaderboard, startOfWeek } from '../js/game/stats.js';

const answer = (midi, extra) => ({ midi, cue: 'letter', clef: 'treble', ms: 1000, misses: 0, hinted: false, ...extra });
const round = (extra) => ({ id: 'r', studentId: 'a', levelId: 1, startedAt: 100, durationMs: 60_000, input: 'screen', points: 50, stars: 2, bestStreak: 3, answers: [], ...extra });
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
    round({ startedAt: 900, points: 30, durationMs: 90_000, answers: [answer(60, { cue: 'colour' }), answer(62, { cue: 'sheet', misses: 2, ms: 4000 })] }),
    round({ startedAt: 500, points: 12, durationMs: 60_000, answers: [answer(60, { cue: 'sheet', ms: 2000 }), answer(64, { cue: 'colour', hinted: true })] }),
  ];
  assert.deepEqual(summarise(rounds), {
    rounds: 2, notes: 4, accuracy: 0.5, minutes: 2.5, points: 42, lastPlayed: 900,
    cues: {
      colour: { asked: 2, accuracy: 0.5, avgMs: 1000 },
      letter: { asked: 0, accuracy: 0, avgMs: 0 },
      sheet: { asked: 2, accuracy: 0.5, avgMs: 3000 },
    },
    weakest: [],
  });
});

test('summarise of a student who never played has zeros, not NaN', () => {
  const nothing = { asked: 0, accuracy: 0, avgMs: 0 };
  assert.deepEqual(summarise([]), {
    rounds: 0, notes: 0, accuracy: 0, minutes: 0, points: 0, lastPlayed: null,
    cues: { colour: nothing, letter: nothing, sheet: nothing }, weakest: [],
  });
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
});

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
  const rows = leaderboard(students, rounds).map(row => [row.student.id, row.points, row.rounds, row.rank]);
  assert.deepEqual(rows, [['bob', 120, 1, 1], ['ann', 80, 2, 2], ['cat', 80, 1, 2], ['dan', 10, 1, 4], ['zero', 0, 0, 5]]);
  assert.deepEqual(students.map(s => s.id), ['zero', 'ann', 'bob', 'cat', 'dan'], 'the list handed in keeps its order');
});

test('leaderboard: `since` counts a round that starts at exactly that moment', () => {
  const rounds = [round({ startedAt: 999, points: 10 }), round({ startedAt: 1000, points: 20 }), round({ startedAt: 1001, points: 30 })];
  const [row] = leaderboard([student('a')], rounds, { since: 1000 });
  assert.deepEqual([row.points, row.rounds], [50, 2]);
  assert.deepEqual(leaderboard([], rounds), []);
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
