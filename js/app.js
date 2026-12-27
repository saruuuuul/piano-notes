// The starting point. It builds the shared parts once, then shows one screen at a time.
//
// Every file in js/screens/ exports one function:
//     screen(ctx, params) -> { el, leave }
//   el     the element to show
//   leave  optional clean-up (stop timers, stop listening) before the next screen appears
// A screen may be async, for example when it first has to load students from the store.
// Its button for going back comes from js/ui/back.js, because the phone's own Back button uses it too.

import { createStore } from './store/store.js';
import { createInput } from './input/input.js';
import { createSound } from './audio/sound.js';
import { language } from './strings/language.js';
import { letterIn } from './share/letter.js';
import { T } from './strings/student.js';
import who from './screens/who.js';
import password from './screens/password.js';
import home from './screens/home.js';
import practice from './screens/practice.js';
import results from './screens/results.js';
import scoreboard from './screens/scoreboard.js';
import listen from './screens/listen.js';
import gate from './screens/gate.js';
import teacher from './screens/teacher.js';
import letter from './screens/letter.js';
import send from './screens/send.js';

const SCREENS = { who, password, home, practice, results, scoreboard, listen, gate, teacher, letter, send };

document.documentElement.lang = language; // so screen readers pronounce the words properly
document.title = T.appName;

const stage = document.getElementById('app');
let current = null;
let turn = 0;
let waitingLetter = null; // it came in the middle of a round, see "links" below

const sound = createSound();

const ctx = {
  store: createStore(),
  sound,
  input: createInput({ sound }),
  /** The student who is playing, or null. A guest has the id 'guest' and nothing is saved for them. */
  student: null,
  /** The teacher has entered the PIN. The screen `gate` sets it, and go() clears it on the children's side. */
  teacherOk: false,
  /** The saved way of playing ('midi', 'bluetooth' or 'mic') that is not used today, because the child chose touch. */
  touchInstead: null,
  /** Show another screen, for example ctx.go('practice', { levelId: 3 }). */
  async go(name, params = {}) {
    // The round is over. The child may look at the stars first, and then the letter is next.
    if (waitingLetter && name !== 'results') {
      [name, params] = ['letter', { letter: waitingLetter }];
      waitingLetter = null;
    }
    if (['who', 'password', 'home'].includes(name)) ctx.teacherOk = false;
    const mine = ++turn;
    current?.leave?.();
    current = null;
    const next = await SCREENS[name](ctx, params);
    // If someone tapped twice, a newer go() has started since. Only the newest one may show.
    if (mine !== turn) return next.leave?.();
    current = next;
    stage.replaceChildren(next.el);
    stage.dataset.screen = name;
    stage.focus(); // so the Tab key and screen readers start at the top of the new screen
    window.scrollTo(0, 0);
    if (name !== 'who') catchBackButton();
    showAddress(params.letter);
  },
};

// ---------------------------------------------------------------- the Back button of the phone

// To the browser this app is one page, so Back on an Android phone would leave it, in the middle of
// a round. So we add one extra step to the browser's history. Back then only takes that step
// away, and tells us. We press the button on the screen that goes back, and add a new step.
let caught = false;

function catchBackButton() {
  if (caught) return;
  history.pushState(null, '');
  caught = true;
}

window.addEventListener('popstate', () => {
  if (location.hash) return receiveLetter(); // somebody tapped a link, see below
  caught = false;
  const button = stage.querySelector('[data-back]');
  if (button) button.click();
  else history.back(); // the first screen: here Back really means "leave"
});

// ---------------------------------------------------------------- links with a letter

// Homework and results come as a link: the address of the app, a #, and a letter (js/share/letter.js).
// When the app is open already, the browser does not load it again. It only says that the address has
// changed, with `popstate` or `hashchange` or both. `popstate` also means "Back". We can tell them apart,
// because the step below ours in the history is clean: after Back there is no # in it. Only after two links
// in a row there is one. Then Back shows the first letter again, and the next Back leaves it.

/**
 * While a letter is on show, it also stands in the address. So it is still there when the phone loads the
 * page again, or when a chat app hands the address on to the real browser. On every other screen the
 * address is clean, so nobody meets an old letter again.
 */
function showAddress(letterOnShow) {
  const end = letterOnShow ? `#${letterOnShow}` : '';
  if (location.hash !== end) history.replaceState(null, '', location.pathname + location.search + end);
}

/** Read the letter in the address and take it out. */
function takeLetter() {
  const found = letterIn(location.hash);
  showAddress();
  return found;
}

/** A link was tapped while the app is open. Nobody is interrupted in the middle of a round. */
function receiveLetter() {
  const found = takeLetter();
  if (!found) return;
  if (stage.dataset.screen === 'practice') waitingLetter = found;
  else ctx.go('letter', { letter: found });
}
window.addEventListener('hashchange', receiveLetter);

const firstLetter = takeLetter();
if (firstLetter) ctx.go('letter', { letter: firstLetter });
else ctx.go('who');
