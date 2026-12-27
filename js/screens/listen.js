// "How do you play?" Choose touch, cable, Bluetooth or microphone, and try it out at once.
// Children use this screen too, so the pictures say it all and the words are only a help.
//
// THE RULE TO KNOW: a browser only asks for permission, or shows its Bluetooth list, straight after
// a tap. So choose() calls input.use() before it awaits anything else.

import { label, look, pitchClass } from '../music/notes.js';
import { T as WORDS } from '../strings/teacher.js';
import { backButton } from '../ui/back.js';
import { h, s } from '../ui/dom.js';
import { createPiano } from '../ui/piano.js';
import { INPUT_ICON, icon } from '../ui/pictures.js';

const T = WORDS.listen;

const KINDS = ['screen', 'midi', 'bluetooth', 'mic'];
const MIDDLE_C = 60;

/** How long a key stays green after it was heard. */
const SHOW_NOTE_MS = 900;

// Tuning: take the middle one of three strikes, so one odd measurement does no harm.
const STRIKES = 3;
// 100 cents is the next key. Up to 80 we believe it is still middle C on a badly tuned piano.
const FARTHEST_CENTS = 80;

/**
 * @param {object} ctx
 * @param {{back?: string}} params the screen to return to: 'home' or 'teacher'
 */
export default async function listen(ctx, { back = 'home' } = {}) {
  const { input, sound, store } = ctx;
  const settings = await store.getSettings();
  let { tuningCents } = settings;

  let turn = 0;        // counts the choices: when a slow answer comes in, only the newest one counts
  let asking = null;   // the kind we are trying to connect to right now
  let problem = null;  // { kind, reason } when that did not work
  let lost = !input.connected; // the chosen piano or microphone went away
  let pianoName = null;
  let worked = false;  // a note was heard by the chosen way
  let strikes = null;  // cents of the strikes heard so far, or null when not tuning
  let farOff = 0;      // how many strikes were nowhere near middle C
  let cableWatch = null;
  let noteTimer;

  // -------------------------------------------------------------- choosing

  async function choose(kind) {
    const mine = ++turn;
    stopWatchingCable();
    asking = kind;
    problem = null;
    lost = false;
    startOver();
    show();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });

    const result = await input.use(kind, { tuningCents, choose: true });
    if (mine !== turn) return;
    asking = null;
    if (result.ok) {
      pianoName = result.name;
      ctx.touchInstead = null; // it works again, so practice may use it again
      show();
      await store.saveSettings({ input: kind });
      return;
    }
    // The saved choice stays as it was: a cable that is unplugged today will be back tomorrow.
    problem = { kind, reason: result.reason };
    show();
    if (kind === 'midi' && result.reason === 'no-device') watchCable();
  }

  /** Nothing has been heard yet, and nobody is tuning. */
  function startOver() {
    worked = false;
    bubble.classList.add('silent');
    piano.clear();
    if (strikes) stopTuning(T.tune.why);
  }

  /** No piano on the cable yet. The browser tells us as soon as one is plugged in or switched on. */
  async function watchCable() {
    const mine = turn;
    const access = await navigator.requestMIDIAccess();
    if (mine !== turn) return;
    cableWatch = access;
    access.onstatechange = ({ port }) => {
      if (port.type === 'input' && port.state === 'connected') choose('midi');
    };
  }

  function stopWatchingCable() {
    if (cableWatch) cableWatch.onstatechange = null;
    cableWatch = null;
  }

  // -------------------------------------------------------------- hearing

  const offNote = input.onNote(({ midi, source }) => {
    // A real piano makes its own sound. Only the keys on the screen need ours. While the microphone
    // listens the app stays silent, because it would hear itself and take that for the piano.
    if (input.kind !== 'mic' && (source === 'screen' || source === 'keyboard')) sound.play(midi);
    if (!asking && (source === input.kind || source === 'keyboard')) worked = true;
    if (strikes && source !== 'mic') tuneText.textContent = T.tune.onThePiano;
    showNote(midi);
    show();
  });

  const offStatus = input.onStatus(({ connected, name, level, heard }) => {
    if (heard) return hearStrike(heard);
    if (level !== undefined) return loudness.style.setProperty('--level', level);
    if (asking) return; // choose() shows how that ends
    lost = !connected;
    pianoName = name;
    if (lost) startOver();
    show();
  });

  function showNote(midi) {
    const paint = look(midi) ?? { hex: '#1c120c', ink: '#fffaf0' };
    bubble.replaceChildren(label(midi));
    bubble.style.setProperty('--paint', paint.hex);
    bubble.style.setProperty('--on-paint', paint.ink);
    bubble.classList.remove('silent');

    piano.clear();
    piano.down(midi);
    piano.right(midi);
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      piano.clear();
      if (strikes) piano.hint(MIDDLE_C);
    }, SHOW_NOTE_MS);
  }

  // -------------------------------------------------------------- tuning

  function startTuning() {
    strikes = [];
    farOff = 0;
    tuneText.textContent = T.tune.play;
    showTuning();
    show();
    piano.clear();
    piano.hint(MIDDLE_C);
  }

  function stopTuning(text) {
    strikes = null;
    piano.clear();
    tuneText.textContent = text;
    showTuning();
    show();
  }

  /** `heard.cents` counts from the nearest key in standard tuning, minus = lower. */
  function hearStrike(heard) {
    if (!strikes) return;
    const cents = (heard.midi - MIDDLE_C) * 100 + heard.cents;
    if (Math.abs(cents) > FARTHEST_CENTS) {
      farOff++;
      const isC = pitchClass(heard.midi) === 0 && heard.midi !== MIDDLE_C;
      const hint = isC ? T.tune.otherOctave : T.tune.otherKey(label(heard.midi));
      // Three times off: perhaps it is not the student but the piano.
      tuneText.textContent = farOff < STRIKES ? hint : `${hint} ${T.tune.tooFar}`;
      return;
    }
    strikes.push(cents);
    tuneText.textContent = T.tune.play;
    if (strikes.length < STRIKES) return showTuning();

    const middle = strikes.sort((a, b) => a - b)[Math.floor(STRIKES / 2)];
    saveTuning(Math.round(middle));
    stopTuning(T.tune.set(tuningCents));
  }

  function saveTuning(cents) {
    tuningCents = cents;
    input.setTuning(cents);
    store.saveSettings({ tuningCents: cents });
  }

  function resetTuning() {
    saveTuning(0);
    stopTuning(T.tune.why);
  }

  // -------------------------------------------------------------- the page

  const goBack = () => ctx.go(back);

  /** "Done" with the tick on touch means touch for today. The saved piano stays saved for tomorrow. */
  async function done() {
    if (input.kind === 'screen') ctx.touchInstead = (await store.getSettings()).input;
    goBack();
  }

  const button = (text, iconName, onclick, style = '') =>
    h('button', { type: 'button', class: `btn ${style}`, onclick }, iconName && icon(iconName), text);

  // Known before anybody taps, so we do not offer it as if it would work. A tap explains why.
  const missing = { midi: !navigator.requestMIDIAccess, bluetooth: !input.bluetoothSupported };

  const choices = new Map(KINDS.map(kind => [kind,
    h('button', { type: 'button', class: missing[kind] ? 'choice missing' : 'choice', onclick: () => choose(kind) },
      drawing(kind),
      h('span', { class: 'choice-name' }, T.choices[kind].name),
      h('span', { class: 'choice-tip' }, missing[kind] ? T.notHere : T.choices[kind].tip),
      h('span', { class: 'choice-tick' }, icon('tick', { size: 26 }))),
  ]));
  if (settings.input !== 'screen' && input.kind === 'screen') {
    choices.get(settings.input).querySelector('.choice-tip').textContent = T.lastTime;
  }

  const bubble = h('div', { class: 'heard silent', 'aria-hidden': 'true' });
  const heading = h('h2');
  const text = h('p', { class: 'listen-text' });
  const loudness = h('div', { class: 'loudness', role: 'img', 'aria-label': T.loudness }, h('span'));
  const doneButton = button(T.done, 'tick', done);
  const help = h('ul', { class: 'listen-help' }, T.bluetoothHelp.map(line => h('li', {}, line)));
  const privacy = h('p', { class: 'listen-privacy' }, icon('lock', { size: 18 }), T.privacy);

  const tuneText = h('p', { role: 'status' }, tuningCents ? T.tune.set(tuningCents) : T.tune.why);
  const tuneDots = h('span', { class: 'tune-dots', role: 'img' });
  const tuneButtons = h('div', { class: 'buttons' });
  const tuning = h('section', { class: 'tuning' }, h('h3', {}, T.tune.title), tuneText, tuneDots, tuneButtons);

  // Two octaves on a tablet. On a narrow phone their keys would be too thin for a finger, so one there.
  const piano = createPiano({ low: window.innerWidth < 640 ? MIDDLE_C : 48, high: 72, onPress: input.press, stickers: true });

  const panel = h('section', { class: 'sheet listen-test' },
    h('div', { class: 'listen-status' }, bubble, h('div', { role: 'status' }, heading, text)),
    loudness,
    h('div', { class: 'listen-piano' }, piano.el),
    doneButton,
    help,
    tuning,
    privacy);

  function showTuning() {
    tuneDots.hidden = !strikes;
    if (strikes) {
      tuneDots.setAttribute('aria-label', T.tune.strikes(strikes.length, STRIKES));
      tuneDots.replaceChildren(...Array.from({ length: STRIKES }, (_, i) => h('i', { class: i < strikes.length ? 'full' : '' })));
      tuneButtons.replaceChildren(button(T.tune.cancel, 'close', () => stopTuning(T.tune.why), 'quiet'));
    } else {
      tuneButtons.replaceChildren(...[
        button(tuningCents ? T.tune.again : T.tune.start, 'wave', startTuning, 'quiet'),
        tuningCents !== 0 && button(T.tune.reset, null, resetTuning, 'plain'),
      ].filter(Boolean));
    }
  }

  /** Make the page fit the state above. Safe to call at any time. */
  function show() {
    const { kind } = input;
    // Before the first note, the round spot shows how we listen.
    if (bubble.matches('.silent')) bubble.replaceChildren(icon(INPUT_ICON[asking ?? problem?.kind ?? kind], { size: 36 }));

    choices.forEach((choice, one) => {
      choice.setAttribute('aria-pressed', String(!asking && !lost && one === kind));
      choice.classList.toggle('asking', one === asking);
    });

    heading.textContent = worked ? T.works : T.ready[kind];
    text.textContent = '';
    if (kind === 'mic' && !worked) text.textContent = T.micTips;
    if (['midi', 'bluetooth'].includes(kind) && pianoName) text.textContent = T.connectedTo(pianoName);
    if (lost) {
      heading.textContent = T.choices[kind].name;
      text.textContent = T.lost[kind];
    }
    if (asking) {
      heading.textContent = T.choices[asking].name;
      text.textContent = T.busy[asking];
    }
    if (problem) {
      heading.textContent = T.choices[problem.kind].name;
      text.textContent = `${T.problems[problem.kind][problem.reason]} ${T.meanwhile}`;
    }

    const micOn = kind === 'mic' && !lost;
    loudness.hidden = !micOn;
    tuning.hidden = !micOn;
    privacy.hidden = !(micOn || asking === 'mic' || problem?.kind === 'mic');
    help.hidden = !(asking === 'bluetooth' || (problem?.kind === 'bluetooth' && problem.reason !== 'unsupported'));
    doneButton.hidden = !worked || strikes !== null; // while tuning, nothing may move under the finger
  }

  show();
  showTuning();

  return {
    el: h('div', { class: 'desk listen' },
      h('header', { class: 'desk-wall' },
        backButton(WORDS.back, goBack),
        h('h1', {}, T.title)),
      h('div', { class: 'desk-top' },
        h('div', { class: 'choices', role: 'group', 'aria-label': T.title }, [...choices.values()]),
        panel)),

    // Practice needs the chosen way of playing, so that one stays on. Everything else stops here.
    leave() {
      turn++;
      stopWatchingCable();
      clearTimeout(noteTimer);
      offNote();
      offStatus();
      // Left while the browser was still asking: choosing touch makes a late "allow" come to nothing.
      // And nobody practises in the teacher area, so there the microphone must not stay on.
      if (asking || (back === 'teacher' && input.kind === 'mic')) input.use('screen');
    },
  };
}

// ---------------------------------------------------------------- the four pictures

const box = (x, y, width, height, rx, fill) => s('rect', { x, y, width, height, rx, fill });
const stroke = (d, colour, width) => s('path', { d, stroke: colour, 'stroke-width': width, fill: 'none', 'stroke-linecap': 'round' });

/** A row of small piano keys. */
const keys = (x, y, width, height, count) => [
  box(x, y, width, height, 1.5, '#fffaf0'),
  Array.from({ length: count - 1 }, (_, i) => box(x + (width / count) * (i + 1) - 0.4, y, 0.8, height, 0, '#c9b998')),
  Array.from({ length: count - 1 }, (_, i) => i % 7 !== 2 && i % 7 !== 6 && box(x + (width / count) * (i + 0.72), y, (width / count) * 0.56, height * 0.6, 0.6, '#20180f')),
];

const smallPiano = () => [
  box(12, 30, 58, 58, 3, '#a5622a'),
  box(8, 24, 66, 9, 3, '#f0b369'),
  box(16, 37, 50, 14, 2, '#d98f45'),
  box(4, 54, 74, 6, 2, '#7c1f33'),
  keys(6, 58, 70, 13, 10),
  box(4, 71, 74, 5, 2, '#d98f45'),
  box(8, 76, 6, 15, 1.5, '#8a4f20'), box(68, 76, 6, 15, 1.5, '#8a4f20'),
];
const smallTablet = () => [box(108, 34, 48, 58, 6, '#20180f'), box(112, 39, 40, 48, 3, '#fffaf0')];

/** The piano, the tablet, and what joins them. Only that part differs. */
function drawing(kind) {
  const inside = {
    screen: () => [
      box(24, 16, 112, 74, 9, '#20180f'), box(30, 22, 100, 62, 4, '#d5ebea'), keys(30, 46, 100, 38, 8),
      s('circle', { cx: 86, cy: 62, r: 15, fill: '#ffc93d', opacity: 0.55 }),
      s('g', { transform: 'translate(62 54) scale(2.1)', stroke: '#20180f', 'stroke-width': 1.4, 'stroke-linejoin': 'round' },
        s('path', { fill: '#f0b369', d: 'M9 14 V6.8 A1.8 1.8 0 0 1 12.6 6.8 V11.5 L17 12.3 A2.5 2.5 0 0 1 19 15.2 L18.4 18.8 A2.8 2.8 0 0 1 15.6 21.2 H12.3 A3.2 3.2 0 0 1 9.7 19.9 L5.9 15 A1.7 1.7 0 0 1 8.4 12.8 L9 13.4 Z' })),
    ],
    midi: () => [
      smallPiano(), smallTablet(), keys(112, 65, 40, 22, 6),
      stroke('M78 80 C92 104 94 62 108 76', '#20180f', 4), box(74, 76, 9, 8, 2, '#20180f'), box(102, 72, 9, 8, 2, '#20180f'),
    ],
    bluetooth: () => [
      smallPiano(), smallTablet(), keys(112, 65, 40, 22, 6),
      s('circle', { cx: 92, cy: 24, r: 17, fill: '#1c5a61' }),
      s('path', { transform: 'translate(78 10) scale(1.17)', d: 'M6.5 7.5 L17.5 16.5 L12 21 V3 L17.5 7.5 L6.5 16.5', stroke: '#fffaf0', 'stroke-width': 2.4, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    ],
    mic: () => [
      smallPiano(), smallTablet(),
      stroke('M84 50 C88 56 88 64 84 70', '#1c5a61', 4), stroke('M92 44 C98 54 98 66 92 76', '#1c5a61', 4),
      s('g', { transform: 'translate(117.5 48) scale(1.2)', stroke: '#1c5a61', 'stroke-width': 2.2, 'stroke-linecap': 'round', fill: 'none' },
        s('path', { fill: '#1c5a61', d: 'M9.2 6.3 A2.8 2.8 0 0 1 14.8 6.3 V11 A2.8 2.8 0 0 1 9.2 11 Z' }), s('path', { d: 'M5.5 11 A6.5 6.5 0 0 0 18.5 11 M12 17.5 V21 M8.5 21 H15.5' })),
    ],
  }[kind]();
  return s('svg', { class: 'choice-picture', viewBox: '0 0 160 100', 'aria-hidden': 'true' }, inside);
}
