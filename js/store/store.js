// Where students, finished rounds and settings are kept.
//
// HONEST LIMITS, good to know before you trust it with a whole class:
//   - Everything lives in ONE browser on ONE device. Another tablet knows nothing about it, until
//     the teacher opens a copy there, or a link brings homework or results.
//   - "Clear browsing data" deletes it. Safari may also delete it by itself when nobody has used the
//     site for about a week, unless the app was added to the home screen.
//   - The way back is a copy: a file that the teacher saves and keeps somewhere else (makeCopy and
//     openCopy). The app never makes one by itself, so what was played after the last copy is lost.
//     Opening a copy replaces everything here. It does not mix the two.
//   - A copy holds children's names and their picture passwords, and everybody who has the file can
//     read them. The teacher PIN is not in it.
//   - The teacher PIN and the picture passwords keep children out, not attackers. Anybody who can
//     open the browser's developer tools can read them. Never use a PIN that matters elsewhere.
//
// MOVING TO THE CLOUD LATER: the file has three parts.
//   1. the rules     which level opens next, which round replaces which. They stay as they are.
//   2. createStore   the methods the screens use. Write a second version of these that talks to the
//                    database. They are async already, so no screen has to change.
//   3. the drawer    the only part that knows about localStorage. It is not needed any more then.

import { LEVELS, levelById } from '../game/levels.js';
import { PICTURES } from '../ui/pictures.js';
import { parseCopy, refuse, writeCopy } from './copy.js';
import {
  PASSWORD_LENGTH, cleanHomework, cleanName, cleanSettings, cleanStudent, isHomework, isId, isLetterStudent,
} from './shape.js';

// ---------------------------------------------------------------- 1. the rules

const STARS_TO_OPEN_NEXT = 2;

const newId = kind => `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function nameFor(text) {
  const name = cleanName(text);
  if (name === '') throw new Error('A student needs a name.');
  return name;
}

/** Three different pictures. The student taps them in this order. */
function randomPictures() {
  const left = PICTURES.map(picture => picture.id);
  return Array.from({ length: PASSWORD_LENGTH }, () =>
    left.splice(Math.floor(Math.random() * left.length), 1)[0]);
}

/** The student as the screens may see them: not the picture password, only whether there is one. */
const forScreens = ({ pictures, ...student }) => ({ ...student, locked: pictures.length > 0 });

const oldestFirst = rounds => [...rounds].sort((a, b) => a.startedAt - b.startedAt);

/** Write the result of a round into the student. Returns the level this opened, or null. */
function giveStars(student, { levelId, stars, unfinished }) {
  // A round that was left halfway earned nothing yet, and chosen notes belong to no level.
  if (unfinished || levelId === null) return null;
  student.stars[levelId] = Math.max(stars, student.stars[levelId] ?? 0);
  const next = levelById(levelId + 1);
  if (levelId !== student.openLevel || stars < STARS_TO_OPEN_NEXT || !next) return null;
  student.openLevel = next.id;
  return next.id;
}

/**
 * Put a round with the others. The same round may come twice: first unfinished, when the child leaves
 * the page for a moment, and then finished. It has the same id, so the new one takes the old one's place.
 * Returns the level this opened, or null.
 */
function takeIn(data, student, round) {
  const place = data.rounds.findIndex(one => one.id === round.id);
  if (place === -1) data.rounds.push(round);
  // Closing the page saves what is there, also when the finished round was saved a moment ago.
  else if (round.unfinished && !data.rounds[place].unfinished) return null;
  else data.rounds[place] = round;
  return giveStars(student, round);
}

/** The rounds from a link that are not here yet, or that the child has finished since the last link. */
function newsIn(data, studentId, rounds) {
  const here = new Map(data.rounds.map(round => [round.id, round]));
  return rounds.filter(round => {
    const known = here.get(round.id);
    return !known || (known.studentId === studentId && known.unfinished && !round.unfinished);
  });
}

/**
 * The same data, but the oldest rounds forget their note-by-note details, which take most of the space.
 * Half of the rounds that still have details lose them. Points, stars and minutes stay, so no student
 * loses anything they earned. Only the teacher's statistics per note then start at a later date.
 */
function withoutOldDetails(data) {
  const detailed = oldestFirst(data.rounds.filter(round => round.answers.length > 0));
  const old = new Set(detailed.slice(0, Math.ceil(detailed.length / 2)));
  return { ...data, rounds: data.rounds.map(round => (old.has(round) ? { ...round, answers: [] } : round)) };
}

/** Saved data may be older than this version, or damaged. Keep what makes sense and fill in the rest. */
function repair(saved) {
  const list = value => (Array.isArray(value) ? value : []);
  return {
    teacherPin: saved?.teacherPin ?? null,
    settings: cleanSettings(saved?.settings),
    students: list(saved?.students)
      .filter(student => isId(student?.id) && typeof student.name === 'string')
      .map(cleanStudent),
    rounds: list(saved?.rounds).filter(round => round?.studentId && Array.isArray(round.answers)),
  };
}

// ---------------------------------------------------------------- 2. the store

/**
 * Make the store. The fields of a student, a round and the settings are listed in shape.js. A student
 * who is handed out has no `pictures`, but `locked`: is there a picture password?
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
      return read().students.map(forScreens).sort((a, b) => a.name.localeCompare(b.name, 'mn'));
    },

    /** Add a student and make up a picture password. Long names are cut, empty names are refused. */
    async addStudent({ name, avatar }) {
      const data = read();
      const pictures = randomPictures();
      const student = cleanStudent({ id: newId('student'), name: nameFor(name), avatar, createdAt: Date.now(), pictures });
      data.students.push(student);
      save(data);
      return { student: forScreens(student), pictures };
    },

    /** Change the name, the avatar, the highest open level or the colours. Leave out what should stay. */
    async updateStudent(id, { name, avatar, openLevel, coloursOff }) {
      const data = read();
      const student = find(data, id);
      if (name !== undefined) student.name = nameFor(name);
      if (avatar !== undefined) student.avatar = avatar;
      if (coloursOff !== undefined) student.coloursOff = Boolean(coloursOff);
      if (openLevel !== undefined) {
        if (!levelById(openLevel)) throw new Error(`Levels go from 1 to ${LEVELS.length}.`);
        student.openLevel = openLevel;
      }
      save(data);
      return forScreens(student);
    },

    /**
     * Give homework: one level, or chosen notes. It replaces the homework from before.
     * @param {string} id the student
     * @param {{levelId?: number, notes?: number[], days: 3|4|5}} what either levelId or notes
     */
    async giveHomework(id, { levelId, notes, days }) {
      const data = read();
      const student = find(data, id);
      const inOrder = notes && [...new Set(notes)].sort((a, b) => a - b);
      const homework = { id: newId('homework'), givenAt: Date.now(), days, levelId, notes: inOrder };
      if (!isHomework(homework)) throw new Error('Homework is one level, or notes with two different letters, for 3, 4 or 5 days.');
      student.homework = cleanHomework(homework);
      save(data);
      return forScreens(student);
    },

    /** The family got the link. From now on the rounds are played on another device, see js/game/advice.js. */
    async markSentHome(id) {
      const data = read();
      const student = find(data, id);
      if (student.homework) student.homework.sentHome = true;
      save(data);
      return forScreens(student);
    },

    async removeHomework(id) {
      const data = read();
      const student = find(data, id);
      student.homework = null;
      save(data);
      return forScreens(student);
    },

    /**
     * Homework came by link. The first link for a student makes the student on this device, without a
     * picture password. Later ones only update: nothing that the child has earned here is taken away.
     * @param {object} letter { id, avatar, openLevel, coloursOff, homework }
     * @param {string} name for a new student. The link does not contain one.
     */
    async addFromLetter(letter, name) {
      if (!isLetterStudent(letter)) throw new Error('This homework is not complete.');
      const { id, avatar, openLevel, coloursOff, homework } = letter;
      const data = read();
      let student = data.students.find(one => one.id === id);
      if (!student) {
        student = cleanStudent({ id, name: nameFor(name), createdAt: Date.now(), atHome: true });
        data.students.push(student);
      }
      student.openLevel = Math.max(student.openLevel, openLevel);
      // The links of earlier weeks are still in the family's chat. Tapping one of those by mistake
      // must not bring the old homework back.
      const isOld = homework?.givenAt < student.homework?.givenAt;
      if (!isOld) Object.assign(student, { avatar, coloursOff, homework: cleanHomework(homework) });
      save(data);
      return forScreens(student);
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
     * Save a round. The best stars of a level are kept, and two stars on the highest open level open
     * the next one. Rounds of a guest, or of a student who was removed while playing, belong to nobody
     * and are not saved.
     *
     * NEVER write `await` in here. The app also calls this while the page is closing, and then the
     * browser does not wait for anything. Without `await` all the work is done when the call returns.
     */
    async saveRound(round) {
      const data = read();
      const student = data.students.find(one => one.id === round.studentId);
      if (!student) return { student: null, unlocked: null };
      const unlocked = takeIn(data, student, round);
      save(data);
      return { student: forScreens(student), unlocked };
    },

    /**
     * Results came by link, already checked. Which of these rounds are not here yet? A link carries more
     * than one week, so some of them may have come before.
     */
    async onlyNew(studentId, rounds) {
      return newsIn(read(), studentId, rounds);
    },

    /**
     * Add them. Opening the same link twice changes nothing. Stars follow the same rules as in saveRound.
     * @param {string} studentId
     * @param {object[]} rounds
     * @param {number} [openLevel] the highest open level on the child's device. Not every round travels, so
     *   the one that opened a level may be missing here. The level never goes down.
     */
    async addRounds(studentId, rounds, openLevel = 1) {
      const data = read();
      const student = find(data, studentId);
      const news = newsIn(data, studentId, rounds);
      for (const round of oldestFirst(news)) takeIn(data, student, { ...round, studentId });
      // An old link brings nothing new. Then it must not open a level again that the teacher has closed.
      if (news.length > 0) student.openLevel = Math.max(student.openLevel, openLevel);
      save(data);
      return { student: forScreens(student), added: news.length };
    },

    /** Rounds of one student, or of everybody, oldest first. */
    async listRounds(studentId) {
      return oldestFirst(read().rounds.filter(round => studentId === undefined || round.studentId === studentId));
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

    /** Everything on this device as one text, for a file. It remembers when the last copy was made. */
    async makeCopy() {
      const data = read();
      data.settings.lastCopyAt = Date.now();
      const text = writeCopy(data, data.settings.lastCopyAt);
      save(data);
      return text;
    },

    /**
     * Only look into a copy: when was it made, how many students and rounds are in it, and how many
     * rounds are here but not in the copy (`lost`)? Those would be gone after opening it.
     * @throws {Error} with `reason` 'not-a-copy' or 'too-new'
     */
    async readCopy(text) {
      const { savedAt, students, rounds } = parseCopy(text);
      const inside = new Set(rounds.map(round => round.id));
      const lost = read().rounds.filter(round => !inside.has(round.id)).length;
      return { savedAt, students: students.length, rounds: rounds.length, lost };
    },

    /**
     * Replace everything on this device by the copy, except the teacher PIN. So a copy also helps a
     * teacher who forgot the PIN: clear the browser's data, choose a new PIN, open the copy.
     * @throws {Error} with `reason` 'not-a-copy', 'too-new' or 'does-not-fit'. Then nothing has changed.
     */
    async openCopy(text) {
      const { students, rounds, settings } = parseCopy(text);
      const { teacherPin } = read();
      // Not save(): that one would throw away old details, or go on without the storage. Here the
      // teacher should know that it did not work.
      if (!drawer.save({ teacherPin, settings, students, rounds })) refuse('does-not-fit');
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

    /** Answers whether it worked. If not, everything is still as it was. */
    save(data) {
      if (!write(() => JSON.stringify(data))) return false;
      persistent = true;
      memory = null;
      return true;
    },

    keepInMemory(data) {
      persistent = false;
      memory = JSON.stringify(data);
    },
  };
}
