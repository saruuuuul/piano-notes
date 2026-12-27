import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANY_TIME, cleanName, cleanRound, cleanStudent, isHomework, isId, isLetterStudent, isRound, isSettings, isStudent,
} from '../js/store/shape.js';
import { homeworkLevel } from '../js/game/homework.js';
import { LEVELS } from '../js/game/levels.js';
import { createRound } from '../js/game/round.js';
import { AVATARS } from '../js/ui/pictures.js';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 20, 12);

const HOMEWORK = { id: 'homework-1', givenAt: NOW - DAY, days: 4, levelId: 5 };
const CHOSEN = { id: 'homework-2', givenAt: NOW - DAY, days: 3, notes: [60, 62, 65] };
const ON_ITS_WAY = { id: 'student-1', avatar: 'horse', openLevel: 5, coloursOff: false, homework: HOMEWORK };
const STUDENT = {
  ...ON_ITS_WAY, name: 'Өнөржаргал', stars: { 1: 3, 4: 1 }, createdAt: NOW - 30 * DAY, atHome: false, pictures: ['star', 'sun', 'moon'],
};
const ANSWER = { midi: 60, cue: 'sheet', clef: 'treble', prefer: 'sharp', ms: 900, misses: 1, hinted: false, tint: true, played: 62 };
const ROUND = {
  id: 'round-1', studentId: 'student-1', levelId: 5, homeworkId: 'homework-1', startedAt: NOW, durationMs: 9000,
  input: 'bluetooth', points: 100, stars: 2, bestStreak: 8, answers: [ANSWER, ANSWER],
};
const SETTINGS = { input: 'mic', tuningCents: -12, scoreboardOff: true, lastCopyAt: NOW };

// Things that somebody may put where something else belongs.
const [EMPTY_LIST, EMPTY_OBJECT] = [[], {}];
const NASTY = [
  undefined, null, true, false, NaN, Infinity, -1, 0.5, 99, 1e300, '', ' ', 'x'.repeat(5000), '__proto__', 'constructor', 'toString',
  '<img src=x onerror=alert(1)>', EMPTY_LIST, [null], EMPTY_OBJECT, { length: 3 }, [[]], Array(100_000).fill(60), JSON.parse('{"__proto__": {"id": "x"}}'),
];

/** Every field in turn gets every nasty value. Only the values in `fine` may pass. */
function tryNasty(check, good, fine = {}) {
  assert.equal(check(good, NOW), true, 'the good one must pass, or this test says nothing');
  for (const field of Object.keys(good)) {
    for (const value of NASTY) {
      const allowed = (fine[field] ?? []).some(one => Object.is(one, value));
      assert.equal(check({ ...good, [field]: value }, NOW), allowed, `${field}: ${String(JSON.stringify(value)).slice(0, 40)}`);
    }
  }
  for (const value of NASTY) assert.equal(check(value, NOW), false);
}

test('a real homework, student, round and settings pass', () => {
  assert.equal(isHomework(HOMEWORK, NOW), true);
  assert.equal(isHomework(CHOSEN, NOW), true);
  assert.equal(isLetterStudent(ON_ITS_WAY, NOW), true);
  assert.equal(isStudent(STUDENT, NOW), true);
  assert.equal(isStudent({ ...STUDENT, homework: null, pictures: [], stars: {} }, NOW), true);
  assert.equal(isRound(ROUND, NOW), true);
  assert.equal(isSettings(SETTINGS), true);
  assert.equal(isSettings({ ...SETTINGS, lastCopyAt: null }), true);
});

test('one impossible value is enough to refuse', () => {
  // 'constructor' looks like an id, and does no harm as one.
  tryNasty(isHomework, HOMEWORK, { id: ['constructor'] });
  tryNasty(isHomework, CHOSEN, { id: ['constructor'] });
  tryNasty(isLetterStudent, ON_ITS_WAY, { id: ['constructor'], coloursOff: [true, false], homework: [null] });
  // As a name everything goes that is not empty and not too long. It is only ever shown as plain text.
  tryNasty(isStudent, STUDENT, {
    id: ['constructor'], coloursOff: [true, false], homework: [null], atHome: [true, false], pictures: [EMPTY_LIST],
    stars: [EMPTY_OBJECT], name: ['__proto__', 'constructor', 'toString'],
  });
  tryNasty(isRound, ROUND, {
    id: ['constructor'], studentId: ['constructor'], homeworkId: [undefined, 'constructor'], levelId: [null],
    points: [99], durationMs: [99], answers: [EMPTY_LIST],
  });
  tryNasty(isSettings, SETTINGS, { tuningCents: [-1, 99], scoreboardOff: [true, false], lastCopyAt: [null] });
  tryNasty(value => isRound({ ...ROUND, answers: [value] }, NOW), ANSWER, {
    midi: [99], prefer: [undefined], ms: [99], misses: [99], hinted: [true, false], tint: [undefined, true, false], played: [undefined, 99],
  });
});

test('homework is one level or chosen notes, never both and never nothing', () => {
  const { levelId, ...nothing } = HOMEWORK;
  assert.equal(isHomework(nothing, NOW), false);
  assert.equal(isHomework({ ...HOMEWORK, notes: [60, 62] }, NOW), false);
  assert.equal(isHomework({ ...HOMEWORK, levelId: 11 }, NOW), false);
  for (const days of [2, 6, '4']) assert.equal(isHomework({ ...HOMEWORK, days }, NOW), false);
  const withNotes = notes => isHomework({ ...CHOSEN, notes }, NOW);
  assert.equal(withNotes([48, 79]), true);
  assert.equal(withNotes([60, 72]), false, 'only one letter');
  assert.equal(withNotes([60, 62, 60]), false, 'the same note twice');
  assert.equal(withNotes([47, 60]), false, 'too low for the card');
  assert.equal(withNotes([60, 80]), false, 'too high for the card');
});

test('times lie between the first day of the app and tomorrow', () => {
  const played = startedAt => isRound({ ...ROUND, startedAt }, NOW);
  assert.equal(played(NOW + DAY), true, 'the clocks of two devices never agree exactly');
  assert.equal(played(NOW + DAY + 1), false);
  assert.equal(played(Date.UTC(2023, 11, 31)), false);
  assert.equal(isRound({ ...ROUND, startedAt: NOW + 90 * DAY }, ANY_TIME), true);
  assert.equal(isHomework({ ...HOMEWORK, givenAt: NOW + 2 * DAY }, NOW), false);
  assert.equal(isLetterStudent({ ...ON_ITS_WAY, homework: { ...HOMEWORK, givenAt: NOW + 2 * DAY } }, NOW), false, 'also inside a student');
  assert.equal(isRound({ ...ROUND, startedAt: Date.now() }), true, 'without a time it means the real now');
  assert.equal(isRound({ ...ROUND, startedAt: Date.now() + 2 * DAY }), false);
});

test('a round may have 40 answers, and only an unfinished one has no stars', () => {
  assert.equal(isRound({ ...ROUND, answers: Array(40).fill(ANSWER) }, NOW), true);
  assert.equal(isRound({ ...ROUND, answers: Array(41).fill(ANSWER) }, NOW), false);
  assert.equal(isRound({ ...ROUND, stars: 0 }, NOW), false);
  assert.equal(isRound({ ...ROUND, unfinished: true }, NOW), false);
  assert.equal(isRound({ ...ROUND, unfinished: true, stars: 0 }, NOW), false, 'points without finishing');
  assert.equal(isRound({ ...ROUND, unfinished: true, stars: 0, points: 0 }, NOW), true);
});

test('stars belong to known levels, and a guest is not a student', () => {
  for (const stars of [{ 0: 1 }, { 11: 1 }, { 1: 4 }, { 1: 0 }, { 1: '3' }, { x: 1 }, JSON.parse('{"__proto__": 3}'), [3]]) {
    assert.equal(isStudent({ ...STUDENT, stars }, NOW), false, JSON.stringify(stars));
  }
  assert.equal(isStudent({ ...STUDENT, id: 'guest' }, NOW), false);
  assert.equal(isRound({ ...ROUND, studentId: 'guest' }, NOW), false);
});

test('a password is three different pictures or none', () => {
  for (const pictures of [['star'], ['star', 'sun'], ['star', 'star', 'star'], ['star', 'sun', 'sun'], ['star', 'sun', 'x']]) {
    assert.equal(isStudent({ ...STUDENT, pictures }, NOW), false, pictures.join());
  }
});

test('ids of the app pass, strange ones do not', () => {
  for (const id of ['student-mxmzfnk0-7kvgp70w', 'r1']) assert.equal(isId(id), true);
  for (const id of ['', 'a b', 'r1\n', 'R1', '__proto__', 'é', 5, ['r1'], 'x'.repeat(65)]) assert.equal(isId(id), false);
});

test('names are trimmed and cut, and a rare letter is never cut in half', () => {
  assert.equal(cleanName('  Анужин '), 'Анужин');
  assert.equal(cleanName(`${'x'.repeat(23)} y`), 'x'.repeat(23));
  assert.equal(cleanName('𝄞'.repeat(30)), '𝄞'.repeat(24));
  assert.equal(isStudent({ ...STUDENT, name: '𝄞'.repeat(24) }, NOW), true);
  assert.equal(isStudent({ ...STUDENT, name: 'x'.repeat(25) }, NOW), false);
});

// If this fails you probably made rounds longer, or notes worth more. Then the limits in shape.js must
// grow too. Otherwise such rounds would be missing in the backup copies, and nobody would notice.
test('every round that the app can make passes', () => {
  /** A clumsy and very slow student: wrong key, wrong octave, help, and a dinner break at each note. */
  function play(level, count = Infinity, extra = {}) {
    const round = createRound({ level });
    let now = 0;
    round.start(now);
    while (round.current && round.answered < count) {
      const { midi } = round.current;
      now += 3 * DAY;
      round.press(midi + 1, now);
      round.press(midi + 12, now);
      round.needHint();
      round.press(midi, now);
      round.next(now);
    }
    return round.summary({ studentId: 'student-1', input: 'midi', startedAt: NOW, ...extra });
  }
  const chosen = homeworkLevel({ ...STUDENT, homework: { ...CHOSEN, notes: [48, 61, 79] } });
  const rounds = [...LEVELS.map(level => play(level)), ...LEVELS.map(level => play(level, 3)), play(chosen, Infinity, { homeworkId: 'homework-2' })];
  for (const round of rounds) {
    assert.equal(isRound(round, NOW), true, `level ${round.levelId}, ${round.answers.length} answers`);
    assert.deepEqual(cleanRound(round), round, 'and nothing gets lost when it is cleaned');
  }
  const perfect = createRound({ level: LEVELS.at(-1) });
  perfect.start(0);
  while (perfect.current) { perfect.press(perfect.current.midi, 0); perfect.next(0); }
  assert.equal(isRound(perfect.summary({ studentId: 'student-1', input: 'mic', startedAt: NOW }), NOW), true);
});

test('unknown fields are left behind, at every depth', () => {
  const extra = '"evil": 1, "__proto__": {"evil": 2}';
  const student = JSON.parse(`{${extra}, "id": "s1", "name": "Anu", "homework": {${extra}, "id": "h1", "givenAt": ${NOW}, "days": 3, "levelId": 1}}`);
  const clean = cleanStudent(student);
  assert.deepEqual(Object.keys(clean).sort(), Object.keys(STUDENT).sort());
  assert.deepEqual(clean.homework, { id: 'h1', givenAt: NOW, days: 3, levelId: 1 });
  const round = JSON.parse(`{${extra}, "id": "r1", "answers": [{${extra}, "midi": 60}]}`);
  assert.deepEqual(cleanRound(round), { id: 'r1', answers: [{ midi: 60 }] });
  assert.equal({}.evil, undefined);
  assert.equal(clean.evil, undefined);
});

test('a student with gaps or damage becomes a complete one, and keeps what is good', () => {
  assert.deepEqual(cleanStudent(STUDENT), STUDENT);
  const bare = cleanStudent({ id: 's1', name: 'Anu' });
  assert.equal(isStudent(bare), true);
  assert.deepEqual([bare.openLevel, bare.stars, bare.homework, bare.coloursOff, bare.atHome, bare.pictures], [1, {}, null, false, false, []]);
  for (const field of Object.keys(STUDENT).filter(one => one !== 'id')) {
    for (const value of NASTY) {
      const clean = cleanStudent({ ...STUDENT, [field]: value });
      assert.equal(isStudent(clean, ANY_TIME), true, field);
      const { [field]: _, ...others } = clean;
      const { [field]: __, ...before } = STUDENT;
      assert.deepEqual(others, before, `${field} was damaged, the rest was fine`);
    }
  }
  assert.ok(AVATARS.some(({ id }) => id === cleanStudent({ ...STUDENT, avatar: 'dragon' }).avatar));
  assert.equal(cleanStudent({ ...STUDENT, openLevel: 99 }).openLevel, LEVELS.length, 'a level that is gone costs as little as possible');
  assert.deepEqual(cleanStudent({ ...STUDENT, stars: { 1: 3, 12: 3, 2: null } }).stars, { 1: 3 });
});
