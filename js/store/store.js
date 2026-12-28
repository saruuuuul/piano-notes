// Where students, finished rounds and settings are kept.
//
// HONEST LIMITS, good to know before you trust it with a whole class:
//   - Everything lives in ONE browser on ONE device. Another tablet knows nothing about it.
//   - "Clear browsing data" deletes it. Safari may also delete it by itself when nobody has used the
//     site for about a week, unless the app was added to the home screen.
//   - The teacher PIN and the picture passwords keep children out, not attackers. Anybody who can
//     open the browser's developer tools can read them. Never use a PIN that matters elsewhere.
//
// MOVING TO THE CLOUD LATER: the file has three parts.
//   1. the rules     what counts as a name, which level opens next. They stay as they are.
//   2. createStore   the methods the screens use. Write a second version of these that talks to the
//                    database. They are async already, so no screen has to change.
//   3. the drawer    the only part that knows about localStorage. It is not needed any more then.

import { LEVELS, levelById } from '../game/levels.js';
import { PICTURES } from '../ui/pictures.js';

// ---------------------------------------------------------------- 1. the rules

const LONGEST_NAME = 24;
const PASSWORD_LENGTH = 3;
const STARS_TO_OPEN_NEXT = 2;

const newId = () => `student-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function cleanName(name) {
  const letters = [...String(name ?? '').trim()]; // [...text] never cuts one letter in half
  if (letters.length === 0) throw new Error('A student needs a name.');
  return letters.slice(0, LONGEST_NAME).join('').trim();
}

/** Three different pictures. The student taps them in this order. */
function randomPictures() {
  const left = PICTURES.map(picture => picture.id);
  return Array.from({ length: PASSWORD_LENGTH }, () =>
    left.splice(Math.floor(Math.random() * left.length), 1)[0]);
}

/** The student as the screens may see them: everything except the picture password. */
const withoutPictures = ({ pictures, ...student }) => student;

/** Write the result of a round into the student. Returns the level this opened, or null. */
function giveStars(student, { levelId, stars }) {
  student.stars[levelId] = Math.max(stars, student.stars[levelId] ?? 0);
  const next = levelById(levelId + 1);
  if (levelId !== student.openLevel || stars < STARS_TO_OPEN_NEXT || !next) return null;
  student.openLevel = next.id;
  return next.id;
}

/**
 * The same data, but the oldest rounds forget their note-by-note details, which take most of the space.
 * Half of the rounds that still have details lose them. Points, stars and minutes stay, so no student
 * loses anything they earned. Only the teacher's statistics per note then start at a later date.
 */
function withoutOldDetails(data) {
  const detailed = data.rounds.filter(round => round.answers.length > 0);
  const old = new Set(detailed.slice(0, Math.ceil(detailed.length / 2)));
  return { ...data, rounds: data.rounds.map(round => (old.has(round) ? { ...round, answers: [] } : round)) };
}

/** Saved data may be missing or damaged. Keep what makes sense and fill in the rest. */
function repair(saved) {
  const list = value => (Array.isArray(value) ? value : []);
  return {
    teacherPin: saved?.teacherPin ?? null,
    settings: { input: 'screen', tuningCents: 0, ...saved?.settings },
    students: list(saved?.students)
      .filter(student => student?.id && typeof student.name === 'string')
      .map(student => ({ openLevel: 1, stars: {}, pictures: [], ...student })),
    rounds: list(saved?.rounds).filter(round => round?.studentId && Array.isArray(round.answers)),
  };
}

// ---------------------------------------------------------------- 2. the store

/**
 * Make the store. Student = { id, name, avatar, openLevel, stars: { [levelId]: 1..3 }, createdAt }
 * @param {Storage|null} [storage] anything with getItem and setItem. Tests hand in a fake one.
 */
export function createStore(storage = safeLocalStorage()) {
  const drawer = createDrawer(storage);

  // Every method reads the newest data first, changes it, and saves it again in one go.
  // So two open tabs (teacher in one, student in the other) do not wipe out each other's work.
  const read = () => repair(drawer.load());

  function save(data) {
    // A busy class fills a browser's few megabytes in a month or two. When it is full, make room.
    const saved = drawer.save(data) || drawer.save(withoutOldDetails(data));
    // Still no luck: carry on from memory. The student notices nothing and can keep playing.
    if (!saved) drawer.keepInMemory(data);
  }

  function find(data, id) {
    const student = data.students.find(one => one.id === id);
    if (!student) throw new Error('This student does not exist.');
    return student;
  }

  return {
    /** False when the newest data is only in memory and will be gone after closing the page. */
    get persistent() { return drawer.persistent; },

    async hasTeacher() {
      return read().teacherPin !== null;
    },

    /** Only works while there is no PIN yet, so a child cannot replace the teacher's. */
    async setTeacherPin(pin) {
      const data = read();
      if (data.teacherPin !== null) throw new Error('There is a teacher PIN already.');
      if (!/^[0-9]{4}$/.test(pin)) throw new Error('The PIN must be 4 digits.');
      data.teacherPin = String(pin);
      save(data);
    },

    async checkTeacherPin(pin) {
      const { teacherPin } = read();
      return teacherPin !== null && String(pin) === teacherPin;
    },

    /** All students, sorted by name. */
    async listStudents() {
      return read().students.map(withoutPictures).sort((a, b) => a.name.localeCompare(b.name, 'mn'));
    },

    /** Add a student and make up a picture password. Long names are cut, empty names are refused. */
    async addStudent({ name, avatar }) {
      const data = read();
      const pictures = randomPictures();
      const student = { id: newId(), name: cleanName(name), avatar, openLevel: 1, stars: {}, createdAt: Date.now() };
      data.students.push({ ...student, pictures });
      save(data);
      return { student, pictures };
    },

    /** Change the name, the avatar or the highest open level. Leave out what should stay. */
    async updateStudent(id, { name, avatar, openLevel }) {
      const data = read();
      const student = find(data, id);
      if (name !== undefined) student.name = cleanName(name);
      if (avatar !== undefined) student.avatar = avatar;
      if (openLevel !== undefined) {
        if (!levelById(openLevel)) throw new Error(`Levels go from 1 to ${LEVELS.length}.`);
        student.openLevel = openLevel;
      }
      save(data);
      return withoutPictures(student);
    },

    /** Remove a student and all their rounds. There is no way back. */
    async removeStudent(id) {
      const data = read();
      data.students = data.students.filter(student => student.id !== id);
      data.rounds = data.rounds.filter(round => round.studentId !== id);
      save(data);
    },

    /** The picture password, for the teacher's page only. */
    async getPictures(id) {
      return find(read(), id).pictures;
    },

    /** Replace a forgotten picture password by a new one. */
    async newPictures(id) {
      const data = read();
      const pictures = randomPictures();
      find(data, id).pictures = pictures;
      save(data);
      return pictures;
    },

    /** Are these the right pictures in the right order? */
    async checkPictures(id, pictures) {
      const student = read().students.find(one => one.id === id);
      return student?.pictures.length === PASSWORD_LENGTH && student.pictures.join() === pictures.join();
    },

    /**
     * Save a finished round. The best stars of a level are kept, and two stars on the highest open
     * level open the next one. Rounds of a guest, or of a student who was removed while playing,
     * belong to nobody and are not saved.
     */
    async saveRound(round) {
      const data = read();
      const student = data.students.find(one => one.id === round.studentId);
      if (!student) return { student: null, unlocked: null };
      const unlocked = giveStars(student, round);
      data.rounds.push(round);
      save(data);
      return { student: withoutPictures(student), unlocked };
    },

    /** Rounds of one student, or of everybody, oldest first. */
    async listRounds(studentId) {
      return read().rounds
        .filter(round => studentId === undefined || round.studentId === studentId)
        .sort((a, b) => a.startedAt - b.startedAt);
    },

    async getSettings() {
      return read().settings;
    },

    /** Change some settings and keep the others. */
    async saveSettings(patch) {
      const data = read();
      Object.assign(data.settings, patch);
      save(data);
      return data.settings;
    },
  };
}

// ---------------------------------------------------------------- 3. the drawer (localStorage)

const KEY = 'piano-notes';

/** The browser's storage, or null. With cookies blocked, only looking at localStorage already throws. */
function safeLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * One drawer that holds everything as one JSON text. It never throws: when the storage is missing,
 * full or forbidden, `save` answers false and `keepInMemory` holds the data as long as the page is open.
 */
function createDrawer(storage) {
  // The newest data as text, but only while the storage refuses to take it.
  let memory = null;

  /** Put in the text that makeText() gives. Answers whether that worked. */
  function write(makeText) {
    try {
      storage.setItem(KEY, makeText());
      return true;
    } catch {
      return false;
    }
  }

  // Try it out by putting back what is there, so `persistent` is honest before the first save.
  let persistent = write(() => storage.getItem(KEY) ?? '');

  return {
    get persistent() { return persistent; },

    load() {
      try {
        return JSON.parse(memory ?? storage.getItem(KEY));
      } catch {
        return null;
      }
    },

    save(data) {
      persistent = write(() => JSON.stringify(data));
      if (persistent) memory = null;
      return persistent;
    },

    keepInMemory(data) {
      memory = JSON.stringify(data);
    },
  };
}
