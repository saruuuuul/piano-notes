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

// Which share of the notes must be right first time?
const THREE_STARS = 0.9;
const TWO_STARS = 0.7;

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

/** The points for one answered note. */
const pointsFor = (answer, pace) =>
  (rightFirstTime(answer) ? FIRST_TRY_POINTS + speedBonus(answer.ms, pace) : HELPED_POINTS);

const shareRight = answers => answers.filter(rightFirstTime).length / answers.length;

function starsFor(answers) {
  const share = shareRight(answers);
  const sheets = answers.filter(answer => answer.cue === 'sheet');
  // Two stars open the next level, so they must mean "can read this". Without this rule a child could
  // miss nearly every note on the staff and make up for it with the easy colour and letter cards.
  const canRead = sheets.length === 0 || shareRight(sheets) >= TWO_STARS;
  if (share >= THREE_STARS && canRead) return 3;
  return share >= TWO_STARS && canRead ? 2 : 1; // finishing a round is always worth a star
}

/**
 * What is a finished round worth? This is the only place where points and stars are worked out, so a
 * round that arrives from another device gets exactly what it would have got here.
 * @param {object[]} answers all answers of a FINISHED round. An unfinished one is worth nothing.
 * @param {{pace: number}} level the level it was played on. Only its pace is needed.
 * @returns {{points: number, stars: 1|2|3, bestStreak: number}}
 */
export function rate(answers, level) {
  let points = 0;
  let streak = 0;
  let bestStreak = 0;
  for (const answer of answers) {
    points += pointsFor(answer, level.pace);
    streak = rightFirstTime(answer) ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }
  return { points, stars: starsFor(answers), bestStreak };
}

/**
 * Start a round.
 * @param {object} options
 * @param {object} options.level one row of LEVELS, or what levelFor() or homeworkLevel() made of it
 * @param {object[]} [options.history] this student's earlier answers in one flat list, oldest first
 * @param {() => number} [options.random] gives a number from 0 up to 1, like Math.random
 */
export function createRound({ level, history = [], random = Math.random }) {
  const answers = [];
  const onlyTwoLetters = new Set(level.notes.map(pitchClass)).size === 2;
  let cueBag = [];
  let id = null;

  // About the question on the music stand now. `current` is null when the round is finished.
  let current = null;
  let found = false;    // the right key was played, and next() was not called yet
  let misses = 0;
  let played = null;    // the first key that was not the right one
  let hinted = false;
  let shownAt = null;

  let streak = 0;
  let durationMs = 0;
  let lastMoment = null;

  function pickNote(cue) {
    const possible = level.notes.filter(midi => {
      if (cue === 'colour' && isBlack(midi)) return false; // black keys have no colour
      // Homework may have only two letters. If they always took turns, a child could play the round
      // with closed eyes. So a letter may come again, if it is shown in another way than before.
      if (onlyTwoLetters && current && cue !== current.cue) return true;
      // Otherwise never the same LETTER twice in a row, not even in another octave: a card with "C"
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
    found = false;
    misses = 0;
    played = null;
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
    // Reading a note by its colour is much easier than reading a black one, so remember which it was.
    if (cue === 'sheet') answer.tint = current.tint && !isBlack(midi);
    if (played !== null) answer.played = played;
    answers.push(answer);
    found = true;
    streak = rightFirstTime(answer) ? streak + 1 : 0;
    return { result: 'right', points: pointsFor(answer, level.pace), streak };
  }

  ask();

  return {
    /** How many questions this round has. */
    total: level.questions,
    /** The question to show, or null when the round is finished. Its `index` counts from 0. */
    get current() { return current; },
    /** How many notes are answered so far. */
    get answered() { return answers.length; },
    /** All points so far. */
    get points() { return rate(answers, level).points; },
    /** Notes in a row that were right first time, without help. */
    get streak() { return streak; },

    /** Start the clock for the question on show. Keys played before this are ignored. */
    start,

    /**
     * The student played a key.
     * @returns {{result: 'right'|'wrong'|'octave'|'ignored', points: number, streak: number, direction?: 'higher'|'lower'}}
     *   `points` is what this one key earned. The total is in round.points.
     *   `direction` is where the right key is, seen from the key that was played. Only on sheet music.
     */
    press(midi, now) {
      if (!current || found || shownAt === null) return { result: 'ignored', points: 0, streak };
      countTime(now);
      const sameLetter = pitchClass(midi) === pitchClass(current.midi);
      // A colour or a letter says nothing about high or low, so any C is a right C.
      // Sheet music does say it, so there it must be the exact key.
      const onStaff = current.cue === 'sheet';
      const right = onStaff ? midi === current.midi : sameLetter;
      if (right) return rightAnswer(now);

      played ??= midi;
      const pointer = onStaff && { direction: current.midi > midi ? 'higher' : 'lower' };
      // Right letter, wrong octave: the student read the letter correctly. That is not a mistake.
      if (sameLetter) return { result: 'octave', points: 0, streak, ...pointer };
      misses++;
      streak = 0;
      return { result: 'wrong', points: 0, streak, ...pointer };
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
      if (current && found) {
        ask();
        start(now);
      }
      return current;
    },

    /**
     * The round in the shape the store saves. This may be asked at any time and more than once: when a
     * child leaves halfway, the round is saved as unfinished, and finishing it later replaces it.
     * That works because the id always stays the same.
     */
    summary({ studentId, input, startedAt, homeworkId }) {
      id ??= `round-${startedAt.toString(36)}-${random().toString(36).slice(2, 10)}`;
      const unfinished = answers.length < level.questions;
      return {
        id,
        studentId,
        levelId: level.id,
        startedAt,
        durationMs: Math.round(durationMs),
        input,
        ...rate(answers, level),
        // Otherwise a child could collect points by starting rounds and never finishing them.
        ...(unfinished && { unfinished: true, points: 0, stars: 0 }),
        ...(homeworkId && { homeworkId }),
        answers: [...answers],
      };
    },
  };
}
