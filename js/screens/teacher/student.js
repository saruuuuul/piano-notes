// The teacher area: one student. On the left what to practise, on the right the account.
//
// THE BIG IDEA of the statistics: brass yellow always means "practise this". On the student's piano
// the key to press glows in the same colour. A mark and a number say it too, never colour alone.

import { LEVELS, levelById } from '../../game/levels.js';
import { rightFirstTime } from '../../game/round.js';
import { ENOUGH_TRIES, isWeak, noteStats, startOfWeek, summarise } from '../../game/stats.js';
import { NOTE_LOOK, isBlack, label, spell } from '../../music/notes.js';
import { T } from '../../strings/teacher.js';
import { h, s } from '../../ui/dom.js';
import { INPUT_ICON, avatar, icon } from '../../ui/pictures.js';
import { staff } from '../../ui/staff.js';
import { LATEST_ROUNDS, animalChooser, backToClass, button, nameField, page, picturesInOrder, starRow, storageWarning } from './parts.js';

const ROUNDS_SHOWN = 8;

export function studentPage(ctx, student, rounds) {
  const warning = storageWarning(ctx.store);
  const portrait = h('span', { class: 'desk-portrait' }, avatar(student.avatar, { size: 64 }));
  const title = h('h1', {}, student.name);

  /** Save a change to the student and show it at the top of the page. */
  async function change(patch) {
    try {
      student = await ctx.store.updateStudent(student.id, patch);
    } catch {
      return ctx.go('teacher'); // removed in another window meanwhile
    }
    title.textContent = student.name;
    portrait.replaceChildren(avatar(student.avatar, { size: 64 }));
    warning.refresh();
  }

  return page({ back: backToClass(ctx), title, portrait },
    warning.el,
    h('div', { class: 'student-page' },
      h('div', { class: 'column' }, practiceSheets(student, rounds)),
      h('div', { class: 'column' },
        passwordSheet(ctx.store, student.id, warning),
        levelSheet(student, change),
        profileSheet(student, change),
        removeSheet(ctx, () => student, rounds))));
}

// ------------------------------------------------ what the teacher can act on

function practiceSheets(student, rounds) {
  if (rounds.length === 0) {
    return h('section', { class: 'sheet empty' },
      avatar(student.avatar, { size: 96 }), h('h2', {}, T.noRounds), h('p', {}, T.noRoundsHelp(student.name)));
  }
  const latest = rounds.slice(-LATEST_ROUNDS);
  return [
    practiceSheet(rounds, latest),
    notesSheet(latest),
    cuesSheet(summarise(latest).cues),
    recentSheet(rounds),
  ];
}

function practiceSheet(rounds, latest) {
  const all = summarise(rounds);
  const { notes, accuracy } = summarise(latest);
  const monday = startOfWeek(new Date());
  const number = (heading, value) => h('div', { class: 'number' }, h('dt', {}, heading), h('dd', {}, value));
  return h('section', { class: 'sheet' },
    h('h2', {}, T.practice),
    h('dl', { class: 'numbers' },
      number(T.firstTry, notes ? T.percent(accuracy) : T.nothing),
      number(T.thisWeek, T.rounds(rounds.filter(round => round.startedAt >= monday).length)),
      number(T.minutes, T.duration(all.minutes)),
      number(T.lastPractised, T.day(all.lastPlayed))));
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

  return h('section', { class: 'sheet' },
    h('h2', {}, T.notesTitle),
    h('p', { class: 'soft' }, `${T.latestRounds(rounds.length)}. ${T.notesHelp}`),
    h('div', { class: 'octaves' }, octaves.map(octave => octaveOfKeys(octave, byNote))),
    h('ul', { class: 'legend', 'aria-hidden': 'true' }, swatch('weak', T.legendWeak), swatch('good', T.legendGood), swatch('few', T.legendFew)),
    h('h3', {}, T.weakestTitle),
    weakest.length
      ? h('ul', { class: 'weakest' }, weakest.map(midi => weakNote(byNote.get(midi), lastMistake(midi))))
      : h('p', {}, T.noWeakest));
}

function octaveOfKeys(octave, byNote) {
  const c = 12 * (octave + 1);
  let whitesSoFar = 0;
  const keys = Array.from({ length: 12 }, (_, i) => {
    const midi = c + i;
    const stat = byNote.get(midi);
    const name = `${label(midi)}${octave}`;
    const state = !stat ? 'none' : stat.asked < ENOUGH_TRIES ? 'few' : isWeak(stat) ? 'weak' : 'good';
    const text = stat ? T.noteDetail({ name, ...stat, seconds: (stat.avgMs / 1000).toFixed(1) }) : T.noteNotAsked(name);
    const black = isBlack(midi);
    if (!black) whitesSoFar++;
    return h('li', { class: `note-key ${black ? 'black' : 'white'}`, 'data-state': state, title: text, style: { '--place': whitesSoFar } },
      h('span', { class: 'only-spoken' }, text),
      stat && h('b', { 'aria-hidden': 'true' }, Math.round(stat.accuracy * 100)),
      !black && h('i', { 'aria-hidden': 'true' }, i === 0 ? name : label(midi)));
  });
  return h('ol', { class: 'octave' }, keys);
}

/** A weak note as the student saw it at the last mistake: on that staff, as a sharp or a flat, with its name beside it. */
const weakNote = ({ midi, firstTry, asked, avgMs }, { clef, prefer }) =>
  h('li', {},
    staff({ midi, clef, prefer }),
    h('div', {}, h('b', {}, `${label(midi, prefer)}${spell(midi).octave}`), h('span', {}, T.weakNote({ firstTry, asked })), h('span', {}, T.secondsEach(avgMs))));

const CUE_SIGNS = {
  colour: () => s('svg', { viewBox: '0 0 48 48' },
    [['C', 15, 17], ['E', 33, 17], ['G', 24, 32]].map(([letter, cx, cy]) => s('circle', { cx, cy, r: 11, fill: NOTE_LOOK[letter].hex }))),
  letter: () => h('b', {}, 'A'),
  sheet: () => staff({ midi: 69, clef: 'treble' }),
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

function recentSheet(rounds) {
  const row = round => {
    const right = round.answers.filter(rightFirstTime).length;
    return h('li', { class: 'recent' },
      h('span', { class: 'recent-when' }, T.dayAndTime(round.startedAt)),
      h('span', { class: 'recent-level' }, T.levelName(levelById(round.levelId))),
      starRow(round.stars),
      // Very old rounds may have lost their details to save space.
      h('span', { class: 'recent-score' }, round.answers.length ? T.score(right, round.answers.length) : T.nothing),
      h('span', { class: 'recent-input' }, icon(INPUT_ICON[round.input], { size: 20 }), T.inputs[round.input]));
  };
  return h('section', { class: 'sheet' },
    h('h2', {}, T.recentTitle),
    h('ul', { class: 'recents' }, rounds.slice(-ROUNDS_SHOWN).reverse().map(row)));
}

// ------------------------------------------------ the account

/** Hidden until asked for: another child may be looking at the screen. */
function passwordSheet(store, studentId, warning) {
  const box = h('div');

  const hide = () => box.replaceChildren(button(T.showPictures, 'key', show, 'quiet'));

  async function show() {
    reveal(await store.getPictures(studentId), T.picturesHelp);
  }
  async function renew() {
    reveal(await store.newPictures(studentId), T.picturesRenewed);
    warning.refresh();
  }
  function reveal(pictures, text) {
    box.replaceChildren(
      h('p', { role: 'status' }, text),
      picturesInOrder(pictures),
      h('div', { class: 'buttons' }, button(T.hidePictures, 'close', hide, 'quiet'), button(T.newPictures, 'key', renew, 'plain')));
  }

  hide();
  return h('section', { class: 'sheet' }, h('h2', {}, T.passwordTitle), box);
}

function levelSheet(student, change) {
  const text = h('p', { role: 'status' });
  const buttons = LEVELS.map(level =>
    h('button', {
      type: 'button', class: 'open-level', 'aria-label': T.levelButton(level), title: level.name,
      async onclick() {
        show(level.id);
        await change({ openLevel: level.id });
      },
    },
      h('b', {}, level.id),
      level.id in student.stars ? h('span', { class: 'open-stars' }, Array.from({ length: student.stars[level.id] }, () => icon('star', { size: 13 }))) : icon('lock', { size: 15 })));

  function show(openLevel) {
    buttons.forEach((one, i) => {
      one.classList.toggle('open', i < openLevel);
      one.setAttribute('aria-pressed', String(i === openLevel - 1));
    });
    text.textContent = T.levelsOpen(levelById(openLevel));
  }
  show(student.openLevel);

  return h('section', { class: 'sheet' },
    h('h2', {}, T.levelsTitle), text, h('div', { class: 'open-levels' }, buttons), h('p', { class: 'soft' }, T.levelsHelp));
}

function profileSheet(student, change) {
  const name = nameField(student.name);
  const message = h('span', { class: 'field-help', role: 'status' });

  async function rename(event) {
    event.preventDefault();
    const missing = !name.value.trim();
    if (!missing) await change({ name: name.value });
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
    animalChooser(student.avatar, id => change({ avatar: id })));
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
