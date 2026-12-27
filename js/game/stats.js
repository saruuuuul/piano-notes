// Turns saved rounds into the numbers on the scoreboard and on the teacher's page.
// Every function here only reads its input and returns something new.

import { pitchClass } from '../music/notes.js';
import { practiceDays } from './homework.js';
import { levelById } from './levels.js';
import { rightFirstTime } from './round.js';

// The four kinds of cards, from the easiest to the real thing. Reading a coloured note on the staff
// and reading a black one are two different skills, so they never share one number.
const CARDS = ['colour', 'letter', 'tinted', 'black'];

/** Nothing is called weak before this many tries. One slip of the finger proves nothing. */
export const ENOUGH_TRIES = 3;
const GOOD_ACCURACY = 0.8;

/** Does this need practice? Works for the numbers of one note, of one kind of card or of everything. */
export const isWeak = ({ asked, accuracy }) => asked >= ENOUGH_TRIES && accuracy < GOOD_ACCURACY;

/** Did the child play this round to the end? If not, only its notes and its minutes count. */
export const isFinished = round => !round.unfinished;

const sum = numbers => numbers.reduce((total, number) => total + number, 0);

/** The same numbers for any pile of answers. An empty pile gives zeros, so check `asked` first. */
export function measure(answers) {
  const asked = answers.length;
  if (asked === 0) return { asked, firstTry: 0, accuracy: 0, avgMs: 0 };
  const firstTry = answers.filter(rightFirstTime).length;
  return { asked, firstTry, accuracy: firstTry / asked, avgMs: Math.round(sum(answers.map(a => a.ms)) / asked) };
}

/**
 * How well does the student know each note?
 * @param {object[]} rounds
 * @returns {{midi: number, asked: number, firstTry: number, accuracy: number, avgMs: number}[]}
 *   Weakest note first. `firstTry` is a count, `accuracy` is firstTry / asked (0 to 1).
 */
export function noteStats(rounds) {
  const answersByNote = new Map();
  for (const answer of rounds.flatMap(round => round.answers)) {
    if (!answersByNote.has(answer.midi)) answersByNote.set(answer.midi, []);
    answersByNote.get(answer.midi).push(answer);
  }
  return [...answersByNote]
    .map(([midi, answers]) => ({ midi, ...measure(answers) }))
    // When two notes are equally accurate, the slower one is the weaker one.
    .sort((a, b) => a.accuracy - b.accuracy || b.avgMs - a.avgMs);
}

/**
 * Was this note drawn on the staff in its own colour?
 * Rounds of the first version did not save that, but there the level decided it for every note.
 */
export const wasTinted = (round, answer) =>
  answer.cue === 'sheet' && (answer.tint ?? Boolean(levelById(round.levelId)?.tint));

/** Which of the four kinds of CARDS was it? */
function cardOf(round, answer) {
  if (answer.cue !== 'sheet') return answer.cue;
  return wasTinted(round, answer) ? 'tinted' : 'black';
}

/**
 * Everything the teacher wants to know about a pile of rounds (normally the rounds of one student).
 * `accuracy` runs from 0 to 1 and `minutes` is not rounded: round them when you show them.
 * `rounds` and `lastPlayed` are about finished rounds. All other numbers count the unfinished ones too,
 * because a note that went wrong went wrong, whatever the child did afterwards.
 */
export function summarise(rounds) {
  const answers = rounds.flatMap(round => round.answers);
  const finished = rounds.filter(isFinished);
  const cardStats = card => {
    const { asked, accuracy, avgMs } = measure(
      rounds.flatMap(round => round.answers.filter(answer => cardOf(round, answer) === card)));
    return { asked, accuracy, avgMs };
  };
  return {
    rounds: finished.length,
    notes: answers.length,
    accuracy: measure(answers).accuracy,
    minutes: sum(rounds.map(round => round.durationMs)) / 60_000,
    points: sum(rounds.map(round => round.points)),
    lastPlayed: finished.length ? Math.max(...finished.map(round => round.startedAt)) : null,
    cues: Object.fromEntries(CARDS.map(card => [card, cardStats(card)])),
    weakest: noteStats(rounds)
      .filter(isWeak)
      .slice(0, 3)
      .map(note => note.midi),
  };
}

/**
 * Can we trust WHICH wrong key was played? A cable, Bluetooth and the screen say it exactly. The
 * microphone sometimes hears another note than the child played, and that is not the child's mistake.
 */
export const knowsTheKey = round => round.input !== 'mic';

/**
 * Which wrong letter was played most often in these answers? Gives all answers with that mistake,
 * oldest first, or an empty list. The right letter in the wrong octave is not a wrong letter.
 */
export function commonestMistake(answers) {
  const letterPlayed = answer => pitchClass(answer.played);
  const wrong = answers.filter(answer => answer.played !== undefined && letterPlayed(answer) !== pitchClass(answer.midi));
  const groups = wrong.map(one => wrong.filter(other => letterPlayed(other) === letterPlayed(one)));
  // ">=" means: when two mistakes are equally common, the newest one wins.
  return groups.reduce((most, group) => (group.length >= most.length ? group : most), []);
}

/**
 * What did the student play instead of this note? For the teacher: "F: played A instead, 3 times".
 * @returns {{played: number, times: number}|null} null when no mistake came twice. Once is only a slip.
 */
export function playedInstead(rounds, midi) {
  const answers = rounds.filter(knowsTheKey).flatMap(round => round.answers).filter(answer => answer.midi === midi);
  const mistakes = commonestMistake(answers);
  return mistakes.length >= 2 ? { played: mistakes.at(-1).played, times: mistakes.length } : null;
}

/**
 * The scoreboard. By 'points' the best player leads. By 'days' it is the child who practised on most
 * days, and that is something every child can win.
 * Equal numbers share a rank, and the next rank is skipped, as in sport: 1, 2, 2, 4.
 * @param {object[]} students students with equal numbers stay in the order given here
 * @param {object[]} rounds rounds of anybody else are ignored, and so are unfinished ones
 * @param {object} [options]
 * @param {number} [options.since] only count rounds started at or after this moment (ms)
 * @param {'points'|'days'} [options.by] which number makes the ranking
 */
export function leaderboard(students, rounds, { since = 0, by = 'points' } = {}) {
  const rows = students.map(student => {
    const own = rounds.filter(round => round.studentId === student.id && isFinished(round) && round.startedAt >= since);
    return { student, points: sum(own.map(round => round.points)), days: practiceDays(own), rounds: own.length };
  });
  rows.sort((a, b) => b[by] - a[by]);
  // Your rank is the place of the first row with the same number as yours.
  return rows.map(row => ({ ...row, rank: 1 + rows.findIndex(other => other[by] === row[by]) }));
}

/** Monday 00:00 of the week that `date` is in, in local time, as milliseconds. */
export function startOfWeek(date) {
  // getDay() counts from Sunday = 0. We need the days since Monday, so Sunday becomes 6.
  const daysSinceMonday = (date.getDay() + 6) % 7;
  // Building a new date, instead of subtracting hours, stays right when the clocks change.
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday).getTime();
}
