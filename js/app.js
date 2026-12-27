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

const SCREENS = { who, password, home, practice, results, scoreboard, listen, gate, teacher };

document.documentElement.lang = language; // so screen readers pronounce the words properly
document.title = T.appName;

const stage = document.getElementById('app');
let current = null;
let turn = 0;

const sound = createSound();

const ctx = {
  store: createStore(),
  sound,
  input: createInput({ sound }),
  /** The student who is playing, or null. A guest has the id 'guest' and nothing is saved for them. */
  student: null,
  /** The teacher has entered the PIN. The screen `gate` sets it, `teacher` clears it. */
  teacherOk: false,
  /** The saved way of playing ('midi', 'bluetooth' or 'mic') that is not used today, because the child chose touch. */
  touchInstead: null,
  /** Show another screen, for example ctx.go('practice', { levelId: 3 }). */
  async go(name, params = {}) {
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
  caught = false;
  const button = stage.querySelector('[data-back]');
  if (button) button.click();
  else history.back(); // the first screen: here Back really means "leave"
});

ctx.go('who');
