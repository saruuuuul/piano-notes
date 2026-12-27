// Is this really a student, a homework, a round? Data from OUTSIDE, a file or a link, may be cut off,
// come from another app, or be changed by somebody. One impossible value, for example an animal that
// does not exist, would stop a screen each time it is shown. So we look before we save.
//
// THE BIG IDEA: a shape is a table. On the left is the name of a field, on the right a question about
// its value. Something fits when every answer is yes.
//
// Only the fields in these tables are ever saved. Do you add a field to a student, a round or the
// settings? Then it needs a line here.

import { DAYS_TO_CHOOSE, canBeHomework } from '../game/homework.js';
import { LEVELS } from '../game/levels.js';
import { AVATARS, INPUT_ICON, PICTURES } from '../ui/pictures.js';

const LONGEST_NAME = 24;
export const PASSWORD_LENGTH = 3; // pictures
const MOST_ANSWERS = 40;          // in one round
const DAY = 86_400_000;           // in milliseconds
const FIRST_DAY = Date.UTC(2024, 0, 1); // the app is younger than this

/**
 * Use this as "now" for data that belongs to the teacher anyway. The clock of a tablet may have been
 * ahead for a week. That is no reason to refuse a whole class.
 */
export const ANY_TIME = Date.UTC(2100, 0, 1);

// ---------------------------------------------------------------- the questions

// Every question gets the value, and also "now", because only a few of them need it.

const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const isBoolean = value => typeof value === 'boolean';
const isWhole = (from, to) => value => Number.isInteger(value) && value >= from && value <= to;
const isOneOf = list => value => list.includes(value);
const isListOf = (question, longest) => (value, now) =>
  Array.isArray(value) && value.length <= longest && value.every(one => question(one, now));
const orNull = question => (value, now) => value === null || question(value, now);
/** The field may be missing. Older rounds lack the newer fields. */
const maybe = question => (value, now) => value === undefined || question(value, now);

/** Up to one day after now, because the clocks of two devices never agree exactly. */
export const isTime = (value, now) => isWhole(FIRST_DAY, now + DAY)(value);

/** The app makes its ids from small letters, numbers and dashes, such as "round-mjm3k1c0-x7f2k9qa". */
export const isId = value => typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value);
const isStudentId = value => isId(value) && value !== 'guest'; // nothing may be saved for a guest

const isLevel = isOneOf(LEVELS.map(level => level.id));
const isLevelStars = ([levelId, stars]) => isLevel(Number(levelId)) && isWhole(1, 3)(stars);

/** Three different pictures, or none for a student who needs no password. */
const isPassword = value =>
  isListOf(isOneOf(PICTURES.map(picture => picture.id)), PASSWORD_LENGTH)(value) && [0, PASSWORD_LENGTH].includes(new Set(value).size);

/** Homework stays on the keys of the levels, C3 to G5. Far outside them a note would not fit on the card. */
const isHomeworkNotes = value =>
  isListOf(isWhole(48, 79), 32)(value) && new Set(value).size === value.length && canBeHomework(value);

/** Names are cut without cutting one letter in half: [...text] keeps the two halves of a rare letter together. */
export const cleanName = name => [...String(name ?? '').trim()].slice(0, LONGEST_NAME).join('').trim();
const isName = value => typeof value === 'string' && value !== '' && value === cleanName(value);

// ---------------------------------------------------------------- the shapes

const HOMEWORK = {
  id: isId,
  givenAt: isTime,
  days: isOneOf(DAYS_TO_CHOOSE),
  levelId: maybe(isLevel),
  notes: maybe(isHomeworkNotes),
  sentHome: maybe(isOneOf([true])),
};

/** What a homework link tells about a student. There is no name in it. */
const LETTER_STUDENT = {
  id: isStudentId,
  avatar: isOneOf(AVATARS.map(avatar => avatar.id)),
  openLevel: isLevel,
  coloursOff: isBoolean,
  homework: orNull(isHomework),
};

const STUDENT = {
  ...LETTER_STUDENT,
  name: isName,
  stars: value => isObject(value) && Object.entries(value).every(isLevelStars),
  createdAt: isTime,
  atHome: isBoolean,
  pictures: isPassword,
};

const ANSWER = {
  midi: isWhole(21, 108), // the keys of a piano
  cue: isOneOf(['colour', 'letter', 'sheet']),
  clef: isOneOf(['treble', 'bass']),
  prefer: maybe(isOneOf(['sharp', 'flat'])),
  ms: isWhole(0, 60_000),
  misses: isWhole(0, 100_000),
  hinted: isBoolean,
  tint: maybe(isBoolean),
  played: maybe(isWhole(0, 127)), // a digital piano that is set higher or lower can send any MIDI number
};

const ROUND = {
  id: isId,
  studentId: isStudentId,
  levelId: orNull(isLevel),
  homeworkId: maybe(isId),
  unfinished: maybe(isOneOf([true])),
  startedAt: isTime,
  durationMs: isWhole(0, DAY),
  input: isOneOf(Object.keys(INPUT_ICON)),
  points: isWhole(0, 100_000),
  stars: isWhole(0, 3),
  bestStreak: isWhole(0, MOST_ANSWERS),
  answers: isListOf(value => fits(value, ANSWER), MOST_ANSWERS),
};

const SETTINGS = {
  input: isOneOf(Object.keys(INPUT_ICON)),
  tuningCents: isWhole(-100, 100),
  scoreboardOff: isBoolean,
  lastCopyAt: orNull(isTime),
};

const fits = (value, shape, now) =>
  isObject(value) && Object.entries(shape).every(([field, question]) => question(value[field], now));

/** Homework is one level OR chosen notes, never both and never nothing. */
export function isHomework(value, now = Date.now()) {
  return fits(value, HOMEWORK, now) && (value.levelId === undefined) !== (value.notes === undefined);
}

/** The student in a homework link: without a name, pictures or stars. */
export const isLetterStudent = (value, now = Date.now()) => fits(value, LETTER_STUDENT, now);

/** A whole student, as the store keeps them. */
export const isStudent = (value, now = Date.now()) => fits(value, STUDENT, now);

/** A round. Only an unfinished one has no stars, and it has no points either. */
export function isRound(value, now = Date.now()) {
  if (!fits(value, ROUND, now)) return false;
  return value.unfinished ? value.stars === 0 && value.points === 0 : value.stars > 0;
}

export const isSettings = value => fits(value, SETTINGS, ANY_TIME);

// ---------------------------------------------------------------- clean copies

// These build a new object from the known fields only. Whatever else was in there is left behind.

const knownFields = (value, shape) =>
  Object.fromEntries(Object.keys(shape).filter(field => value[field] !== undefined).map(field => [field, value[field]]));

/** The same, but a field that is missing or impossible gets a safe value. */
const repaired = (value, shape, safe) =>
  Object.fromEntries(Object.entries(shape).map(([field, question]) =>
    [field, question(value?.[field], ANY_TIME) ? value[field] : safe[field]]));

export const cleanHomework = homework => homework && knownFields(homework, HOMEWORK);

export const cleanRound = round =>
  ({ ...knownFields(round, ROUND), answers: round.answers.map(answer => knownFields(answer, ANSWER)) });

export const cleanSettings = settings =>
  repaired(settings, SETTINGS, { input: 'screen', tuningCents: 0, scoreboardOff: false, lastCopyAt: null });

/**
 * A complete student from what there is. The store uses it for new students, for students that were
 * saved by an older version and have fewer fields, and for damaged ones.
 * @param {object} student needs at least an id and a name
 */
export function cleanStudent(student) {
  const known = {
    ...student,
    name: cleanName(student.name),
    // Somebody may have made the table of levels shorter. That should cost a child as little as possible.
    openLevel: Math.min(student.openLevel, LEVELS.at(-1).id),
    stars: Object.fromEntries(Object.entries(student.stars ?? {}).filter(isLevelStars)),
  };
  const clean = repaired(known, STUDENT, {
    name: '?', avatar: AVATARS[0].id, openLevel: 1, createdAt: FIRST_DAY,
    coloursOff: false, homework: null, atHome: false, pictures: [],
  });
  return { ...clean, homework: cleanHomework(clean.homework) };
}
