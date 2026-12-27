// Listening to an acoustic piano through the microphone.
// This file only fetches the sound. Working out which note it is happens in pitch.js.
//
// We ask an AnalyserNode for the newest bit of sound about 60 times a second. A newer way exists
// (AudioWorklet), but it has to load an extra file in a special way, which some embedded pages block.
// This way works everywhere, and nothing is recorded, stored or sent: each bit of sound is looked at
// once and then forgotten.

import { createNoteTracker, frameSize } from './pitch.js';

/** How often we look at the sound, in milliseconds. */
const LOOK_EVERY = 15;
/** How often the loudness meter moves, in milliseconds of sound. */
const METER_EVERY = 60;

// Phones clean up sound for calls: they remove echo and noise and even out the loudness.
// To that software a piano IS noise, so all of it must be off.
const PLAIN_SOUND = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

const REASONS = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'no-device',
  OverconstrainedError: 'no-device',
};

/** Loudness from 0 to 1. Ears count in steps of "times louder", so we use decibels: -60 dB = 0, -10 dB = 1. */
function meter(samples) {
  const energy = samples.reduce((sum, v) => sum + v * v, 0) / samples.length;
  return Math.min(1, Math.max(0, (10 * Math.log10(energy + 1e-12) + 60) / 50));
}

/**
 * Ask for the microphone and start listening. Call it from a tap, before any `await`.
 * @param {object} options
 * @param {number} options.tuningCents how far this piano is from standard tuning, minus = flat
 * @param {(note: {midi: number, cents: number}) => void} options.onNote a key was struck
 * @param {(level: number) => void} options.onLevel loudness from 0 to 1, about 16 times a second
 * @param {() => void} options.onLost the microphone was unplugged or taken away
 * @returns {Promise<{ok: true, name: string, stop: () => void, setTuning: (cents: number) => void}
 *   | {ok: false, reason: string}>}
 */
export async function startMic({ tuningCents, onNote, onLevel, onLost }) {
  // Browsers hide the microphone completely on pages that are not https (or localhost).
  if (!navigator.mediaDevices?.getUserMedia) return { ok: false, reason: 'unsupported' };

  let stream;
  let context;
  let analyser;
  let source;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: PLAIN_SOUND });
    // Make the AudioContext only now. iPads can change their sample rate when the microphone starts.
    context = new AudioContext();
    analyser = new AnalyserNode(context, { fftSize: frameSize(context.sampleRate) });
    source = context.createMediaStreamSource(stream);
    source.connect(analyser); // and not to the speakers, or it would howl
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    return { ok: false, reason: REASONS[error.name] ?? 'failed' };
  }

  const [track] = stream.getAudioTracks();
  const tracker = createNoteTracker({ sampleRate: context.sampleRate, tuningCents });
  const samples = new Float32Array(analyser.fftSize);
  let lastLook = 0;
  let lastMeter = 0;

  function look() {
    // The clock of the sound itself. If the page was busy and no new sound came in, it has not moved.
    const now = context.currentTime * 1000;
    if (now === lastLook) return;
    lastLook = now;
    analyser.getFloatTimeDomainData(samples);
    const note = tracker.feed(samples, now);
    if (now - lastMeter >= METER_EVERY) {
      lastMeter = now;
      onLevel(meter(samples));
    }
    if (note) onNote(note);
  }
  const timer = setInterval(look, LOOK_EVERY);

  // Never listen when the page cannot be seen. Coming back, or any tap, wakes it up again:
  // after a phone call an iPad leaves the sound asleep until it is touched.
  function sleepOrWake() {
    track.enabled = !document.hidden;
    const change = document.hidden ? context.suspend() : context.resume();
    change.catch(() => {}); // not allowed yet: the next tap tries again
  }
  document.addEventListener('visibilitychange', sleepOrWake);
  document.addEventListener('click', sleepOrWake);
  sleepOrWake();

  function stop() {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', sleepOrWake);
    document.removeEventListener('click', sleepOrWake);
    track.onended = null;
    track.stop(); // this also turns off the browser's "microphone in use" sign
    source.disconnect();
    context.close();
  }
  track.onended = () => {
    stop();
    onLost();
  };

  return { ok: true, name: track.label, stop, setTuning: tracker.setTuning };
}
