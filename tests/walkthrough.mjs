// The whole journey in a real browser: a guest, a teacher, students, homework, links, a backup copy, a piano.
// About a minute per language.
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
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { GLYPHS } from '../js/music/glyphs.js';
import { NOTE_LOOK, label } from '../js/music/notes.js';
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
  { width: 915, height: 412 },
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

/** A visitor whose browser has students and rounds in it already, so nobody has to play them first. */
async function visitorWith(data) {
  const page = await newVisitor();
  await page.evaluate(text => localStorage.setItem('piano-notes', text), JSON.stringify(data));
  await page.reload();
  return page;
}

/** Press a key of the pretend piano, see stories 2 and 3. */
const strike = (visitor, midi) => visitor.evaluate(note => window.strike(note), midi);
const step = text => console.log(`  ok  ${text}`);
const screen = (page, name) => page.waitForSelector(`#app[data-screen="${name}"]`);
const click = (page, text) => page.getByRole('button', { name: text }).first().click();
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('piano-notes') || 'null'));
const typePin = async (page, pin) => { for (const digit of pin) await page.locator('.gate-key', { hasText: digit }).click(); };

/** The link on the pages "send home" and "for my teacher". */
const linkOn = page => page.locator('.send-link .field').inputValue();
/** Tap a link in another app while this one is open: the browser only changes the part after the #. */
const tapLink = (page, link) => page.evaluate(url => { location.href = url; }, link);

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
 * Play the first notes of a round without mistakes, except where `before` does something first.
 * @param {number} count how many notes
 * @param {(page, midi: number) => Promise} press how to play a key
 * @param {(question: {cue: string, midi: number}, index: number) => Promise} [before]
 */
async function playNotes(page, count, press, before) {
  for (let i = 0; i < count; i++) {
    await page.waitForFunction(n => document.querySelector(`.light:nth-child(${n})`)?.matches('.now'), i + 1);
    const question = await readCard(page);
    await before?.(question, i);
    await press(page, question.midi);
    // Count in the page itself, at the moment the light goes on. The key is green for half a second only,
    // and on a busy computer a second question would come too late.
    const green = await page.waitForFunction(n => document.querySelector(`.light:nth-child(${n})`)?.matches('.lit')
      && [document.querySelectorAll('.key[data-state="right"]').length], i + 1);
    assert.deepEqual(await green.jsonValue(), [1], 'exactly one key turns green');
  }
}

/** Play a whole round and wait for the results. */
async function playRound(page, press, before) {
  await screen(page, 'practice');
  const total = await page.locator('.light').count();
  await playNotes(page, total, press, before);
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

  await click(page, T.teacher);
  await screen(page, 'gate');
  await look(page, 'gate-new-pin');
  await typePin(page, '4826');
  await page.getByText(TEACHER.gate.again).waitFor();
  await typePin(page, '4826');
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
  await page.getByRole('img', { name: T.sunRule(3) }).waitFor();
  const suns = await page.locator('.rank-points').allInnerTexts();
  assert.deepEqual(suns.map(text => text.trim()), ['0', '0'], 'one round is not a practice day yet');
  await look(page, 'scoreboard-week');
  await click(page, T.allTime);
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
  await typePin(page, '1111');
  await page.getByText(TEACHER.gate.wrong).waitFor();
  await look(page, 'gate');
  await typePin(page, '4826');
  await screen(page, 'teacher');
  await look(page, 'teacher-class');
  assert.match(await page.locator('button.pupil', { hasText: 'Бат' }).innerText(), /100%/);
  await page.locator('button.pupil', { hasText: 'Бат' }).click();
  await page.getByText(TEACHER.notesTitle).waitFor();
  assert.ok((await page.locator('.recent').first().innerText()).includes(TEACHER.score(8, 8)));
  await look(page, 'teacher-student');
  step('a wrong PIN is refused; the teacher sees the round of Бат');

  // Everything was right, so there are no weak notes to suggest. The teacher chooses two.
  await click(page, TEACHER.giveHomework);
  await page.getByRole('button', { name: TEACHER.homeworkNotes, exact: true }).click();
  await page.getByText(TEACHER.tooFewNotes).waitFor();
  for (const note of ['F4', 'A4']) await page.getByRole('button', { name: note, exact: true }).click();
  await look(page, 'teacher-homework-form');
  await page.getByRole('button', { name: TEACHER.giveHomework, exact: true }).click();
  await page.getByText(TEACHER.next.waiting).waitFor();
  const { homework } = (await saved(page)).students.find(({ name }) => name === 'Бат');
  assert.deepEqual([homework.notes, homework.days], [[65, 69], 4]);
  await look(page, 'teacher-homework');
  step('the teacher gives homework; one note alone is refused, and the page says why');

  const before = await saved(page);
  await page.reload();
  await screen(page, 'who');
  assert.deepEqual(await saved(page), before);
  assert.deepEqual(await page.locator('.name-tag').allTextContents(), ['Бат', 'Өнөржаргал']);
  step('after a reload everything is still there');

  await click(page, T.teacher);
  await typePin(page, '4826');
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

// ---------------------------------------------------------------- story 4: homework

async function homeworkAtHome() {
  const page = await newVisitor();
  /** Do something with the store, as the teacher's page or a homework link does. */
  const inStore = (method, ...values) => page.evaluate(async ([name, args]) => {
    const { createStore } = await import('./js/store/store.js');
    return createStore()[name](...args);
  }, [method, values]);

  const id = 'student-at-home';
  await inStore('addFromLetter', { id, avatar: 'fox', openLevel: 5, coloursOff: false, homework: null }, 'Сувд');
  await inStore('giveHomework', id, { notes: [60, 64, 67], days: 3 });
  await page.reload();
  await page.locator('.toy', { hasText: 'Сувд' }).click();
  await screen(page, 'home');
  const card = page.locator('.homework-card');
  assert.equal(await page.getByRole('button', { name: T.scores }).count(), 0, 'no scoreboard for one child');
  await look(page, 'home-homework');
  step('a child without a picture password goes straight home, and the homework is there');

  // Play three notes, each with a mistake first. The three kinds of cards come once each.
  await card.click();
  await screen(page, 'practice');
  await playNotes(page, 3, pressOnScreen, async ({ cue, midi }) => {
    const other = midi === 62 ? 65 : 62;
    await pressOnScreen(page, other);
    const letter = page.locator(`.key[data-midi="${other}"][data-state="wrong"] .sticker`);
    assert.ok(await letter.isVisible(), 'a wrong key shows its letter');
    assert.equal(await letter.innerText(), label(other));
    const arrow = page.locator(other < midi ? '.nudge.higher' : '.nudge.lower');
    assert.equal(await arrow.count(), cue === 'sheet' ? 1 : 0, 'only sheet music has a direction');
    if (cue === 'sheet') await look(page, 'practice-wrong-on-the-staff');
  });
  await click(page, T.leave);
  await screen(page, 'home');
  const [first] = (await saved(page)).rounds;
  assert.deepEqual([first.unfinished, first.stars, first.points, first.answers.length], [true, 0, 0, 3]);
  assert.equal(await card.locator('.dots .lit').count(), 0, 'an unfinished round fills no dot');
  step('a wrong key shows its letter, on the staff also an arrow; a round left after three notes is kept as unfinished');

  await card.click();
  await playRound(page, pressOnScreen);
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.next-steps .dots .lit').count(), 1);
  await look(page, 'results-homework');
  const second = (await saved(page)).rounds[1];
  assert.equal(second.levelId, null);
  await inStore('saveRound', { ...second, id: 'round-played-in-between' });

  await click(page, T.again);
  await playRound(page, pressOnScreen);
  await page.getByText(T.dayDone).waitFor();
  await page.waitForTimeout(2500); // the sun comes up slowly
  await look(page, 'results-day-done');
  await click(page, T.path);
  await screen(page, 'home');
  assert.equal(await card.locator('.suns .icon-sun').count(), 1);
  await look(page, 'home-day-done');
  step('the third round of homework on one day fills the first sun');

  // Move the clock of the page by some days, and look at the page again as after a night with the screen off.
  const wakeUpAfter = days => page.evaluate(days => {
    window.RealDate ??= Date;
    const now = () => RealDate.now() + days * 86_400_000;
    window.Date = class extends RealDate {
      constructor(...values) { super(...(values.length ? values : [now()])); }
      static now() { return now(); }
    };
    document.dispatchEvent(new Event('visibilitychange'));
  }, days);
  const dayIsDone = done => page.waitForFunction(
    ([done, text]) => document.querySelector('.homework-card')?.textContent.includes(text) === done, [done, T.dayDone]);
  await wakeUpAfter(1);
  await dayIsDone(false);
  assert.equal(await card.locator('.suns .icon-sun').count(), 1, 'the sun of yesterday stays');
  await wakeUpAfter(0);
  await dayIsDone(true);
  step('an app that stayed open overnight asks for the homework of the new day');

  await page.locator('[data-level="1"]').click();
  await screen(page, 'practice');
  await page.waitForTimeout(500);
  const { x, y, width, height } = await page.locator('[data-back]').boundingBox();
  for (const pause of [150, 500]) {
    await page.mouse.click(x + width / 2, y + height / 2);
    await page.waitForTimeout(pause);
  }
  await screen(page, 'home');
  step('a double tap on "back" goes back one screen, not two');

  await page.locator('[data-level="1"]').click();
  await screen(page, 'practice');
  await playNotes(page, 3, pressOnScreen);
  await page.reload(); // to the page this is the same as closing the tab
  const last = (await saved(page)).rounds.at(-1);
  assert.deepEqual([last.levelId, last.unfinished, last.answers.length], [1, true, 3]);
  step('closing the tab in the middle of a round keeps the notes so far');
}

// ---------------------------------------------------------------- story 5: links at odd moments

// Two separate browsers: the teacher's tablet, and a phone at home. Only links go from one to the other.
async function linksAtOddMoments() {
  const teacher = await newVisitor();
  const { student } = await teacher.evaluate(async () => {
    const store = (await import('./js/store/store.js')).createStore();
    await store.setTeacherPin('1234');
    const added = await store.addStudent({ name: 'Сараа', avatar: 'rabbit' });
    await store.giveHomework(added.student.id, { levelId: 1, days: 3 });
    return added;
  });
  await teacher.locator('.teacher-door').click();
  await typePin(teacher, '1234');
  await teacher.locator('button.pupil').click();
  await click(teacher, TEACHER.send.button);
  await look(teacher, 'teacher-send-home');
  const homeworkLink = await linkOn(teacher);
  await click(teacher, TEACHER.link.copy);
  await teacher.getByText(TEACHER.next.waitingForResults).waitFor();
  await teacher.getByText(TEACHER.link.copied).waitFor();
  assert.equal((await saved(teacher)).students[0].homework.sentHome, true);
  await click(teacher, TEACHER.done);

  const phone = await newVisitor();
  await tapLink(phone, homeworkLink);
  await screen(phone, 'letter');
  assert.equal(phone.url(), homeworkLink, 'the letter stands in the address, so it can be handed on to another browser');
  await phone.reload();
  await screen(phone, 'letter');
  await look(phone, 'letter-homework');
  assert.equal((await saved(phone))?.students?.length ?? 0, 0, 'only looking at a link saves nothing');
  await phone.goBack();
  await screen(phone, 'who');
  assert.equal(phone.url(), address, 'after going back it is gone');
  await tapLink(phone, homeworkLink);
  await click(phone, T.start);
  await screen(phone, 'home');
  assert.equal(phone.url(), address, 'after "Start" too');
  const [atHome] = (await saved(phone)).students;
  assert.deepEqual([atHome.id, atHome.name, atHome.atHome], [student.id, N.animals.rabbit, true]);
  await look(phone, 'home-by-link');
  step('a homework link makes a student after "Start", named after the animal');

  // The link is tapped once more, in the middle of a round.
  await phone.locator('.homework-card').click();
  await playRound(phone, pressOnScreen, async (_, i) => {
    if (i === 2) await tapLink(phone, homeworkLink);
  });
  assert.equal(phone.url(), address);
  await click(phone, T.path);
  await screen(phone, 'letter');
  await phone.getByText(T.homeworkIsHere).waitFor();
  await phone.goBack();
  await screen(phone, 'home');
  assert.equal((await saved(phone)).students.length, 1);
  step('a link does not end a round and is not the Back button. The letter comes after the stars');

  await click(phone, T.forTeacher);
  await phone.getByText(T.rounds(1), { exact: true }).waitFor();
  await look(phone, 'for-my-teacher');
  const resultsLink = await linkOn(phone);
  await tapLink(phone, resultsLink);
  await phone.getByText(TEACHER.letter.ownResults).waitFor();
  step('"for my teacher" shows the rounds and a link, and the phone itself has no use for that link');

  // Back in the class, the teacher does not tap the link but pastes the whole message.
  await teacher.goBack();
  await teacher.locator('#results-link').fill(`${T.resultsMessage} ${resultsLink}`);
  await click(teacher, TEACHER.results.open);
  await teacher.locator('.new-results', { hasText: 'Сараа' }).waitFor();
  assert.equal((await saved(teacher)).rounds.length, 0, 'nothing is added before the teacher says so');
  await look(teacher, 'teacher-results-from-home');
  await click(teacher, TEACHER.add);
  await teacher.getByText(TEACHER.results.added(1)).waitFor();
  step('a whole chat message can be pasted, and the teacher sees whose results they are before adding them');

  await tapLink(teacher, resultsLink.slice(0, -5));
  await teacher.getByText(TEACHER.letter.broken).waitFor();
  await look(teacher, 'letter-broken');
  await click(teacher, TEACHER.letter.goOn);
  await screen(teacher, 'teacher');
  step('a link that was cut off gets one sentence and a way on');
}

// ---------------------------------------------------------------- a class for stories 6 and 7

const PIN = '1234';

/**
 * What the app has saved after a lesson: two students, and one round of Тэмүүлэн with trouble at F.
 * The ids look like those the app makes, because a link takes no others.
 */
function smallClass() {
  const anHourAgo = Date.now() - 3_600_000;
  const student = (id, name, avatar, openLevel) =>
    ({ id, name, avatar, openLevel, stars: { 1: 3, 2: 2 }, createdAt: anHourAgo, pictures: ['sun', 'fish', 'tree'] });
  const answer = (midi, played) =>
    ({ midi, played, cue: 'sheet', clef: 'treble', prefer: 'sharp', tint: true, ms: 2500, misses: played ? 1 : 0, hinted: false });
  return {
    teacherPin: PIN,
    students: [student('student-mjm3k1c0-anu', 'Ану', 'owl', 3), student('student-mjm3k1c0-temuulen', 'Тэмүүлэн', 'panda', 5)],
    rounds: [{
      id: 'round-in-the-lesson', studentId: 'student-mjm3k1c0-temuulen', levelId: 5,
      startedAt: anHourAgo, durationMs: 60_000, input: 'midi', points: 70, stars: 2,
      answers: [answer(65, 64), answer(60), answer(65, 67), answer(72), answer(62), answer(65)],
    }],
  };
}

// ---------------------------------------------------------------- story 6: the lesson circle

// The reason for homework and links: from one lesson to the next, on the teacher's tablet and a phone at home.
async function lessonCircle() {
  const [F, A] = [65, 69];

  // In the lesson: the next step is homework, and two taps give it.
  const teacher = await visitorWith(smallClass());
  await click(teacher, T.teacher);
  await typePin(teacher, PIN);
  await teacher.locator('button.pupil', { hasText: 'Тэмүүлэн' }).click();
  await teacher.getByText(TEACHER.next.weakNotes('F4')).waitFor();
  await look(teacher, 'teacher-next-step');
  await click(teacher, TEACHER.next.give);
  await teacher.getByRole('button', { name: TEACHER.giveHomework, exact: true }).click();
  await teacher.getByText(TEACHER.next.waiting).waitFor();
  const { homework } = (await saved(teacher)).students.find(({ name }) => name === 'Тэмүүлэн');
  assert.deepEqual([homework.notes, homework.days], [[64, F], 4], 'the weak note, with its neighbour from the open levels');
  await click(teacher, TEACHER.send.button);
  const homeworkLink = await linkOn(teacher);
  step('the next step names the weak note, and two taps make homework of it');

  // At home: this child takes F for A, every time.
  const phone = await newVisitor();
  await tapLink(phone, homeworkLink);
  await screen(phone, 'letter');
  await look(phone, 'letter-homework-notes');
  await click(phone, T.start);
  await screen(phone, 'home');
  const card = phone.locator('.homework-card');
  let mistakes = 0;
  const takesFforA = async ({ cue, midi }) => {
    if (midi !== F) return;
    await pressOnScreen(phone, A);
    mistakes++;
    assert.equal(await phone.locator('.key[data-state="wrong"] .sticker').innerText(), 'A', 'the wrong key says what it is');
    assert.equal(await phone.locator('.nudge.lower').count(), cue === 'sheet' ? 1 : 0, 'on the staff an arrow shows the way');
  };
  await card.click();
  await playRound(phone, pressOnScreen, takesFforA);
  for (const roundsToday of [2, 3]) {
    await click(phone, T.again);
    await playRound(phone, pressOnScreen, takesFforA);
    await phone.getByText(T.dayDone).waitFor({ state: roundsToday === 3 ? 'visible' : 'hidden' });
  }
  await click(phone, T.path);
  await screen(phone, 'home');
  assert.equal(await card.locator('.suns .icon-sun').count(), 1);
  step('three rounds of homework at home, always with the same mistake, and the sun is up');

  await card.click();
  await playNotes(phone, 3, pressOnScreen, takesFforA);
  await click(phone, T.leave);
  await screen(phone, 'home');
  await click(phone, T.forTeacher);
  await phone.getByText(T.rounds(4), { exact: true }).waitFor();
  await look(phone, 'for-my-teacher-with-a-sun');
  const resultsLink = await linkOn(phone);
  step('a fourth round is left halfway, and it is in the link too');

  // Before the next lesson: the teacher's tablet asks for the PIN first.
  await teacher.reload();
  await screen(teacher, 'who');
  await tapLink(teacher, resultsLink);
  await screen(teacher, 'gate');
  await look(teacher, 'gate-for-results');
  await typePin(teacher, PIN);
  await teacher.locator('.new-results', { hasText: 'Тэмүүлэн' }).waitFor();
  await click(teacher, TEACHER.add);
  await teacher.getByText(TEACHER.results.added(4)).waitFor();

  const numbers = await teacher.locator('.number dd').allInnerTexts();
  assert.deepEqual([numbers[0], numbers[1], numbers[3].trim()], ['1', '3', TEACHER.daysDone(1, 4)], 'one practice day, three finished rounds');
  await teacher.getByText(TEACHER.next.mixUp('F', 'A')).waitFor();
  await teacher.getByText(TEACHER.next.suggestion('F4, A4')).waitFor();
  await teacher.getByText(TEACHER.playedInstead('A', mistakes)).waitFor();
  assert.ok((await teacher.locator('.recent').first().innerText()).includes(TEACHER.unfinished));
  await look(teacher, 'teacher-since-the-lesson');
  step('the teacher sees the practice day, the mistake and the next homework for it, and the round that was not finished');

  await tapLink(teacher, resultsLink);
  await teacher.getByText(TEACHER.results.known).waitFor();
  assert.equal((await saved(teacher)).rounds.length, 5);
  await teacher.goBack();
  await teacher.getByText(TEACHER.needYouFirst).waitFor();
  assert.match(await teacher.locator('button.pupil').first().innerText(), /Тэмүүлэн/, 'whoever needs the teacher stands before Ану');
  await look(teacher, 'teacher-class-who-comes-first');
  step('the same link twice adds nothing; in the class list this student now comes first');

  // The next homework: its link opens in a new tab, while the first tab still shows the old homework.
  await teacher.locator('button.pupil', { hasText: 'Тэмүүлэн' }).click();
  await click(teacher, TEACHER.next.give);
  await teacher.getByRole('button', { name: TEACHER.giveHomework, exact: true }).click();
  await click(teacher, TEACHER.send.button);
  const nextLink = await linkOn(teacher);
  await click(phone, T.back);
  await screen(phone, 'home');
  const newTab = await phone.context().newPage();
  await newTab.goto(nextLink);
  await screen(newTab, 'letter');
  await click(newTab, T.start);
  await screen(newTab, 'home');
  await click(newTab, T.forTeacher);
  await newTab.getByText(T.rounds(4), { exact: true }).waitFor();
  await newTab.close();
  step('new homework does not hide the rounds from before, they can still be sent');

  await card.click();
  await playRound(phone, pressOnScreen);
  const { students: [child], rounds } = await saved(phone);
  assert.notEqual(child.homework.id, homework.id);
  assert.equal(rounds.at(-1).homeworkId, child.homework.id);
  await phone.getByText(T.path, { exact: true }).waitFor();
  step('the first tab plays the new homework too');
}

// ---------------------------------------------------------------- story 7: the backup copy

async function backupCopy() {
  const teacher = await visitorWith(smallClass());
  await click(teacher, T.teacher);
  await typePin(teacher, PIN);
  const downloading = teacher.waitForEvent('download');
  await click(teacher, TEACHER.saveCopy);
  const download = await downloading;
  await teacher.getByText(TEACHER.copySaved(download.suggestedFilename())).waitFor();
  await look(teacher, 'teacher-copy-saved');
  const file = await download.path();
  const text = readFileSync(file, 'utf8');
  assert.equal(JSON.parse(text).note, TEACHER.copyNote, 'the file itself says that it is private');
  assert.ok(!text.includes('teacherPin'), 'the PIN does not travel');
  const before = await saved(teacher);

  // Somebody clears the data of the browser. That is also the way out when the PIN is forgotten.
  await teacher.evaluate(() => localStorage.removeItem('piano-notes'));
  await teacher.reload();
  await click(teacher, T.addStudents);
  await typePin(teacher, '5678');
  await teacher.getByText(TEACHER.gate.again).waitFor();
  await typePin(teacher, '5678');
  await screen(teacher, 'teacher');
  const choosing = teacher.waitForEvent('filechooser');
  await click(teacher, TEACHER.openCopy);
  await (await choosing).setFiles(file);
  await teacher.getByText(TEACHER.copyAsk).waitFor();
  assert.equal((await saved(teacher)).students.length, 0, 'only looking into a copy changes nothing');
  await look(teacher, 'teacher-copy-question');
  await click(teacher, TEACHER.copyYes);
  await teacher.getByText(TEACHER.copyOpened).waitFor();
  await look(teacher, 'teacher-copy-opened');

  const after = await saved(teacher);
  assert.deepEqual([after.students, after.rounds], [before.students, before.rounds]);
  assert.equal(after.teacherPin, '5678');
  step('a copy brings everything back into an empty browser, and the new PIN stays');
}

// ----------------------------------------------------------------

// The stories do not need each other, so they run at the same time.
await Promise.all([
  guestTeacherAndStudents(), pianoOnACable(), pianoByBluetooth(), homeworkAtHome(), linksAtOddMoments(), lessonCircle(), backupCopy(),
]).catch(error => {
  console.error('Seen before it stopped:', problems); // the reason is often in here
  throw error;
});

await browser.close();
server.close();
assert.deepEqual([...new Set(problems)], [], 'something is wrong, see the list');
console.log(`Everything works in ${LANGUAGES[LANGUAGE]}, no errors in the browser.`);
