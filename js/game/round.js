// The rules of one round of practice: which note comes next, was the key right, how many points.
//
// Nothing here touches the screen, a timer or the sound. The time and the randomness are handed in
// from outside, so a test can play a thousand rounds in a second and get the same result every time.
//
// One question goes like this:
//   the screen shows round.current  ->  the student plays a key  ->  round.press() says what it was
//   ->  after a right answer the screen celebrates for a moment, then calls round.next()

import { isBlack, pitchClass } from '../music/notes.js';

const FIRST_TRY_POINTS = 10;
const SPEED_POINTS = 5;
const HELPED_POINTS = 4;

// Only a note's latest answers decide if it is hard. What was hard last month may be easy today.
const RECENT_ANSWERS = 8;

// How strongly hard notes are preferred. A hard note weighs 1 + this, an easy note weighs 1.
const EXTRA_PRACTICE = 6;

// A child may walk away in the middle of a round. No single wait counts for more than a minute,
// otherwise one dinner break would ruin the average time and the practice minutes.
const LONGEST_WAIT_MS = 60_000;
const limitWait = ms => Math.min(LONGEST_WAIT_MS, Math.max(0, ms));

/** Did the student find this note at the first try, without help? This is what "accuracy" counts. */
export const rightFirstTime = answer => answer.misses === 0 && !answer.hinted;

/** A copy of the list in random order, like shuffling a pack of cards. */
function shuffled(list, random) {
  const cards = [...list];
  for (let last = cards.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [cards[last], cards[other]] = [cards[other], cards[last]];
  }
  return cards;
}

/**
 * A lucky draw where some items have more tickets than others.
 * `weights` are the ticket counts, in the same order as `items`.
 */
function draw(items, weights, random) {
  let ticket = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const winner = items.findIndex((_, i) => (ticket -= weights[i]) < 0);
  return items[Math.max(0, winner)];
}

/** How hard is a note for this student? 0 = easy, 1 = goes wrong every time. */
function difficulty(midi, answers, pace) {
  const recent = answers.filter(answer => answer.midi === midi).slice(-RECENT_ANSWERS);
  // Never asked before: count it as half hard, so the new notes of a level are met early.
  if (recent.length === 0) return 0.5;
  const trouble = recent.map(answer => {
    if (!rightFirstTime(answer)) return 1;
    return answer.ms > pace * 2000 ? 0.5 : 0; // right, but so slow that it earned no speed bonus
  });
  return trouble.reduce((sum, value) => sum + value, 0) / recent.length;
}

/** Notes below middle C go on the bass staff, notes above it on the treble staff. */
function chooseClef(midi, notes, random) {
  if (midi !== 60) return midi < 60 ? 'bass' : 'treble';
  // Middle C sits exactly between the two staves, so it goes where the level's other notes are.
  const below = notes.some(note => note < 60);
  const above = notes.some(note => note > 60);
  if (below && above) return random() < 0.5 ? 'bass' : 'treble';
  return below ? 'bass' : 'treble';
}

/** Full bonus within the level's pace, then less and less, nothing from twice the pace on. */
function speedBonus(ms, pace) {
  const left = 2 - ms / 1000 / pace;
  return Math.round(SPEED_POINTS * Math.min(1, Math.max(0, left)));
}

function starsFor(share) {
  if (share >= 0.9) return 3;
  return share >= 0.7 ? 2 : 1; // finishing a round is always worth a star
}

/**
 * Start a round.
 * @param {object} options
 * @param {object} options.level one row of LEVELS
 * @param {object[]} [options.history] this student's earlier answers in one flat list, oldest first
 * @param {() => number} [options.random] gives a number from 0 up to 1, like Math.random
 */
export function createRound({ level, history = [], random = Math.random }) {
  const answers = [];
  let cueBag = [];

  // About the question on the music stand now. `current` is null when the round is finished.
  let current = null;
  let answered = false;
  let misses = 0;
  let hinted = false;
  let shownAt = null;

  let points = 0;
  let streak = 0;
  let bestStreak = 0;
  let durationMs = 0;
  let lastMoment = null;

  function pickNote(cue) {
    const possible = level.notes.filter(midi => {
      if (cue === 'colour' && isBlack(midi)) return false; // black keys have no colour
      // Never the same LETTER twice in a row, not even in another octave: a card with "C"
      // followed by another card with "C" looks as if nothing happened.
      return !current || pitchClass(midi) !== pitchClass(current.midi);
    });
    // This round's answers count too, so a missed note comes back while it is still fresh.
    // Dividing by the times it was asked in this round leaves room for all the other notes.
    const weights = possible.map(midi => {
      const askedNow = answers.filter(answer => answer.midi === midi).length;
      return (1 + EXTRA_PRACTICE * difficulty(midi, [...history, ...answers], level.pace)) / (1 + askedNow);
    });
    return draw(possible, weights, random);
  }

  function ask() {
    if (answers.length === level.questions) {
      current = null;
      return;
    }
    // Cues are dealt like cards: use up the whole shuffled pack before shuffling a new one.
    // Pure chance could give six letters in a row, a pack cannot.
    if (cueBag.length === 0) cueBag = shuffled(level.cues, random);
    const cue = cueBag.pop();
    const midi = pickNote(cue);
    current = {
      index: answers.length,
      midi,
      cue,
      prefer: level.flats && random() < 0.5 ? 'flat' : 'sharp',
      clef: chooseClef(midi, level.notes, random),
      tint: level.tint,
    };
    answered = false;
    misses = 0;
    hinted = false;
  }

  /** Add the time since the last thing that happened to the length of the round. */
  function countTime(now) {
    if (lastMoment !== null) durationMs += limitWait(now - lastMoment);
    lastMoment = now;
  }

  function start(now) {
    countTime(now);
    shownAt = now;
  }

  function rightAnswer(now) {
    const ms = Math.round(limitWait(now - shownAt));
    const { midi, cue, clef, prefer } = current; // how it was asked, so the note can be shown like that again
    const answer = { midi, cue, clef, prefer, ms, misses, hinted };
    const clean = rightFirstTime(answer);
    const earned = clean ? FIRST_TRY_POINTS + speedBonus(ms, level.pace) : HELPED_POINTS;
    answers.push(answer);
    answered = true;
    points += earned;
    streak = clean ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
    return { result: 'right', points: earned, streak };
  }

  ask();

  return {
    /** How many questions this round has. */
    total: level.questions,
    /** The question to show, or null when the round is finished. Its `index` counts from 0. */
    get current() { return current; },
    /** All points so far. */
    get points() { return points; },
    /** Notes in a row that were right first time, without help. */
    get streak() { return streak; },

    /** Start the clock for the question on show. Keys played before this are ignored. */
    start,

    /**
     * The student played a key.
     * @returns {{result: 'right'|'wrong'|'octave'|'ignored', points: number, streak: number, direction?: 'higher'|'lower'}}
     *   `points` is what this one key earned. The total is in round.points.
     */
    press(midi, now) {
      if (!current || answered || shownAt === null) return { result: 'ignored', points: 0, streak };
      countTime(now);
      const sameLetter = pitchClass(midi) === pitchClass(current.midi);
      // A colour or a letter says nothing about high or low, so any C is a right C.
      // Sheet music does say it, so there it must be the exact key.
      const right = current.cue === 'sheet' ? midi === current.midi : sameLetter;
      if (right) return rightAnswer(now);
      if (sameLetter) {
        // The student read the letter correctly. That deserves a pointer, not a mistake.
        return { result: 'octave', points: 0, streak, direction: current.midi > midi ? 'higher' : 'lower' };
      }
      misses++;
      streak = 0;
      return { result: 'wrong', points: 0, streak };
    },

    /** Call this when the app shows the right key. The note then earns fewer points. */
    needHint() {
      hinted = true; // the next question starts with a clean slate again
    },

    /**
     * Move on to the next question and start its clock. This only works after a right answer,
     * so calling it twice by accident can never skip a question.
     */
    next(now) {
      if (current && answered) {
        ask();
        start(now);
      }
      return current;
    },

    /** The finished round in the shape the store saves. */
    summary({ studentId, input, startedAt }) {
      return {
        id: `round-${startedAt.toString(36)}-${random().toString(36).slice(2, 10)}`,
        studentId,
        levelId: level.id,
        startedAt,
        durationMs: Math.round(durationMs),
        input,
        points,
        stars: starsFor(answers.filter(rightFirstTime).length / level.questions),
        bestStreak,
        answers: [...answers],
      };
    },
  };
}
