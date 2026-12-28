// The teacher has one minute before the lesson. This file turns all the saved rounds into two answers:
// what happened since the last lesson, and ONE thing to do next.
//
// Each rule below looks at the rounds and gives a step, or null when it does not fit. nextStep() asks
// them one after the other and takes the first step it gets. These are rules of thumb, not a test:
// they say where to look, and the teacher decides.
//
// Step = { kind, ...facts, homework: { levelId } | { notes } | null, childsTurn }
//   kind            facts
//   'no-practice'   lastPlayed: when the last round was finished (ms), or null for never
//   'stuck'         levelId
//   'mix-up'        asked and played (MIDI numbers), prefer: 'sharp' | 'flat' for a black key,
//                   colours: true when the colours may be the reason
//   'needs-colour'  -
//   'weak-notes'    notes: up to three, the weakest first
//   'too-early'     -
//   'next-level'    levelId
//   'fine'          -

import { isBlack, label, pitchClass } from '../music/notes.js';
import { homeworkProgress, isFinished, practiceDays } from './homework.js';
import { LEVELS, levelFor } from './levels.js';
import {
  ENOUGH_TRIES, commonestMistake, isWeak, knowsTheKey, measure, noteStats, playedWrongLetter, startOfWeek, summarise, wasTinted,
} from './stats.js';

// ---------------------------------------------------------------- the limits, all in one place

/** Only the newest rounds count. What was hard in autumn may be easy in spring. */
export const LATEST_ROUNDS = 20;

const QUIET_AFTER_LESSON = 2; // whole days without a finished round, from the homework on
const QUIET_ANY_TIME = 7;     // calendar days without anything new, with or without homework

const TRIES = 3;              // so many rounds on the open level ...
const GOOD_STARS = 2;         // ... with fewer stars than this

const LATEST_ANSWERS = 8;     // so many answers to one letter ...
const SAME_MISTAKE = 3;       // ... with the same wrong key at least this often

const READS_COLOURED = 0.8;   // share of coloured notes right first time, at least
const READS_BLACK = 0.6;      // the same for black notes, less than this
const ENOUGH_NOTES = 5;       // of each kind, otherwise the shares mean nothing

// Some children can hardly tell these colours apart. Calculated for the colours in js/music/notes.js,
// not tried out with children. Change a colour there and this list has to be checked again.
const COLOURS_ALIKE = ['CF', 'DF', 'AB'];

const MIDDLE_C = 60;
const [LOWEST, HIGHEST] = [48, 79]; // the keys that homework can use

// ---------------------------------------------------------------- since the last lesson

/** The homework was given in the lesson. Without homework we do not know the lesson and take Monday. */
const lastLesson = (student, now) => student.homework?.givenAt ?? startOfWeek(new Date(now));

/**
 * What did the child do since the last lesson?
 * @param {object} student
 * @param {object[]} rounds all rounds of this student, oldest first
 * @param {number} now ms, like Date.now()
 */
export function sinceLesson(student, rounds, now) {
  const since = lastLesson(student, now);
  const own = rounds.filter(round => round.startedAt >= since);
  const { rounds: finished, minutes } = summarise(own);
  const homework = student.homework ? homeworkProgress(student.homework, rounds, now) : null;
  return { since, days: practiceDays(own), rounds: finished, minutes, homework };
}

// ---------------------------------------------------------------- helpers for the rules

/** The same time of day, some days later. Adding 24 hours goes wrong when the clocks change. */
function daysLater(moment, days) {
  const date = new Date(moment);
  return date.setDate(date.getDate() + days);
}

/** Did the child finish a round since the homework was given? */
const startedHomework = ({ homework }, rounds) =>
  rounds.some(round => isFinished(round) && round.startedAt >= homework.givenAt);

const latest = rounds => rounds.slice(-LATEST_ROUNDS);

/**
 * The newest rounds, for everything about notes that need practice.
 * A note that was practised for the homework is judged by those rounds only. Otherwise the mistakes of
 * last week would ask for the same homework again, however well the child did it.
 */
export function newestRounds(student, rounds) {
  const since = student.homework?.givenAt ?? Infinity; // without homework no round is newer than it
  const isNew = round => round.startedAt >= since;
  const practised = noteStats(rounds.filter(isNew)).filter(({ asked }) => asked >= ENOUGH_TRIES).map(({ midi }) => midi);
  const isOutOfDate = (round, { midi }) => !isNew(round) && practised.includes(midi);
  return latest(rounds).map(round =>
    ({ ...round, answers: round.answers.filter(answer => !isOutOfDate(round, answer)) }));
}

/** Up to three notes to practise next, the weakest first. */
export const weakestNow = (student, rounds) => summarise(newestRounds(student, rounds)).weakest;

const openLevels = student => LEVELS.filter(({ id }) => id <= student.openLevel);

/**
 * Was the note shown in its colour? Once the teacher has switched the colours off for a child, a
 * mistake with such a note is history. With letters and black notes everything starts afresh.
 */
const showedColour = (round, answer) => answer.cue === 'colour' || wasTinted(round, answer);

const lettersIn = notes => new Set(notes.map(pitchClass)).size;

/**
 * Homework with these notes. Where they are too few for a real question, the nearest white keys from
 * the open levels join them, so nobody gets a note that they have not met yet.
 */
export function homeworkWith(student, notes) {
  // Two letters need two kinds of cards. With one kind they take turns, C F C F, and a child can play
  // that without looking. A third letter makes it a question again.
  const kindsOfCards = new Set(levelFor(student, student.openLevel).cues).size;
  const lettersNeeded = kindsOfCards === 1 ? 3 : 2;
  const distance = midi => Math.abs(midi - notes[0]);
  const company = openLevels(student).flatMap(level => level.notes)
    .filter(midi => !isBlack(midi))
    .sort((a, b) => distance(a) - distance(b));
  const chosen = [...notes];
  for (const midi of company) {
    const isNewLetter = chosen.every(one => pitchClass(one) !== pitchClass(midi));
    if (isNewLetter && lettersIn(chosen) < lettersNeeded) chosen.push(midi);
  }
  return { notes: chosen.sort((a, b) => a - b) };
}

/** A black key in place of a white one is a slip of the finger. Nobody reads F as F sharp. */
const isSlip = ({ midi, played }) => played !== undefined && isBlack(played) && !isBlack(midi);

/** The same letter as near as possible to `target`, but only on the keys from `lowest` to `highest`. */
function bringNear(midi, target, lowest, highest) {
  const distance = key => Math.abs(key - target);
  const keys = Array.from({ length: highest - lowest + 1 }, (_, i) => lowest + i);
  return keys.filter(key => pitchClass(key) === pitchClass(midi)).sort((a, b) => distance(a) - distance(b))[0];
}

/** Is all of this in the homework that the child has already? */
function isIn(homework, { levelId, notes }) {
  if (levelId) return homework.levelId === levelId;
  return notes.every(midi => homework.notes?.includes(midi));
}

// ---------------------------------------------------------------- the rules

/** Nothing since the lesson, or nothing for a week. */
function noPractice(student, rounds, now) {
  const { homework } = student;
  const { lastPlayed } = summarise(rounds);
  // Homework that went home as a link is played on another device. Nothing can arrive here before the
  // child sends the results, so two quiet days mean nothing. After a week it is time to ask.
  // And without homework nobody asked the child to practise.
  const isExpected = homework && !homework.sentHome;
  const nothingSinceLesson = isExpected
    && (lastPlayed ?? 0) < homework.givenAt && now >= daysLater(homework.givenAt, QUIET_AFTER_LESSON);
  // A week is counted in calendar days. The next lesson is seven days later, but it often begins a few
  // minutes before the time when the homework was given.
  const lastNews = Math.max(lastPlayed ?? 0, homework?.givenAt ?? 0, student.createdAt);
  const nothingForAWeek = now >= daysLater(new Date(lastNews).setHours(0, 0, 0, 0), QUIET_ANY_TIME);
  return nothingSinceLesson || nothingForAWeek ? { kind: 'no-practice', lastPlayed, homework: null } : null;
}

/** The highest open level does not get better, however often the child tries. */
function stuck(student, rounds) {
  const levelId = student.openLevel;
  // Once the child has practised for the homework, older tries say nothing any more. The level deserves
  // a new chance first.
  const from = student.homework && startedHomework(student, rounds) ? student.homework.givenAt : 0;
  const hadColours = round => round.answers.some(answer => showedColour(round, answer));
  const tries = rounds
    .filter(round => isFinished(round) && round.levelId === levelId && round.startedAt >= from)
    .filter(round => !(student.coloursOff && hadColours(round)))
    .slice(-TRIES);
  const isStuck = tries.length === TRIES
    && tries.every(round => round.stars < GOOD_STARS)
    && (student.stars[levelId] ?? 0) < GOOD_STARS;
  if (!isStuck) return null;
  const weakest = weakestNow(student, rounds);
  // Below level 1 there is nothing, so there the child simply plays the same level again.
  const homework = weakest.length ? homeworkWith(student, weakest) : { levelId: Math.max(1, levelId - 1) };
  return { kind: 'stuck', levelId, homework };
}

/** The child takes one letter for another, again and again. Gives a list of steps, the commonest mix-up first. */
function mixUps(student, rounds) {
  const answers = latest(rounds)
    .filter(knowsTheKey)
    .flatMap(round => round.answers.map(answer => ({ ...answer, inColour: showedColour(round, answer) })))
    .filter(answer => !(student.coloursOff && answer.inColour));
  // Homework stays on the keys that the child was asked for, and at least on the octave from middle C.
  // So nobody gets a note far down or far up that they have not met yet.
  const known = answers.map(answer => answer.midi);
  const lowest = Math.max(LOWEST, Math.min(MIDDLE_C, ...known));
  const highest = Math.min(HIGHEST, Math.max(MIDDLE_C + 11, ...known));

  const mistakesWith = letter => {
    const newest = answers.filter(answer => pitchClass(answer.midi) === letter).slice(-LATEST_ANSWERS);
    const mistakes = commonestMistake(newest.filter(answer => !isSlip(answer)));
    // A mix-up is ONE wrong letter. A child who plays all kinds of wrong letters is guessing.
    const isMixUp = mistakes.length > newest.filter(playedWrongLetter).length / 2;
    return isMixUp ? mistakes : [];
  };

  function toStep(mistakes) {
    const { midi: asked, played, prefer } = mistakes.at(-1);
    const pair = [label(asked), label(played)].sort().join('');
    const colours = COLOURS_ALIKE.includes(pair) && mistakes.filter(({ inColour }) => inColour).length >= mistakes.length / 2;
    // On colour and letter cards any octave is right, so the wrong key may be far away. Bring it near.
    const both = [asked, played].map(midi => bringNear(midi, asked, lowest, highest));
    // More practice does not help eyes that cannot see the difference. The colours have to go first.
    const homework = colours ? null : homeworkWith(student, both);
    return { kind: 'mix-up', asked, played, prefer, colours, homework };
  }

  const letters = [...new Set(answers.map(answer => pitchClass(answer.midi)))];
  return letters.map(mistakesWith)
    .filter(mistakes => mistakes.length >= SAME_MISTAKE)
    .sort((a, b) => b.length - a.length)
    .map(toStep);
}

/** The child reads the colour and not yet the place on the staff. */
function needsColour(student, rounds) {
  const staffNotes = tinted => latest(rounds).flatMap(round =>
    round.answers.filter(answer => answer.cue === 'sheet' && wasTinted(round, answer) === tinted));
  const coloured = staffNotes(true);
  // Only the notes that the child also knows in colour. The first notes for the left hand are hard
  // because they are new, and not because they are black.
  const black = staffNotes(false).filter(({ midi, clef }) => coloured.some(one => one.midi === midi && one.clef === clef));
  const fits = coloured.length >= ENOUGH_NOTES && black.length >= ENOUGH_NOTES
    && measure(coloured).accuracy >= READS_COLOURED && measure(black).accuracy < READS_BLACK;
  if (!fits) return null;
  const level = openLevels(student)
    .map(({ id }) => levelFor(student, id))
    .find(({ cues, tint }) => cues.includes('sheet') && !tint);
  return { kind: 'needs-colour', homework: level ? { levelId: level.id } : null };
}

/** Some notes go wrong more often than others. */
function weakNotes(student, rounds) {
  const notes = weakestNow(student, rounds);
  return notes.length ? { kind: 'weak-notes', notes, homework: homeworkWith(student, notes) } : null;
}

/** Many mistakes, but too few answers for each note to say which ones are hard. */
function tooEarly(student, rounds) {
  const answers = newestRounds(student, rounds).flatMap(round => round.answers);
  return isWeak(measure(answers)) ? { kind: 'too-early', homework: null } : null;
}

/** All goes well, but the child has not tried the highest open level lately. */
function nextLevel({ openLevel }, rounds) {
  const wasPlayed = latest(rounds).some(({ levelId }) => levelId === openLevel);
  return rounds.length > 0 && !wasPlayed ? { kind: 'next-level', levelId: openLevel, homework: { levelId: openLevel } } : null;
}

// ---------------------------------------------------------------- the one next step

/**
 * The one thing to do next for this student.
 *
 * `homework` is what the button "Give as homework" would give, or null for no button. It is also null
 * when the child is busy with exactly that: giving it again would wipe out the suns of this week.
 * `childsTurn` is true when homework was given and no round was finished since. The teacher has done
 * their part and there is nothing new to say yet.
 *
 * @param {object} student
 * @param {object[]} rounds all rounds of this student, oldest first
 * @param {number} now ms, like Date.now()
 */
export function nextStep(student, rounds, now) {
  const mixed = mixUps(student, rounds);
  const step = noPractice(student, rounds, now)
    // Colours that look alike can be the whole reason why a child is stuck, so they go first.
    ?? mixed.find(({ colours }) => colours)
    ?? stuck(student, rounds)
    ?? mixed[0]
    ?? needsColour(student, rounds)
    ?? weakNotes(student, rounds)
    ?? tooEarly(student, rounds)
    ?? nextLevel(student, rounds)
    ?? { kind: 'fine', homework: null };

  const { homework } = student;
  const isBusy = homework && !homeworkProgress(homework, rounds, now).allDone;
  if (isBusy && step.homework && isIn(homework, step.homework)) step.homework = null;
  return { ...step, childsTurn: Boolean(homework) && !startedHomework(student, rounds) };
}

/** Should this child stand at the top of the class list? Not while the homework is waiting for the child. */
export const needsTeacher = ({ kind, childsTurn }) =>
  kind === 'no-practice' || (['stuck', 'mix-up'].includes(kind) && !childsTurn);
