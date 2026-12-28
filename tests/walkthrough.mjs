// The whole journey in a real browser: a guest, a teacher, two students, a piano. About a minute per language.
//
// This is NOT part of `npm test`, because it needs Playwright (a program that drives a browser), and
// this project has no dependencies on purpose. To run it, install Playwright somewhere once:
//     npm install --global playwright && npx playwright install chromium
//     export NODE_PATH="$(npm root --global)"
// and then, from the project folder:
//     node tests/walkthrough.mjs mn                 the app in Mongolian, only check
//     node tests/walkthrough.mjs en some/folder     in English, and save pictures of every screen there
//
// It plays like a person: it looks at the card on the music stand, works out the note, and presses
// that key. It never looks inside the game's code, so it notices when the screen shows the wrong thing.
// The words it looks for come from js/strings/, so changing a sentence there does not break it.

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { GLYPHS } from '../js/music/glyphs.js';
import { NOTE_LOOK } from '../js/music/notes.js';
import { LANGUAGES } from '../js/strings/language.js';
import { serve } from './serve.js';

const { chromium } = createRequire(import.meta.url)('playwright');

const [, , LANGUAGE = 'mn', PICTURES_IN] = process.argv;
assert.ok(LANGUAGES[LANGUAGE], `Choose a language: ${Object.keys(LANGUAGES).join(' or ')}`);
const words = async file => (await import(`../js/strings/${LANGUAGE}/${file}.js`)).default;
const [T, TEACHER, N] = [await words('student'), await words('teacher'), await words('names')];

if (PICTURES_IN) mkdirSync(PICTURES_IN, { recursive: true });

// Every screen is tried in all these sizes. The ones with `picture` are also photographed.
const SIZES = [
  { width: 360, height: 640 },
  { width: 390, height: 844, picture: true },
  { width: 740, height: 360, picture: true },
  { width: 768, height: 1024 },
  { width: 1280, height: 800, picture: true },
];
const NORMAL = { width: 1280, height: 800 };

const problems = []; // texts that are cut off and everything the browser complained about

const server = await serve();
const address = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();

/** A fresh visitor: an empty browser that reports every error. */
async function newVisitor(prepare) {
  const page = await (await browser.newContext({ viewport: NORMAL })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => problems.push(`page error: ${error.message}`));
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) problems.push(`console: ${message.text()}`);
  });
  page.on('response', response => response.status() >= 400 && problems.push(`${response.status()}: ${response.url()}`));
  if (prepare) await page.addInitScript(prepare);
  await page.goto(address);
  if (await page.locator('html').getAttribute('lang') !== LANGUAGE) {
    await click(page, LANGUAGES[LANGUAGE]);
    await page.waitForSelector(`html[lang="${LANGUAGE}"]`);
  }
  return page;
}

/** Press a key of the pretend piano, see stories 2 and 3. */
const strike = (visitor, midi) => visitor.evaluate(note => window.strike(note), midi);
const step = text => console.log(`  ok  ${text}`);
const screen = (page, name) => page.waitForSelector(`#app[data-screen="${name}"]`);
const click = (page, text) => page.getByRole('button', { name: text }).first().click();
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('piano-notes') || 'null'));

/** Texts that do not fit into their own box. The name tags on the shelf may shorten a long name with "…". */
const cutOff = page => page.evaluate(() => [...document.querySelectorAll('#app *:not(.name-tag, .only-spoken, svg, svg *)')]
  .filter(el => [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.data.trim()))
  .filter(el => getComputedStyle(el).display !== 'inline' && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1)
  .map(el => `"${el.textContent}" (${el.className || el.tagName}, ${el.scrollWidth - el.clientWidth}px)`));

/** Look at this screen in every size. Nothing may stick out at the side, and no text may be cut off. */
async function look(page, name) {
  await page.evaluate(() => document.fonts.ready);
  for (const { picture, ...size } of SIZES) {
    await page.setViewportSize(size);
    await page.waitForTimeout(picture && PICTURES_IN ? 350 : 60);
    const tooWide = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth);
    assert.ok(tooWide <= 0, `${name} is ${tooWide}px too wide at ${size.width}x${size.height}`);
    for (const text of await cutOff(page)) problems.push(`${name} at ${size.width}x${size.height}: cut off ${text}`);
    if (picture && PICTURES_IN) await page.screenshot({ path: join(PICTURES_IN, `${name}-${size.width}x${size.height}.png`), fullPage: true });
  }
  await page.setViewportSize(NORMAL);
}

// ---------------------------------------------------------------- reading the question

const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const LETTERS = Object.keys(NATURAL);
const LETTER_OF_COLOUR = Object.fromEntries(LETTERS.map(letter => [N.colours[NOTE_LOOK[letter].colour], letter]));

/** Sheet music, read as a person does: count lines from the bottom line, then look at the sign. */
function readSheet({ label, notehead, signs }) {
  const height = (4 - notehead) * 2;                       // 0 = bottom line, 1 = the space above it
  const fromC0 = height + (label === N.staffs.treble ? 30 : 18); // bottom line: E4 = 30 letters above C0, G2 = 18
  const midi = 12 * (Math.floor(fromC0 / 7) + 1) + NATURAL[LETTERS[fromC0 % 7]];
  return midi + (signs.includes(GLYPHS.sharp.d) ? 1 : signs.includes(GLYPHS.flat.d) ? -1 : 0);
}

/** Which key does the card ask for? A colour or a letter may be any octave, so we take the middle one. */
async function readCard(page) {
  const card = page.locator('.stand .cue:not(.notice)');
  await card.waitFor();
  const seen = await card.evaluate((el, noteheadShape) => {
    const drawing = el.querySelector('[role="img"]');
    const paths = [...el.querySelectorAll('path')];
    const notehead = paths.find(path => path.getAttribute('d') === noteheadShape);
    return {
      cue: ['colour', 'letter', 'sheet'].find(kind => el.classList.contains(`cue-${kind}`)),
      label: drawing.getAttribute('aria-label'),
      notehead: notehead && Number(notehead.getAttribute('transform').match(/translate\(\S+ (\S+)\)/)[1]),
      signs: paths.map(path => path.getAttribute('d')),
    };
  }, GLYPHS.notehead.d);
  if (seen.cue === 'sheet') return { cue: seen.cue, midi: readSheet(seen) };
  if (seen.cue === 'colour') return { cue: seen.cue, midi: 60 + NATURAL[LETTER_OF_COLOUR[seen.label]] };
  const [letter, sign] = seen.label.split(' ');
  return { cue: seen.cue, midi: 60 + NATURAL[letter] + (sign === N.accidentals.sharp ? 1 : sign === N.accidentals.flat ? -1 : 0) };
}

/** Press a key near its front end, where a finger lands and no black key is in the way. */
async function pressOnScreen(page, midi) {
  const key = await page.locator(`.key[data-midi="${midi}"]`).boundingBox();
  await page.mouse.click(key.x + key.width / 2, key.y + key.height * 0.85);
}

/**
 * Play a whole round without mistakes, except where `before` does something first.
 * @param {(page, midi: number) => Promise} press how to play a key
 * @param {(question: {cue: string, midi: number}, index: number) => Promise} [before]
 */
async function playRound(page, press, before) {
  await screen(page, 'practice');
  const total = await page.locator('.light').count();
  for (let i = 0; i < total; i++) {
    await page.waitForFunction(n => document.querySelector(`.light:nth-child(${n})`)?.matches('.now'), i + 1);
    const question = await readCard(page);
    await before?.(question, i);
    await press(page, question.midi);
    await page.waitForFunction(n => document.querySelector(`.light:nth-child(${n})`)?.matches('.lit'), i + 1);
    assert.equal(await page.locator('.key[data-state="right"]').count(), 1, 'exactly one key turns green');
  }
  await screen(page, 'results');
  return total;
}

// ---------------------------------------------------------------- story 1: guest, teacher, students

async function guestTeacherAndStudents() {
  const page = await newVisitor();

  await screen(page, 'who');
  await look(page, 'who-first-time');
  await click(page, T.justPlay);
  await screen(page, 'home');
  assert.equal(await page.locator('button.stop').count(), 10, 'a guest may try every level');
  await look(page, 'home-guest');

  await page.locator('[data-level="1"]').click();
  await playRound(page, pressOnScreen, async ({ midi }, i) => {
    const other = midi === 60 ? 62 : 60;
    if (i === 1) {
      await pressOnScreen(page, other);
      await page.waitForSelector(`.key[data-midi="${other}"][data-state="wrong"]`);
      await look(page, 'practice-wrong');
    }
    if (i === 2) {
      for (let miss = 0; miss < 3; miss++) await pressOnScreen(page, other);
      await page.waitForSelector(`.key[data-midi="${midi}"][data-state="hint"]`);
      await look(page, 'practice-hint');
    }
  });
  await page.waitForSelector('.practise-card');
  await page.waitForTimeout(1500); // the stars land first, then the buttons appear
  await look(page, 'results-with-notes-to-practise');
  assert.equal(await saved(page), null, 'nothing is saved for a guest');
  step('a guest plays a round with two mistakes; the right key glows after three; nothing is saved');

  await click(page, T.path);
  await screen(page, 'home');
  await click(page, T.back);
  await screen(page, 'who');

  const typePin = async pin => { for (const digit of pin) await page.locator('.gate-key', { hasText: digit }).click(); };
  await click(page, T.teacher);
  await screen(page, 'gate');
  await look(page, 'gate-new-pin');
  await typePin('4826');
  await page.getByText(TEACHER.gate.again).waitFor();
  await typePin('4826');
  await screen(page, 'teacher');
  await look(page, 'teacher-no-students');
  step('the first visit makes the teacher PIN');

  /** Add a student as the teacher does, and read the secret pictures from the page. */
  async function addStudent(name, picture) {
    await click(page, TEACHER.addStudent);
    await page.getByLabel(TEACHER.nameLabel, { exact: true }).waitFor();
    if (picture) await look(page, 'teacher-add-student');
    await page.getByLabel(TEACHER.nameLabel, { exact: true }).fill(name);
    await page.getByRole('button', { name: TEACHER.add, exact: true }).click();
    await page.locator('.secret').waitFor();
    if (picture) await look(page, 'teacher-secret-pictures');
    const pictures = await page.locator('.secret li span').allTextContents();
    await click(page, TEACHER.done);
    await page.locator('button.pupil', { hasText: name }).waitFor();
    return pictures;
  }
  const secret = await addStudent('Бат', true);
  await addStudent('Өнөржаргал');
  await click(page, TEACHER.leave);
  await screen(page, 'who');
  assert.deepEqual(await page.locator('.name-tag').allTextContents(), ['Бат', 'Өнөржаргал']);
  await look(page, 'who');
  step('two students are on the shelf, in alphabetical order');

  const tapPictures = async names => { for (const name of names) await page.getByRole('button', { name, exact: true }).click(); };
  await page.locator('.toy', { hasText: 'Бат' }).click();
  await screen(page, 'password');
  await tapPictures(secret.slice(0, 2));
  await look(page, 'password');
  await tapPictures(secret.slice(0, 2)); // tapping again takes them out
  await tapPictures([...secret].reverse());
  await page.getByText(T.notYours).waitFor();
  await page.waitForFunction(() => !document.querySelector('.place svg'));
  await tapPictures(secret);
  await screen(page, 'home');
  step('the pictures in the wrong order are refused, in the right order they open the door');

  assert.equal(await page.locator('button.stop').count(), 1, 'a new student starts with one open level');
  await page.locator('[data-level="1"]').click();
  await playRound(page, pressOnScreen, ({ cue }, i) => i === 5 && look(page, `practice-${cue}`));
  await page.getByRole('img', { name: T.stars(3) }).waitFor();
  await page.getByText(T.newLevel(2)).waitFor();
  await page.waitForTimeout(1500);
  await look(page, 'results-three-stars');
  await click(page, T.next);
  await screen(page, 'practice');
  await page.goBack(); // the Back button of a phone: one screen back, not out of the app
  await screen(page, 'home');
  assert.ok(await page.locator('[data-level="2"].here').isVisible(), 'the animal waits at level 2');
  assert.equal(await page.locator('[data-level="1"]').getAttribute('aria-label'), T.stop(1, N.levels[1], 3));
  await look(page, 'home-student');
  step('level 1 without mistakes gives three stars and opens level 2; the Back button of the phone works');

  await click(page, T.scores);
  await screen(page, 'scoreboard');
  const [round] = (await saved(page)).rounds;
  const rows = await page.locator('.rank-row').allInnerTexts();
  assert.ok(rows[0].includes('Бат') && rows[0].includes(String(round.points)), 'Bat is first, with the points of the round');
  assert.ok(rows[1].includes('Өнөржаргал'));
  assert.ok(await page.locator('.rank-row.own', { hasText: 'Бат' }).isVisible());
  await look(page, 'scoreboard');
  await click(page, T.back);
  await screen(page, 'home');
  step('the scoreboard shows the points');

  await page.locator('.way').click();
  await screen(page, 'listen');
  await pressOnScreen(page, 64);
  await page.getByText(TEACHER.listen.works).waitFor();
  await look(page, 'listen');
  await click(page, T.back);
  await screen(page, 'home');
  await click(page, T.back);
  await screen(page, 'who');
  await click(page, T.teacher);
  await screen(page, 'gate');
  await typePin('1111');
  await page.getByText(TEACHER.gate.wrong).waitFor();
  await look(page, 'gate');
  await typePin('4826');
  await screen(page, 'teacher');
  await look(page, 'teacher-class');
  assert.match(await page.locator('button.pupil', { hasText: 'Бат' }).innerText(), /100%/);
  await page.locator('button.pupil', { hasText: 'Бат' }).click();
  await page.getByText(TEACHER.notesTitle).waitFor();
  assert.ok((await page.locator('.recent').first().innerText()).includes(TEACHER.score(8, 8)));
  await look(page, 'teacher-student');
  step('a wrong PIN is refused; the teacher sees the round of Бат');

  const before = await saved(page);
  await page.reload();
  await screen(page, 'who');
  assert.deepEqual(await saved(page), before);
  assert.deepEqual(await page.locator('.name-tag').allTextContents(), ['Бат', 'Өнөржаргал']);
  step('after a reload everything is still there');

  await click(page, T.teacher);
  await typePin('4826');
  await page.locator('button.pupil', { hasText: 'Бат' }).click();
  await click(page, TEACHER.remove);
  await page.getByText(TEACHER.removeTitle('Бат')).waitFor();
  await look(page, 'teacher-remove');
  await click(page, TEACHER.removeYes);
  await page.locator('button.pupil', { hasText: 'Бат' }).waitFor({ state: 'detached' });
  const left = await saved(page);
  assert.deepEqual([left.students.length, left.rounds.length], [1, 0]);
  step('a removed student is gone, with all rounds');
}

// ---------------------------------------------------------------- story 2: a piano on a cable

async function pianoOnACable() {
  const pianist = await newVisitor(() => {
    // A pretend piano. window.strike(60) is a finger on middle C.
    const port = Object.assign(new EventTarget(), { name: 'Pretend piano', type: 'input', state: 'connected', onmidimessage: null });
    const access = { inputs: new Map([['1', port]]), onstatechange: null };
    navigator.requestMIDIAccess = async () => access;
    window.strike = midi => {
      port.onmidimessage?.({ data: [0x90, midi, 80] });
      port.onmidimessage?.({ data: [0x90, midi, 0] }); // many pianos say "key released" like this
    };
  });

  await click(pianist, T.justPlay);
  await pianist.locator('.way').click();
  await click(pianist, TEACHER.listen.choices.midi.name);
  await pianist.getByText(TEACHER.listen.connectedTo('Pretend piano')).waitFor();
  await strike(pianist, 61);
  await pianist.getByText(TEACHER.listen.works).waitFor();
  await look(pianist, 'listen-cable');
  await click(pianist, TEACHER.listen.done);
  await screen(pianist, 'home');

  const cues = new Set();
  await pianist.locator('[data-level="10"]').click();
  const total = await playRound(pianist, strike, async ({ cue }) => {
    if (!cues.has(cue)) await look(pianist, `practice-level-10-${cue}`);
    cues.add(cue);
  });
  assert.deepEqual([...cues].sort(), ['letter', 'sheet']);
  await pianist.getByRole('img', { name: T.stars(3) }).waitFor();
  step(`${total} notes of level 10, with sharps and flats in both clefs, all right at the first try`);
}

// ---------------------------------------------------------------- story 3: a piano by Bluetooth

async function pianoByBluetooth() {
  const wireless = await newVisitor(() => {
    const mailbox = Object.assign(new EventTarget(), { readValue: async () => {}, startNotifications: async () => {} });
    const service = { getCharacteristic: async () => mailbox };
    const gatt = { connect: async () => ({ getPrimaryService: async () => service }), disconnect() {} };
    const device = Object.assign(new EventTarget(), { name: 'YDP-166 MIDI', gatt });
    window.lists = 0; // how often Chrome's list of devices would have opened
    Object.defineProperty(navigator, 'bluetooth', { value: {
      async requestDevice() {
        // The real browser refuses to open its list when nobody has just tapped.
        if (!navigator.userActivation.isActive) throw new DOMException('no tap', 'SecurityError');
        window.lists++;
        return device;
      },
    } });
    window.strike = midi => {
      mailbox.value = new DataView(Uint8Array.of(0x80, 0x80, 0x90, midi, 80).buffer);
      mailbox.dispatchEvent(new Event('characteristicvaluechanged'));
    };
  });

  await click(wireless, T.justPlay);
  await wireless.locator('.way').click();
  await click(wireless, TEACHER.listen.choices.bluetooth.name);
  await wireless.getByText(TEACHER.listen.connectedTo('YDP-166 MIDI')).waitFor();
  await strike(wireless, 60);
  await click(wireless, TEACHER.listen.done);
  await wireless.locator('[data-level="4"]').click();
  await playRound(wireless, strike, ({ cue }, i) => i < 3 && look(wireless, `practice-level-4-${cue}`));
  assert.equal(await wireless.evaluate(() => window.lists), 1, 'the piano is chosen once, not at every level');
  step('level 4 shows colours, letters and sheet music; the piano is chosen only once');

  // The next day the browser has forgotten the piano. The tap on a level has to open the list again.
  await wireless.reload();
  await click(wireless, T.justPlay);
  await wireless.locator('[data-level="1"]').click();
  await playRound(wireless, strike);
  assert.equal(await wireless.evaluate(() => window.lists), 1);
  step('after a reload, tapping a level opens the list, and the round can be played');

  // Another day, without the piano. Bluetooth is still the saved way, but a key on the screen and "Done" are enough.
  await wireless.reload();
  await click(wireless, T.justPlay);
  await wireless.locator('.way').click();
  await pressOnScreen(wireless, 64);
  await click(wireless, TEACHER.listen.done);
  await wireless.getByRole('button', { name: T.howYouPlay(T.ways.screen) }).waitFor();
  await wireless.locator('[data-level="1"]').click();
  await readCard(wireless);
  assert.equal(await wireless.evaluate(() => window.lists), 0);
  assert.equal((await saved(wireless)).settings.input, 'bluetooth');
  step('without the piano, touch and "Done" are enough to play today, and no list opens');
}

// ----------------------------------------------------------------

// The stories do not need each other, so they run at the same time.
await Promise.all([guestTeacherAndStudents(), pianoOnACable(), pianoByBluetooth()]);

await browser.close();
server.close();
assert.deepEqual([...new Set(problems)], [], 'something is wrong, see the list');
console.log(`Everything works in ${LANGUAGES[LANGUAGE]}, no errors in the browser.`);
