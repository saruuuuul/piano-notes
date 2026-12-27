// Turns numbers into short text and back. A link has little room: written out as JSON, a week of
// practice would be far too long for a chat message.
//
// THE BIG IDEA: a computer can write every number with only the digits 0 and 1. With one such digit you
// can count from 0 to 1, with two from 0 to 3, with three from 0 to 7, and each further digit doubles
// it. So we first decide how much room a number gets, and then write exactly that many digits.
//
//   room 7 is enough for 0 to 127, so the note 60 becomes   0111100
//   room 1 is enough for yes or no, so "yes" becomes        1
//
// All digits go into one long row without spaces. The reader knows the same rooms, so it knows where one
// number ends and the next one begins. At the end every six digits together become one letter: six
// digits can count from 0 to 63, and there are 64 letters and signs that are safe in every web address.
//
// A room can be one of three things:
//   7                        a number with 7 digits
//   { midi: 7, hinted: 1 }   an object: first midi, then hinted
//   [7]                      a list of numbers with 7 digits each. How many there are is written first.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const DIGITS_IN_A_LETTER = 6;
const LIST_LENGTH = 6; // the room for "how many are in this list", so a list holds up to 63 things

/** Whole numbers from 0 on, in the digits 0 and 1, with zeros in front to fill the room. */
function numberToDigits(number, room) {
  // One number that is too long would push all the others out of their place. Better no letter than a wrong one.
  if (!Number.isInteger(number) || number < 0 || number >= 2 ** room) {
    throw new RangeError(`${number} does not fit into ${room} digits.`);
  }
  return number.toString(2).padStart(room, '0');
}

function toDigits(room, value) {
  if (Array.isArray(room)) {
    return numberToDigits(value.length, LIST_LENGTH) + value.map(one => toDigits(room[0], one)).join('');
  }
  if (typeof room === 'object') {
    return Object.entries(room).map(([field, itsRoom]) => toDigits(itsRoom, value[field])).join('');
  }
  return numberToDigits(value, room);
}

/**
 * Write a value as letters.
 * @param {number|object|object[]} room how many digits each number gets, see above
 * @param {number|object|object[]} value built like the room: the same fields, with whole numbers from 0 on
 * @throws {RangeError} when a number does not fit into its room
 */
export function pack(room, value) {
  const digits = toDigits(room, value);
  const length = Math.ceil(digits.length / DIGITS_IN_A_LETTER);
  return Array.from({ length }, (_, i) => {
    const six = digits.slice(i * DIGITS_IN_A_LETTER, (i + 1) * DIGITS_IN_A_LETTER);
    return ALPHABET[parseInt(six.padEnd(DIGITS_IN_A_LETTER, '0'), 2)];
  }).join('');
}

/**
 * Read what pack() wrote with the same room. When the text is too short, the numbers at the end are
 * NaN (not a number), so check what you get before you use it.
 */
export function unpack(room, letters) {
  const digits = [...letters].map(letter => numberToDigits(ALPHABET.indexOf(letter), DIGITS_IN_A_LETTER)).join('');
  let place = 0; // how far we have read

  function take(room) {
    if (Array.isArray(room)) return Array.from({ length: take(LIST_LENGTH) }, () => take(room[0]));
    if (typeof room === 'object') {
      return Object.fromEntries(Object.entries(room).map(([field, itsRoom]) => [field, take(itsRoom)]));
    }
    const number = parseInt(digits.slice(place, place + room), 2);
    place += room;
    return number;
  }

  return take(room);
}

const CHECK_ROOM = 30;       // five letters
const PRIME = 1_000_000_007; // just fits into 30 digits
const STIR = 7_654_321;      // any large number will do

/**
 * Put a check sum behind a text, like the last digit of a bank card number. It is worked out from all
 * the letters before it. Is a letter missing or different? Then the sum does not fit any more.
 * It finds accidents, not cheating: anybody who reads this file can work out the sum for a text of his own.
 */
export function withCheck(text) {
  let sum = 0;
  // Multiplying after each letter stirs it through the whole sum, and makes the order of the letters
  // count too. Because PRIME is a prime number, one changed letter always gives another sum.
  for (const letter of text) sum = ((sum + letter.charCodeAt(0)) * STIR) % PRIME;
  return `${text}.${pack(CHECK_ROOM, sum)}`;
}
