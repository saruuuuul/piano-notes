// Tests for the ways of playing a note. Node has no keyboard, cable or microphone,
// so each test puts simple stand-ins where the browser would have the real thing.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../js/input/input.js';

const setNavigator = value => Object.defineProperty(globalThis, 'navigator', { value, configurable: true });
const failWith = name => async () => { throw Object.assign(new Error(name), { name }); };

beforeEach(() => {
  globalThis.window = new EventTarget();
  setNavigator({});
});

/** An input together with lists of everything it said. */
function setUp() {
  const input = createInput();
  const notes = [];
  const statuses = [];
  input.onNote(note => notes.push(note));
  input.onStatus(status => statuses.push(status));
  return { input, notes, statuses };
}

function pressKey(code, extra) {
  window.dispatchEvent(Object.assign(new Event('keydown'), { code, ...extra }));
}

const fakePiano = name => ({ name, state: 'connected', onmidimessage: null });
const fakeMidi = (...pianos) => ({ inputs: new Map(pianos.map(p => [p.name, p])), onstatechange: null });

test('on-screen keys and the computer keyboard always work', () => {
  const { input, notes } = setUp();
  input.press(64);
  for (const code of ['KeyA', 'KeyW', 'KeyK']) pressKey(code);
  assert.deepEqual(notes, [
    { midi: 64, source: 'screen' },
    { midi: 60, source: 'keyboard' },
    { midi: 61, source: 'keyboard' },
    { midi: 72, source: 'keyboard' },
  ]);
});

test('the keyboard stays quiet for shortcuts, held keys, other keys and typing', () => {
  const { notes } = setUp();
  const nameField = new EventTarget();
  nameField.closest = selector => (selector.includes('input') ? nameField : null);

  pressKey('KeyA', { ctrlKey: true });
  pressKey('KeyA', { metaKey: true });
  pressKey('KeyA', { repeat: true });
  pressKey('KeyZ');
  const typed = Object.assign(new Event('keydown'), { code: 'KeyA' });
  Object.defineProperty(typed, 'target', { value: nameField });
  window.dispatchEvent(typed);
  assert.deepEqual(notes, []);
});

test('a listener can stop listening', () => {
  const input = createInput();
  const notes = [];
  const off = input.onNote(note => notes.push(note.midi));
  input.press(60);
  off();
  input.press(62);
  assert.deepEqual(notes, [60]);
});

test('MIDI: only real key strikes count', async () => {
  const piano = fakePiano('Digital piano');
  setNavigator({ requestMIDIAccess: async () => fakeMidi(fakePiano('Midi Through Port-0'), piano) });
  const { input, notes } = setUp();
  assert.deepEqual(await input.use('midi'), { ok: true, name: 'Digital piano' });
  assert.equal(input.kind, 'midi');

  piano.onmidimessage({ data: [0x90, 60, 80] }); // struck
  piano.onmidimessage({ data: [0x90, 60, 0] }); // released, the way many pianos say it
  piano.onmidimessage({ data: [0x80, 60, 64] }); // released, the other way
  piano.onmidimessage({ data: [0xb0, 64, 127] }); // pedal
  piano.onmidimessage({ data: [0xfe] }); // "I am still here", sent all the time
  piano.onmidimessage({ data: [0x93, 67, 1] }); // struck softly, on channel 4
  assert.deepEqual(notes, [{ midi: 60, source: 'midi' }, { midi: 67, source: 'midi' }]);
});

test('MIDI: pulling the cable out and putting it back', async () => {
  const piano = fakePiano('Digital piano');
  const midi = fakeMidi(piano);
  setNavigator({ requestMIDIAccess: async () => midi });
  const { input, notes, statuses } = setUp();
  await input.use('midi');

  piano.state = 'disconnected';
  midi.onstatechange();
  midi.onstatechange(); // browsers repeat themselves
  assert.deepEqual(statuses.slice(1), [{ kind: 'midi', connected: false, name: undefined }]);
  assert.equal(input.connected, false);

  const again = fakePiano('Digital piano');
  midi.inputs.set('second port', again);
  midi.onstatechange();
  assert.deepEqual(statuses.at(-1), { kind: 'midi', connected: true, name: 'Digital piano' });
  assert.equal(input.connected, true);
  again.onmidimessage({ data: [0x90, 62, 50] });
  assert.deepEqual(notes, [{ midi: 62, source: 'midi' }]);

  await input.use('screen');
  assert.equal(again.onmidimessage, null);
});

test('when it does not work out, we say why and go back to the screen keys', async () => {
  const { input } = setUp();
  const outcome = async (kind, browser) => {
    setNavigator(browser);
    const { reason } = await input.use(kind);
    assert.equal(input.kind, 'screen');
    return reason;
  };
  assert.equal(await outcome('midi', {}), 'unsupported');
  assert.equal(await outcome('midi', { requestMIDIAccess: failWith('NotAllowedError') }), 'denied');
  assert.equal(await outcome('midi', { requestMIDIAccess: failWith('InvalidStateError') }), 'failed');
  assert.equal(await outcome('midi', { requestMIDIAccess: async () => fakeMidi() }), 'no-device');
  assert.equal(await outcome('mic', {}), 'unsupported');
  assert.equal(await outcome('mic', { mediaDevices: { getUserMedia: failWith('NotAllowedError') } }), 'denied');
  assert.equal(await outcome('mic', { mediaDevices: { getUserMedia: failWith('NotFoundError') } }), 'no-device');
  assert.equal(await outcome('mic', { mediaDevices: { getUserMedia: failWith('NotReadableError') } }), 'failed');
});

test('the last choice wins when someone is quicker than the permission question', async () => {
  const piano = fakePiano('Slow piano');
  let allow;
  setNavigator({ requestMIDIAccess: () => new Promise(resolve => { allow = () => resolve(fakeMidi(piano)); }) });
  const { input } = setUp();
  const first = input.use('midi');
  await input.use('screen');
  allow();
  assert.equal((await first).ok, false);
  assert.equal(input.kind, 'screen');
  assert.equal(piano.onmidimessage, null);
});
