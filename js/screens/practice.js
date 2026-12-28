// The heart of the app: one round of practice at the piano.
//
// This file is the conductor. It connects parts that know nothing about each other:
//   input.js  says which key was played
//   round.js  says if that was right, and what comes next
//   piano.js, cue.js and sound.js  show and play the answer
//
// One question goes round like this:  show()  ->  onNote()  ->  right(), wrong() or octave()  ->  next()

import { homeworkLevel, isHomeworkRound } from '../game/homework.js';
import { levelFor } from '../game/levels.js';
import { createRound } from '../game/round.js';
import { GLYPHS } from '../music/glyphs.js';
import { whiteKeys } from '../music/notes.js';
import { T } from '../strings/student.js';
import { backButton } from '../ui/back.js';
import { cue } from '../ui/cue.js';
import { h, s } from '../ui/dom.js';
import { createPiano } from '../ui/piano.js';
import { INPUT_ICON, avatar, icon } from '../ui/pictures.js';

const COUNT_IN_MS = 450;     // one dot of the "get ready"
const CELEBRATE_MS = 650;    // how long a right answer stays before the next question
const CROWN_AT = 5;          // this many notes in a row and the animal wears a crown
const WORTH_SAVING = 3;      // this many notes of a round that is not finished tell the teacher something

// When does the right key start to glow? After so many wrong keys, or after so much waiting.
// On 'never' levels it takes long, but it does come: nobody may be stuck on a note for ever.
const HELP = {
  always: { misses: 3, wait: 15_000 },
  stuck: { misses: 2, wait: 15_000 },
  never: { misses: 5, wait: 25_000 },
};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** A stopwatch that stands still while the page is hidden, so time away is not thinking time. */
function createClock() {
  let timeAway = 0;
  let leftAt = null;
  return {
    now: () => (leftAt ?? performance.now()) - timeAway,
    pause() { leftAt ??= performance.now(); },
    resume() {
      if (leftAt !== null) timeAway += performance.now() - leftAt;
      leftAt = null;
    },
  };
}

/** A clef in the wood of the piano. Only for beauty. */
const carving = (glyph, viewBox) => s('svg', { class: 'carving', viewBox, 'aria-hidden': 'true' }, s('path', { d: GLYPHS[glyph].d, fill: 'currentColor' }));

/** Start an animation from the beginning, even if the same one is still running. */
function replay(el, name) {
  delete el.dataset.play;
  el.getBoundingClientRect(); // makes the browser notice that it was gone
  el.dataset.play = name;
}

/**
 * @param {object} ctx
 * @param {{levelId?: number, homework?: boolean}} params one level, or the homework of this student
 */
export default async function practice(ctx, { levelId, homework = false }) {
  const { store, input, sound } = ctx;

  // Browsers only allow a microphone, MIDI or Bluetooth just after a tap. The tap that opened this
  // level is still fresh, so this has to come before everything else.
  let connecting = connect();

  // A link opens in a new tab on many phones. So look what is saved now, there may be new homework.
  const student = (await store.listStudents()).find(({ id }) => id === ctx.student.id) ?? ctx.student;

  // The teacher may have taken the homework away a moment ago. Then the newest open level will do.
  const isHomework = student.homework && (homework || isHomeworkRound(student.homework, levelId));
  const level = isHomework ? homeworkLevel(student) : levelFor(student, levelId ?? student.openLevel);
  const [low, high] = level.keys;
  const help = HELP[level.guide];
  const history = (await store.listRounds(student.id)).flatMap(round => round.answers);
  const round = createRound({ level, history });
  const clock = createClock();
  const startedAt = Date.now();

  let left = false;       // the student has gone to another screen
  let waiting = false;    // a note is on show and nobody has found it yet
  let misses = 0;         // wrong keys for the note on show
  let hinted = false;     // the right key is glowing
  let pianoLost = false;  // the cable, Bluetooth or microphone went away
  let helpTimer;
  let nextTimer;
  let screenLock;

  // ---------------------------------------------------------------- the picture

  const piano = createPiano({ low, high, onPress: input.press, stickers: level.guide === 'always' });
  const lights = Array.from({ length: round.total }, () => h('i', { class: 'light' }));
  const lightRow = h('div', { class: 'lights', role: 'img', 'aria-label': T.progress(0, round.total) }, lights);
  const animal = h('div', { class: 'sitter' }, icon('crown'), avatar(student.avatar));
  const stand = h('div', { class: 'stand' });
  const points = h('b', {}, '0');
  const metronome = h('div', { class: 'metronome', 'aria-hidden': 'true' }, icon('star'), points);
  const inputSign = h('div', { class: 'input-sign', hidden: true, 'aria-hidden': 'true' });
  const bubble = h('p', { class: 'bubble', hidden: true }, icon('touch'), T.pianoGone);
  const spokenNews = h('p', { class: 'only-spoken', 'aria-live': 'assertive' });
  // Seven little stars that fly up from the right key, and the points it earned.
  const sparks = h('div', { class: 'sparks', 'aria-hidden': 'true' },
    h('b', {}), Array.from({ length: 7 }, (_, i) => icon(i % 2 ? 'star' : 'star-empty')));

  const muteButton = h('button', { class: 'round-btn', type: 'button', onclick: toggleMute });
  function drawMuteButton() {
    muteButton.replaceChildren(icon(sound.muted ? 'mute' : 'sound', { size: 28 }));
    muteButton.setAttribute('aria-label', sound.muted ? T.soundOn : T.soundOff);
  }
  function toggleMute() {
    sound.muted = !sound.muted;
    drawMuteButton();
  }
  drawMuteButton();

  const el = h('section', { class: 'practice' },
    h('div', { class: 'wall-top' },
      backButton(T.leave, () => ctx.go('home', { levelId })),
      inputSign,
      muteButton),
    h('div', { class: 'on-top' }, h('div', { class: 'seat' }, animal, bubble), metronome),
    h('div', { class: 'lid' }),
    h('div', { class: 'front' }, carving('bassClef', '-0.2 -1.3 3.2 4'), carving('trebleClef', '-0.2 -4.6 3.2 7.4')),
    stand,
    h('div', { class: 'ledge' }),
    h('div', { class: 'fallboard' }, lightRow),
    h('div', { class: 'keys' }, piano.el),
    h('div', { class: 'keyslip' }),
    sparks,
    spokenNews);

  // ---------------------------------------------------------------- getting ready

  /** Switch on the saved way of playing, unless it is on already or the child chose touch instead. */
  async function connect() {
    const saved = await store.getSettings();
    const isOn = saved.input === input.kind && input.connected;
    if (isOn || saved.input === ctx.touchInstead) return { ok: true };
    return { kind: saved.input, ...await input.use(saved.input, { tuningCents: saved.tuningCents }) };
  }

  /** Put a card on the music stand that is not a question. */
  function showNotice(name, picture, text, ...buttons) {
    stand.replaceChildren(h('div', { class: `cue paper notice ${name}` },
      h('div', { class: 'notice-picture' }, picture), h('p', {}, text), buttons.length > 0 && h('div', { class: 'notice-buttons' }, buttons)));
  }

  async function begin() {
    const { input: saved } = await store.getSettings();
    showNotice('looking', icon(INPUT_ICON[saved]), saved === 'mic' ? T.connectingMic : T.connecting);
    const connection = await connecting;
    connecting = null;
    if (left) return;
    drawInput(true);
    if (!connection.ok) return offerTouch(connection.kind);

    const narrow = matchMedia('(orientation: portrait) and (max-width: 500px)').matches;
    if (input.kind === 'screen' && narrow && whiteKeys(low, high).length > 10) {
      // On a phone held upright so many keys are too thin for a finger.
      const phone = h('div', { class: 'phone' });
      return showNotice('turn', phone, T.turn, h('button', { class: 'btn', type: 'button', onclick: countIn }, icon('play'), T.play));
    }
    countIn();
  }

  /** The piano or microphone did not answer. No drama: the keys on the screen always work. */
  function offerTouch(kind) {
    showNotice('no-piano', icon('touch'), kind === 'mic' ? T.noMic : T.noPiano,
      h('button', { class: 'btn', type: 'button', onclick() {
        ctx.touchInstead = kind; // do not ask again at every level of this visit
        countIn();
      } }, icon('play'), T.play),
      h('button', { class: 'btn quiet', type: 'button', onclick() {
        connecting = connect(); // again straight from a tap
        begin();
      } }, T.tryAgain));
  }

  /** Three dots, like a conductor counting in. Then the clock starts and it is fair for everybody. */
  async function countIn() {
    const dots = [1, 2, 3].map(() => h('i', {}));
    showNotice('count-in', dots, T.getReady);
    for (const dot of dots) {
      await wait(COUNT_IN_MS);
      dot.classList.add('lit');
      replay(animal, 'nod');
    }
    await wait(COUNT_IN_MS);
    if (left) return;
    show(round.current);
    round.start(clock.now());
  }

  // ---------------------------------------------------------------- one question

  function show(question) {
    waiting = true;
    misses = 0;
    hinted = false;
    piano.clear();
    stand.replaceChildren(cue(question));
    lights[question.index].classList.add('now');
    waitForHelp();
  }

  function waitForHelp() {
    clearTimeout(helpTimer);
    if (!document.hidden) helpTimer = setTimeout(giveHelp, help.wait);
  }

  function giveHelp() {
    clearTimeout(helpTimer);
    round.needHint();
    hinted = true;
    piano.hint(round.current.midi);
    spokenNews.textContent = T.lookHere;
  }

  function onNote({ midi, source }) {
    if (document.hidden) return;
    if (source !== 'screen') piano.down(midi);
    // A real piano makes its own sound. And while the microphone listens the app stays silent,
    // because it would hear itself and take that for the student.
    const quiet = input.kind === 'mic';
    if (!quiet && (source === 'screen' || source === 'keyboard')) sound.play(midi);

    const answer = round.press(midi, clock.now());
    if (answer.result === 'right') right(midi, answer.points, quiet);
    if (answer.result === 'wrong') wrong(midi, answer.direction, quiet);
    if (answer.result === 'octave') octave(answer.direction);
    animal.classList.toggle('crowned', round.streak >= CROWN_AT);
  }

  function right(midi, earned, quiet) {
    waiting = false;
    clearTimeout(helpTimer);
    // A note from the real piano can lie outside the keys on the screen. Then the same letter lights up here.
    const key = midi >= low && midi <= high ? midi : round.current.midi;
    piano.clear();
    piano.right(key);
    if (!quiet) sound.right();

    const done = round.current.index + 1;
    lights[done - 1].className = 'light lit';
    lightRow.setAttribute('aria-label', T.progress(done, round.total));
    points.textContent = round.points;
    replay(metronome, 'pop');
    replay(animal, 'hop');
    celebrateAt(key, earned);
    pointTo(null);
    spokenNews.textContent = `${T.right} ${T.points(round.points)}`;

    nextTimer = setTimeout(next, CELEBRATE_MS);
  }

  function celebrateAt(midi, earned) {
    const key = piano.el.querySelector(`[data-midi="${midi}"]`).getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const middle = key.left + key.width / 2 - box.left;
    sparks.style.left = `${Math.min(box.width - 40, Math.max(40, middle))}px`; // never half off the screen
    sparks.style.top = `${key.top - box.top}px`;
    sparks.firstChild.textContent = T.plus(earned);
    replay(sparks, 'fly');
  }

  /** The key they pressed shows its letter, so the child sees what it was. Sheet music also has a direction. */
  function wrong(midi, direction, quiet) {
    forgetLastKey();
    piano.wrong(midi, round.current.prefer);
    if (!quiet) sound.wrong();
    pointTo(direction);
    replay(animal, 'tilt');
    spokenNews.textContent = direction ? `${T.another}. ${T[direction]}` : T.another;
    misses++;
    if (misses >= help.misses && !hinted) giveHelp();
  }

  /** The right letter in the wrong place: show which way to go. This is not a mistake. */
  function octave(direction) {
    forgetLastKey();
    pointTo(direction);
    replay(animal, 'nod');
    spokenNews.textContent = T[direction];
  }

  /** The wrong key before this one looks normal again. The glowing key keeps glowing. */
  function forgetLastKey() {
    piano.clear();
    if (hinted) piano.hint(round.current.midi);
  }

  /** An arrow beside the card, 'higher' or 'lower'. Without a direction the old arrow goes away. */
  function pointTo(direction) {
    stand.querySelector('.nudge')?.remove();
    if (!direction) return;
    stand.append(h('div', { class: `nudge ${direction}` }, icon(direction === 'higher' ? 'up' : 'down', { size: 40 }), T[direction]));
  }

  function next() {
    const question = round.next(clock.now());
    if (question) show(question);
    else finish();
  }

  const summary = () =>
    round.summary({ studentId: student.id, input: input.kind, startedAt, homeworkId: isHomework ? student.homework.id : undefined });

  async function finish() {
    const result = summary();
    const saved = await store.saveRound(result);
    if (saved.student) ctx.student = saved.student; // now with the new stars
    if (!left) ctx.go('results', { round: result, unlocked: saved.unlocked, levelId: level.id });
  }

  /**
   * The child leaves, or the page is hidden and may never come back. The notes so far still show the
   * teacher what is hard. If the child goes on later, the finished round takes the place of this one.
   */
  function saveSoFar() {
    if (round.current && round.answered >= WORTH_SAVING) store.saveRound(summary());
  }

  // ---------------------------------------------------------------- the world around it

  /** The small sign that shows how you play. Touch needs no sign: you see the keys. */
  function drawInput(connected) {
    pianoLost = !connected;
    bubble.hidden = connected;
    inputSign.hidden = !connected || input.kind === 'screen';
    inputSign.replaceChildren(icon(INPUT_ICON[input.kind]));
  }

  function onStatus({ connected, level: loudness }) {
    if (connected === pianoLost) drawInput(connected);
    // The sign swells with the sound, so you can see that the microphone hears you.
    if (loudness !== undefined) inputSign.style.setProperty('--loud', loudness);
  }

  /** At a real piano nobody touches the screen, and a tablet would go dark in the middle of a round. */
  async function keepScreenOn() {
    screenLock = await navigator.wakeLock?.request('screen').catch(() => undefined);
    if (left) screenLock?.release();
  }

  function onVisibility() {
    if (document.hidden) {
      clock.pause();
      clearTimeout(helpTimer);
      saveSoFar();
    } else {
      clock.resume();
      if (waiting && !hinted) waitForHelp();
      keepScreenOn(); // the browser let go of it when the page was hidden
    }
  }

  const stopNotes = input.onNote(onNote);
  const stopStatus = input.onStatus(onStatus);
  document.addEventListener('visibilitychange', onVisibility);
  addEventListener('pagehide', saveSoFar); // the tab is closing
  keepScreenOn();
  begin();

  return {
    el,
    leave() {
      left = true;
      saveSoFar();
      clearTimeout(helpTimer);
      clearTimeout(nextTimer);
      stopNotes();
      stopStatus();
      document.removeEventListener('visibilitychange', onVisibility);
      removeEventListener('pagehide', saveSoFar);
      screenLock?.release();
      // Left while the browser was still asking: a late "allow" must not switch the microphone on.
      if (connecting) input.use('screen');
    },
  };
}
