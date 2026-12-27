import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// input.js listens to the window, which Node does not have.
globalThis.window ??= new EventTarget();
const { createPacketReader } = await import('../js/input/bluetooth.js');
const { createInput } = await import('../js/input/input.js');

function unwrap(...packets) {
  const messages = [];
  const read = createPacketReader(message => messages.push(message));
  for (const packet of packets) read(Uint8Array.from(packet));
  return messages;
}

test('one key struck', () => {
  assert.deepEqual(unwrap([0x80, 0x80, 0x90, 60, 100]), [[0x90, 60, 100]]);
});

test('two messages in one packet, each with its own time stamp', () => {
  assert.deepEqual(unwrap([0x80, 0x80, 0x90, 60, 100, 0x81, 0x80, 60, 0]), [[0x90, 60, 100], [0x80, 60, 0]]);
});

test('the type may be left out when it repeats, with or without a time stamp', () => {
  const both = [[0x90, 60, 100], [0x90, 64, 90]];
  assert.deepEqual(unwrap([0x80, 0x80, 0x90, 60, 100, 0x81, 64, 90]), both);
  assert.deepEqual(unwrap([0x80, 0x80, 0x90, 60, 100, 64, 90]), both);
});

test('"still here" ticks do not disturb the notes around them', () => {
  assert.deepEqual(unwrap([0x80, 0x80, 0xfe]), []);
  assert.deepEqual(unwrap([0x80, 0x80, 0x90, 60, 100, 0x80, 0xfe, 0x81, 64, 90]), [[0x90, 60, 100], [0x90, 64, 90]]);
});

test('messages with one value (changing the instrument) keep the next note in step', () => {
  assert.deepEqual(unwrap([0x80, 0x80, 0xc0, 5, 0x80, 0x90, 60, 100]), [[0xc0, 5], [0x90, 60, 100]]);
});

test('a long private message over three packets is skipped, and the note after it is heard', () => {
  assert.deepEqual(unwrap(
    [0x80, 0x80, 0xf0, 0x43, 0x10, 60, 100],
    [0x80, 1, 2, 3, 60, 100],
    [0x80, 4, 5, 0x81, 0xf7, 0x81, 0x90, 67, 80],
  ), [[0x90, 67, 80]]);
});

test('damaged and empty packets never invent a note', () => {
  assert.deepEqual(unwrap([], [0x80], [0x80, 0x80], [0x80, 0x80, 0x90], [0x80, 0x80, 0x90, 60], [0x80, 60, 100]), []);
});

// ------------------------------------------------ the whole way, with a pretend piano

class FakePiano extends EventTarget {
  name = 'YDP-166 MIDI';
  switchedOn = true;
  mailbox = Object.assign(new EventTarget(), {
    readValue: async () => { throw new Error('this piano refuses reading'); },
    startNotifications: async () => {},
  });
  gatt = {
    connected: false,
    connect: async () => {
      if (!this.switchedOn) throw new Error('out of reach');
      this.gatt.connected = true;
      return { getPrimaryService: async () => ({ getCharacteristic: async () => this.mailbox }) };
    },
    disconnect: () => { this.gatt.connected = false; },
  };
  switchOff() {
    this.switchedOn = false;
    this.gatt.connected = false;
    this.dispatchEvent(new Event('gattserverdisconnected'));
  }
  strike(midi, force = 100) {
    if (!this.gatt.connected) return;
    this.mailbox.value = new DataView(Uint8Array.from([0x80, 0x80, 0x90, midi, force]).buffer);
    this.mailbox.dispatchEvent(new Event('characteristicvaluechanged'));
  }
}

/**
 * A piano that only answers when the test says so. Whoever asks for it shares one connection, as in Chrome.
 * In a new Chrome, disconnect() also ends an attempt that is still going on, and a second attempt beside
 * the first is refused. An older Chrome lets every attempt go on.
 */
class SlowPiano extends FakePiano {
  attempts = [];
  constructor({ newChrome }) {
    super();
    const { connect, disconnect } = this.gatt;
    this.gatt.connect = () => new Promise((resolve, reject) => {
      if (newChrome && this.attempts.length > 0) reject(new Error('already busy'));
      else this.attempts.push({ succeed: () => resolve(connect()), cancel: () => reject(new Error('cancelled')) });
    });
    this.gatt.disconnect = () => {
      if (newChrome) this.attempts.splice(0).forEach(attempt => attempt.cancel());
      disconnect();
    };
  }
  answer() {
    this.attempts.splice(0).forEach(attempt => attempt.succeed());
  }
}

/** Let everything that is ready to happen, happen. */
const settle = () => new Promise(resolve => setImmediate(resolve));

function browserWith(requestDevice) {
  Object.defineProperty(globalThis, 'navigator', { value: { bluetooth: requestDevice && { requestDevice } }, configurable: true });
}
const refuse = name => async () => { throw Object.assign(new Error(name), { name }); };

beforeEach(() => browserWith(undefined));

test('every way it can fail has its own reason, and touch keeps working', async () => {
  const input = createInput();
  assert.equal(input.bluetoothSupported, false);
  assert.deepEqual(await input.use('bluetooth'), { ok: false, reason: 'unsupported' });
  for (const [error, reason] of [['NotFoundError', 'no-device'], ['SecurityError', 'denied'], ['NetworkError', 'failed']]) {
    browserWith(refuse(error));
    assert.equal(input.bluetoothSupported, true);
    assert.deepEqual(await input.use('bluetooth'), { ok: false, reason });
    assert.equal(input.kind, 'screen');
  }
});

test('a piano that does not answer gives "failed", and the next tap shows the list again', async () => {
  const piano = new FakePiano();
  piano.switchedOn = false;
  let asked = 0;
  browserWith(async () => { asked++; return piano; });
  const input = createInput();
  assert.deepEqual(await input.use('bluetooth', { choose: true }), { ok: false, reason: 'failed' });
  await input.use('bluetooth');
  assert.equal(asked, 2);
});

test('struck keys arrive, released keys do not, and coming back needs no second question', async () => {
  const piano = new FakePiano();
  let asked = 0;
  browserWith(async () => { asked++; return piano; });
  const input = createInput();
  const heard = [];
  input.onNote(note => heard.push(note));

  assert.deepEqual(await input.use('bluetooth', { choose: true }), { ok: true, name: 'YDP-166 MIDI' });
  assert.equal(input.kind, 'bluetooth');
  piano.strike(60);
  piano.strike(60, 0); // force 0 = released
  assert.deepEqual(heard, [{ midi: 60, source: 'bluetooth' }]);

  await input.use('screen');
  assert.equal(piano.gatt.connected, false, 'the piano is set free for other apps');
  piano.strike(62);
  assert.equal(heard.length, 1);

  await input.use('bluetooth');
  assert.equal(asked, 1);
  piano.strike(64);
  assert.equal(heard.at(-1).midi, 64);

  await input.use('bluetooth', { choose: true });
  assert.equal(asked, 2, 'the Connect button shows the list again, in case it was the wrong piano');
  await input.use('screen');
});

test('a piano that switches itself off is reported, then found again by itself', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const piano = new FakePiano();
  browserWith(async () => piano);
  const input = createInput();
  await input.use('bluetooth', { choose: true });
  const states = [];
  input.onStatus(({ connected }) => states.push(connected));

  piano.switchOff();
  t.mock.timers.tick(3000);
  await settle();
  assert.deepEqual(states, [false]);

  piano.switchedOn = true;
  t.mock.timers.tick(3000);
  await settle();
  assert.deepEqual(states, [false, true]);
  const heard = [];
  input.onNote(note => heard.push(note.midi));
  piano.strike(65);
  assert.deepEqual(heard, [65], 'one strike is one note, also after reconnecting');
  await input.use('screen');
});

test('the search for a lost piano goes on until it is found, however long dinner takes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const piano = new FakePiano();
  browserWith(async () => piano);
  const input = createInput();
  await input.use('bluetooth', { choose: true });
  piano.switchOff();
  for (let tries = 0; tries < 100; tries++) {
    t.mock.timers.tick(3000);
    await settle();
  }
  assert.equal(input.connected, false);

  piano.switchedOn = true;
  t.mock.timers.tick(3000);
  await settle();
  assert.equal(input.connected, true);
  await input.use('screen');
});

for (const newChrome of [true, false]) {
  const chrome = newChrome ? 'new Chrome' : 'older Chrome';

  test(`${chrome}: going back while it connects and tapping a level again still gives a piano`, async () => {
    const piano = new SlowPiano({ newChrome });
    let asked = 0;
    browserWith(async () => { asked++; return piano; });
    const input = createInput();
    const heard = [];
    input.onNote(note => heard.push(note.midi));

    const first = input.use('bluetooth', { choose: true });
    await settle();
    await input.use('screen'); // back
    const second = input.use('bluetooth'); // and again
    await settle();
    piano.answer();
    assert.equal((await first).ok, false);
    assert.equal((await second).ok, true);
    piano.strike(60);
    assert.deepEqual(heard, [60]);
    assert.equal(asked, 1, 'the piano is not forgotten');

    await input.use('screen');
    assert.equal(piano.gatt.connected, false, 'the piano is set free in the end');
  });

  test(`${chrome}: a level tapped while the app is looking for the lost piano gets the piano`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const piano = new SlowPiano({ newChrome });
    browserWith(async () => piano);
    const input = createInput();
    const heard = [];
    input.onNote(note => heard.push(note.midi));
    const first = input.use('bluetooth', { choose: true });
    await settle();
    piano.answer();
    await first;

    piano.switchOff();
    t.mock.timers.tick(3000);
    await settle(); // now the app is trying to connect
    piano.switchedOn = true;
    const second = input.use('bluetooth');
    await settle();
    piano.answer();
    assert.equal((await second).ok, true);
    await settle();
    piano.strike(60);
    assert.deepEqual(heard, [60]);
    await input.use('screen');
  });
}

test('leaving while it connects sets the piano free as soon as it answers', async () => {
  const piano = new SlowPiano({ newChrome: false });
  browserWith(async () => piano);
  const input = createInput();
  const first = input.use('bluetooth', { choose: true });
  await settle();
  await input.use('screen');
  piano.answer();
  await first;
  assert.equal(piano.gatt.connected, false);
});
