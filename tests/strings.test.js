import test from 'node:test';
import assert from 'node:assert/strict';

import { LANGUAGES, language } from '../js/strings/language.js';

const FILES = ['student', 'teacher', 'names'];
const load = async code => Object.fromEntries(await Promise.all(FILES.map(async file =>
  [file, (await import(`../js/strings/${code}/${file}.js`)).default])));
const words = Object.fromEntries(await Promise.all(Object.keys(LANGUAGES).map(async code => [code, await load(code)])));

/** Every entry as "path: what it is", for example "student.hello: function with 1". */
function shape(value, path = '') {
  if (typeof value === 'function') return [`${path}: function with ${value.length}`];
  if (typeof value === 'object') return Object.keys(value).sort().flatMap(key => shape(value[key], path ? `${path}.${key}` : key));
  return [`${path}: ${typeof value}`];
}

/** Every text in a language, as [path, text]. */
function texts(value, path = '') {
  if (typeof value === 'string') return [[path, value]];
  // A sentence with a value in it. The 3 is only there to get the words.
  if (typeof value === 'function') return [[path, String(value(...Array(value.length).fill(3)))]];
  if (typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, one]) => texts(one, path ? `${path}.${key}` : key));
}

test('the app starts in Mongolian', () => {
  assert.equal(language, 'mn');
});

for (const code of Object.keys(LANGUAGES)) {
  test(`${code}: no word is missing and none is left over`, () => {
    assert.deepEqual(shape(words[code]), shape(words.en));
  });
}

test('the Mongolian words are in Cyrillic, apart from names that everybody writes in Latin letters', () => {
  const known = /Bluetooth|MIDI|Chrome|Safari|Android|Windows|Mac|iPhone|iPad|Smart Pianist|Nearby devices|Allow|YDP-166|incognito|https|\bC\b|NaN|undefined/g; // the last two, because 3 is not a real value for every sentence
  const latin = texts(words.mn).filter(([, text]) => /[a-z]/i.test(text.replace(known, '')));
  assert.deepEqual(latin, []);
});

test('Mongolian sentences with a value in them', () => {
  const { student, teacher } = words.mn;
  assert.equal(student.hello('Өнөржаргал'), 'Сайн уу, Өнөржаргал!');
  assert.equal(student.picturePlace(2), '2-р зураг: хоосон');
  assert.equal(teacher.day(Date.now()), 'Өнөөдөр');
  assert.match(teacher.day(Date.now() - 3 * 86_400_000), /^3 хоногийн өмнө$/);
  assert.equal(teacher.day(new Date(2020, 1, 5).getTime()), '2020 оны 2-р сарын 5');
  assert.match(teacher.dayAndTime(new Date(2020, 1, 5, 9, 7).getTime()), /, 09:07$/);
});
