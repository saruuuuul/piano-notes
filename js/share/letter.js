// A letter carries homework to the child's device, or results back to the teacher's device. It is a short
// text that stands behind the # in the address of the app, so a family can send it with any chat app.
// Browsers keep everything behind the # to themselves. The computer that hosts the app never sees it.
//
//   h1.<packed numbers>.<check sum>    homework, for the child's device
//   r1.<packed numbers>.<check sum>    results, for the teacher's device
//
// WHAT IS NOT IN IT: no name, no picture password and no PIN. A chat message may be seen by others.
// Points and stars are not in it either. The other device works them out from the answers.
//
// ROOM below is the table of everything that travels. packing.js explains how it becomes letters.
//
// Letters stay in family chats for weeks, so this app must still understand the ones from last month.
// Do you change ROOM, or the order of a list here? Then old letters would be read wrongly: make VERSION
// one higher, and the app says no to them instead.

import { HOMEWORK_PACE } from '../game/homework.js';
import { levelById } from '../game/levels.js';
import { rate } from '../game/round.js';
import { wasTinted } from '../game/stats.js';
import { isLetterStudent, isRound } from '../store/shape.js';
import { AVATARS } from '../ui/pictures.js';
import { pack, unpack, withCheck } from './packing.js';

const VERSION = 1;

/** No more rounds than this travel in one letter, otherwise it gets too long for a chat message. */
export const MOST_ROUNDS = 40;

// Words travel as their place in these lists, so new ones go at the END. It is the same with the
// animals in js/ui/pictures.js.
const CUES = ['colour', 'letter', 'sheet'];
const CLEFS = ['treble', 'bass'];
const SIGNS = ['sharp', 'flat'];
const INPUTS = ['screen', 'midi', 'bluetooth', 'mic'];

// ---------------------------------------------------------------- the table

// Every id in this app has a word, a moment and some letters of chance: "round-mjm3k1c0-x7f2k9qa".
const ID = { time: 42, chance: 43 }; // enough until the year 2109, and for 8 letters of chance

const HOMEWORK = {
  id: ID,
  givenAt: 42,
  days: 3,
  levelId: 6,   // 0 = chosen notes
  notes: [7],
};

const ANSWER = { // 36 digits together, so one answer is six letters
  midi: 7,
  cue: 2,
  tint: 1,
  clef: 1,
  prefer: 1,
  hinted: 1,
  misses: 3,    // up to 7. For everything the app shows, more misses mean the same.
  time: 12,     // in steps of TIME_STEP
  played: 8,    // 0 = no other key was played, otherwise the key + 1
};

const ROUND = {
  id: ID,       // the moment in it is the start of the round
  levelId: 6,   // 0 = chosen notes
  forHomework: 1,
  unfinished: 1,
  input: 3,
  seconds: 17,  // enough for a whole day
  answers: [ANSWER],
};

/** What travels in each kind of letter, and how many digits each number gets. */
export const ROOM = {
  h: { student: ID, avatar: 6, openLevel: 6, coloursOff: 1, homework: [HOMEWORK] },  // no homework, or one
  r: { student: ID, openLevel: 6, homework: [ID], rounds: [ROUND] },
};

const CHOSEN_NOTES = 0; // stands in the place of a level

// Times get a little rounder to save room: 20 thousandths of a second for a note, a second for a round.
// Because of that a note may earn one point more or less on the other device. Stars never change.
const TIME_STEP = 20;

// ---------------------------------------------------------------- to numbers, and back

const ID_PARTS = /^[a-z]+-([a-z0-9]+)-([a-z0-9]{0,8})$/;

// The parts of an id are numbers already, written with ten digits and 26 letters: that is what 36 means.
// The 1 in front keeps the zeros at the start. Without it "007" would come back as "7".
function idToNumbers(id) {
  const [, time, chance] = id.match(ID_PARTS);
  return { time: parseInt(time, 36), chance: parseInt(`1${chance}`, 36) };
}

const idFromNumbers = (word, { time, chance }) => `${word}-${time.toString(36)}-${chance.toString(36).slice(1)}`;

const homeworkToNumbers = ({ id, givenAt, days, levelId = CHOSEN_NOTES, notes = [] }) =>
  ({ id: idToNumbers(id), givenAt, days, levelId, notes });

const homeworkFromNumbers = ({ id, givenAt, days, levelId, notes }) =>
  ({ id: idFromNumbers('homework', id), givenAt, days, ...(levelId === CHOSEN_NOTES ? { notes } : { levelId }) });

const answerToNumbers = (answer, round) => ({
  midi: answer.midi,
  cue: CUES.indexOf(answer.cue),
  tint: Number(wasTinted(round, answer)),
  clef: CLEFS.indexOf(answer.clef),
  prefer: SIGNS.indexOf(answer.prefer ?? 'sharp'),
  hinted: Number(answer.hinted),
  misses: Math.min(answer.misses, 7),
  time: Math.round(answer.ms / TIME_STEP),
  played: answer.played === undefined ? 0 : answer.played + 1,
});

function answerFromNumbers({ midi, cue, tint, clef, prefer, hinted, misses, time, played }) {
  const answer = {
    midi, cue: CUES[cue], clef: CLEFS[clef], prefer: SIGNS[prefer], ms: time * TIME_STEP, misses, hinted: hinted === 1,
  };
  if (answer.cue === 'sheet') answer.tint = tint === 1;
  if (played > 0) answer.played = played - 1;
  return answer;
}

const roundToNumbers = (round, homeworkId) => ({
  id: idToNumbers(round.id),
  levelId: round.levelId ?? CHOSEN_NOTES,
  // Only the homework of now. The teacher's page asks for no other.
  forHomework: Number(Boolean(homeworkId) && round.homeworkId === homeworkId),
  unfinished: Number(Boolean(round.unfinished)),
  input: INPUTS.indexOf(round.input),
  seconds: Math.round(round.durationMs / 1000),
  answers: round.answers.map(answer => answerToNumbers(answer, round)),
});

/** The round as the store saves it, or null when nobody can say what it is worth. */
function roundFromNumbers(numbers, { studentId, homeworkId }) {
  const { id, levelId, forHomework, unfinished, input, seconds } = numbers;
  const answers = numbers.answers.map(answerFromNumbers);
  const level = levelId === CHOSEN_NOTES ? { pace: HOMEWORK_PACE } : levelById(levelId);
  if (!level || answers.length === 0) return null;
  return {
    id: idFromNumbers('round', id),
    studentId,
    levelId: levelId === CHOSEN_NOTES ? null : levelId,
    ...(forHomework === 1 && { homeworkId }),
    startedAt: id.time,
    durationMs: seconds * 1000,
    input: INPUTS[input],
    ...rate(answers, level),
    ...(unfinished === 1 && { unfinished: true, points: 0, stars: 0 }), // as in round.summary()
    answers,
  };
}

/** Can this round travel? Not when it is damaged, or when its answers were deleted because the storage was full. */
const canTravel = (round, now) =>
  isRound(round, now) && round.answers.length > 0 && ID_PARTS.test(round.id) && idToNumbers(round.id).time === round.startedAt;

// ---------------------------------------------------------------- write a letter

const write = (kind, numbers) => withCheck(`${kind}${VERSION}.${pack(ROOM[kind], numbers)}`);

/** The letter that brings a student and the homework to the child's device: 'h1.…' */
export function writeHomework({ id, avatar, openLevel, coloursOff, homework }) {
  return write('h', {
    student: idToNumbers(id),
    avatar: AVATARS.findIndex(one => one.id === avatar),
    openLevel,
    coloursOff: Number(coloursOff),
    homework: homework ? [homeworkToNumbers(homework)] : [],
  });
}

/**
 * The letter that brings rounds to the teacher's device: 'r1.…' Twelve long rounds are about 1,700 letters.
 * @param {object} student who played them
 * @param {object[]} rounds oldest first. When there are more than MOST_ROUNDS, the newest ones travel.
 * @param {number} [now] in milliseconds. A round from the future is left out: the clock was wrong that day.
 */
export function writeResults({ id, openLevel, homework }, rounds, now = Date.now()) {
  return write('r', {
    student: idToNumbers(id),
    openLevel,
    homework: homework ? [idToNumbers(homework.id)] : [],
    rounds: rounds
      .filter(round => canTravel(round, now))
      .slice(-MOST_ROUNDS)
      .map(round => roundToNumbers(round, homework?.id)),
  });
}

// ---------------------------------------------------------------- read a letter

// A letter starts at the beginning of the text or behind a #, which some apps write as %23.
// It has a kind, a version, a dot, the packed numbers, a dot and five letters of check sum. The end may be
// missing. What comes after the five letters belongs to the chat: a full stop, a new line, more words.
const LETTER = /(?:^\s*|#|%23)([hr]\d+\.[\w-]*(?:\.[\w-]{0,5})?)/g;

/**
 * Find the letter in an address or a chat message. It is only found here, not checked.
 * With several of them the last one counts, because a chat has the newest message at the end.
 * @returns {string|null}
 */
export const letterIn = text => [...text.matchAll(LETTER)].at(-1)?.[1] ?? null;

function readHomework({ student, avatar, openLevel, coloursOff, homework }, now) {
  const child = {
    id: idFromNumbers('student', student),
    avatar: AVATARS[avatar]?.id,
    openLevel,
    coloursOff: coloursOff === 1,
    homework: homework.map(homeworkFromNumbers)[0] ?? null,
  };
  return isLetterStudent(child, now) ? { kind: 'homework', student: child } : null;
}

function readResults({ student, openLevel, homework, ...numbers }, now) {
  const studentId = idFromNumbers('student', student);
  const homeworkId = homework.map(id => idFromNumbers('homework', id))[0] ?? null;
  const rounds = numbers.rounds.map(round => roundFromNumbers(round, { studentId, homeworkId }));
  const isGood = levelById(openLevel) && rounds.length <= MOST_ROUNDS && rounds.every(round => isRound(round, now));
  return isGood ? { kind: 'results', studentId, openLevel, homeworkId, rounds } : null;
}

/**
 * Read a letter: only the letter, a whole address, or a chat message with the address in it.
 * @param {string} text
 * @param {number} [now] in milliseconds, to refuse dates in the future
 * @returns {{kind: 'homework', student: object} | {kind: 'results', studentId: string, openLevel: number, homeworkId: string|null, rounds: object[]} | {kind: 'broken'} | null}
 *   null = there is no letter in this text. 'broken' = there is one, but a part is missing, it was made by
 *   another version of the app, or something in it is impossible.
 */
export function readLetter(text, now = Date.now()) {
  const letter = letterIn(text);
  if (letter === null) return null;
  const [start, packed] = letter.split('.');
  const kind = start[0];
  let content = null;
  if (start === `${kind}${VERSION}` && letter === withCheck(`${start}.${packed}`)) {
    const numbers = unpack(ROOM[kind], packed);
    content = kind === 'h' ? readHomework(numbers, now) : readResults(numbers, now);
  }
  return content ?? { kind: 'broken' };
}
