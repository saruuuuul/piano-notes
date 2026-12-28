// The teacher area: one student. The page follows the order of a lesson: what happened since the last
// one, what comes next, and the homework. Below that are the details, and the account.
//
// THE BIG IDEA of the statistics: brass yellow always means "practise this". On the student's piano
// the key to press glows in the same colour. A mark and a number say it too, never colour alone.

import { newestRounds, nextStep, sinceLesson } from '../../game/advice.js';
import { ROUNDS_FOR_A_DAY } from '../../game/homework.js';
import { LEVELS, levelById } from '../../game/levels.js';
import { rightFirstTime } from '../../game/round.js';
import { ENOUGH_TRIES, isWeak, noteStats, playedInstead, summarise } from '../../game/stats.js';
import { NOTE_LOOK, isBlack, label, spell } from '../../music/notes.js';
import { T } from '../../strings/teacher.js';
import { h, s } from '../../ui/dom.js';
import { INPUT_ICON, avatar, icon } from '../../ui/pictures.js';
import { suns } from '../../ui/progress.js';
import { staff } from '../../ui/staff.js';
import { homeworkName, homeworkSheet } from './homework.js';
import { animalChooser, backToClass, button, keyLook, nameField, newsLine, noteName, page, picturesInOrder, starRow, storageWarning, toggle } from './parts.js';

const ROUNDS_SHOWN = 8;

export function studentPage(ctx, student, rounds, news) {
  const getStudent = () => student;
  const warning = storageWarning(ctx.store);
  const portrait = h('span', { class: 'desk-portrait' });
  const title = h('h1');
  const lesson = h('section', { class: 'sheet' });
  const next = h('div', { class: 'column', 'aria-live': 'polite' });
  const homework = homeworkSheet(getStudent, rounds, {
    give: given => change(store => store.giveHomework(student.id, given)),
    remove: () => change(store => store.removeHomework(student.id)),
    // Only the next step changes. The link and the word "Copied" stay where they are.
    sent: () => change(store => store.markSentHome(student.id), showNextStep),
  });
  const play = playSheet(getStudent, update);

  function showNextStep() {
    next.replaceChildren(oneNextStep(student, rounds, { openForm: homework.open, coloursOff: () => update({ coloursOff: true }) }));
  }

  /** Everything on the page that can change while the teacher is looking at it. */
  function refresh() {
    title.textContent = student.name;
    portrait.replaceChildren(avatar(student.avatar, { size: 64 }));
    lesson.replaceChildren(sinceTheLesson(student, rounds));
    showNextStep();
    homework.refresh();
    play.refresh();
    warning.refresh();
  }

  /** Save something about the student, then show it. */
  async function change(save, show = refresh) {
    try {
      student = await save(ctx.store);
    } catch {
      return ctx.go('teacher'); // removed in another window meanwhile
    }
    show();
  }
  function update(patch) {
    return change(store => store.updateStudent(student.id, patch));
  }

  refresh();
  const details = detailSheets(student, rounds);
  const password = passwordSheet(ctx.store, student, warning);
  const account = [profileSheet(student, update), removeSheet(ctx, getStudent, rounds)];
  const columns = details.length ? [details, [password, play.el, account]] : [[password, play.el], account];

  return page({ back: backToClass(ctx), title, portrait },
    warning.el,
    news && newsLine(news),
    h('div', { class: 'student-page' }, lesson, next, homework.el, columns.map(column => h('div', { class: 'column' }, column))));
}

// ------------------------------------------------ what happened, and what comes next

function sinceTheLesson(student, rounds) {
  const { since, days, rounds: finished, minutes, homework } = sinceLesson(student, rounds, Date.now());
  const number = (heading, ...value) => h('div', { class: 'number' }, h('dt', {}, heading), h('dd', {}, value));
  return h('div', {},
    h('h2', {}, T.lessonTitle),
    h('p', { class: 'soft' }, homework ? T.homeworkGiven(since) : T.fromMonday),
    h('dl', { class: 'numbers' },
      number(T.practiceDays, days),
      number(T.finishedRounds, finished),
      number(T.minutes, T.duration(minutes)),
      homework && number(T.homework,
        T.daysDone(homework.days, homework.of), h('div', { 'aria-hidden': 'true' }, suns(homework.days, homework.of)))),
    h('p', { class: 'soft' }, T.practiceDayHelp(ROUNDS_FOR_A_DAY)));
}

// The words for each kind of step in js/game/advice.js: what to do, and why.
const STEPS = {
  'no-practice': ({ lastPlayed }) => [T.next.noPractice, T.next.noPracticeWhy(lastPlayed)],
  stuck: ({ levelId }) => [T.next.stuck(levelId), T.next.stuckWhy],
  'mix-up': ({ asked, played, prefer, colours }) =>
    [T.next.mixUp(label(asked, prefer), label(played, prefer)), colours ? T.next.coloursAlike : T.next.mixUpWhy],
  'needs-colour': () => [T.next.needsColour, T.next.needsColourWhy],
  'weak-notes': ({ notes }) => [T.next.weakNotes(notes.map(midi => noteName(midi)).join(', ')), T.next.weakNotesWhy],
  'too-early': () => [T.next.tooEarly, T.next.tooEarlyWhy],
  'next-level': ({ levelId }) => [T.next.nextLevel(levelId), T.next.nextLevelWhy],
  fine: () => [T.next.fine, T.next.fineWhy],
};

/** One sentence, its reason, and at most one button. */
function oneNextStep(student, rounds, { openForm, coloursOff }) {
  const step = nextStep(student, rounds, Date.now());
  // The rounds still say the same as before the homework was given. So there is nothing to add yet,
  // except after two quiet days, or when the colours themselves are the reason.
  const waiting = step.childsTurn && step.kind !== 'no-practice' && !step.colours;
  const [what, why] = waiting ? [T.next.waiting, student.homework.sentHome ? T.next.waitingForResults : T.next.waitingWhy]
    : step.kind === 'fine' && rounds.length === 0 ? [T.noRounds, T.noRoundsHelp(student.name)]
    : STEPS[step.kind](step);
  const suggested = !waiting && step.homework;
  const nothingToDo = waiting || step.kind === 'fine';

  return h('section', { class: nothingToDo ? 'sheet next-step' : 'sheet next-step now' },
    h('h2', {}, T.next.title),
    h('p', { class: 'next-what' }, what),
    h('p', {}, why),
    suggested && h('p', { class: 'soft' }, T.next.suggestion(homeworkName(suggested, step.prefer))),
    suggested && button(T.next.give, 'plus', openForm),
    step.colours && button(T.next.coloursOff, null, coloursOff));
}

// ------------------------------------------------ the details

/** Where the numbers come from. Nothing for a student without rounds. */
function detailSheets(student, rounds) {
  if (rounds.length === 0) return [];
  const newest = newestRounds(student, rounds);
  const { notes, cues } = summarise(newest);
  // When the storage was full, old rounds have lost their answers. Without answers there is nothing to say about notes.
  return [notes > 0 && [notesSheet(newest), cuesSheet(cues)], recentSheet(rounds)];
}

function notesSheet(rounds) {
  const stats = noteStats(rounds);
  const { weakest } = summarise(rounds);
  const byNote = new Map(stats.map(stat => [stat.midi, stat]));
  const mistakes = rounds.flatMap(round => round.answers).filter(answer => !rightFirstTime(answer));
  const lastMistake = midi => mistakes.findLast(answer => answer.midi === midi);
  // Draw whole octaves, C to B, but only those in which something was asked.
  const octaves = [...new Set(stats.map(({ midi }) => spell(midi).octave))].sort();
  const swatch = (state, text) => h('li', {}, h('span', { class: 'note-key white', 'data-state': state }), text);
  const weakCard = midi => weakNote(byNote.get(midi), lastMistake(midi), playedInstead(rounds, midi));

  return h('section', { class: 'sheet' },
    h('h2', {}, T.notesTitle),
    h('p', { class: 'soft' }, `${T.latestRounds(rounds.length)}. ${T.notesHelp}`),
    h('div', { class: 'octaves' }, octaves.map(octave => octaveOfKeys(octave, byNote))),
    h('ul', { class: 'legend', 'aria-hidden': 'true' }, swatch('weak', T.legendWeak), swatch('good', T.legendGood), swatch('few', T.legendFew)),
    h('h3', {}, T.weakestTitle),
    weakest.length
      ? h('ul', { class: 'weakest' }, weakest.map(weakCard))
      : h('p', {}, T.noWeakest));
}

function octaveOfKeys(octave, byNote) {
  const c = 12 * (octave + 1);
  const keys = Array.from({ length: 12 }, (_, i) => {
    const midi = c + i;
    const stat = byNote.get(midi);
    const name = noteName(midi);
    const state = !stat ? 'none' : stat.asked < ENOUGH_TRIES ? 'few' : isWeak(stat) ? 'weak' : 'good';
    const text = stat ? T.noteDetail({ name, ...stat, seconds: (stat.avgMs / 1000).toFixed(1) }) : T.noteNotAsked(name);
    return h('li', { ...keyLook(midi), 'data-state': state, title: text },
      h('span', { class: 'only-spoken' }, text),
      stat && h('b', { 'aria-hidden': 'true' }, Math.round(stat.accuracy * 100)),
      !isBlack(midi) && h('i', { 'aria-hidden': 'true' }, i === 0 ? name : label(midi)));
  });
  return h('ol', { class: 'octave' }, keys);
}

/** A weak note as the student saw it at the last mistake: on that staff, as a sharp or a flat, with its name beside it. */
const weakNote = ({ midi, firstTry, asked }, { clef, prefer }, instead) =>
  h('li', {},
    staff({ midi, clef, prefer }),
    h('div', {},
      h('b', {}, noteName(midi, prefer)),
      h('span', {}, T.weakNote({ firstTry, asked })),
      instead && h('strong', {}, T.playedInstead(label(instead.played, prefer), instead.times))));

const CUE_SIGNS = {
  colour: () => s('svg', { viewBox: '0 0 48 48' },
    [['C', 15, 17], ['E', 33, 17], ['G', 24, 32]].map(([letter, cx, cy]) => s('circle', { cx, cy, r: 11, fill: NOTE_LOOK[letter].hex }))),
  letter: () => h('b', {}, 'A'),
  tinted: () => staff({ midi: 69, clef: 'treble', tint: true }),
  black: () => staff({ midi: 69, clef: 'treble' }),
};

function cuesSheet(cues) {
  const row = ([cue, stat]) =>
    h('li', { class: isWeak(stat) ? 'cue-row weak' : 'cue-row' },
      h('span', { class: 'cue-sign', 'aria-hidden': 'true' }, CUE_SIGNS[cue]()),
      h('span', { class: 'cue-name' }, T.cues[cue], h('small', {}, stat.asked ? T.cueAsked(stat.asked) : T.cueNotAsked)),
      stat.asked > 0 && [
        h('span', { class: 'cue-bar', 'aria-hidden': 'true', style: { '--share': stat.accuracy } }),
        h('b', { class: 'cue-share' }, T.percent(stat.accuracy)),
        h('span', { class: 'cue-time' }, T.secondsEach(stat.avgMs)),
      ]);
  return h('section', { class: 'sheet' }, h('h2', {}, T.cuesTitle), h('ul', { class: 'cue-rows' }, Object.entries(cues).map(row)));
}

/** Homework with chosen notes belongs to no level, and a level that was taken out of the table has no name any more. */
function roundName({ levelId }) {
  if (levelId === null) return T.homework;
  const level = levelById(levelId);
  return level ? T.levelName(level) : T.nothing;
}

function recentSheet(rounds) {
  const row = round => {
    const right = round.answers.filter(rightFirstTime).length;
    return h('li', { class: 'recent' },
      h('span', { class: 'recent-level' }, roundName(round)),
      round.unfinished ? h('span', { class: 'soft' }, T.unfinished) : starRow(round.stars),
      // Very old rounds may have lost their details to save space.
      h('span', { class: 'recent-score' }, round.answers.length ? T.score(right, round.answers.length) : T.nothing),
      h('span', { class: 'recent-when' }, T.dayAndTime(round.startedAt)),
      h('span', { class: 'recent-input' }, icon(INPUT_ICON[round.input], { size: 20 }), T.inputs[round.input]));
  };
  return h('section', { class: 'sheet' },
    h('h2', {}, T.recentTitle),
    h('ul', { class: 'recents' }, rounds.slice(-ROUNDS_SHOWN).reverse().map(row)));
}

// ------------------------------------------------ the account

/** Hidden until asked for: another child may be looking at the screen. */
function passwordSheet(store, { id, locked }, warning) {
  const box = h('div');

  const hide = () => box.replaceChildren(button(T.showPictures, 'key', show, 'quiet'));

  async function show() {
    reveal(await store.getPictures(id), T.picturesHelp);
  }
  async function renew() {
    reveal(await store.newPictures(id), T.picturesRenewed);
    warning.refresh();
  }
  /** A student who came with a homework link has no pictures. Two children on one tablet may want some. */
  async function giveFirst() {
    await store.newPictures(id);
    warning.refresh();
    show();
  }
  function reveal(pictures, text) {
    box.replaceChildren(
      h('p', { role: 'status' }, text),
      picturesInOrder(pictures),
      h('div', { class: 'buttons' }, button(T.hidePictures, 'close', hide, 'quiet'), button(T.newPictures, 'key', renew, 'plain')));
  }

  if (locked) hide();
  else box.append(h('p', { class: 'soft' }, T.noPictures), h('div', { class: 'buttons' }, button(T.givePictures, 'key', giveFirst, 'quiet')));
  return h('section', { class: 'sheet' }, h('h2', {}, T.passwordTitle), box);
}

/** How the student plays: up to which level, and with or without colours. */
function playSheet(getStudent, update) {
  const { stars } = getStudent();
  const text = h('p', { role: 'status' });
  const colours = toggle(T.colours, true, on => update({ coloursOff: !on }));
  const buttons = LEVELS.map(level =>
    h('button', {
      type: 'button', class: 'open-level', 'aria-label': T.levelButton(level), title: level.name,
      onclick: () => update({ openLevel: level.id }),
    },
      h('b', {}, level.id),
      level.id in stars ? h('span', { class: 'open-stars' }, Array.from({ length: stars[level.id] }, () => icon('star', { size: 13 }))) : icon('lock', { size: 15 })));

  function refresh() {
    const { openLevel, coloursOff } = getStudent();
    buttons.forEach((one, i) => {
      one.classList.toggle('open', i < openLevel);
      one.setAttribute('aria-pressed', String(i === openLevel - 1));
    });
    text.textContent = T.levelsOpen(levelById(openLevel));
    colours.querySelector('input').checked = !coloursOff; // the next step can switch them off too
  }

  const el = h('section', { class: 'sheet' },
    h('h2', {}, T.levelsTitle), text, h('div', { class: 'open-levels' }, buttons), h('p', { class: 'soft' }, T.levelsHelp),
    h('div', { class: 'colours' }, colours, h('p', { class: 'soft' }, T.coloursHelp)));
  return { el, refresh };
}

function profileSheet(student, update) {
  const name = nameField(student.name);
  const message = h('span', { class: 'field-help', role: 'status' });

  async function rename(event) {
    event.preventDefault();
    const missing = !name.value.trim();
    if (!missing) await update({ name: name.value });
    message.textContent = missing ? T.nameMissing : T.saved;
    message.classList.toggle('strong', missing);
  }

  return h('section', { class: 'sheet' },
    h('h2', {}, T.profileTitle),
    h('form', { class: 'rename', onsubmit: rename, oninput: () => { message.textContent = ''; } },
      h('label', { class: 'only-spoken', for: 'student-name' }, T.nameLabel),
      name,
      h('button', { type: 'submit', class: 'btn quiet' }, T.save),
      message),
    animalChooser(student.avatar, id => update({ avatar: id })));
}

/** Asks first, on the page itself, and says exactly what will be lost. */
function removeSheet(ctx, getStudent, rounds) {
  const box = h('section', { class: 'sheet remove' });
  const ask = () => box.replaceChildren(button(T.remove, 'trash', confirm, 'plain'));

  function confirm() {
    const { id, name, stars } = getStudent();
    const allStars = Object.values(stars).reduce((sum, number) => sum + number, 0);
    const keep = button(T.removeNo, null, ask, 'quiet');
    box.replaceChildren(
      h('h2', {}, T.removeTitle(name)),
      h('p', {}, T.removeLoses(rounds.length, allStars)),
      h('div', { class: 'buttons' },
        keep,
        button(T.removeYes, 'trash', async () => {
          await ctx.store.removeStudent(id);
          ctx.go('teacher');
        }, 'danger')));
    keep.focus(); // the safe choice gets the focus
  }

  ask();
  return box;
}
