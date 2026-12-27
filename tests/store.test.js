import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store/store.js';
import { LEVELS } from '../js/game/levels.js';
import { PICTURES } from '../js/ui/pictures.js';

const KEY = 'piano-notes';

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
const round = extra => ({ id: 'r1', studentId: 'guest', levelId: 1, startedAt: 1000, durationMs: 9000, input: 'screen', points: 100, stars: 2, bestStreak: 8, answers, ...extra });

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
  assert.deepEqual(rest, { name: 'Anu', avatar: 'horse', openLevel: 1, stars: {} });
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
  ];
  const allowed = ['avatar', 'createdAt', 'id', 'name', 'openLevel', 'stars'];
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
  assert.deepEqual(await store.getSettings(), { input: 'screen', tuningCents: 0 });
  await store.saveSettings({ input: 'mic' });
  assert.deepEqual(await store.saveSettings({ tuningCents: -12 }), { input: 'mic', tuningCents: -12 });
  assert.deepEqual(await store.getSettings(), { input: 'mic', tuningCents: -12 });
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
    assert.deepEqual(await store.getSettings(), { input: 'screen', tuningCents: 0 }, text);
    assert.equal(await store.hasTeacher(), false, text);
    await playWorks(store);
  }
});

test('a damaged student is repaired, not thrown away', async () => {
  const store = createStore(fakeStorage({ text: '{"students": [{"id": "x", "name": "Anu"}]}' }));
  const [student] = await store.listStudents();
  assert.deepEqual([student.name, student.openLevel, student.stars], ['Anu', 1, {}]);
  assert.equal(await store.checkPictures('x', []), false);
  const pictures = await store.newPictures('x');
  assert.equal(await store.checkPictures('x', pictures), true);
});
