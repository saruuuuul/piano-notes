import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../js/store/store.js';
import { LEVELS } from '../js/game/levels.js';
import { PICTURES } from '../js/ui/pictures.js';

const KEY = 'piano-notes';
const DEFAULT_SETTINGS = { input: 'screen', tuningCents: 0, scoreboardOff: false, lastCopyAt: null };

/** A pretend localStorage. `room` is how many characters fit in it, `text` is what it holds at first. */
function fakeStorage({ room = Infinity, text } = {}) {
  const items = new Map(text === undefined ? [] : [[KEY, text]]);
  return {
    room,
    getItem: key => items.get(key) ?? null,
    setItem(key, value) {
      if (value.length > this.room) throw new Error('QuotaExceededError');
      items.set(key, value);
    },
  };
}

const answers = Array.from({ length: 10 }, () => ({ midi: 60, cue: 'letter', clef: 'treble', ms: 900, misses: 0, hinted: false }));
let roundsMade = 0;
const round = extra => ({ id: `r${++roundsMade}`, studentId: 'guest', levelId: 1, startedAt: 1000, durationMs: 9000, input: 'screen', points: 100, stars: 2, answers, ...extra });

/** What a homework link tells about a student. */
const letter = extra => ({
  id: 'student-far', avatar: 'camel', openLevel: 3, coloursOff: false,
  homework: { id: 'homework-1', givenAt: Date.now(), days: 4, levelId: 3 }, ...extra,
});

/** A store with one student in it. */
async function storeWithStudent(storage = fakeStorage()) {
  const store = createStore(storage);
  const { student, pictures } = await store.addStudent({ name: 'Anu', avatar: 'horse' });
  return { store, storage, id: student.id, student, pictures };
}

/** The things every student must be able to do, whatever the storage is like. */
async function playWorks(store) {
  const { student, pictures } = await store.addStudent({ name: 'Bat', avatar: 'camel' });
  assert.equal(await store.checkPictures(student.id, pictures), true);
  const saved = await store.saveRound(round({ studentId: student.id }));
  assert.equal(saved.unlocked, 2);
  assert.equal((await store.listRounds(student.id)).length, 1);
  assert.equal((await store.listStudents()).find(one => one.id === student.id).openLevel, 2);
}

test('teacher PIN: set once, checked afterwards', async () => {
  const store = createStore(fakeStorage());
  assert.equal(await store.hasTeacher(), false);
  assert.equal(await store.checkTeacherPin('1234'), false);
  assert.equal(await store.checkTeacherPin(null), false);
  for (const bad of ['', '123', '12345', '12a4', ' 1234', undefined]) await assert.rejects(store.setTeacherPin(bad));
  assert.equal(await store.hasTeacher(), false);
  await store.setTeacherPin('0420');
  assert.equal(await store.hasTeacher(), true);
  assert.equal(await store.checkTeacherPin('0420'), true);
  assert.equal(await store.checkTeacherPin('420'), false);
  await assert.rejects(store.setTeacherPin('9999'));
  assert.equal(await store.checkTeacherPin('0420'), true);
});

test('a new student starts at level 1 without stars', async () => {
  const { student, pictures } = await storeWithStudent();
  const { id, createdAt, ...rest } = student;
  assert.ok(id && createdAt > 0);
  assert.deepEqual(rest, {
    name: 'Anu', avatar: 'horse', openLevel: 1, stars: {}, coloursOff: false, homework: null, atHome: false, locked: true,
  });
  assert.equal(pictures.length, 3);
});

test('names are trimmed, cut at 24 letters, and may not be empty', async () => {
  const store = createStore(fakeStorage());
  const nameOf = async name => (await store.addStudent({ name, avatar: 'horse' })).student.name;
  assert.equal(await nameOf('  Anu  '), 'Anu');
  assert.equal(await nameOf('x'.repeat(30)), 'x'.repeat(24));
  assert.equal(await nameOf('<b>Bob</b>'), '<b>Bob</b>');
  for (const empty of ['', '   ', undefined]) await assert.rejects(store.addStudent({ name: empty, avatar: 'horse' }));
  assert.equal((await store.listStudents()).length, 3);
});

test('students are listed by name', async () => {
  const store = createStore(fakeStorage());
  for (const name of ['Tuya', 'bold', 'Anu']) await store.addStudent({ name, avatar: 'horse' });
  assert.deepEqual((await store.listStudents()).map(student => student.name), ['Anu', 'bold', 'Tuya']);
});

test('picture passwords are three different known pictures and vary', async () => {
  const store = createStore(fakeStorage());
  const known = PICTURES.map(picture => picture.id);
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const { pictures } = await store.addStudent({ name: `s${i}`, avatar: 'horse' });
    assert.equal(new Set(pictures).size, 3);
    assert.ok(pictures.every(picture => known.includes(picture)));
    pictures.forEach(picture => seen.add(picture));
  }
  assert.equal(seen.size, known.length);
});

test('checkPictures wants the right pictures in the right order', async () => {
  const { store, id, pictures } = await storeWithStudent();
  assert.equal(await store.checkPictures(id, pictures), true);
  assert.equal(await store.checkPictures(id, [...pictures].reverse()), false);
  assert.equal(await store.checkPictures(id, pictures.slice(0, 2)), false);
  assert.equal(await store.checkPictures(id, []), false);
  assert.equal(await store.checkPictures('nobody', pictures), false);
});

test('new pictures replace the old ones', async () => {
  const { store, id, pictures } = await storeWithStudent();
  let fresh = pictures;
  while (fresh.join() === pictures.join()) fresh = await store.newPictures(id); // chance may repeat them
  assert.deepEqual(await store.getPictures(id), fresh);
  assert.equal(await store.checkPictures(id, pictures), false);
  assert.equal(await store.checkPictures(id, fresh), true);
  await assert.rejects(store.getPictures('nobody'));
});

test('the picture password never leaves through a student', async () => {
  const { store, id, student } = await storeWithStudent();
  const everyStudent = [
    student,
    ...await store.listStudents(),
    await store.updateStudent(id, { name: 'Anuka' }),
    (await store.saveRound(round({ studentId: id }))).student,
    (await store.addRounds(id, [round()])).student,
    await store.giveHomework(id, { levelId: 1, days: 3 }),
    await store.removeHomework(id),
    await store.addFromLetter(letter({ id }), 'Horse'),
  ];
  const allowed = ['atHome', 'avatar', 'coloursOff', 'createdAt', 'homework', 'id', 'locked', 'name', 'openLevel', 'stars'];
  for (const one of everyStudent) assert.deepEqual(Object.keys(one).sort(), allowed);
});

test('updateStudent changes what is given and nothing else', async () => {
  const { store, id, pictures } = await storeWithStudent();
  await store.saveRound(round({ studentId: id, stars: 3 }));
  const changed = await store.updateStudent(id, { avatar: 'camel', openLevel: 6, stars: {}, pictures: ['x'], id: 'hacked' });
  assert.deepEqual([changed.id, changed.name, changed.avatar, changed.openLevel, changed.stars], [id, 'Anu', 'camel', 6, { 1: 3 }]);
  assert.deepEqual(await store.getPictures(id), pictures);
  await assert.rejects(store.updateStudent(id, { name: ' ' }));
  for (const level of [0, 11, 2.5, NaN]) await assert.rejects(store.updateStudent(id, { openLevel: level }));
  await assert.rejects(store.updateStudent('nobody', { name: 'X' }));
  assert.deepEqual(await store.listStudents(), [changed]);
});

test('changing a student you were given does not change the store', async () => {
  const { store } = await storeWithStudent();
  const [student] = await store.listStudents();
  student.name = 'Changed';
  student.stars[1] = 3;
  assert.deepEqual((await store.listStudents())[0].stars, {});
  assert.equal((await store.listStudents())[0].name, 'Anu');
});

test('removing a student removes their rounds and nobody else\'s', async () => {
  const { store, id } = await storeWithStudent();
  const other = (await store.addStudent({ name: 'Bat', avatar: 'camel' })).student.id;
  await store.saveRound(round({ studentId: id }));
  await store.saveRound(round({ studentId: other }));
  await store.removeStudent(id);
  assert.deepEqual((await store.listStudents()).map(student => student.id), [other]);
  assert.deepEqual((await store.listRounds()).map(one => one.studentId), [other]);
  // A round that was still being played ends quietly.
  assert.deepEqual(await store.saveRound(round({ studentId: id })), { student: null, unlocked: null });
  assert.equal((await store.listRounds()).length, 1);
});

test('two stars on the highest open level open the next one', async () => {
  const { store, id } = await storeWithStudent();
  const play = async (levelId, stars) => {
    const { student, unlocked } = await store.saveRound(round({ studentId: id, levelId, stars }));
    return [unlocked, student.openLevel, student.stars];
  };
  assert.deepEqual(await play(1, 1), [null, 1, { 1: 1 }]);
  assert.deepEqual(await play(1, 3), [2, 2, { 1: 3 }]);
  assert.deepEqual(await play(1, 2), [null, 2, { 1: 3 }], 'an older level opens nothing and keeps its best stars');
  assert.deepEqual(await play(2, 2), [3, 3, { 1: 3, 2: 2 }]);
});

test('the last level has nothing left to open', async () => {
  const { store, id } = await storeWithStudent();
  const last = LEVELS.at(-1).id;
  await store.updateStudent(id, { openLevel: last });
  const { student, unlocked } = await store.saveRound(round({ studentId: id, levelId: last, stars: 3 }));
  assert.deepEqual([unlocked, student.openLevel], [null, last]);
});

test('a guest can play but nothing is saved', async () => {
  const { store } = await storeWithStudent();
  assert.deepEqual(await store.saveRound(round()), { student: null, unlocked: null });
  assert.deepEqual(await store.listRounds(), []);
});

test('rounds are listed oldest first, for one student or for all', async () => {
  const { store, id } = await storeWithStudent();
  const other = (await store.addStudent({ name: 'Bat', avatar: 'camel' })).student.id;
  await store.saveRound(round({ studentId: id, startedAt: 300 }));
  await store.saveRound(round({ studentId: other, startedAt: 200 }));
  await store.saveRound(round({ studentId: id, startedAt: 100 }));
  assert.deepEqual((await store.listRounds()).map(one => one.startedAt), [100, 200, 300]);
  assert.deepEqual((await store.listRounds(id)).map(one => one.startedAt), [100, 300]);
  assert.deepEqual((await store.listRounds(id))[0].answers, answers);
});

test('settings have defaults and keep what is not changed', async () => {
  const store = createStore(fakeStorage());
  assert.deepEqual(await store.getSettings(), DEFAULT_SETTINGS);
  await store.saveSettings({ input: 'mic' });
  const both = { ...DEFAULT_SETTINGS, input: 'mic', tuningCents: -12 };
  assert.deepEqual(await store.saveSettings({ tuningCents: -12 }), both);
  assert.deepEqual(await store.getSettings(), both);
  assert.deepEqual(await store.saveSettings({ scoreboardOff: true }), { ...both, scoreboardOff: true });
});

test('everything is still there after closing the page', async () => {
  const { store, storage, id, pictures } = await storeWithStudent();
  assert.equal(store.persistent, true);
  await store.setTeacherPin('1234');
  await store.saveRound(round({ studentId: id }));
  await store.saveSettings({ input: 'midi' });
  const later = createStore(storage);
  assert.equal(await later.checkTeacherPin('1234'), true);
  assert.equal(await later.checkPictures(id, pictures), true);
  assert.equal((await later.listStudents())[0].openLevel, 2);
  assert.equal((await later.listRounds(id)).length, 1);
  assert.equal((await later.getSettings()).input, 'midi');
});

test('two open tabs do not wipe out each other\'s work', async () => {
  const storage = fakeStorage();
  const [teacherTab, studentTab] = [createStore(storage), createStore(storage)];
  const { student } = await teacherTab.addStudent({ name: 'Anu', avatar: 'horse' });
  await studentTab.saveRound(round({ studentId: student.id }));
  await teacherTab.addStudent({ name: 'Bat', avatar: 'camel' });
  assert.equal((await studentTab.listStudents()).length, 2);
  assert.equal((await teacherTab.listRounds()).length, 1);
});

test('a new store knows that it can save before it has saved anything', () => {
  assert.equal(createStore(fakeStorage()).persistent, true);
});

test('storage that is missing, or that throws at every touch, is replaced by memory', async () => {
  const angry = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); } };
  for (const storage of [null, angry]) {
    const store = createStore(storage);
    assert.equal(store.persistent, false);
    await playWorks(store);
    assert.equal(store.persistent, false);
  }
});

test('a browser that forbids even looking at localStorage does not break the app', async () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try {
    const store = createStore();
    assert.equal(store.persistent, false);
    await playWorks(store);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  }
});

test('storage that is full: the student plays on, and saving resumes when there is room', async () => {
  const { store, storage, id } = await storeWithStudent();
  storage.room = 0;
  await store.saveRound(round({ studentId: id }));
  assert.equal(store.persistent, false);
  await playWorks(store);
  assert.deepEqual((await store.listRounds(id))[0].answers, answers, 'nothing is lost while the page is open');
  assert.equal((await createStore(storage).listRounds()).length, 0);

  storage.room = Infinity;
  await store.saveSettings({ input: 'midi' });
  assert.equal(store.persistent, true);
  assert.equal((await store.getSettings()).input, 'midi');
  assert.equal((await createStore(storage).listRounds()).length, 2);
});

test('when the storage fills up, old details make room and points and stars stay', async () => {
  const { store, storage, id } = await storeWithStudent(fakeStorage({ room: 20_000 }));
  for (let i = 0; i < 40; i++) await store.saveRound(round({ id: `r${i}`, studentId: id, startedAt: i }));
  assert.equal(store.persistent, true);
  const rounds = await createStore(storage).listRounds(id);
  assert.equal(rounds.length, 40);
  assert.ok(rounds.every(one => one.points === 100 && one.stars === 2 && one.durationMs === 9000));
  assert.equal(rounds[0].answers.length, 0);
  assert.equal(rounds.at(-1).answers.length, 10);
});

test('corrupt or strange saved data never stops the app', async () => {
  const strange = [
    '', '{"students": [', 'undefined', 'null', '42', '"text"', '[]', '{}',
    '{"students": 5, "rounds": {}, "settings": null}',
    '{"students": [null, 7, {}, {"id": "x"}], "rounds": [null, {}, {"studentId": "x"}]}',
  ];
  for (const text of strange) {
    const store = createStore(fakeStorage({ text }));
    assert.equal(store.persistent, true, text);
    assert.deepEqual(await store.listStudents(), [], text);
    assert.deepEqual(await store.listRounds(), [], text);
    assert.deepEqual(await store.getSettings(), DEFAULT_SETTINGS, text);
    assert.equal(await store.hasTeacher(), false, text);
    await playWorks(store);
  }
});

test('a damaged student is repaired, not thrown away', async () => {
  const store = createStore(fakeStorage({ text: '{"students": [{"id": "x", "name": "Anu"}]}' }));
  const [student] = await store.listStudents();
  assert.deepEqual([student.name, student.openLevel, student.stars], ['Anu', 1, {}]);
  assert.equal(student.locked, false, 'without pictures there is nothing to ask for');
  assert.equal(await store.checkPictures('x', []), false);
  const pictures = await store.newPictures('x');
  assert.equal(await store.checkPictures('x', pictures), true);
  assert.equal((await store.listStudents())[0].locked, true);
});

test('saved values that would stop a screen are replaced by safe ones', async () => {
  const student = { id: 'x', name: 'Anu', avatar: 'dragon', openLevel: 99, stars: { 1: 3, 50: 2 }, homework: { id: 'h', days: 9 } };
  const store = createStore(fakeStorage({ text: JSON.stringify({ students: [student], settings: { input: 'drum', tuningCents: 'a' } }) }));
  const [repaired] = await store.listStudents();
  assert.notEqual(repaired.avatar, 'dragon');
  assert.deepEqual([repaired.openLevel, repaired.stars, repaired.homework], [LEVELS.length, { 1: 3 }, null]);
  assert.deepEqual(await store.getSettings(), DEFAULT_SETTINGS);
});

// ---------------------------------------------------------------- data of the first version

// The code of the first version wrote this file: two students and five rounds. Its storage was full
// once, so three rounds have lost their details.
const FIRST_VERSION = readFileSync(new URL('./saved-by-first-version.json', import.meta.url), 'utf8');

test('what the first version saved is all there, and gets the new fields', async () => {
  const before = JSON.parse(FIRST_VERSION);
  const storage = fakeStorage({ text: FIRST_VERSION });
  const store = createStore(storage);
  assert.equal(storage.getItem(KEY), FIRST_VERSION, 'looking changes nothing');
  assert.equal(await store.checkTeacherPin(before.teacherPin), true);
  assert.deepEqual(await store.getSettings(), { ...DEFAULT_SETTINGS, input: 'mic', tuningCents: -12 });
  assert.deepEqual(await store.listRounds(), before.rounds);

  const students = await store.listStudents();
  for (const { pictures, ...old } of before.students) {
    const student = students.find(one => one.id === old.id);
    assert.deepEqual(student, { ...old, coloursOff: false, homework: null, atHome: false, locked: true });
    assert.equal(await store.checkPictures(old.id, pictures), true);
  }
});

test('students of the first version can play on, and fit into a copy', async () => {
  const store = createStore(fakeStorage({ text: FIRST_VERSION }));
  const anu = (await store.listStudents()).find(one => one.name === 'Anu');
  assert.equal((await store.saveRound(round({ studentId: anu.id, levelId: 3 }))).unlocked, 4);
  assert.equal((await store.giveHomework(anu.id, { levelId: 2, days: 3 })).homework.levelId, 2);
  const rounds = JSON.parse(FIRST_VERSION).rounds.length;
  const { students, rounds: copied } = await store.readCopy(await store.makeCopy());
  assert.deepEqual([students, copied], [2, rounds], 'the round from 1970 in this test is the only one left out');
});

// ---------------------------------------------------------------- unfinished rounds, and the same round again

test('an unfinished round is saved, but gives no stars and opens nothing', async () => {
  const { store, id } = await storeWithStudent();
  const { student, unlocked } = await store.saveRound(round({ studentId: id, unfinished: true, points: 0, stars: 0 }));
  assert.deepEqual([student.stars, student.openLevel, unlocked], [{}, 1, null]);
  assert.equal((await store.listRounds(id))[0].unfinished, true);
});

test('chosen notes give no stars for a level', async () => {
  const { store, id } = await storeWithStudent();
  const { student, unlocked } = await store.saveRound(round({ studentId: id, levelId: null, homeworkId: 'h1', stars: 3 }));
  assert.deepEqual([student.stars, student.openLevel, unlocked], [{}, 1, null]);
  assert.equal((await store.listRounds(id))[0].homeworkId, 'h1');
});

test('the same round again takes the place of the first one', async () => {
  const { store, id } = await storeWithStudent();
  const half = round({ studentId: id, unfinished: true, points: 0, stars: 0, answers: answers.slice(0, 3) });
  const later = { ...half, answers: answers.slice(0, 5) };
  const { unfinished, ...finished } = { ...half, points: 100, stars: 2, answers };
  await store.saveRound(half);
  await store.saveRound(later);
  assert.deepEqual(await store.listRounds(id), [later]);
  assert.equal((await store.saveRound(finished)).unlocked, 2);
  assert.deepEqual(await store.listRounds(id), [finished]);
  // The page closes right after the end and saves once more what it had.
  assert.equal((await store.saveRound(later)).student.openLevel, 2);
  assert.deepEqual(await store.listRounds(id), [finished], 'half a round never wipes out a whole one');
  assert.equal((await store.saveRound(finished)).unlocked, null, 'nothing opens twice');
  assert.equal((await store.listRounds()).length, 1);
});

test('a round is in the storage as soon as saveRound returns, without waiting', async () => {
  const { store, storage, id } = await storeWithStudent();
  store.saveRound(round({ studentId: id })); // no await: the page is closing
  assert.equal(JSON.parse(storage.getItem(KEY)).rounds.length, 1);
});

test('when room is needed, the oldest rounds lose their details, also if they came last', async () => {
  const { store, storage, id } = await storeWithStudent();
  for (const startedAt of [500, 600, 700, 100, 200]) await store.saveRound(round({ studentId: id, startedAt }));
  storage.room = storage.getItem(KEY).length;
  await store.saveRound(round({ studentId: id, startedAt: 800 }));
  assert.deepEqual((await store.listRounds(id)).map(one => one.answers.length), [0, 0, 0, 10, 10, 10]);
});

// ---------------------------------------------------------------- homework

test('homework: a level or chosen notes, one at a time, and the teacher can take it back', async () => {
  const { store, id } = await storeWithStudent();
  const before = Date.now();
  const { homework: first } = await store.giveHomework(id, { levelId: 4, days: 4 });
  assert.deepEqual([first.levelId, first.days, 'notes' in first], [4, 4, false]);
  assert.ok(first.givenAt >= before && first.givenAt <= Date.now());
  const { homework: second } = await store.giveHomework(id, { notes: [67, 60, 67, 65], days: 3 });
  assert.deepEqual([second.notes, second.days, 'levelId' in second], [[60, 65, 67], 3, false], 'in order, each note once');
  assert.notEqual(second.id, first.id);
  assert.deepEqual((await store.listStudents())[0].homework, second);
  assert.equal((await store.removeHomework(id)).homework, null);
  assert.equal((await store.listStudents())[0].homework, null);
});

test('the store remembers that homework went home, until there is new homework', async () => {
  const { store, id } = await storeWithStudent();
  assert.equal((await store.markSentHome(id)).homework, null, 'without homework nothing happens');
  const { homework } = await store.giveHomework(id, { levelId: 1, days: 3 });
  assert.equal('sentHome' in homework, false);
  assert.deepEqual((await store.markSentHome(id)).homework, { ...homework, sentHome: true });
  assert.equal((await store.listStudents())[0].homework.sentHome, true, 'also after reading it again');
  assert.equal('sentHome' in (await store.giveHomework(id, { levelId: 1, days: 3 })).homework, false);
  await assert.rejects(store.markSentHome('nobody'));
});

test('homework that nobody could play is refused, and the old one stays', async () => {
  const { store, id } = await storeWithStudent();
  const { homework } = await store.giveHomework(id, { levelId: 1, days: 5 });
  const wrong = [
    { levelId: 1 }, { levelId: 1, days: 2 }, { levelId: 1, days: 6 }, { levelId: 1, days: '4' },
    { days: 4 }, { levelId: 11, days: 4 }, { levelId: 0, days: 4 }, { levelId: 1, notes: [60, 62], days: 4 },
    { notes: [], days: 4 }, { notes: [60], days: 4 }, { notes: [60, 72], days: 4 }, { notes: [60, 200], days: 4 }, { notes: 60, days: 4 },
  ];
  for (const one of wrong) await assert.rejects(store.giveHomework(id, one), JSON.stringify(one));
  await assert.rejects(store.giveHomework('nobody', { levelId: 1, days: 4 }));
  await assert.rejects(store.removeHomework('nobody'));
  assert.deepEqual((await store.listStudents())[0].homework, homework);
});

test('the teacher can switch the colours off and on for one student', async () => {
  const { store, id } = await storeWithStudent();
  assert.equal((await store.updateStudent(id, { coloursOff: true })).coloursOff, true);
  assert.equal((await store.updateStudent(id, { name: 'Anuka' })).coloursOff, true);
  assert.equal((await store.updateStudent(id, { coloursOff: false })).coloursOff, false);
});

// ---------------------------------------------------------------- homework that came by link

test('the first homework link makes a student without a password', async () => {
  const store = createStore(fakeStorage());
  const student = await store.addFromLetter(letter(), 'Horse');
  assert.deepEqual(
    [student.id, student.name, student.avatar, student.openLevel, student.atHome, student.locked, student.stars],
    ['student-far', 'Horse', 'camel', 3, true, false, {}]);
  assert.equal(student.homework.levelId, 3);
  assert.deepEqual(await store.listStudents(), [student]);
});

test('a later link updates the same student and takes nothing away', async () => {
  const store = createStore(fakeStorage());
  await store.addFromLetter(letter(), 'Horse');
  await store.updateStudent('student-far', { name: 'Bat', openLevel: 6 });
  await store.saveRound(round({ studentId: 'student-far', levelId: 2, stars: 3 }));
  const homework = { id: 'homework-2', givenAt: Date.now() + 1000, days: 3, notes: [60, 62] };
  const student = await store.addFromLetter(letter({ avatar: 'horse', openLevel: 4, coloursOff: true, homework }), 'Horse');
  assert.equal((await store.listStudents()).length, 1);
  assert.deepEqual(
    [student.name, student.avatar, student.openLevel, student.coloursOff, student.stars, student.homework],
    ['Bat', 'horse', 6, true, { 2: 3 }, homework]);
  assert.equal((await store.addFromLetter(letter({ openLevel: 8, homework }), 'Horse')).openLevel, 8);
});

test('a link of an earlier week does not bring its homework back', async () => {
  const store = createStore(fakeStorage());
  const lastWeek = letter({ homework: { id: 'homework-0', givenAt: Date.now() - 7 * 86_400_000, days: 5, levelId: 1 } });
  await store.addFromLetter(lastWeek, 'Horse');
  await store.addFromLetter(letter({ avatar: 'horse' }), 'Horse');
  const student = await store.addFromLetter(lastWeek, 'Horse');
  assert.deepEqual([student.homework.id, student.avatar], ['homework-1', 'horse']);
});

test('the link on the teacher\'s own device keeps the name, the password and the place', async () => {
  const { store, id, pictures } = await storeWithStudent();
  const student = await store.addFromLetter(letter({ id }), 'Horse');
  assert.deepEqual([student.name, student.atHome, student.locked], ['Anu', false, true]);
  assert.deepEqual(await store.getPictures(id), pictures);
});

test('a damaged link saves nothing', async () => {
  const storage = fakeStorage();
  const store = createStore(storage);
  const before = storage.getItem(KEY);
  const wrong = [
    null, {}, letter({ id: 'guest' }), letter({ avatar: 'dragon' }), letter({ openLevel: 11 }), letter({ homework: undefined }),
    letter({ homework: { id: 'h', givenAt: Date.now(), days: 4, levelId: 99 } }),
    letter({ homework: { id: 'h', givenAt: Date.now() + 9 * 86_400_000, days: 4, levelId: 1 } }),
  ];
  for (const one of wrong) await assert.rejects(store.addFromLetter(one, 'Horse'), JSON.stringify(one));
  await assert.rejects(store.addFromLetter(letter(), ' '));
  assert.equal(storage.getItem(KEY), before);
});

// ---------------------------------------------------------------- results that came by link

test('results by link: oldest first, by the normal rules, and the same link twice adds nothing', async () => {
  const { store, storage, id } = await storeWithStudent();
  const played = [
    round({ levelId: 2, stars: 3, startedAt: 3000 }), // only counts for opening if level 1 comes first
    round({ levelId: 1, stars: 2, startedAt: 1000 }),
    round({ levelId: null, homeworkId: 'h1', stars: 3, startedAt: 2000 }),
    round({ levelId: 3, stars: 0, points: 0, unfinished: true, startedAt: 4000 }),
  ];
  const { student, added } = await store.addRounds(id, played);
  assert.deepEqual([added, student.openLevel, student.stars], [4, 3, { 1: 2, 2: 3 }]);
  assert.deepEqual((await store.listRounds(id)).map(one => one.startedAt), [1000, 2000, 3000, 4000]);
  const before = storage.getItem(KEY);
  assert.equal((await store.addRounds(id, played)).added, 0);
  assert.equal(storage.getItem(KEY), before);
});

test('results by link: only the rounds that are not here yet are shown to the teacher', async () => {
  const { store, id } = await storeWithStudent();
  const [first, second, half] = [round(), round(), round({ stars: 0, points: 0, unfinished: true })];
  await store.addRounds(id, [first, half]);
  const { unfinished, ...whole } = { ...half, stars: 2 };
  assert.deepEqual(await store.onlyNew(id, [first, second, half]), [second]);
  assert.deepEqual(await store.onlyNew(id, [first, second, whole]), [second, whole]);
});

test('results by link: the open level follows the child, but never goes down', async () => {
  const { store, id } = await storeWithStudent();
  // The round that opened level 5 is not among them, because only the newest forty travel.
  const played = [round({ levelId: 3, stars: 1 })];
  assert.equal((await store.addRounds(id, played, 5)).student.openLevel, 5);
  assert.equal((await store.addRounds(id, [round({ levelId: 3, stars: 1 })], 2)).student.openLevel, 5);
  await store.updateStudent(id, { openLevel: 4 });
  assert.equal((await store.addRounds(id, played, 5)).student.openLevel, 4, 'the same link again brings nothing new');
});

test('results by link: a round that has been finished since then is news', async () => {
  const { store, id } = await storeWithStudent();
  const half = round({ stars: 0, points: 0, unfinished: true });
  const { unfinished, ...whole } = { ...half, stars: 2, points: 100 };
  assert.equal((await store.addRounds(id, [half])).added, 1);
  assert.equal((await store.addRounds(id, [whole])).added, 1);
  assert.equal((await store.addRounds(id, [half])).added, 0);
  assert.deepEqual(await store.listRounds(id), [{ ...whole, studentId: id }]);
});

test('results by link never touch another student', async () => {
  const { store, id } = await storeWithStudent();
  const other = (await store.addStudent({ name: 'Bat', avatar: 'camel' })).student;
  const theirs = round({ studentId: other.id, stars: 0, points: 0, unfinished: true });
  await store.saveRound(theirs);
  const { unfinished, ...stolen } = { ...theirs, stars: 3, points: 100 };
  const { added } = await store.addRounds(id, [stolen, round({ studentId: other.id })]);
  assert.equal(added, 1, 'the id of a round of somebody else is taken');
  assert.deepEqual(await store.listRounds(other.id), [theirs]);
  assert.equal((await store.listStudents()).find(one => one.id === other.id).openLevel, 1);
  await assert.rejects(store.addRounds('nobody', [round()]));
});

// ---------------------------------------------------------------- the backup copy

/** Everything a teacher can see, to compare two devices. */
async function everything(store) {
  const students = await store.listStudents();
  return {
    students,
    pictures: await Promise.all(students.map(({ id }) => store.getPictures(id))),
    rounds: await store.listRounds(),
    settings: await store.getSettings(),
  };
}

/** A class with two students, homework, four rounds, settings and a PIN. */
async function busyClass() {
  const storage = fakeStorage();
  const store = createStore(storage);
  await store.setTeacherPin('0420');
  await store.saveSettings({ input: 'bluetooth', tuningCents: -7, scoreboardOff: true });
  const anu = (await store.addStudent({ name: 'Өнөржаргал <b>', avatar: 'horse' })).student.id;
  const bat = (await store.addStudent({ name: 'Bat', avatar: 'camel' })).student.id;
  await store.giveHomework(anu, { notes: [60, 65], days: 5 });
  await store.updateStudent(bat, { coloursOff: true });
  await store.addFromLetter(letter(), 'Camel');
  const now = Date.now();
  await store.saveRound(round({ studentId: anu, stars: 3, startedAt: now - 5000 }));
  await store.saveRound(round({ studentId: anu, levelId: null, homeworkId: 'h1', startedAt: now - 4000 }));
  await store.saveRound(round({ studentId: bat, unfinished: true, stars: 0, points: 0, startedAt: now - 3000 }));
  const answer = { ...answers[0], cue: 'sheet', tint: true, played: 65, prefer: 'sharp' };
  await store.saveRound(round({ studentId: 'student-far', levelId: 3, answers: [answer], startedAt: now - 2000 }));
  return { store, storage, anu };
}

const refusedFor = reason => error => error instanceof Error && error.reason === reason;

test('save a copy, empty the storage, open the copy: everybody is back', async () => {
  const { store } = await busyClass();
  const text = await store.makeCopy();
  const before = await everything(store);
  assert.equal(before.students.length, 3);
  assert.equal(before.rounds.length, 4);

  const storage = fakeStorage(); // emptied
  const fresh = createStore(storage);
  await fresh.setTeacherPin('1111');
  const { savedAt, ...found } = await fresh.readCopy(text);
  assert.deepEqual(found, { students: 3, rounds: 4, lost: 0 });
  assert.deepEqual(await fresh.listStudents(), [], 'reading only looks');
  await fresh.openCopy(text);
  assert.deepEqual(await everything(fresh), before);
  assert.equal(before.settings.lastCopyAt, savedAt);
  assert.deepEqual(await everything(createStore(storage)), before, 'also after closing the page');
  assert.equal(await fresh.checkTeacherPin('1111'), true, 'the PIN of this device stays');
  assert.equal(await fresh.checkTeacherPin('0420'), false);
});

test('a copy says that it is private, and holds no PIN', async () => {
  const { store } = await busyClass();
  const before = Date.now();
  const text = await store.makeCopy();
  const copy = JSON.parse(text);
  assert.deepEqual(Object.keys(copy), ['note', 'app', 'version', 'savedAt', 'students', 'rounds', 'settings']);
  assert.ok(copy.note.length > 20);
  assert.deepEqual([copy.app, copy.version], ['piano-notes', 1]);
  assert.ok(copy.savedAt >= before && copy.savedAt <= Date.now());
  assert.doesNotMatch(text, /teacherPin|0420/);
  assert.equal((await store.getSettings()).lastCopyAt, copy.savedAt);
});

test('opening a copy replaces everything that is here', async () => {
  const { store } = await busyClass();
  const text = await store.makeCopy();
  const before = await everything(store);
  await store.addStudent({ name: 'New', avatar: 'horse' });
  await store.removeStudent(before.students[0].id);
  await store.saveSettings({ input: 'mic' });
  await store.openCopy(text);
  assert.deepEqual(await everything(store), before);
  assert.equal(await store.checkTeacherPin('0420'), true);
});

test('after opening a copy, the last copy is the one that was opened', async () => {
  const { store } = await busyClass();
  const copy = JSON.parse(await store.makeCopy());
  const lastWeek = copy.savedAt - 7 * 86_400_000;
  await store.openCopy(JSON.stringify({ ...copy, savedAt: lastWeek }));
  assert.equal((await store.getSettings()).lastCopyAt, lastWeek);
});

test('looking into a copy tells how many rounds here are not in it, also old ones that came by link later', async () => {
  const { store, anu } = await busyClass();
  const text = await store.makeCopy();
  assert.equal((await store.readCopy(text)).lost, 0);
  const lastWeek = Date.now() - 7 * 86_400_000;
  await store.addRounds(anu, [round({ startedAt: lastWeek }), round({ startedAt: lastWeek + 1 })]);
  assert.equal((await store.readCopy(text)).lost, 2);
});

test('an empty class can be copied too', async () => {
  const store = createStore(fakeStorage());
  const text = await store.makeCopy();
  const { savedAt, ...found } = await store.readCopy(text);
  assert.deepEqual(found, { students: 0, rounds: 0, lost: 0 });
  await store.openCopy(text);
  assert.equal(await store.hasTeacher(), false, 'without a PIN here there is none afterwards');
});

test('damaged rounds on the device are left out, so the copy can always be opened', async () => {
  const { store, storage } = await busyClass();
  const data = JSON.parse(storage.getItem(KEY));
  const good = data.rounds[0];
  data.rounds.push({ ...good }, { ...good, id: 'x1', levelId: 77 }, { ...good, id: 'x2', studentId: 'gone' }, { studentId: good.studentId, answers: [] });
  storage.setItem(KEY, JSON.stringify(data));
  const text = await store.makeCopy();
  assert.equal((await store.readCopy(text)).rounds, 4);
});

test('a tablet whose clock was wrong can still save and open copies', async () => {
  const { store, anu } = await busyClass();
  await store.saveRound(round({ studentId: anu, startedAt: Date.now() + 60 * 86_400_000 }));
  assert.equal((await store.readCopy(await store.makeCopy())).rounds, 5);
});

/** Try to open this text, on a normal device, on a full one, and on one that saves nothing. */
async function assertRefused(text, reason, name) {
  const { store, storage } = await busyClass();
  const before = { text: storage.getItem(KEY), seen: await everything(store) };
  for (const room of [Infinity, 0]) {
    storage.room = room;
    await assert.rejects(store.openCopy(text), refusedFor(reason), name);
    if (reason !== 'does-not-fit') await assert.rejects(store.readCopy(text), refusedFor(reason), name);
    assert.equal(storage.getItem(KEY), before.text, `${name}: byte for byte the same`);
    assert.deepEqual(await everything(store), before.seen, name);
    assert.equal(store.persistent, true, 'and the page still knows that the old data is safe');
  }
}

test('what is not a copy is refused, and nothing changes', async () => {
  const { store } = await busyClass();
  const good = JSON.parse(await store.makeCopy());
  const [student] = good.students;
  const [first] = good.rounds;
  const changed = patch => JSON.stringify({ ...good, ...patch });
  const oneStudent = patch => changed({ students: [{ ...student, ...patch }], rounds: [] });
  const oneRound = patch => changed({ rounds: [{ ...first, ...patch }] });
  await store.openCopy(oneStudent({})); // these helpers make copies that open, unless the patch is bad
  await store.openCopy(oneRound({}));

  const text = JSON.stringify(good);
  const wrong = {
    'nothing': '', 'no text': undefined, 'null': null, 'a file object': {}, 'a photo': '\u0089PNG\r\n', 'json null': 'null', 'a number': '7', 'a list': '[]',
    'another app': '{"app":"other","version":1}', 'half a copy': text.slice(0, text.length / 2), 'one letter less': text.slice(0, -1),
    'the storage itself': JSON.stringify({ teacherPin: '1234', students: good.students, rounds: good.rounds }),
    'deep nesting': '['.repeat(1_000_000), 'far too long': `${text}${' '.repeat(10_000_000)}`,
    'version 0': changed({ version: 0 }), 'version "1"': changed({ version: '1' }), 'no version': changed({ version: undefined }),
    'no date': changed({ savedAt: undefined }), 'a date as text': changed({ savedAt: '2026-01-01' }), 'an impossible date': changed({ savedAt: 9e15 }),
    'no students': changed({ students: undefined }), 'students as object': changed({ students: { length: 1 } }), 'a student is null': changed({ students: [null] }),
    'no rounds': changed({ rounds: null }), 'a round is a list': changed({ rounds: [[]] }), 'no settings': changed({ settings: undefined }),
    'unknown input': changed({ settings: { ...good.settings, input: 'drum' } }),
    'the same student twice': changed({ students: [...good.students, student] }), 'the same round twice': changed({ rounds: [first, first] }),
    'without a name': oneStudent({ name: undefined }), 'an empty name': oneStudent({ name: ' ' }), 'a name as list': oneStudent({ name: ['Anu'] }),
    'a very long name': oneStudent({ name: 'x'.repeat(100_000) }), 'unknown animal': oneStudent({ avatar: 'dragon' }),
    'an animal called __proto__': oneStudent({ avatar: '__proto__' }), 'the guest': oneStudent({ id: 'guest' }), 'stars as list': oneStudent({ stars: [1, 2] }),
    'unknown pictures': oneStudent({ pictures: ['a', 'b', 'c'] }), 'no pictures': oneStudent({ pictures: undefined }), 'level 11': oneStudent({ openLevel: 11 }),
    'homework for 9 days': oneStudent({ homework: { id: 'h', givenAt: good.savedAt, days: 9, levelId: 1 } }),
    'a round of nobody': oneRound({ studentId: 'student-x' }), 'a round on level 0': oneRound({ levelId: 0 }), 'a round in 1970': oneRound({ startedAt: 5 }),
    'a million answers': oneRound({ answers: Array(1_000_000).fill(0) }), 'an answer is null': oneRound({ answers: [null] }),
  };
  for (const [name, one] of Object.entries(wrong)) await assertRefused(one, 'not-a-copy', name);
});

test('a copy from a newer version is refused, whatever else is in it', async () => {
  await assertRefused('{"app":"piano-notes","version":2}', 'too-new', 'version 2');
});

test('a copy that does not fit is refused, and nothing changes', async () => {
  const { store, storage } = await busyClass();
  const text = await store.makeCopy();
  await store.addStudent({ name: 'New', avatar: 'horse' });
  const before = { text: storage.getItem(KEY), seen: await everything(store) };
  storage.room = 500;
  await assert.rejects(store.openCopy(text), refusedFor('does-not-fit'));
  assert.equal(storage.getItem(KEY), before.text);
  assert.deepEqual(await everything(store), before.seen);
  assert.equal(store.persistent, true);
  await assert.rejects(createStore(null).openCopy(text), refusedFor('does-not-fit'), 'a device that keeps nothing says so');
});

test('unknown things in a copy are left behind', async () => {
  const { store } = await busyClass();
  const good = JSON.parse(await store.makeCopy());
  const evil = '{"evil":1,"__proto__":{"evil":1},';
  const text = JSON.stringify({ ...good, teacherPin: '9999' }).replaceAll('{', evil).replaceAll(',}', '}');
  // The stars are a table of levels, so nothing extra may stand there at all.
  await assert.rejects(store.openCopy(text), refusedFor('not-a-copy'));
  const { storage } = await busyClass();
  const target = createStore(storage);
  await target.openCopy(text.replaceAll(/"stars":\{"evil":1,"__proto__":\{"evil":1\},?/g, '"stars":{'));
  assert.doesNotMatch(storage.getItem(KEY), /evil|__proto__|9999|"note"/);
  assert.equal({}.evil, undefined);
  assert.equal(await target.checkTeacherPin('0420'), true);
  assert.equal((await target.listStudents()).length, 3);
});

test('a copy that is damaged anywhere either opens completely or is refused', async () => {
  const { store } = await busyClass();
  const text = await store.makeCopy();
  const target = createStore(fakeStorage());
  for (let place = 0; place < text.length; place += 7) {
    const damaged = `${text.slice(0, place)}${'0"}]x-'[place % 6]}${text.slice(place + 1)}`;
    try {
      await target.openCopy(damaged);
    } catch (error) {
      assert.ok(['not-a-copy', 'too-new'].includes(error.reason), `${place}: ${error}`);
      continue;
    }
    // Only the content of a value changed, such as one letter of a name. Everything still works.
    const { students, rounds } = await everything(target);
    assert.deepEqual([students.length, rounds.length], [3, 4], `place ${place}`);
    assert.deepEqual(await target.readCopy(await target.makeCopy()).then(found => found.rounds), 4);
  }
});

test('while the storage is full the newest data is only in memory, and a copy still has it', async () => {
  const { store, storage, anu } = await busyClass();
  storage.room = 0;
  await store.saveRound(round({ studentId: anu, startedAt: Date.now() }));
  assert.equal(store.persistent, false);
  const text = await store.makeCopy();
  assert.equal((await store.readCopy(text)).rounds, 5);
  assert.deepEqual(JSON.parse(text).rounds.at(-1).answers, answers);
  storage.room = Infinity;
  await store.openCopy(text);
  assert.equal(store.persistent, true);
  assert.equal((await createStore(storage).listRounds()).length, 5);
});
