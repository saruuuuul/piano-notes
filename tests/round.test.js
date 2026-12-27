import test from 'node:test';
import assert from 'node:assert/strict';
import { createRound, rightFirstTime } from '../js/game/round.js';
import { LEVELS, levelById } from '../js/game/levels.js';
import { isBlack, pitchClass } from '../js/music/notes.js';

const GAMES = 300; // rounds per level in the tests that look for rare accidents

/** Random numbers that are the same on every run, so a test never fails "sometimes". */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Answer every question right after `ms`, and return the questions that were asked. */
function playPerfectly(round, ms = 1000) {
  const questions = [];
  let now = 0;
  round.start(now);
  while (round.current) {
    questions.push(round.current);
    assert.equal(round.press(round.current.midi, (now += ms)).result, 'right');
    round.next(now);
  }
  return questions;
}

/** Many seeded rounds of one level, each as a list of questions. */
const manyRounds = (level, history) =>
  Array.from({ length: GAMES }, (_, seed) => playPerfectly(createRound({ level, history, random: seeded(seed) })));

const count = (list, test) => list.filter(test).length;

/** A small level for the scoring tests: middle C, D and E, always as sheet music, pace 4 seconds. */
const SHEET = { ...levelById(6), notes: [60, 62, 64], cues: ['sheet'], questions: 10, pace: 4 };
const LETTER = { ...SHEET, cues: ['letter'] };

/** A key that is certainly wrong for this question. */
const wrongKey = question => question.midi + 1;

for (const level of LEVELS) {
  test(`level ${level.id} "${level.name}": ${GAMES} full rounds with valid questions`, () => {
    for (const questions of manyRounds(level)) {
      assert.equal(questions.length, level.questions);
      questions.forEach((question, i) => {
        const { midi, cue, clef, prefer } = question;
        assert.equal(question.index, i);
        assert.ok(level.notes.includes(midi));
        assert.ok(midi >= level.keys[0] && midi <= level.keys[1], 'the key is on the screen');
        assert.ok(level.cues.includes(cue));
        assert.equal(question.tint, level.tint);
        assert.ok(prefer === 'sharp' || (prefer === 'flat' && level.flats));
        assert.ok(!(cue === 'colour' && isBlack(midi)), 'black keys have no colour');
        if (midi < 60 || level.name === 'Left hand') assert.equal(clef, 'bass');
        else if (midi > 60) assert.equal(clef, 'treble');
        else assert.ok(['treble', 'bass'].includes(clef));
        if (i > 0) assert.notEqual(pitchClass(midi), pitchClass(questions[i - 1].midi), 'no letter twice in a row');
      });

      // Dealt from a pack: after every full pack each cue was used exactly as often as the level says.
      for (let dealt = level.cues.length; dealt <= questions.length; dealt += level.cues.length) {
        const pack = questions.slice(dealt - level.cues.length, dealt).map(question => question.cue);
        assert.deepEqual(pack.sort(), [...level.cues].sort());
      }
    }
  });

  test(`level ${level.id}: every note and every cue turns up`, () => {
    const all = manyRounds(level).flat();
    for (const midi of level.notes) assert.ok(all.some(question => question.midi === midi), `never asked ${midi}`);
    for (const cue of level.cues) assert.ok(all.some(question => question.cue === cue), `never asked by ${cue}`);
  });
}

test('a colour card never asks for a black key, even in a level that mixes them', () => {
  const level = { ...levelById(10), cues: ['colour', 'letter'] };
  const all = manyRounds(level).flat();
  assert.ok(all.some(question => isBlack(question.midi)));
  assert.ok(all.every(question => question.cue !== 'colour' || !isBlack(question.midi)));
});

test('middle C: treble with notes above, bass with notes below, both when there are both', () => {
  const clefsOfMiddleC = id => {
    const all = manyRounds(levelById(id)).flat();
    return [...new Set(all.filter(question => question.midi === 60).map(question => question.clef))].sort();
  };
  assert.deepEqual(clefsOfMiddleC(4), ['treble']);
  assert.deepEqual(clefsOfMiddleC(8), ['bass']);
  assert.deepEqual(clefsOfMiddleC(9), ['bass', 'treble']);
});

test('only the level with flats writes black keys both ways', () => {
  const black = manyRounds(levelById(10)).flat().filter(question => isBlack(question.midi));
  const flats = count(black, question => question.prefer === 'flat') / black.length;
  assert.ok(flats > 0.45 && flats < 0.55, `share of flats was ${flats}`);
});

test('a new student meets every note of a small level in the very first round', () => {
  for (const id of [1, 2, 3, 4]) {
    for (const questions of manyRounds(levelById(id))) {
      assert.equal(new Set(questions.map(question => question.midi)).size, levelById(id).notes.length);
    }
  }
});

test('weak notes are asked clearly more often, and strong notes still appear', () => {
  const level = levelById(6);
  const WEAK = 65;
  const history = level.notes.flatMap(midi => Array.from({ length: 6 }, () =>
    ({ midi, cue: 'sheet', clef: 'treble', ms: 1500, misses: midi === WEAK ? 2 : 0, hinted: false })));
  const all = manyRounds(level, history).flat();
  const share = midi => count(all, question => question.midi === midi) / all.length;
  const strong = level.notes.filter(midi => midi !== WEAK).map(share);
  assert.ok(share(WEAK) > 2 * Math.max(...strong), `weak ${share(WEAK)}, strongest ${Math.max(...strong)}`);
  assert.ok(share(WEAK) < 0.5);
  assert.ok(Math.min(...strong) > 0.05, `the rarest strong note got ${Math.min(...strong)}`);
});

test('a note that used to be hard but goes well now is no longer weak', () => {
  const level = levelById(6);
  const answer = (midi, misses) => ({ midi, cue: 'sheet', clef: 'treble', ms: 1500, misses, hinted: false });
  const times = (n, value) => Array.from({ length: n }, () => value);
  const history = [...times(50, answer(65, 3)), ...level.notes.flatMap(midi => times(8, answer(midi, 0)))];
  const all = manyRounds(level, history).flat();
  const share = count(all, question => question.midi === 65) / all.length;
  assert.ok(Math.abs(share - 1 / level.notes.length) < 0.02, `share was ${share}`);
});

test('hinted and very slow notes count as weak too', () => {
  const level = levelById(6);
  const historyWith = trouble => level.notes.flatMap(midi => Array.from({ length: 6 }, () =>
    ({ midi, cue: 'sheet', clef: 'treble', ms: 1500, misses: 0, hinted: false, ...(midi === 65 && trouble) })));
  for (const trouble of [{ hinted: true }, { ms: 20_000 }]) {
    const all = manyRounds(level, historyWith(trouble)).flat();
    const share = count(all, question => question.midi === 65) / all.length;
    assert.ok(share > 1.4 / level.notes.length, `${JSON.stringify(trouble)} gave ${share}`);
  }
});

test('the history that is handed in is not changed', () => {
  const history = [Object.freeze({ midi: 60, cue: 'letter', clef: 'treble', ms: 900, misses: 0, hinted: false })];
  playPerfectly(createRound({ level: levelById(3), history: Object.freeze(history), random: seeded(1) }));
  assert.equal(history.length, 1);
});

test('octave rule: sheet music needs the exact key and points the way', () => {
  const round = createRound({ level: SHEET, random: seeded(1) });
  round.start(0);
  const { midi } = round.current;
  assert.deepEqual(round.press(midi - 12, 100), { result: 'octave', points: 0, streak: 0, direction: 'higher' });
  assert.deepEqual(round.press(midi + 12, 200), { result: 'octave', points: 0, streak: 0, direction: 'lower' });
  assert.equal(round.press(midi + 24, 300).direction, 'lower');
  // Not a mistake: the note still counts as right first time.
  assert.deepEqual(round.press(midi, 400), { result: 'right', points: 15, streak: 1 });
});

test('octave rule: a letter or a colour is right in any octave', () => {
  for (const cue of ['letter', 'colour']) {
    for (const jump of [-24, -12, 0, 12]) {
      const round = createRound({ level: { ...SHEET, cues: [cue] }, random: seeded(1) });
      round.start(0);
      assert.equal(round.press(round.current.midi + jump, 100).result, 'right');
      assert.equal(round.summary({ studentId: 'a', input: 'midi', startedAt: 0 }).answers[0].midi, round.current.midi);
    }
  }
});

test('an octave slip keeps the streak, a wrong key ends it', () => {
  const round = createRound({ level: SHEET, random: seeded(2) });
  round.start(0);
  round.press(round.current.midi, 100);
  round.next(200);
  assert.equal(round.press(round.current.midi + 12, 300).streak, 1);
  assert.equal(round.press(wrongKey(round.current), 400).streak, 0);
  assert.equal(round.streak, 0);
});

test('speed bonus: full up to the pace, gone at twice the pace', () => {
  const pointsAfter = ms => {
    const round = createRound({ level: SHEET, random: seeded(3) });
    round.start(0);
    return round.press(round.current.midi, ms).points;
  };
  const table = [[0, 15], [4000, 15], [4800, 14], [6000, 13], [7600, 11], [8000, 10], [60_000, 10]];
  for (const [ms, points] of table) assert.equal(pointsAfter(ms), points, `after ${ms} ms`);
});

test('a note after a mistake or a hint gives 4 points and no streak', () => {
  const round = createRound({ level: LETTER, random: seeded(4) });
  round.start(0);
  assert.deepEqual(round.press(wrongKey(round.current), 10), { result: 'wrong', points: 0, streak: 0 });
  assert.deepEqual(round.press(round.current.midi, 20), { result: 'right', points: 4, streak: 0 });
  round.next(30);
  round.needHint();
  round.needHint();
  assert.deepEqual(round.press(round.current.midi, 40), { result: 'right', points: 4, streak: 0 });
  round.next(50);
  assert.deepEqual(round.press(round.current.midi, 60), { result: 'right', points: 15, streak: 1 });
  assert.equal(round.points, 23);

  const { answers } = round.summary({ studentId: 'a', input: 'screen', startedAt: 5 });
  assert.deepEqual(answers.map(({ misses, hinted }) => ({ misses, hinted })),
    [{ misses: 1, hinted: false }, { misses: 0, hinted: true }, { misses: 0, hinted: false }]);
});

test('a hint that comes just after the right answer changes nothing', () => {
  const round = createRound({ level: LETTER, random: seeded(4) });
  round.start(0);
  round.press(round.current.midi, 10);
  round.needHint();
  round.next(20);
  round.press(round.current.midi, 30);
  const { answers } = round.summary({ studentId: 'a', input: 'screen', startedAt: 5 });
  assert.ok(answers.every(rightFirstTime));
});

test('keys are ignored before the start, while waiting for next(), and after the end', () => {
  const round = createRound({ level: { ...LETTER, questions: 1 }, random: seeded(5) });
  const ignored = streak => ({ result: 'ignored', points: 0, streak });
  assert.deepEqual(round.press(round.current.midi, 0), ignored(0));
  round.start(0);
  round.press(round.current.midi, 100);
  assert.deepEqual(round.press(round.current.midi, 110), ignored(1));
  assert.deepEqual(round.press(wrongKey(round.current), 120), ignored(1));
  assert.equal(round.next(200), null);
  assert.equal(round.current, null);
  assert.deepEqual(round.press(60, 300), ignored(1));
  assert.equal(round.next(400), null);
  round.needHint();
  assert.equal(round.points, 15);
});

test('calling next() too early or twice never skips a question', () => {
  const round = createRound({ level: LETTER, random: seeded(6) });
  round.start(0);
  const first = round.current;
  assert.equal(round.next(50), first);
  round.press(first.midi, 100);
  const second = round.next(200);
  assert.equal(second.index, 1);
  assert.equal(round.next(5000), second);
  round.press(second.midi, 1200);
  const { answers } = round.summary({ studentId: 'a', input: 'screen', startedAt: 5 });
  assert.equal(answers[1].ms, 1000, 'the clock kept running from the first next()');
});

test('stars: 90% right first time gives three, 70% two, less gives one', () => {
  const starsWith = mistakes => {
    const round = createRound({ level: LETTER, random: seeded(7) });
    round.start(0);
    while (round.current) {
      if (round.current.index < mistakes) round.press(wrongKey(round.current), 0);
      round.press(round.current.midi, 0);
      round.next(0);
    }
    return round.summary({ studentId: 'a', input: 'screen', startedAt: 5 }).stars;
  };
  assert.deepEqual([0, 1, 2, 3, 4, 10].map(starsWith), [3, 3, 2, 2, 1, 1]);
});

test('the summary holds the whole round and survives being saved as text', () => {
  const round = createRound({ level: levelById(5), random: seeded(8) });
  playPerfectly(round, 1500.4);
  const summary = round.summary({ studentId: 'student-1', input: 'midi', startedAt: 1_700_000_000_000 });
  const { id, answers, ...rest } = summary;
  assert.deepEqual(rest, {
    studentId: 'student-1', levelId: 5, startedAt: 1_700_000_000_000, durationMs: 18005,
    input: 'midi', points: 180, stars: 3, bestStreak: 12,
  });
  assert.ok(id);
  assert.equal(answers.length, 12);
  assert.ok(answers.every(answer => answer.ms === 1500));
  assert.deepEqual(JSON.parse(JSON.stringify(summary)), summary);
});

test('an answer remembers how the note was asked, so it can be shown like that again', () => {
  const round = createRound({ level: levelById(10), random: seeded(10) });
  const asked = [];
  round.start(0);
  while (round.current) {
    const { midi, cue, clef, prefer } = round.current;
    asked.push({ midi, cue, clef, prefer });
    round.press(midi, 0);
    round.next(0);
  }
  const { answers } = round.summary({ studentId: 'a', input: 'screen', startedAt: 5 });
  assert.deepEqual(answers.map(({ midi, cue, clef, prefer }) => ({ midi, cue, clef, prefer })), asked);
  assert.ok(answers.some(answer => answer.prefer === 'flat'));
});

test('walking away for an hour counts as one minute', () => {
  const round = createRound({ level: { ...LETTER, questions: 2 }, random: seeded(9) });
  const hour = 3_600_000;
  round.start(0);
  round.press(round.current.midi, 1000);
  round.next(2000);
  round.press(round.current.midi, 2000 + hour);
  round.next(2000 + hour);
  const { answers, durationMs } = round.summary({ studentId: 'a', input: 'mic', startedAt: 5 });
  assert.deepEqual(answers.map(answer => answer.ms), [1000, 60_000]);
  assert.equal(durationMs, 62_000);
});
