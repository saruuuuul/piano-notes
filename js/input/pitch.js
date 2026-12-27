// From sound to note. Numbers go in, a note comes out. No microphone and no screen in this file,
// so it can be tested with sounds made of plain numbers.
//
// The microphone gives us "frames": short snapshots of the last 85 milliseconds of sound.
// For each frame we ask four questions, in this order.
//
//   1. WHICH TONES ARE IN IT?   A Fourier transform splits the sound into its tones: the spectrum.
//   2. DID SOMETHING JUST START?   If many tones are suddenly louder than a moment ago, a key was struck.
//   3. WHAT IS NEW?   A piano string rings on for seconds. So we subtract the spectrum from just before
//      the strike. What is left is the new note alone, even when old notes are still ringing.
//   4. HOW HIGH IS IT?   A note is a wave that repeats. We look for the shortest time after which the
//      sound looks like itself again (autocorrelation). 440 repeats in a second is the note A4.
//
// Then one last check: is it a piano? A string keeps exactly the same pitch and dies away.
// A voice slides about and swells. A clap is gone at once.
//
// The numbers below were chosen by measuring recordings of a real grand piano, changed to be harder:
// noise, echo, old notes ringing on, a bad microphone, and people talking. With single notes about 99 in
// 100 were heard, almost never as a wrong note, about 0.13 seconds after the strike.
// What it cannot do: two keys at once, or a piano with someone talking nearly as loudly next to it.

import { hzToMidi, midiToHz } from '../music/notes.js';

/** Which tones count: below 90 Hz is rumble and traffic, above 4000 Hz is mostly hiss. */
const TONES = { from: 90, to: 4000 };
/** Step 2: the sum of all tones must rise by this share to count as a strike... */
const RISE = 0.28;
/** ...compared with this many milliseconds ago. */
const LOOK_BACK = 45;
/**
 * A breath of hiss that we pretend is always there, far too soft to hear (about -120 dB).
 * After total silence, which some microphones give between notes, even a speck of dust would
 * otherwise be "endlessly louder than before", and the strike would seem to start too early.
 */
const HISS = 1.5e-9;
/** The hammer itself makes a short thud without a clear pitch. Do not trust the pitch before this age (ms). */
const HAMMER = 40;
/** The pitch must then hold still for this long (ms), and move less than this part of a semitone. */
const STEADY_FOR = 40;
const STEADY_WITHIN = 0.07;
/** How clearly the wave must repeat itself. 1 = perfectly, 0 = noise. */
const CLEAR = 0.8;
/** No steady pitch by now (ms)? Then it was not a piano note. */
const GIVE_UP = 260;

/** How many samples to put in one frame: about 85 ms, and a power of two because the Fourier transform needs it. */
export const frameSize = sampleRate => 2 ** Math.round(Math.log2(sampleRate * 0.085));

/**
 * The fast Fourier transform (FFT), the standard recipe for finding the tones in a sound.
 * Works in place. `re` and `im` are the two halves of each complex number.
 */
function fft(re, im) {
  const size = re.length;
  // First put the samples in "bit-reversed" order, which the second half relies on.
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  // Then join pairs into fours, fours into eights, and so on.
  for (let half = 1; half < size; half *= 2) {
    for (let k = 0; k < half; k++) {
      const cos = Math.cos((Math.PI * k) / half);
      const sin = -Math.sin((Math.PI * k) / half);
      for (let a = k; a < size; a += 2 * half) {
        const b = a + half;
        const x = re[b] * cos - im[b] * sin;
        const y = re[b] * sin + im[b] * cos;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
}

/** Step 1. How strong is each tone? Entry i stands for i * sampleRate / samples.length hertz. */
function spectrum(samples) {
  const size = samples.length;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  // Fade the frame in and out (a "Hann window"). A hard cut at the edges would look like extra tones.
  for (let i = 0; i < size; i++) re[i] = samples[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  fft(re, im);
  return Float64Array.from({ length: size / 2 }, (_, i) => re[i] ** 2 + im[i] ** 2);
}

/**
 * Step 2. By what share did the tones get louder? 0 = nothing new, 1 = twice as much sound.
 * The double square root squeezes loud and soft tones closer together, so a soft new note
 * still shows up next to a loud old one.
 */
function suddenRise(now, before, hzPerStep) {
  let gained = 0;
  let total = 1e-9;
  for (let i = Math.round(TONES.from / hzPerStep); i * hzPerStep < TONES.to; i++) {
    const old = Math.sqrt(Math.sqrt(before[i] + HISS));
    gained += Math.max(0, Math.sqrt(Math.sqrt(now[i] + HISS)) - old);
    total += old;
  }
  return gained / total;
}

/**
 * Step 4. The pitch that explains a spectrum best.
 * Useful fact: the Fourier transform of the spectrum IS the autocorrelation. Entry `lag` says how much
 * the sound looks like itself `lag` samples later.
 * This also works when the lowest tone is missing, as with small microphones: the others still repeat in step.
 */
function pitchOf(tones, sampleRate, low, high) {
  const size = tones.length * 2;
  const same = new Float64Array(size);
  let sum = 0;
  for (let i = Math.round((TONES.from * size) / sampleRate); (i * sampleRate) / size < TONES.to; i++) {
    same[i] = same[size - i] = tones[i];
    sum += 2 * tones[i];
  }
  if (sum < 1e-9) return null; // silence
  fft(same, new Float64Array(size));

  // The fade-in and fade-out make later repeats look weaker than they are. This undoes it.
  const fade = x => (1 - x) * (2 / 3 + Math.cos(2 * Math.PI * x) / 3) + Math.sin(2 * Math.PI * x) / (2 * Math.PI);
  const likeness = lag => same[lag] / sum / fade(lag / size);

  // Find every peak between the highest and the lowest note we listen for.
  const peaks = [];
  const lastLag = sampleRate / midiToHz(low - 0.7);
  for (let lag = Math.floor(sampleRate / midiToHz(high + 0.7)); lag <= lastLag; lag++) {
    const value = likeness(lag);
    if (value > likeness(lag - 1) && value >= likeness(lag + 1)) peaks.push({ lag, value });
  }
  // A wave that repeats after 1 step also repeats after 2 and 3. Taking the first good peak,
  // not the highest one, keeps us from answering an octave too low.
  const best = Math.max(...peaks.map(peak => peak.value));
  const first = peaks.find(peak => peak.value >= 0.9 * best);
  if (!first) return null;

  // The true top lies between two samples. A parabola through three points finds it.
  const left = likeness(first.lag - 1);
  const right = likeness(first.lag + 1);
  const shift = (left - right) / (2 * (left - 2 * first.value + right));
  return { hz: sampleRate / (first.lag + shift), clarity: Math.min(1, Math.max(0, first.value)) };
}

/**
 * The pitch of one frame of sound, on its own.
 * @param {Float32Array} samples the length must be a power of two, see frameSize()
 * @param {number} sampleRate samples per second
 * @param {{low?: number, high?: number}} [range] lowest and highest note to look for, as MIDI numbers
 * @returns {{hz: number, clarity: number}|null} null for silence or when nothing repeats
 */
export const detectPitch = (samples, sampleRate, { low = 45, high = 88 } = {}) =>
  pitchOf(spectrum(samples), sampleRate, low, high);

const loudness = samples => Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);

/**
 * Turns a stream of frames into one event for each key that is struck.
 * @param {{sampleRate: number, tuningCents?: number}} options tuningCents says how far the piano is
 *   from standard tuning, in hundredths of a semitone. A flat piano has a negative number.
 */
export function createNoteTracker({ sampleRate, tuningCents = 0 }) {
  let recent = []; // the last few spectra, to compare "now" with "a moment ago"
  let calm = false; // has the sound settled since the last strike? One strike must not count twice.
  let strike = null; // the strike we are still working out

  /**
   * Give it a new frame every 15 to 25 ms. Frames should overlap: each holds the newest 85 ms.
   * @param {Float32Array} samples
   * @param {number} timeMs when the frame was taken
   * @returns {{midi: number, cents: number}|null} a note, once per strike. `cents` is the distance from
   *   that note on a piano in standard tuning, so it does not change when tuningCents changes.
   */
  function feed(samples, timeMs) {
    const now = spectrum(samples);
    const before = recent.findLast(frame => timeMs - frame.timeMs >= LOOK_BACK);
    recent = recent.filter(frame => timeMs - frame.timeMs < 4 * LOOK_BACK).concat({ timeMs, tones: now });
    if (!before) return null;

    const rise = suddenRise(now, before.tones, sampleRate / samples.length);
    if (rise < RISE) calm = true;
    else if (calm) {
      calm = false;
      strike = { timeMs, before: before.tones, firstLoud: 0, loudest: 0, pitches: [] };
    }
    if (!strike) return null;

    // Step 3: only what is new since the strike.
    const fresh = now.map((tone, i) => Math.max(0, tone - strike.before[i]));
    const age = timeMs - strike.timeMs;
    const loud = loudness(samples.subarray(samples.length * 0.75));
    strike.loudest = Math.max(strike.loudest, loud);
    if (age <= HAMMER) {
      strike.firstLoud = strike.loudest;
      return null;
    }

    // A hammer hits once: loud at once, then dying away. A voice swells, a clap is gone.
    const swells = strike.loudest > 1.3 * strike.firstLoud;
    const gone = loud < 0.1 * strike.loudest;
    if (swells || gone || age > GIVE_UP) {
      strike = null;
      return null;
    }

    const found = pitchOf(fresh, sampleRate, 45, 88);
    if (!found || found.clarity < CLEAR) return null;
    const pitch = hzToMidi(found.hz);
    // Keep only the earlier pitches that agree with this one. When they reach back far enough, it is steady.
    strike.pitches = strike.pitches.filter(p => Math.abs(p.pitch - pitch) < STEADY_WITHIN).concat({ timeMs, pitch });
    const steady = timeMs - strike.pitches[0].timeMs >= STEADY_FOR;
    const dyingAway = loud < 0.95 * strike.loudest;
    if (!steady || !dyingAway) return null;

    strike = null;
    const midi = Math.round(pitch - tuningCents / 100);
    return { midi, cents: Math.round((pitch - midi) * 100) };
  }

  return { feed, setTuning: cents => { tuningCents = cents; } };
}
