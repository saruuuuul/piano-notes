// The teacher area: the backup copy. Save everything as a file, and open such a file again.
// What is in the file, and the check whether it is a real one, is in js/store/copy.js.

import { T } from '../../strings/teacher.js';
import { h } from '../../ui/dom.js';
import { icon } from '../../ui/pictures.js';
import { button } from './parts.js';

const OLD_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

/** In bytes. A copy is never this big. Without a limit, a film that was picked by mistake would freeze the tablet. */
const BIGGEST_FILE = 20_000_000;

/** For example "piano-notes-2026-03-09.json", so the newest file is the last one in a list. */
export function copyFileName(date) {
  const twoDigits = number => String(number).padStart(2, '0');
  // Not toISOString(): that is the day in Greenwich, and in a Mongolian morning it is still yesterday there.
  return `piano-notes-${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}.json`;
}

/** Should the teacher save a copy now? Yes when the last one is old, or when there is something to lose and no copy. */
export function isCopyDue(lastCopyAt, rounds, now) {
  if (lastCopyAt === null) return rounds.length > 0;
  // Math.abs, because a date far in the future only means that the clock of the tablet was wrong once.
  return Math.abs(now - lastCopyAt) > OLD_AFTER_MS;
}

/**
 * Ask the browser not to delete our data by itself when space gets short. It may say no, and nobody
 * can do anything about that, so nobody has to hear about it. It costs nothing to ask again next time.
 */
export function askToKeepData() {
  navigator.storage?.persist?.().catch(() => {});
}

/** Give a text to the teacher as a file. No server is needed: the browser makes an address for it. */
function download(name, text) {
  const address = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  h('a', { href: address, download: name }).click();
  // Not right away: some browsers ask the teacher first and fetch the file only after that.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}

/** The sheet on the class page. While a copy is being opened, the question takes the place of the buttons. */
export function copySheet(ctx, { students, rounds, lastCopyAt }) {
  const { store } = ctx;
  const sheet = h('section', { class: 'sheet copy' });
  const fill = (...parts) => sheet.replaceChildren(...parts.filter(Boolean)); // `false` means: leave this part out
  const lastCopy = h('p', { class: 'last-copy' });
  const message = h('p', { class: 'copy-message', role: 'status' });

  // The phone's list of files is not told to show copies only (`accept`): some phones do not know this
  // kind of file and would then not let anybody pick it. We look into the file anyway.
  const picker = h('input', { type: 'file', hidden: true, onchange: lookInside });
  const openButton = button(T.openCopy, 'up', () => picker.click(), 'quiet');

  function showLastCopy(moment) {
    const isDue = isCopyDue(moment, rounds, Date.now());
    lastCopy.classList.toggle('due', isDue);
    lastCopy.replaceChildren(h('b', {}, moment === null ? T.noCopyYet : T.lastCopy(T.day(moment))), isDue ? T.copyIsDue : '');
  }

  function say(text, isProblem = false) {
    message.textContent = text;
    message.classList.toggle('problem', isProblem);
    message.scrollIntoView({ block: 'nearest' }); // on a phone it may be below the edge of the screen
  }
  /** One plain sentence for every way it can go wrong. A file that cannot even be read is "not a copy" too. */
  const sayProblem = ({ reason }) => say(T.copyProblems[reason] ?? T.copyProblems['not-a-copy'], true);

  function showButtons() {
    // An empty class has nothing to save. But this is where a teacher starts after losing everything.
    const isEmpty = students.length === 0;
    fill(
      h('div', { class: 'copy-head' }, h('h2', {}, T.copyTitle), !isEmpty && lastCopy),
      h('p', {}, T.oneDevice),
      !isEmpty && h('p', { class: 'private' }, icon('lock', { size: 20 }), T.copyNote),
      h('div', { class: 'buttons' }, !isEmpty && button(T.saveCopy, 'down', save), openButton),
      message,
      picker);
  }

  async function save() {
    const now = new Date();
    download(copyFileName(now), await store.makeCopy());
    showLastCopy(now.getTime());
    say(T.copySaved(copyFileName(now)));
  }

  /** The teacher picked a file. Only look into it: nothing changes before they have seen what is inside. */
  async function lookInside() {
    const [file] = picker.files;
    if (!file) return;
    picker.value = ''; // otherwise picking the same file again would not count as a change
    try {
      const text = file.size > BIGGEST_FILE ? '' : await file.text();
      ask(text, await store.readCopy(text));
    } catch (error) {
      sayProblem(error);
    }
  }

  function ask(text, inside) {
    const newer = rounds.filter(round => round.startedAt > inside.savedAt).length;
    const side = (heading, studentCount, roundCount, more) =>
      h('div', {}, h('dt', {}, heading), h('dd', {}, h('b', {}, T.classSize(studentCount)), h('b', {}, T.rounds(roundCount)), more));

    const keep = button(T.copyNo, null, () => {
      message.textContent = '';
      showButtons();
      openButton.focus();
    }, 'quiet');

    async function replace() {
      try {
        await store.openCopy(text);
      } catch (error) {
        showButtons();
        sayProblem(error);
        return openButton.focus();
      }
      askToKeepData();
      ctx.go('teacher', { news: T.copyOpened });
    }

    fill(
      h('h2', {}, T.copyAsk),
      h('dl', { class: 'copy-sides' },
        side(T.onThisDevice, students.length, rounds.length),
        side(T.inTheFile, inside.students, inside.rounds, T.copySavedAt(T.dayAndTime(inside.savedAt)))),
      h('p', {}, T.copyReplaces),
      newer > 0 && h('p', { class: 'copy-newer' }, T.copyIsOlder(newer)),
      h('div', { class: 'buttons' }, keep, button(T.copyYes, 'up', replace, 'danger')));
    keep.focus({ preventScroll: true }); // the safe choice gets the focus
    sheet.scrollIntoView({ block: 'nearest' }); // and the teacher reads from the question on
  }

  showLastCopy(lastCopyAt);
  showButtons();
  return sheet;
}
