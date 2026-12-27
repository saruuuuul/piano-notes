// Listening to a digital piano through a USB cable.
// MIDI is the easy case: the piano sends us the number of each key, so there is nothing to guess.
// Safari on iPhone and iPad has no MIDI at all. There, the answer is 'unsupported'.

/** Linux computers always list this port. It is not a piano. */
const NOT_A_PIANO = /midi through/i;

/**
 * Which key was struck? A MIDI message is three numbers: what happened (and on which channel),
 * which key, and how hard. bluetooth.js uses this too, because the messages are the same.
 * @param {Iterable<number>} message
 * @returns {number|undefined} undefined when the message is about something else, such as a pedal
 */
export function struckKey([what, midi, force]) {
  const isNoteOn = (what & 0xf0) === 0x90;
  // Many pianos say "key released" by sending "key struck, with force 0".
  return isNoteOn && force > 0 ? midi : undefined;
}

/**
 * Ask for MIDI and start listening to every piano that is plugged in, now or later.
 * @param {object} options
 * @param {(midi: number) => void} options.onNote a key was struck
 * @param {(name: string|undefined) => void} options.onChange a piano was plugged in (its name) or the
 *   last one was pulled out (undefined)
 * @returns {Promise<{ok: true, name: string, stop: () => void} | {ok: false, reason: string}>}
 */
export async function startMidi({ onNote, onChange }) {
  if (!navigator.requestMIDIAccess) return { ok: false, reason: 'unsupported' };

  let access;
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch (error) {
    const denied = error.name === 'NotAllowedError' || error.name === 'SecurityError';
    return { ok: false, reason: denied ? 'denied' : 'failed' };
  }

  function hear({ data }) {
    const midi = struckKey(data);
    if (midi !== undefined) onNote(midi);
  }

  /** Listen to every connected piano and return the name of the first. Safe to repeat. */
  function connect() {
    const pianos = [...access.inputs.values()].filter(p => p.state === 'connected' && !NOT_A_PIANO.test(p.name));
    for (const piano of pianos) piano.onmidimessage = hear;
    return pianos.length ? pianos[0].name || 'Piano' : undefined;
  }

  function stop() {
    access.onstatechange = null;
    for (const piano of access.inputs.values()) piano.onmidimessage = null;
  }

  let name = connect();
  if (!name) return { ok: false, reason: 'no-device' };

  access.onstatechange = () => {
    const newName = connect();
    if (newName === name) return; // browsers also call this when a port is merely opened
    name = newName;
    onChange(name);
  };
  return { ok: true, name, stop };
}
