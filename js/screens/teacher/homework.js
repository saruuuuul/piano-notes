// The teacher area: the homework of one student. The sheet has three faces. Normally it shows the
// homework from now. When the teacher wants to give some, it becomes a small form. And when the child
// practises on another device, it shows the link that brings the homework there.
//
// Nothing has to be filled in: the weak notes and 4 days are chosen already. So the shortest way from
// "what next?" to homework is two taps.

import { homeworkWith, nextStep, weakestNow } from '../../game/advice.js';
import { DAYS_TO_CHOOSE, canBeHomework } from '../../game/homework.js';
import { LEVELS, levelById } from '../../game/levels.js';
import { isBlack, label } from '../../music/notes.js';
import { writeHomework } from '../../share/letter.js';
import { T } from '../../strings/teacher.js';
import { h } from '../../ui/dom.js';
import { icon } from '../../ui/pictures.js';
import { sendLink } from '../../ui/sendlink.js';
import { button, keyLook, noteName } from './parts.js';

const USUAL_DAYS = 4;

// The keys that homework can use, C3 to G5, as first and last key of each octave.
const OCTAVES = [[48, 59], [60, 71], [72, 79]];

/** What to practise, in words: the level, or the notes. */
export const homeworkName = ({ levelId, notes }, prefer) =>
  levelId ? T.levelName(levelById(levelId)) : notes.map(midi => noteName(midi, prefer)).join(', ');

/** What is chosen when the form opens: the next step, or else the weak notes, or else the newest level. */
function bestChoice(student, rounds) {
  const { homework } = nextStep(student, rounds, Date.now());
  const weakest = weakestNow(student, rounds);
  return homework ?? (weakest.length ? homeworkWith(student, weakest) : { levelId: student.openLevel });
}

/** Buttons side by side. Exactly one of them is chosen. */
function pickOne(name, options, chosen, onPick) {
  const buttons = options.map(({ value, text, spoken }) =>
    h('button', {
      type: 'button', class: 'pick', 'aria-label': spoken, 'aria-pressed': String(value === chosen),
      onclick(event) {
        buttons.forEach(one => one.setAttribute('aria-pressed', String(one === event.currentTarget)));
        onPick(value);
      },
    }, text));
  return h('div', { class: 'picks', role: 'group', 'aria-label': name }, buttons);
}

/** A small piano. Each tap chooses a note or takes it back. */
function noteChooser(notes, onChange) {
  const key = midi =>
    h('button', {
      type: 'button', ...keyLook(midi), 'aria-label': noteName(midi), 'aria-pressed': String(notes.has(midi)),
      onclick(event) {
        if (!notes.delete(midi)) notes.add(midi);
        event.currentTarget.setAttribute('aria-pressed', String(notes.has(midi)));
        onChange();
      },
    },
      icon('tick', { size: 22 }),
      !isBlack(midi) && h('i', {}, label(midi) === 'C' ? noteName(midi) : label(midi)));
  const octave = ([first, last]) => h('div', { class: 'octave' }, Array.from({ length: last - first + 1 }, (_, i) => key(first + i)));
  return h('div', {},
    h('p', { class: 'soft' }, T.homeworkNotesHelp),
    h('div', { class: 'note-chooser', role: 'group', 'aria-label': T.homeworkNotes }, OCTAVES.map(octave)));
}

/**
 * @param {() => object} getStudent the student as they are at this moment
 * @param {object[]} rounds all rounds of this student, oldest first
 * @param {{give: (homework: object) => Promise, remove: () => Promise, sent: () => Promise}} actions
 *   they save, and then refresh the page
 */
export function homeworkSheet(getStudent, rounds, { give, remove, sent }) {
  const el = h('section', { class: 'sheet homework' });
  let draft = null;     // what stands in the form, or null when it is closed
  let sending = false;  // the link is on show

  const refresh = () => el.replaceChildren(draft ? form() : sending ? link() : overview());

  /** Turn the sheet to another face. The button that was tapped is gone then, so the heading gets the focus. */
  function turnOver() {
    refresh();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
    el.querySelector('h2').focus({ preventScroll: true });
  }

  /** Open the form. */
  function open() {
    sending = false;
    const student = getStudent();
    const { levelId, notes } = bestChoice(student, rounds);
    draft = { byLevel: !notes, levelId: levelId ?? student.openLevel, notes: new Set(notes), days: USUAL_DAYS };
    turnOver();
  }

  /** The button that was tapped is gone, so the first one of the closed sheet gets the focus. */
  const focusFirst = () => el.querySelector('button').focus();

  function close() {
    draft = null;
    sending = false;
    refresh();
    focusFirst();
  }

  // ---------------------------------------------------------------- the homework from now

  function overview() {
    const { homework } = getStudent();
    const sendButton = button(T.send.button, 'letter', () => { sending = true; turnOver(); });
    const giveButton = button(homework ? T.giveNewHomework : T.giveHomework, 'plus', open, 'quiet');
    const buttons = h('div', { class: 'buttons' }, homework && sendButton, giveButton, homework && button(T.removeHomework, 'trash', askRemove, 'plain'));

    /** Asks first, because the suns of the child do not come back. */
    function askRemove() {
      const keep = button(T.removeNo, null, close, 'quiet');
      el.replaceChildren(
        h('h2', {}, T.homework),
        h('p', {}, T.removeHomeworkLoses),
        h('div', { class: 'buttons' }, keep, button(T.removeHomework, 'trash', () => remove().then(focusFirst), 'danger')));
      keep.focus();
    }

    return h('div', { class: 'homework-now' },
      h('div', {},
        h('h2', {}, T.homework),
        homework
          ? [h('p', { class: 'homework-name' }, homeworkName(homework)), h('p', { class: 'soft' }, T.homeworkFor(homework.days))]
          : h('p', { class: 'soft' }, T.noHomework)),
      buttons);
  }

  // ---------------------------------------------------------------- the link for the family

  /** Made anew each time it is drawn: it also carries the open level and the colours, which can change on this page. */
  const link = () =>
    h('div', { class: 'homework-form' },
      h('h2', { tabindex: -1 }, T.send.title),
      h('p', {}, T.send.help),
      sendLink(writeHomework(getStudent()), T.send.message, sent),
      h('p', { class: 'private' }, icon('lock', { size: 20 }), T.send.private),
      h('p', { class: 'soft' }, T.send.back),
      button(T.done, 'tick', close, 'plain'));

  // ---------------------------------------------------------------- the form

  function form() {
    const student = getStudent();
    draft.levelId = Math.min(draft.levelId, student.openLevel); // somebody may have closed levels meanwhile

    const giveButton = button(T.giveHomework, 'tick', async () => {
      giveButton.disabled = true; // a double tap must not give it twice
      const { byLevel, levelId, notes, days } = draft;
      draft = null;
      await give(byLevel ? { levelId, days } : { notes: [...notes], days });
      focusFirst();
    });

    const what = h('div', { class: 'homework-what' });
    const news = h('p', { class: 'field-help', role: 'status' });

    /** Say what is chosen, or why this cannot be homework. */
    function check() {
      const notes = [...draft.notes].sort((a, b) => a - b);
      const ready = draft.byLevel || canBeHomework(notes);
      giveButton.disabled = !ready;
      news.classList.toggle('strong', !ready);
      news.textContent = !ready ? T.tooFewNotes
        : draft.byLevel ? levelById(draft.levelId).name
        : T.chosenNotes(notes.map(midi => noteName(midi)).join(', '));
    }

    const levelChooser = () => pickOne(T.homeworkLevel,
      LEVELS.filter(({ id }) => id <= student.openLevel).map(level => ({ value: level.id, text: level.id, spoken: T.levelName(level) })),
      draft.levelId,
      id => { draft.levelId = id; check(); });

    function showWhat() {
      what.replaceChildren(draft.byLevel ? levelChooser() : noteChooser(draft.notes, check));
      check();
    }
    showWhat();

    return h('div', { class: 'homework-form' },
      h('h2', { tabindex: -1 }, T.giveHomework),
      h('h3', {}, T.homeworkWhat),
      pickOne(T.homeworkWhat, [{ value: false, text: T.homeworkNotes }, { value: true, text: T.homeworkLevel }], draft.byLevel,
        byLevel => { draft.byLevel = byLevel; showWhat(); }),
      what,
      news,
      h('h3', {}, T.homeworkDays),
      pickOne(T.homeworkDays, DAYS_TO_CHOOSE.map(days => ({ value: days, text: days })), draft.days, days => { draft.days = days; }),
      student.homework && h('p', { class: 'soft' }, T.homeworkReplaces),
      h('div', { class: 'buttons' }, giveButton, button(T.cancel, null, close, 'plain')));
  }

  return { el, open, refresh };
}
