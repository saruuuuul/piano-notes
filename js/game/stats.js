// Turns saved rounds into the numbers on the scoreboard and on the teacher's page.
// Every function here only reads its input and returns something new.

import { rightFirstTime } from './round.js';

const CUES = ['colour', 'letter', 'sheet'];

/** Nothing is called weak before this many tries. One slip of the finger proves nothing. */
export const ENOUGH_TRIES = 3;
const GOOD_ACCURACY = 0.8;

/** Does this need practice? Works for the numbers of one note, of one kind of card or of everything. */
export const isWeak = ({ asked, accuracy }) => asked >= ENOUGH_TRIES && accuracy < GOOD_ACCURACY;

const sum = numbers => numbers.reduce((total, number) => total + number, 0);

/** The same three numbers for any pile of answers. An empty pile gives zeros, so check `asked` first. */
function measure(answers) {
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
 * Everything the teacher wants to know about a pile of rounds (normally the rounds of one student).
 * `accuracy` runs from 0 to 1 and `minutes` is not rounded: round them when you show them.
 */
export function summarise(rounds) {
  const answers = rounds.flatMap(round => round.answers);
  const cueStats = cue => {
    const { asked, accuracy, avgMs } = measure(answers.filter(answer => answer.cue === cue));
    return { asked, accuracy, avgMs };
  };
  return {
    rounds: rounds.length,
    notes: answers.length,
    accuracy: measure(answers).accuracy,
    minutes: sum(rounds.map(round => round.durationMs)) / 60_000,
    points: sum(rounds.map(round => round.points)),
    lastPlayed: rounds.length ? Math.max(...rounds.map(round => round.startedAt)) : null,
    cues: Object.fromEntries(CUES.map(cue => [cue, cueStats(cue)])),
    weakest: noteStats(rounds)
      .filter(isWeak)
      .slice(0, 3)
      .map(note => note.midi),
  };
}

/**
 * The scoreboard: most points first.
 * Equal points share a rank, and the next rank is skipped, as in sport: 1, 2, 2, 4.
 * @param {object[]} students students with equal points stay in the order given here
 * @param {object[]} rounds rounds of anybody else are ignored
 * @param {{since?: number}} [options] only count rounds started at or after this moment (ms)
 */
export function leaderboard(students, rounds, { since = 0 } = {}) {
  const rows = students.map(student => {
    const own = rounds.filter(round => round.studentId === student.id && round.startedAt >= since);
    return { student, points: sum(own.map(round => round.points)), rounds: own.length };
  });
  rows.sort((a, b) => b.points - a.points);
  // Your rank is the place of the first row with as many points as you have.
  return rows.map(row => ({ ...row, rank: 1 + rows.findIndex(other => other.points === row.points) }));
}

/** Monday 00:00 of the week that `date` is in, in local time, as milliseconds. */
export function startOfWeek(date) {
  // getDay() counts from Sunday = 0. We need the days since Monday, so Sunday becomes 6.
  const daysSinceMonday = (date.getDay() + 6) % 7;
  // Building a new date, instead of subtracting hours, stays right when the clocks change.
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday).getTime();
}
