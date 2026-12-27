import test from 'node:test';
import assert from 'node:assert/strict';

import { copyFileName, isCopyDue } from '../js/screens/teacher/copy.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 2, 20, 10).getTime();
const ROUNDS = [{}]; // only whether there are any matters here

test('the file of a copy has the date of this device in its name', () => {
  assert.equal(copyFileName(new Date(2026, 2, 9, 0, 30)), 'piano-notes-2026-03-09.json');
  assert.equal(copyFileName(new Date(2026, 11, 31, 23, 59)), 'piano-notes-2026-12-31.json');
});

test('a class without a copy: time to save one as soon as something was played', () => {
  assert.equal(isCopyDue(null, [], NOW), false);
  assert.equal(isCopyDue(null, ROUNDS, NOW), true);
});

test('a copy is old after 14 days', () => {
  assert.equal(isCopyDue(NOW, ROUNDS, NOW), false);
  assert.equal(isCopyDue(NOW - 14 * DAY, ROUNDS, NOW), false);
  assert.equal(isCopyDue(NOW - 14 * DAY - 1, ROUNDS, NOW), true);
});

test('a copy from the future: a small difference is fine, a wrong clock does not switch the mark off for ever', () => {
  assert.equal(isCopyDue(NOW + DAY, ROUNDS, NOW), false);
  assert.equal(isCopyDue(NOW + 300 * DAY, ROUNDS, NOW), true);
});
