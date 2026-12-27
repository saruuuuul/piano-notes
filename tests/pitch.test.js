// Does the app hear the right note? These tests build piano-like sounds out of numbers:
// a stack of tones that starts at once and dies away, with a short knock from the hammer.
// (While this was being written it was also measured with recordings of a real grand piano.)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNoteTracker, detectPitch, frameSize } from '../js/input/pitch.js';
import { hzToMidi, midiToHz } from '../js/music/notes.js';

const RATE = 48000;
const SIZE = frameSize(RATE);

// Math.random would make a test fail on some days only. This gives the same "random" numbers each time.
function randomNumbers(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const silence = seconds => new Float32Array(Math.round(seconds * RATE));

/** Add one struck string to a sound. `hold` is how long the key stays down. */
function strike(sound, { midi, at, loud = 0.2, hold = Infinity }) {
  const random = randomNumbers(midi);
  const start = Math.round(at * RATE);
  for (let n = 1; n <= 10; n++) {
    // The upper tones of a real string are a little too high, softer, and die away sooner.
    const hz = n * midiToHz(midi) * Math.sqrt(1 + 0.0004 * n * n);
    if (hz > 8000) break;
    const end = Math.min(sound.length, start + (hold + 0.4) * RATE); // by then the damper has silenced it
    for (let i = start; i < end; i++) {
      const t = (i - start) / RATE;
      const damper = t > hold ? Math.exp((hold - t) / 0.05) : 1;
      sound[i] += (loud / n) * Math.min(1, t / 0.004) * Math.exp(-t * (1 + n)) * damper * Math.sin(2 * Math.PI * hz * t);
    }
  }
  for (let i = start; i < start + 0.02 * RATE; i++) sound[i] += loud * 0.3 * (random() - 0.5);
  return sound;
}

/** Play a sound to the tracker the way mic.js does, and list what it heard. */
function listen(sound, options = {}) {
  const tracker = createNoteTracker({ sampleRate: RATE, ...options });
  const heard = [];
  for (let end = SIZE; end < sound.length; end += 0.015 * RATE) {
    const timeMs = (end / RATE) * 1000;
    const note = tracker.feed(sound.subarray(end - SIZE, end), timeMs);
    if (note) heard.push({ ...note, timeMs });
  }
  return heard;
}

const notesIn = heard => heard.map(note => note.midi);

test('detectPitch finds a plain tone to within 5 cents, from C3 to C6', () => {
  for (let midi = 48; midi <= 84; midi += 3) {
    const tone = Float32Array.from({ length: SIZE }, (_, i) => 0.1 * Math.sin((2 * Math.PI * midiToHz(midi) * i) / RATE));
    const { hz, clarity } = detectPitch(tone, RATE);
    assert.ok(Math.abs(hzToMidi(hz) - midi) < 0.05, `${midi} was heard as ${hzToMidi(hz)}`);
    assert.ok(clarity > 0.95);
  }
});

test('detectPitch still finds C3 when the microphone cannot pick up its lowest tone', () => {
  const tone = Float32Array.from({ length: SIZE }, (_, i) =>
    [2, 3, 4, 5].reduce((sum, n) => sum + 0.05 * Math.sin((2 * Math.PI * n * midiToHz(48) * i) / RATE), 0));
  assert.equal(Math.round(hzToMidi(detectPitch(tone, RATE).hz)), 48);
});

test('detectPitch says null for silence and is unsure about noise', () => {
  assert.equal(detectPitch(new Float32Array(SIZE), RATE), null);
  const random = randomNumbers(7);
  const noise = detectPitch(Float32Array.from({ length: SIZE }, () => random() - 0.5), RATE);
  assert.ok(!noise || noise.clarity < 0.6);
});

test('every key from C3 to C6 is heard once, within 200 ms', () => {
  const keys = Array.from({ length: 37 }, (_, i) => 48 + i);
  const sound = silence(37 * 0.4 + 0.6);
  keys.forEach((midi, i) => strike(sound, { midi, at: 0.3 + i * 0.4, hold: 0.3 }));
  const heard = listen(sound);
  assert.deepEqual(notesIn(heard), keys);
  heard.forEach((note, i) => assert.ok(note.timeMs - (300 + i * 400) < 200, `${note.midi} was slow`));
});

test('old notes that ring on are not heard again, and do not hide the new note', () => {
  const tune = [60, 64, 67, 72, 48, 60, 55];
  const sound = silence(5);
  tune.forEach((midi, i) => strike(sound, { midi, at: 0.3 + i * 0.6 }));
  assert.deepEqual(notesIn(listen(sound)), tune);
});

test('the same key twice counts twice, even while the string still rings', () => {
  const sound = silence(1.8);
  strike(sound, { midi: 62, at: 0.3 });
  strike(sound, { midi: 62, at: 0.7 });
  assert.deepEqual(notesIn(listen(sound)), [62, 62]);
});

test('a very soft note is heard over the hiss of a room', () => {
  const random = randomNumbers(3);
  const sound = silence(1.2).map(() => 0.0008 * (random() - 0.5));
  strike(sound, { midi: 65, at: 0.4, loud: 0.004 });
  assert.deepEqual(notesIn(listen(sound)), [65]);
});

test('a speck of noise after total silence does not spoil the note that follows', () => {
  // Some microphones give exact zeros between notes. A tiny tick then looks like an enormous change.
  for (const early of [0.03, 0.05, 0.07]) {
    const sound = strike(silence(1), { midi: 60, at: 0.4 });
    for (let i = (0.4 - early) * RATE; i < 0.4 * RATE; i++) sound[Math.round(i)] = i % 2 ? 3e-6 : -3e-6;
    assert.deepEqual(notesIn(listen(sound)), [60]);
  }
});

test('a flat piano is understood once its tuning is known', () => {
  const sound = strike(silence(1), { midi: 60 - 0.6, at: 0.3 });
  const [before] = listen(sound);
  assert.equal(before.midi, 59); // 60 cents flat: B is really the nearest note

  // This is how the tuning step works it out from a middle C.
  const tuningCents = (before.midi - 60) * 100 + before.cents;
  // Not exactly -60: the slightly high upper tones make a string sound a few cents higher than its lowest tone.
  assert.ok(Math.abs(tuningCents + 60) < 15, `measured ${tuningCents}`);
  const [after] = listen(sound, { tuningCents });
  assert.equal(after.midi, 60);
  assert.equal(after.cents, tuningCents); // measuring again gives the same answer
});

test('a clap, a hum and a sliding voice are not notes', () => {
  const random = randomNumbers(11);
  const clap = silence(1).map((_, i) => (i > 0.3 * RATE ? 0.5 * (random() - 0.5) * Math.exp((0.3 - i / RATE) / 0.008) : 0));
  assert.deepEqual(listen(clap), []);

  const hum = silence(1.5).map((_, i) => 0.05 * Math.min(1, i / RATE) * Math.sin((2 * Math.PI * 233 * i) / RATE));
  assert.deepEqual(listen(hum), []);

  let turns = 0;
  const voice = silence(1.5).map((_, i) => {
    const t = i / RATE - 0.3;
    if (t < 0) return 0;
    turns += (220 + 60 * Math.sin(5 * t)) / RATE; // the pitch slides up and down, as when we speak
    const swell = Math.min(1, t / 0.12);
    return 0.05 * swell * [1, 2, 3, 4].reduce((sum, n) => sum + Math.sin(2 * Math.PI * n * turns) / n, 0);
  });
  assert.deepEqual(listen(voice), []);
});
