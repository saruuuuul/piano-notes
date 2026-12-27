import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOMEWORK_PACE, homeworkLevel, isHomeworkRound } from '../js/game/homework.js';
import { LEVELS, levelById, levelFor } from '../js/game/levels.js';
import { createRound, rate } from '../js/game/round.js';
import { wasTinted } from '../js/game/stats.js';
import { MOST_ROUNDS, ROOM, letterIn, readLetter, writeHomework, writeResults } from '../js/share/letter.js';
import { pack, unpack, withCheck } from '../js/share/packing.js';
import { isLetterStudent, isRound } from '../js/store/shape.js';
import { createStore } from '../js/store/store.js';
import { AVATARS } from '../js/ui/pictures.js';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 22, 12);
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const ADDRESS = 'https://example.github.io/piano-notes/#';
const BROKEN = { kind: 'broken' };

/** Random numbers that are the same on every run, so a test never fails "sometimes". */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BY_LEVEL = { id: 'homework-mxk5u6o0-0a1b2c3d', givenAt: Date.UTC(2026, 11, 18, 9) + 1, days: 4, levelId: 5 };
const BY_NOTES = { id: 'homework-mxk5u6o0-z', givenAt: Date.UTC(2026, 11, 18, 9), days: 3, notes: [48, 61, 79] };
const STUDENT = {
  id: 'student-mxi0qyo0-x7f2k9qa', name: 'Өнөржаргал', avatar: 'horse', openLevel: 6, stars: { 1: 3, 5: 2 },
  createdAt: Date.UTC(2026, 10, 1), coloursOff: false, homework: BY_LEVEL, atHome: true, locked: false,
};

const roundId = (startedAt, chance = 'k3j2h1g0') => `round-${startedAt.toString(36)}-${chance}`;
const ANSWER = { midi: 60, cue: 'sheet', clef: 'treble', prefer: 'sharp', ms: 1500, misses: 1, hinted: false, tint: true, played: 62 };

/** Chosen notes belong to no level, but they have a pace too. */
const levelPlayed = levelId => levelById(levelId) ?? { pace: HOMEWORK_PACE };

/** A round in the shape the store saves, with points and stars that belong to its answers. */
function makeRound({ startedAt = NOW - DAY, answers = [ANSWER], levelId = 5, ...extra } = {}) {
  const round = { id: roundId(startedAt), studentId: STUDENT.id, levelId, startedAt, durationMs: 60_000, input: 'midi', answers };
  return { ...round, ...rate(answers, levelPlayed(levelId)), ...extra };
}

/** Let a made-up child play a real round. `skill` is the chance to be right first time. */
function play(student, { levelId, startedAt, random, skill = 0.7, input = 'midi', stopAfter = Infinity }) {
  const level = levelId ? levelFor(student, levelId) : homeworkLevel(student);
  const round = createRound({ level, random });
  let now = random() * 1000;
  round.start(now);
  while (round.current && round.answered < stopAfter) {
    const { midi } = round.current;
    while (random() > skill) round.press(21 + Math.floor(random() * 88), (now += random() * 5000));
    if (random() < 0.1) round.needHint();
    round.press(midi, (now += random() ** 3 * 70_000));
    round.next(now);
  }
  const forHomework = !levelId || isHomeworkRound(student.homework, levelId);
  return round.summary({ studentId: student.id, input, startedAt, homeworkId: forHomework ? student.homework.id : undefined });
}

/**
 * What a round looks like after its journey: a little rounder, and complete where an old one had gaps.
 * The first version also saved the best streak of a round. Nothing needs it, so it stays at home.
 */
function afterJourney(round, { homework }) {
  const answers = round.answers.map(answer => {
    const { tint, ...others } = answer;
    return {
      ...others,
      prefer: answer.prefer ?? 'sharp',
      ms: Math.round(answer.ms / 20) * 20,
      misses: Math.min(7, answer.misses),
      ...(answer.cue === 'sheet' && { tint: wasTinted(round, answer) }),
    };
  });
  const { homeworkId, bestStreak, ...others } = round;
  const travelled = { ...others, answers, durationMs: Math.round(round.durationMs / 1000) * 1000 };
  if (homeworkId && homeworkId === homework?.id) travelled.homeworkId = homeworkId;
  if (!round.unfinished) travelled.points = rate(answers, levelPlayed(round.levelId)).points;
  return travelled;
}

/** Change numbers in a letter and put the right check sum behind it, as somebody could do on purpose. */
function forge(letter, change) {
  const [start, packed] = letter.split('.');
  const numbers = unpack(ROOM[start[0]], packed);
  change(numbers);
  return withCheck(`${start}.${pack(ROOM[start[0]], numbers)}`);
}

// ---------------------------------------------------------------- there and back

test('homework comes back exactly as it was sent', () => {
  for (const avatar of AVATARS.map(one => one.id)) {
    for (const openLevel of LEVELS.map(level => level.id)) {
      for (const homework of [BY_LEVEL, BY_NOTES, { ...BY_LEVEL, levelId: 10, days: 5 }, null]) {
        const coloursOff = openLevel % 2 === 0;
        const letter = writeHomework({ ...STUDENT, avatar, openLevel, coloursOff, homework });
        assert.match(letter, /^h1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{5}$/);
        assert.deepEqual(readLetter(letter, NOW), {
          kind: 'homework', student: { id: STUDENT.id, avatar, openLevel, coloursOff, homework },
        });
      }
    }
  }
});

test('homework with as many notes as there can be comes back too', () => {
  const notes = Array.from({ length: 32 }, (_, i) => 48 + i);
  const letter = writeHomework({ ...STUDENT, homework: { ...BY_NOTES, notes } });
  assert.deepEqual(readLetter(letter, NOW).student.homework.notes, notes);
});

test('hundreds of played rounds come back the same, apart from the rounding', () => {
  const random = seeded(1);
  const pick = list => list[Math.floor(random() * list.length)];
  let biggestDifference = 0;
  for (let i = 0; i < 300; i++) {
    const openLevel = pick(LEVELS).id;
    const homework = pick([null, BY_NOTES, { ...BY_LEVEL, levelId: openLevel }]);
    const student = { ...STUDENT, openLevel, coloursOff: random() < 0.5, homework };
    const rounds = Array.from({ length: Math.floor(random() * 8) }, () => play(student, {
      levelId: homework && random() < 0.5 ? null : pick(LEVELS.slice(0, openLevel)).id,
      startedAt: Math.floor(NOW - random() * 7 * DAY),
      random,
      skill: random(),
      input: pick(['screen', 'midi', 'bluetooth', 'mic']),
      stopAfter: random() < 0.3 ? 3 : Infinity,
    }));
    // Homework that is a level counts from the path too, so some of these have a homeworkId.
    const letter = writeResults(student, rounds, NOW);
    assert.match(letter, /^r1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{5}$/);
    const back = readLetter(letter, NOW);
    assert.deepEqual(back, {
      kind: 'results', studentId: student.id, openLevel, homeworkId: homework?.id ?? null,
      rounds: rounds.map(round => afterJourney(round, student)),
    });
    back.rounds.forEach((round, place) => {
      assert.equal(round.stars, rounds[place].stars, 'the stars are never different');
      assert.equal(round.id, rounds[place].id);
      biggestDifference = Math.max(biggestDifference, Math.abs(round.points - rounds[place].points));
    });
  }
  assert.ok(biggestDifference <= 3, `${biggestDifference} points of difference in one round is more than rounding`);
});

test('the smallest and the largest values come back too', () => {
  const lowest = { midi: 21, cue: 'colour', clef: 'treble', prefer: 'sharp', ms: 0, misses: 0, hinted: false };
  const highest = { midi: 108, cue: 'sheet', clef: 'bass', prefer: 'flat', ms: 60_000, misses: 100_000, hinted: true, tint: false, played: 127 };
  const rounds = [
    makeRound({ answers: [lowest], durationMs: 0, input: 'screen', levelId: 1 }),
    makeRound({ answers: [{ ...lowest, played: 0 }], startedAt: Date.UTC(2024, 0, 1) }),
    makeRound({ answers: Array(40).fill(highest), durationMs: DAY, input: 'mic', levelId: 10, startedAt: NOW + DAY }),
  ];
  assert.ok(rounds.every(round => isRound(round, NOW)));
  assert.deepEqual(readLetter(writeResults(STUDENT, rounds, NOW), NOW).rounds, rounds.map(round => afterJourney(round, STUDENT)));
});

test('every id comes back exactly, or the same results would be added twice', () => {
  for (const chance of ['', '0', '00', '007', 'z', 'zzzzzzzz', '00000000', 'a0']) {
    const round = makeRound({ id: roundId(NOW, chance), startedAt: NOW });
    const student = { ...STUDENT, id: `student-mxi0qyo0-${chance}`, homework: { ...BY_LEVEL, id: `homework-mxi0qyo0-${chance}` } };
    const back = readLetter(writeResults(student, [round], NOW), NOW);
    assert.deepEqual([back.studentId, back.homeworkId, back.rounds[0].id], [student.id, student.homework.id, round.id]);
    assert.equal(readLetter(writeHomework(student), NOW).student.id, student.id);
  }
});

test('rounds of the first version of the app travel too', () => {
  const saved = JSON.parse(readFileSync(new URL('saved-by-first-version.json', import.meta.url)));
  const student = { ...STUDENT, id: saved.students[0].id, homework: null };
  const own = saved.rounds.filter(round => round.studentId === student.id);
  const withAnswers = own.filter(round => round.answers.length > 0);
  assert.ok(withAnswers.length > 0 && withAnswers.length < own.length);
  assert.ok(withAnswers.some(round => round.answers.some(answer => answer.cue === 'sheet' && answer.tint === undefined)));
  const later = Math.max(...own.map(round => round.startedAt));
  assert.deepEqual(readLetter(writeResults(student, own, later), later).rounds, withAnswers.map(round => afterJourney(round, student)));

  const { prefer, tint, ...veryOld } = ANSWER;
  const [round] = readLetter(writeResults(STUDENT, [makeRound({ answers: [veryOld] })], NOW), NOW).rounds;
  assert.deepEqual(round.answers, [{ ...ANSWER, tint: true }], 'level 5 has coloured notes, and a sharp is the usual way');
});

test('a round knows whether it belongs to the homework of this letter', () => {
  const rounds = [
    makeRound({ startedAt: NOW - 3, homeworkId: BY_LEVEL.id }),
    makeRound({ startedAt: NOW - 2 }),
    makeRound({ startedAt: NOW - 1, homeworkId: 'homework-mxa00000-older' }),
  ];
  const homeworkIds = student => readLetter(writeResults(student, rounds, NOW), NOW).rounds.map(round => round.homeworkId);
  assert.deepEqual(homeworkIds(STUDENT), [BY_LEVEL.id, undefined, undefined]);
  assert.deepEqual(homeworkIds({ ...STUDENT, homework: null }), [undefined, undefined, undefined]);
});

test('points and stars are worked out again, and an unfinished round has none', () => {
  const right = { ...ANSWER, misses: 0, ms: 100, played: undefined };
  const cheated = makeRound({ answers: [right, ANSWER, ANSWER], points: 9999, stars: 3 });
  const unfinished = makeRound({ answers: [right, right, right], unfinished: true, points: 0, stars: 0, startedAt: NOW });
  const [first, second] = readLetter(writeResults(STUDENT, [cheated, unfinished], NOW), NOW).rounds;
  assert.deepEqual([first.points, first.stars], [15 + 4 + 4, 1]);
  assert.deepEqual([second.points, second.stars, second.unfinished], [0, 0, true]);
});

test('chosen notes are worth the same, also when a higher level has opened since', () => {
  const homework = { ...BY_NOTES, notes: [60, 64, 67] };
  const round = play({ ...STUDENT, openLevel: 6, homework }, { levelId: null, startedAt: NOW, random: seeded(3), skill: 1 });
  for (const openLevel of [6, 10]) {
    const [back] = readLetter(writeResults({ ...STUDENT, openLevel, homework }, [round], NOW), NOW).rounds;
    assert.ok(Math.abs(back.points - round.points) <= 3, `${back.points} and ${round.points}`);
  }
});

test('the highest open level travels with the results, and an impossible one is refused', () => {
  const letter = writeResults({ ...STUDENT, openLevel: 7 }, [makeRound()], NOW);
  assert.equal(readLetter(letter, NOW).openLevel, 7);
  for (const openLevel of [0, 11, 63]) assert.equal(readLetter(forge(letter, numbers => { numbers.openLevel = openLevel; }), NOW).kind, 'broken');
});

// ---------------------------------------------------------------- the length, and what travels

const longRound = (minute, answer) => makeRound({
  startedAt: NOW - minute * 60_000, levelId: 10, homeworkId: BY_LEVEL.id, answers: Array(20).fill(answer),
});

test('twelve rounds of level 10 are at most 1,800 letters, whatever was played', () => {
  assert.equal(levelById(10).questions, 20);
  const random = seeded(2);
  const played = Array.from({ length: 12 }, (_, i) =>
    play({ ...STUDENT, openLevel: 10, homework: { ...BY_LEVEL, levelId: 10 } }, { levelId: 10, startedAt: NOW - i, random, skill: 0.2 }));
  const worst = Array.from({ length: 12 }, (_, i) => longRound(i, { ...ANSWER, midi: 108, ms: 60_000, misses: 99, played: 127 }));
  for (const rounds of [played, worst]) {
    const letter = writeResults(STUDENT, rounds, NOW);
    assert.equal(readLetter(letter, NOW).rounds.length, 12);
    assert.ok((ADDRESS + letter).length <= 1800, `${(ADDRESS + letter).length} letters with the address`);
  }
});

test('the newest forty rounds travel, and no damaged ones', () => {
  const many = Array.from({ length: 50 }, (_, i) => longRound(50 - i, ANSWER));
  const { rounds } = readLetter(writeResults(STUDENT, many, NOW), NOW);
  assert.equal(rounds.length, MOST_ROUNDS);
  assert.deepEqual(rounds.map(round => round.id), many.slice(10).map(round => round.id));

  const good = makeRound();
  const cannotTravel = [
    makeRound({ answers: [ANSWER], id: 'round-1' }),
    makeRound({ id: roundId(NOW - 5) }), // the moment in the id is not the start of the round
    makeRound({ startedAt: NOW + 2 * DAY }),
    { ...makeRound(), answers: [] },
    { ...makeRound(), levelId: 99 },
    { ...makeRound(), answers: [{ ...ANSWER, midi: 1000 }] },
  ];
  assert.deepEqual(readLetter(writeResults(STUDENT, [...cannotTravel, good], NOW), NOW).rounds.map(round => round.id), [good.id]);
  assert.deepEqual(readLetter(writeResults(STUDENT, [], NOW), NOW).rounds, []);
});

test('no name, picture, PIN or stars travel', () => {
  // The same letter for two children who differ only in these things: so nothing about them is in it.
  const other = { ...STUDENT, name: 'Somebody else', pictures: ['star', 'sun', 'moon'], teacherPin: '4711', stars: {}, createdAt: 0, atHome: false, locked: true };
  const rounds = [makeRound(), makeRound({ startedAt: NOW, stars: 3, points: 77 })];
  assert.equal(writeHomework(other), writeHomework(STUDENT));
  assert.equal(writeResults(other, rounds, NOW), writeResults(STUDENT, rounds, NOW));
  // And nobody adds one of them later without noticing this line.
  assert.deepEqual(Object.keys(ROOM.h), ['student', 'avatar', 'openLevel', 'coloursOff', 'homework']);
  assert.deepEqual(Object.keys(ROOM.r), ['student', 'openLevel', 'homework', 'rounds']);
});

test('letters that families already have can still be read', () => {
  // These were written by version 1. If this test fails, old letters are read wrongly: see the top of letter.js.
  const homework = 'h1.aJhrUoAndaOP4hFDAWiaWUCQFK9rbsXLRRDCXQMFA.3Tn3i';
  assert.equal(writeHomework(STUDENT), homework);
  assert.deepEqual(readLetter(homework, NOW).student.homework, BY_LEVEL);
  const results = 'r1.aJhrUoAndaOP4hDAtE0soEgKV7W3YuQWimHkOAH_xUpfyAsgAeBPKCCWfvFyCWfg.t4ppb';
  const round = makeRound({ homeworkId: BY_LEVEL.id, input: 'bluetooth', answers: [ANSWER, { ...ANSWER, cue: 'letter', clef: 'bass', prefer: 'flat', hinted: true }] });
  assert.equal(writeResults(STUDENT, [round], NOW), results);
  assert.deepEqual(readLetter(results, NOW).rounds, [afterJourney(round, STUDENT)]);
  // An animal travels as its place in the list. New animals go at the end.
  assert.deepEqual(AVATARS.slice(0, 12).map(avatar => avatar.id),
    ['cat', 'dog', 'rabbit', 'bear', 'fox', 'owl', 'frog', 'penguin', 'panda', 'sheep', 'horse', 'camel']);
});

// ---------------------------------------------------------------- broken letters

const SHORT = writeHomework(STUDENT);
const LONG = writeResults(STUDENT, Array.from({ length: 12 }, (_, i) => longRound(i, ANSWER)), NOW);

test('a letter that is cut off anywhere is broken', () => {
  for (const letter of [SHORT, LONG]) {
    for (let length = 0; length < letter.length; length++) {
      // "r1" alone could be anything. From the dot on we know that it was meant to be a letter.
      const expected = length < 3 ? null : BROKEN;
      assert.deepEqual(readLetter(letter.slice(0, length), NOW), expected, `the first ${length}`);
      assert.deepEqual(readLetter(ADDRESS + letter.slice(0, length), NOW), expected);
    }
  }
});

test('a letter with one wrong character is broken', () => {
  const change = (letter, place, wrong) => letter.slice(0, place) + wrong + letter.slice(place + 1);
  for (let place = 0; place < SHORT.length; place++) {
    for (const wrong of `${ALPHABET}. #%é`) {
      if (wrong === SHORT[place]) continue;
      const answer = readLetter(change(SHORT, place, wrong), NOW);
      // A change in "h1." can make it look like something else, not like a letter at all.
      assert.ok(answer?.kind === 'broken' || (answer === null && place < 3), `${wrong} at ${place}: ${JSON.stringify(answer)}`);
    }
  }
  for (let place = 3; place < LONG.length; place++) {
    const wrong = ALPHABET[(ALPHABET.indexOf(LONG[place]) + 1 + (place % 63)) % 64];
    assert.deepEqual(readLetter(change(LONG, place, wrong), NOW), BROKEN);
  }
});

test('two letters that changed places, or a missing one in the middle, are noticed', () => {
  for (let place = 3; place < LONG.length - 6; place++) {
    assert.deepEqual(readLetter(LONG.slice(0, place) + LONG.slice(place + 1), NOW), BROKEN);
    const [one, two] = LONG.slice(place, place + 2);
    if (one !== two) assert.deepEqual(readLetter(LONG.slice(0, place) + two + one + LONG.slice(place + 2), NOW), BROKEN);
  }
});

test('a wrong letter is not made good by a wrong check sum next to it', () => {
  const [last, sum] = [SHORT.length - 7, SHORT.length - 1]; // the last letters on both sides of the dot
  for (const one of ALPHABET) {
    for (const two of ALPHABET) {
      if (one === SHORT[last] && two === SHORT[sum]) continue;
      assert.deepEqual(readLetter(SHORT.slice(0, last) + one + SHORT.slice(last + 1, sum) + two, NOW), BROKEN);
    }
  }
});

test('a letter of a newer app is broken here', () => {
  for (const start of ['h2', 'r2', 'h10', 'r01', 'r0']) {
    assert.deepEqual(readLetter(withCheck(`${start}.${SHORT.split('.')[1]}`), NOW), BROKEN);
  }
  assert.deepEqual(readLetter('#r2.something/quite&different', NOW), BROKEN);
});

test('one impossible number breaks the whole letter, also with the right check sum', () => {
  const homework = writeHomework({ ...STUDENT, homework: BY_NOTES });
  assert.equal(forge(homework, () => {}), homework, 'forging without a change must change nothing, or this test says nothing');
  const badHomework = {
    'an animal that does not exist': all => { all.avatar = 12; },
    'level 0': all => { all.openLevel = 0; },
    'level 11': all => { all.openLevel = 11; },
    'homework on level 63': all => { all.homework[0].levelId = 63; },
    'six days': all => { all.homework[0].days = 6; },
    'a note that is too low': all => { all.homework[0].notes = [47, 60]; },
    'the same note twice': all => { all.homework[0].notes = [60, 60, 62]; },
    'only one letter': all => { all.homework[0].notes = [60, 72]; },
    'no notes and no level': all => { all.homework[0].notes = []; },
    'given in the future': all => { all.homework[0].givenAt = NOW + 2 * DAY; },
    'given in 1970': all => { all.homework[0].givenAt = 0; },
  };
  for (const [what, change] of Object.entries(badHomework)) {
    assert.deepEqual(readLetter(forge(homework, change), NOW), BROKEN, what);
  }

  const results = writeResults(STUDENT, [makeRound(), makeRound({ startedAt: NOW, levelId: null })], NOW);
  assert.equal(readLetter(results, NOW).rounds.length, 2);
  const badResults = {
    'level 11': all => { all.rounds[0].levelId = 11; },
    'open level 0': all => { all.openLevel = 0; },
    'open level 63': all => { all.openLevel = 63; },
    'the future': all => { all.rounds[1].id.time = NOW + 2 * DAY; },
    'the year 1970': all => { all.rounds[0].id.time = 5; },
    'an unknown piano': all => { all.rounds[0].input = 4; },
    'longer than a day': all => { all.rounds[0].seconds = 86_401; },
    'no answers': all => { all.rounds[0].answers = []; },
    'a note below the piano': all => { all.rounds[0].answers[0].midi = 20; },
    'a note above the piano': all => { all.rounds[0].answers[0].midi = 109; },
    'an unknown card': all => { all.rounds[0].answers[0].cue = 3; },
    'more than a minute': all => { all.rounds[0].answers[0].time = 3001; },
    'a key that does not exist': all => { all.rounds[0].answers[0].played = 129; },
    '41 rounds': all => { all.rounds = Array(41).fill(all.rounds[0]); },
    '41 answers': all => { all.rounds[0].answers = Array(41).fill(all.rounds[0].answers[0]); },
  };
  for (const [what, change] of Object.entries(badResults)) {
    assert.deepEqual(readLetter(forge(results, change), NOW), BROKEN, what);
  }
});

test('nonsense with the right check sum never throws, and never gets past the shape', () => {
  const random = seeded(3);
  const nonsense = length => Array.from({ length }, () => ALPHABET[Math.floor(random() * 64)]).join('');
  const seen = { broken: 0, good: 0 };
  for (let i = 0; i < 20_000; i++) {
    const kind = random() < 0.5 ? 'h' : 'r';
    const [, packed] = writeHomework(STUDENT).split('.');
    const place = Math.floor(random() * packed.length);
    // Half of them are all nonsense, the others a real letter with one wrong part.
    const body = random() < 0.5 ? nonsense(Math.floor(random() * 80)) : packed.slice(0, place) + nonsense(1) + packed.slice(place + 1);
    const content = readLetter(withCheck(`${kind}1.${body}`), NOW);
    if (content.kind === 'homework') assert.ok(isLetterStudent(content.student, NOW));
    if (content.kind === 'results') assert.ok(content.rounds.every(round => isRound(round, NOW)));
    seen[content.kind === 'broken' ? 'broken' : 'good']++;
  }
  assert.ok(seen.broken > 1000 && seen.good > 1000, JSON.stringify(seen));
});

// ---------------------------------------------------------------- finding it in a chat message

test('a letter is found in what families really send', () => {
  for (const letter of [SHORT, LONG]) {
    const address = ADDRESS + letter;
    const messages = [
      letter,
      `#${letter}`,
      address,
      `  ${letter}\n`,
      `${address}.`,
      `${address}\n`,
      `${address}\r\nБаярлалаа!`,
      `${address}, сайн уу`,
      `${address}-ийг нээгээрэй`,
      `${address}Баярлалаа`,
      `${address}abc`,
      `${address}?fbclid=IwAR0a-b_c`,
      `${address}&utm_source=chat`,
      `Сайн байна уу, багшаа.\nДүн: ${address}\n\nSent from my phone`,
      `<${address}>`,
      `(${address})`,
      `[${address}](${address})`,
      `https://chat.example.com/open?u=${encodeURIComponent(address)}&h=AT0`,
      `[22.12, 18:05] Ээж: ${address}\n[22.12, 18:06] Багш: Баярлалаа #нот`,
    ];
    for (const message of messages) {
      assert.equal(letterIn(message), letter, message.replace(letter, '…'));
      assert.deepEqual(readLetter(message, NOW), readLetter(letter, NOW));
    }
  }
});

test('with two letters in one text the newest one counts, which is the last', () => {
  assert.equal(letterIn(`${ADDRESS}${SHORT}\nand this week ${ADDRESS}${LONG}.`), LONG);
});

test('text without a letter gives null', () => {
  for (const text of [
    '', ' ', '#', 'hello', ADDRESS, 'https://h1.example.com/', 'https://r1.example.com/#top', 'Version r1.2', '#who', '#h', '#r1', '#1.', '#rr1.abc',
    'x1.abc', '#H1.ABC', 'Багшаа, би дасгалаа хийсэн!',
  ]) {
    assert.equal(letterIn(text), null, text);
    assert.equal(readLetter(text, NOW), null);
  }
});

// ---------------------------------------------------------------- the packing itself

test('packing: the example from the explanation', () => {
  // 60 is 0111100, yes is 1. Together 01111001, filled up to 011110 010000: letters number 30 and 16.
  assert.equal(pack({ midi: 7, hinted: 1 }, { midi: 60, hinted: 1 }), ALPHABET[30] + ALPHABET[16]);
});

test('packing refuses a number that does not fit, instead of writing nonsense', () => {
  for (const number of [128, -1, 0.5, NaN, undefined, '5', Infinity]) assert.throws(() => pack(7, number), RangeError);
  assert.throws(() => pack([1], Array(64).fill(1)), RangeError);
  assert.throws(() => writeHomework({ ...STUDENT, avatar: 'dragon' }), RangeError);
});

test('packing: lists in lists of any length come back', () => {
  const room = { a: 1, list: [{ big: 43, small: [3] }], b: 5 };
  for (const length of [0, 1, 2, 63]) {
    const value = { a: 1, list: Array.from({ length }, (_, i) => ({ big: 2 ** 43 - 1 - i, small: Array(i).fill(7) })), b: 31 };
    assert.deepEqual(unpack(room, pack(room, value)), value);
  }
});

// ---------------------------------------------------------------- the whole way round

test('from the teacher to the child and back, with two real stores', async () => {
  const fakeStorage = () => {
    const kept = new Map();
    return { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); } };
  };
  const [atSchool, atHome] = [createStore(fakeStorage()), createStore(fakeStorage())];
  const { student } = await atSchool.addStudent({ name: 'Өнөржаргал', avatar: 'camel' });
  await atSchool.updateStudent(student.id, { openLevel: 4 });
  const given = await atSchool.giveHomework(student.id, { levelId: 4, days: 3 });

  const homework = readLetter(ADDRESS + writeHomework(given));
  const child = await atHome.addFromLetter(homework.student, 'Тэмээ');
  assert.deepEqual([child.id, child.homework, child.openLevel, child.name], [student.id, given.homework, 4, 'Тэмээ']);

  const random = seeded(4);
  const startedAt = Date.now() - 60_000;
  for (let i = 0; i < 3; i++) await atHome.saveRound(play(child, { levelId: 4, startedAt: startedAt + i, random, skill: 1 }));
  await atHome.saveRound(play(child, { levelId: 5, startedAt: startedAt + 3, random, stopAfter: 3 }));
  const [played] = await atHome.listStudents();
  const results = readLetter(`Дүн: ${ADDRESS}${writeResults(played, await atHome.listRounds(child.id))}.`);

  const first = await atSchool.addRounds(results.studentId, results.rounds);
  assert.equal(first.added, 4);
  assert.deepEqual([first.student.stars, first.student.openLevel], [played.stars, played.openLevel]);
  assert.equal(first.student.name, 'Өнөржаргал');
  assert.equal((await atSchool.addRounds(results.studentId, results.rounds)).added, 0, 'the same letter again adds nothing');
});
