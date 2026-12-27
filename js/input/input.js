// One place for every way of playing a note. The screens only ever hear "note 60 was played",
// whether it came from the screen, the computer keyboard, a cable, Bluetooth or the microphone.

import { bluetoothSupported, startBluetooth } from './bluetooth.js';
import { startMic } from './mic.js';
import { startMidi } from './midi.js';

// The computer keyboard as a small piano: the middle row is white, the row above it is black.
// `code` is the place of the key, not the letter on it, so it also works with a Cyrillic keyboard.
const KEYBOARD = {
  KeyA: 60, KeyW: 61, KeyS: 62, KeyE: 63, KeyD: 64, KeyF: 65, KeyT: 66,
  KeyG: 67, KeyY: 68, KeyH: 69, KeyU: 70, KeyJ: 71, KeyK: 72,
};

/**
 * @param {{sound?: {busyUntil: number}}} [options] the app's own sounds, so the microphone can ignore them
 */
export function createInput({ sound } = {}) {
  const noteListeners = new Set();
  const statusListeners = new Set();
  let kind = 'screen';
  let source = null; // the running microphone or the connection to a digital piano
  let connected = true;
  let turn = 0;

  // A listener may start or stop others while we go round, so go round a copy of the list.
  const tell = (listeners, message) => [...listeners].forEach(fn => fn(message));
  const note = (midi, from) => tell(noteListeners, { midi, source: from });
  const status = news => {
    connected = news.connected;
    tell(statusListeners, { kind, ...news });
  };

  function listenTo(listeners, fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  const startMicrophone = tuningCents => startMic({
    tuningCents,
    onLevel: level => status({ connected: true, name: source?.name, level }),
    onLost() {
      source = null; // it has already closed itself
      status({ connected: false });
    },
    onNote(heard) {
      // Our own speaker is louder than any piano in the room. Do not mistake it for the student.
      if (performance.now() < (sound?.busyUntil ?? 0)) return;
      status({ connected: true, name: source?.name, heard });
      note(heard.midi, 'mic');
    },
  });

  // A digital piano tells us the same things over a cable and over Bluetooth.
  const digitalPiano = from => ({
    onNote: midi => note(midi, from),
    onChange: name => status({ connected: Boolean(name), name }),
  });

  const start = {
    mic: startMicrophone,
    midi: () => startMidi(digitalPiano('midi')),
    bluetooth: (_, choose) => startBluetooth({ ...digitalPiano('bluetooth'), choose }),
  };

  /**
   * Choose how the student plays. Call it from a tap, because browsers only ask for permission then.
   * @param {'screen'|'midi'|'bluetooth'|'mic'} newKind
   * @param {{tuningCents?: number, choose?: boolean}} [options] `choose` shows the list of Bluetooth pianos
   *   again. Without it, the piano chosen earlier in this visit is used.
   * @returns {Promise<{ok: true, name?: string} | {ok: false, reason: string}>}
   */
  async function use(newKind, { tuningCents = 0, choose = false } = {}) {
    const mine = ++turn;
    source?.stop();
    source = null;
    kind = 'screen';
    if (newKind === 'screen') {
      status({ connected: true });
      return { ok: true };
    }

    const started = await start[newKind](tuningCents, choose);
    if (mine !== turn) {
      // While the browser was asking for permission, something else was chosen. That one wins.
      started.stop?.();
      return { ok: false, reason: 'failed' };
    }
    if (!started.ok) {
      status({ connected: true });
      return started;
    }
    source = started;
    kind = newKind;
    status({ connected: true, name: started.name });
    return { ok: true, name: started.name };
  }

  function onKeyDown(event) {
    const midi = KEYBOARD[event.code];
    const shortcut = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
    const typing = event.target?.closest?.('input, textarea, select, [contenteditable]');
    if (midi === undefined || event.repeat || shortcut || typing) return;
    note(midi, 'keyboard');
  }
  window.addEventListener('keydown', onKeyDown);

  return {
    get kind() { return kind; },
    /** False while the chosen piano or microphone is gone. The keys on the screen always work. */
    get connected() { return connected; },
    /** False on iPhone, iPad, Safari and Firefox. Then there is no point in offering Bluetooth. */
    get bluetoothSupported() { return bluetoothSupported(); },
    use,
    /** Hear every note: fn({ midi, source }). Returns a function that stops it. */
    onNote: fn => listenTo(noteListeners, fn),
    /** Hear about the connection, the loudness and the exact pitch. Returns a function that stops it. */
    onStatus: fn => listenTo(statusListeners, fn),
    /** The on-screen piano calls this. */
    press: midi => note(midi, 'screen'),
    /** Correct for a piano that is out of tune. Minus = the piano is flat. Only the microphone needs it. */
    setTuning: cents => source?.setTuning?.(cents),
  };
}
