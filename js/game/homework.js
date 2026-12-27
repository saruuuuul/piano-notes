// The rules of homework: what the child plays, and how much of it is done.
//
// Homework = { id, givenAt, days: 3|4|5, levelId }  or  { id, givenAt, days, notes }
// The teacher chooses either one level, or the notes that need practice.
//
// Nothing here is saved. What is done is counted from the rounds each time it is shown, so the
// dots and the suns can never disagree with the rounds.

import { isBlack, pitchClass, whiteKeys } from '../music/notes.js';
import { levelFor, withLetterCards } from './levels.js';

/** This many finished rounds on one day make a practice day. The scoreboard uses it too. */
export const ROUNDS_FOR_A_DAY = 3;

/** On how many days should the child practise? The teacher chooses one of these. */
export const DAYS_TO_CHOOSE = [3, 4, 5];

const QUESTIONS = 12; // in a round with chosen notes

// The keys that turn up on the levels, C3 to G5. Company for a lonely note comes from here.
const WHITE_KEYS = whiteKeys(48, 79);

const isFinished = round => !round.unfinished;

// ---------------------------------------------------------------- how much is done

/** On how many calendar days did the child finish enough rounds? */
export function practiceDays(rounds, since = 0) {
  const roundsOnDay = new Map();
  for (const { startedAt } of rounds.filter(round => isFinished(round) && round.startedAt >= since)) {
    const day = new Date(startedAt).toDateString(); // the day on this device, not the day in Greenwich
    roundsOnDay.set(day, (roundsOnDay.get(day) ?? 0) + 1);
  }
  return [...roundsOnDay.values()].filter(count => count >= ROUNDS_FOR_A_DAY).length;
}

/**
 * How far is the child with this homework? Rounds that belong to something else are ignored.
 * @returns {{today: number, todayDone: boolean, days: number, of: number, allDone: boolean}}
 *   `today` counts the rounds of today and stops at ROUNDS_FOR_A_DAY. `days` counts the days that are
 *   done and stops at `of`, the number the teacher chose: practising more is fine, but "5 of 4" is odd.
 */
export function homeworkProgress(homework, rounds, now) {
  const own = rounds.filter(round => round.homeworkId === homework.id && isFinished(round));
  const isToday = round => new Date(round.startedAt).toDateString() === new Date(now).toDateString();
  const today = Math.min(ROUNDS_FOR_A_DAY, own.filter(isToday).length);
  const days = Math.min(homework.days, practiceDays(own));
  return { today, todayDone: today === ROUNDS_FOR_A_DAY, days, of: homework.days, allDone: days === homework.days };
}

/** Is this level, played from the path, the same as the homework? Then the round counts for it too. */
export const isHomeworkRound = (homework, levelId) => Boolean(homework?.levelId) && homework.levelId === levelId;

// ---------------------------------------------------------------- which notes

/** A round never asks for the same letter over and over, so it needs at least two different ones. */
export const canBeHomework = notes => new Set(notes.map(pitchClass)).size >= 2;

/** Give a lonely note a neighbour: the next white key above it, or below it at the end of the keyboard. */
export function withCompany(notes) {
  if (notes.length === 0 || canBeHomework(notes)) return notes;
  const lowest = Math.min(...notes);
  const others = WHITE_KEYS.filter(midi => pitchClass(midi) !== pitchClass(lowest));
  const neighbour = others.find(midi => midi > lowest) ?? others.at(-1);
  return [...notes, neighbour].sort((a, b) => a - b);
}

// ---------------------------------------------------------------- what the child plays

/** The first and last key on the screen: from a C up to a C or a G, as on the levels. */
function keysAround(notes) {
  const lowest = Math.min(...notes);
  const low = lowest - pitchClass(lowest);
  // At least one octave: five keys across a whole tablet do not look like a piano any more.
  let high = Math.max(...notes, low + 12);
  while (![0, 7].includes(pitchClass(high))) high++;
  return [low, high];
}

/** Black keys have no colour, so a colour card can only ask for the white ones. Is that enough here? */
function colourCardsWork(notes, cues) {
  const white = notes.filter(midi => !isBlack(midi));
  if (!canBeHomework(white)) return false;
  // Where all cards are colour cards (levels 1 and 2), the black keys would never be asked for.
  return white.length === notes.length || cues.some(cue => cue !== 'colour');
}

/**
 * The level the child plays for homework. Chosen notes borrow everything else (the cards, the help
 * and the pace) from the highest open level, so the child knows how it works.
 * @param {object} student a student with homework
 */
export function homeworkLevel(student) {
  const { levelId, notes } = student.homework;
  if (levelId) return levelFor(student, levelId);
  const own = levelFor(student, student.openLevel);
  const level = { ...own, id: null, name: '', notes, keys: keysAround(notes), questions: QUESTIONS };
  return colourCardsWork(notes, level.cues) ? level : withLetterCards(level);
}
