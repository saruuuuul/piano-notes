// Every sound the app makes: piano notes, "right", "wrong" and the little tune at the end.
//
// THE RULE TO KNOW: a web page may not make a sound until the person has tapped it. On an iPad the
// sound can also fall asleep again later, for example after a phone call. So unlock() must run
// inside a tap. To be safe we run it on every tap; when the sound is already awake it does nothing.

import { midiToHz } from '../music/notes.js';

const FOLDER = new URL('../../sounds/', import.meta.url);

// Twelve real recordings are enough. The notes in between are the nearest one, played a little
// faster (higher) or slower (lower). The number is the note that was recorded.
const RECORDINGS = {
  48: 'C3', 51: 'Ds3', 54: 'Fs3', 57: 'A3', 60: 'C4', 63: 'Ds4',
  66: 'Fs4', 69: 'A4', 72: 'C5', 75: 'Ds5', 78: 'Fs5', 81: 'A5',
};

/** How long the microphone needs before it has dealt with the start of a sound (ms). See input.js. */
const HEARING_TIME = 400;

export function createSound() {
  const recordings = new Map(); // note number -> the decoded recording
  let context = null;
  let lastTap = 0;
  let muted = false;
  let busyUntil = 0;

  /** Runs on every tap. It wakes the sound up, and the first time it starts loading the piano. */
  function unlock() {
    lastTap = performance.now();
    if (!context) {
      context = new AudioContext();
      for (const [midi, name] of Object.entries(RECORDINGS)) load(Number(midi), name);
    }
    if (context.state !== 'running') context.resume().catch(() => {}); // refused: the next tap tries again
  }

  async function load(midi, name) {
    try {
      const response = await fetch(new URL(`${name}.mp3`, FOLDER));
      if (!response.ok) return;
      recordings.set(midi, await context.decodeAudioData(await response.arrayBuffer()));
    } catch {
      // No recording, for example without internet. play() then makes its own simple tone.
    }
  }

  /** Can we be heard now? Just after a tap the sound is still waking up, and that is fine. */
  function awake() {
    if (muted || !context) return false;
    // Notes sent to a sleeping sound system are not lost, they pile up and all play at once later.
    return context.state === 'running' || performance.now() - lastTap < 500;
  }

  /** Remember that our own speaker is busy, so the microphone does not listen to it. */
  function busyFor(seconds) {
    busyUntil = Math.max(busyUntil, performance.now() + seconds * 1000 + HEARING_TIME);
  }

  /**
   * One soft tone: quick start, gentle fade.
   * @param {{hz: number, toHz?: number, after?: number, length: number, loud: number, shape?: OscillatorType}} tone
   *   toHz: slide to this pitch. after: seconds from now.
   */
  function tone({ hz, toHz = hz, after = 0, length, loud, shape = 'sine' }) {
    const start = context.currentTime + after;
    const oscillator = new OscillatorNode(context, { type: shape, frequency: hz });
    const volume = new GainNode(context, { gain: 0 });
    oscillator.frequency.setValueAtTime(hz, start);
    oscillator.frequency.exponentialRampToValueAtTime(toHz, start + length);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(loud, start + 0.008); // a jump would click
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  }

  /** A small bell: the note itself and a quiet, shorter tone two octaves higher. */
  function bell(midi, after) {
    tone({ hz: midiToHz(midi), after, length: 0.7, loud: 0.11 });
    tone({ hz: midiToHz(midi + 24), after, length: 0.25, loud: 0.02 });
  }

  /** Play a piano note. */
  function play(midi) {
    if (!awake()) return;
    busyFor(0);
    const numbers = Object.keys(RECORDINGS).map(Number);
    const nearest = numbers.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
    const buffer = recordings.get(nearest);
    if (!buffer) return tone({ hz: midiToHz(midi), length: 1.2, loud: 0.25, shape: 'triangle' });

    const player = new AudioBufferSourceNode(context, { buffer, playbackRate: 2 ** ((midi - nearest) / 12) });
    player.connect(context.destination);
    player.start();
  }

  /** A quick, happy "ding-ding". */
  function right() {
    if (!awake()) return;
    busyFor(0.08);
    bell(79, 0);
    bell(84, 0.08);
  }

  /**
   * A soft knock on wood. It says "try another one", never "that was bad".
   * No busyFor() here: a knock has no steady pitch, so the microphone ignores it by itself,
   * and the student may already be playing the next try.
   */
  function wrong() {
    if (!awake()) return;
    tone({ hz: 190, toHz: 95, length: 0.13, loud: 0.3 });
    tone({ hz: 420, toHz: 250, length: 0.05, loud: 0.08 });
  }

  /** The end of a round: a climbing tune, one step longer for each star. */
  function finish(stars) {
    if (!awake()) return;
    const tune = [72, 76, 79, 84].slice(0, stars + 1);
    busyFor((tune.length - 1) * 0.14);
    tune.forEach((midi, i) => bell(midi, i * 0.14));
  }

  // 'click' and 'keydown' are the two events every browser accepts as "the person did something".
  window.addEventListener('click', unlock);
  window.addEventListener('keydown', unlock);

  return {
    play,
    right,
    wrong,
    finish,
    get muted() { return muted; },
    set muted(value) { muted = value; },
    /** Until when (performance.now()) the microphone could mistake us for the piano. */
    get busyUntil() { return busyUntil; },
  };
}
