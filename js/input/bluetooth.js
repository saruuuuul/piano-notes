// Listening to a digital piano over Bluetooth, straight from the web page.
//
// The messages inside are ordinary MIDI, the same three numbers a cable carries. Bluetooth only
// wraps them in small packets with a time stamp, so most of this file is about unwrapping.
// Works in Chrome and Edge on Android, Windows and Mac. iPhone and iPad browsers cannot do it.

import { struckKey } from './midi.js';

// Every Bluetooth MIDI instrument in the world offers this service with this one "mailbox" in it.
const MIDI_SERVICE = '03b80e5a-ede8-4b33-a751-6ce34ec4c700';
const MIDI_MAILBOX = '7772e5db-3868-4112-a1a9-f2669d106bf3';

const CONNECT_TIMEOUT_MS = 12_000;
const RECONNECT_PAUSE_MS = 3_000;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** The piano chosen earlier in this visit. With it we can reconnect without asking again. */
let chosen = null;

/**
 * Piano -> its newest start. A child who goes back and taps a level again begins a second start while
 * the first one is still busy, and both share one connection. Only the newest may hang up.
 */
const newestStart = new Map();

/** Can this browser talk to Bluetooth devices at all? */
export const bluetoothSupported = () => Boolean(globalThis.navigator?.bluetooth?.requestDevice);

/**
 * Unwraps Bluetooth packets into plain MIDI messages.
 *
 * A packet looks like this:  header, time, 0x90, 60, 100, time, 0x80, 60, 0, ...
 * Header, time stamps and message types are all 128 or more. Key numbers and forces are below 128.
 * When a message has the same type as the one before it, the type may be left out.
 *
 * @param {(message: number[]) => void} onMessage gets for example [0x90, 60, 100]
 * @returns {(bytes: Uint8Array) => void} call it with every packet, in order
 */
export function createPacketReader(onMessage) {
  // Pianos also send long private messages that can run over several packets. We skip those,
  // but have to remember between packets that we are still inside one.
  let insideLongMessage = false;

  return bytes => {
    let type = 0;
    let i = 1; // skip the header
    while (i < bytes.length) {
      if (bytes[i] >= 0x80) {
        i++; // the time stamp
        if (bytes[i] >= 0x80) {
          const next = bytes[i++];
          if (next >= 0xf8) continue; // "still here" and clock ticks: one byte, may pop up anywhere
          insideLongMessage = next === 0xf0;
          type = next < 0xf0 ? next : 0;
        }
      }
      if (insideLongMessage || type === 0) {
        while (bytes[i] < 0x80) i++;
        continue;
      }
      const kind = type & 0xf0;
      const size = kind === 0xc0 || kind === 0xd0 ? 1 : 2;
      const values = [...bytes.subarray(i, i + size)];
      i += size;
      // A damaged packet can end too early or hold a stray byte. Better to miss a note than invent one.
      if (values.length === size && values.every(v => v < 0x80)) onMessage([type, ...values]);
    }
  };
}

/** Connect, but do not wait for ever for a piano that has been switched off. */
async function connectTo(device) {
  let timer;
  const tooLong = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('The piano did not answer')), CONNECT_TIMEOUT_MS);
  });
  try {
    return await Promise.race([device.gatt.connect(), tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Let the person choose their piano and start listening to it. Must be called straight from a tap.
 * @param {object} options
 * @param {(midi: number) => void} options.onNote a key was struck
 * @param {(name: string|undefined) => void} options.onChange the piano came back (its name) or went away (undefined)
 * @param {boolean} [options.choose] always show the list, even if a piano was chosen earlier in this visit
 * @returns {Promise<{ok: true, name: string, stop: () => void} | {ok: false, reason: string}>}
 */
export async function startBluetooth({ onNote, onChange, choose = false }) {
  if (!bluetoothSupported()) return { ok: false, reason: 'unsupported' };

  if (choose || !chosen) {
    try {
      chosen = await navigator.bluetooth.requestDevice({
        // The second line is for Yamaha Arius pianos, in case one does not announce its MIDI service.
        filters: [{ services: [MIDI_SERVICE] }, { namePrefix: 'YDP' }],
        optionalServices: [MIDI_SERVICE],
      });
    } catch (error) {
      // NotFoundError also means that the person closed the list without choosing, or that Android does
      // not let Chrome show one. We cannot tell which, so the help on the listen screen names both.
      const reasons = { NotFoundError: 'no-device', SecurityError: 'denied', NotAllowedError: 'denied' };
      return { ok: false, reason: reasons[error.name] ?? 'failed' };
    }
  }

  const device = chosen;
  const name = device.name || 'Piano';
  let stopped = false;
  let mailbox = null;
  let read;

  const me = {}; // stands for this start and no other
  newestStart.set(device, me);
  const isNewest = () => newestStart.get(device) === me;
  const hangUp = () => { if (isNewest()) device.gatt.disconnect(); };
  // If an older start is still trying to connect, end that attempt first: Chrome refuses two at once.
  if (!device.gatt.connected) device.gatt.disconnect();

  const onPacket = event => {
    const { buffer, byteOffset, byteLength } = event.target.value;
    read(new Uint8Array(buffer, byteOffset, byteLength));
  };

  async function open() {
    const server = await connectTo(device);
    const service = await server.getPrimaryService(MIDI_SERVICE);
    mailbox = await service.getCharacteristic(MIDI_MAILBOX);
    read = createPacketReader(message => {
      const midi = struckKey(message);
      if (midi !== undefined) onNote(midi);
    });
    // Reading once makes the phone show its "pair with this piano?" question now, if it needs one.
    // The value itself is empty, and some pianos refuse the reading, which does no harm.
    await mailbox.readValue().catch(() => {});
    mailbox.addEventListener('characteristicvaluechanged', onPacket);
    await mailbox.startNotifications();
  }

  function stop() {
    stopped = true;
    device.removeEventListener('gattserverdisconnected', onLost);
    mailbox?.removeEventListener('characteristicvaluechanged', onPacket);
    hangUp();
  }

  // Pianos switch themselves off after a while. Tell the screen, then quietly try to get it back.
  let reconnecting = false;
  async function onLost() {
    if (reconnecting) return;
    reconnecting = true;
    mailbox?.removeEventListener('characteristicvaluechanged', onPacket);
    onChange(undefined);
    while (!stopped) {
      await wait(RECONNECT_PAUSE_MS);
      if (stopped) break;
      try {
        await open();
        if (stopped) stop();
        else onChange(name);
        break;
      } catch {
        hangUp(); // still away: end this attempt, then try again
      }
    }
    reconnecting = false;
  }

  try {
    await open();
  } catch {
    stop();
    if (isNewest()) chosen = null; // next time, show the list again: perhaps the wrong piano was picked
    return { ok: false, reason: 'failed' };
  }
  device.addEventListener('gattserverdisconnected', onLost);
  return { ok: true, name, stop };
}
