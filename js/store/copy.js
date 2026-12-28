// The backup copy: everything on this device as one text. The teacher keeps it as a file.
//
// The most important promise: a copy that this app wrote can always be opened again. Nobody wants to
// find out on the day the tablet breaks that the file is no good. So writing and reading ask the same
// question about every round, see fitsTheCopy. Writing leaves out a round that does not fit, which can
// only be a damaged one. Reading refuses the whole file, because then somebody changed it.

import { T } from '../strings/teacher.js';
import {
  ANY_TIME, cleanRound, cleanSettings, cleanStudent, isRound, isSettings, isStudent, isTime,
} from './shape.js';

const APP = 'piano-notes';

/** Make this 2 when copies change so much that this version of the app could not read them any more. */
const VERSION = 1;

// A browser keeps about 5 million characters for one app. Something much longer cannot be our copy,
// and only reading it could freeze a tablet.
const LONGEST_COPY = 10_000_000;

/** Say no in a way the screen understands: it has one plain sentence for each `reason`. */
export function refuse(reason) {
  throw Object.assign(new Error(`This copy cannot be opened: ${reason}.`), { reason });
}

/** Makes the question for the rounds: is it a real round, of one of these students, and not here twice? */
function fitsTheCopy(students) {
  const owners = new Set(students.map(student => student.id));
  const seen = new Set();
  return round => {
    if (!isRound(round, ANY_TIME) || !owners.has(round.studentId) || seen.has(round.id)) return false;
    seen.add(round.id);
    return true;
  };
}

/** The text of a copy. The PIN is left out: a file travels, and a PIN should not travel with it. */
export function writeCopy({ students, rounds, settings }, savedAt) {
  return JSON.stringify({
    note: T.copyNote, // stands first, so that a person who opens the file reads it first
    app: APP,
    version: VERSION,
    savedAt,
    students,
    rounds: rounds.filter(fitsTheCopy(students)).map(cleanRound),
    settings,
  });
}

/**
 * What is in this copy? Everything in the answer is checked, and new objects hold only the known fields.
 * @throws {Error} with `reason` 'not-a-copy' or 'too-new' (made by a newer version of this app)
 */
export function parseCopy(text) {
  if (typeof text !== 'string' || text.length > LONGEST_COPY) refuse('not-a-copy');
  let copy = null;
  try {
    copy = JSON.parse(text);
  } catch {
    // Not JSON, so it is a photo, a letter, or half a copy. The next line refuses it.
  }
  if (copy?.app !== APP) refuse('not-a-copy');
  if (copy.version > VERSION) refuse('too-new');

  const { version, savedAt, students, rounds, settings } = copy;
  const real = version === VERSION
    && isTime(savedAt, ANY_TIME)
    && Array.isArray(students) && students.every(student => isStudent(student, ANY_TIME))
    && new Set(students.map(student => student.id)).size === students.length
    && Array.isArray(rounds) && rounds.every(fitsTheCopy(students))
    && isSettings(settings);
  if (!real) refuse('not-a-copy');

  return {
    savedAt,
    students: students.map(cleanStudent),
    rounds: rounds.map(cleanRound),
    settings: { ...cleanSettings(settings), lastCopyAt: savedAt },
  };
}
