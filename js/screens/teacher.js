// The teacher area. One file, three pages:
//   teacher                    the class list
//   teacher { adding: true }   add a student, then show the three secret pictures
//   teacher { studentId }      one student: what to practise, and the account
//
// THE BIG IDEA of the statistics: brass yellow always means "practise this". On the student's piano
// the key to press glows in the same colour. A mark and a number say it too, never colour alone.

import { LEVELS, levelById } from '../game/levels.js';
import { rightFirstTime } from '../game/round.js';
import { ENOUGH_TRIES, isWeak, noteStats, startOfWeek, summarise } from '../game/stats.js';
import { NOTE_LOOK, isBlack, label, spell } from '../music/notes.js';
import { T } from '../strings/teacher.js';
import { backButton } from '../ui/back.js';
import { h, s } from '../ui/dom.js';
import { AVATARS, INPUT_ICON, PICTURES, avatar, icon, picture } from '../ui/pictures.js';
import { staff } from '../ui/staff.js';

// The statistics look at the newest rounds only. What was hard in autumn may be easy in spring.
const LATEST_ROUNDS = 20;
const ROUNDS_SHOWN = 8;
const LONGEST_NAME = 24;

export default async function teacher(ctx, { studentId, adding = false } = {}) {
  if (!ctx.teacherOk) {
    ctx.go('gate');
    return {}; // app.js never shows this one, because the gate was asked for after it
  }
  const students = await ctx.store.listStudents();
  if (adding) return { el: addPage(ctx, students) };

  const student = students.find(one => one.id === studentId);
  if (!student) return { el: classPage(ctx, students, await ctx.store.listRounds()) };
  return { el: studentPage(ctx, student, await ctx.store.listRounds(studentId)) };
}

// ---------------------------------------------------------------- shared by the three pages

/** The room: a wall with the title, and below it a wooden desk with sheets of paper. */
function page({ back, title, portrait, actions }, ...sheets) {
  return h('div', { class: 'desk' },
    h('header', { class: 'desk-wall' },
      back,
      portrait,
      title,
      h('div', { class: 'desk-actions' }, actions)),
    h('div', { class: 'desk-top' }, sheets));
}

const backToClass = ctx => backButton(T.back, () => ctx.go('teacher'));

/** Says plainly that nothing can be saved. Call refresh() after every save, because it can change. */
function storageWarning(store) {
  const el = h('p', { class: 'warning', role: 'status' }, T.notSaved);
  const refresh = () => { el.hidden = store.persistent; };
  refresh();
  return { el, refresh };
}

const button = (text, iconName, onclick, style = '') =>
  h('button', { type: 'button', class: `btn ${style}`, onclick }, iconName && icon(iconName), text);

/** The three secret pictures, large and numbered, because the order matters. */
const picturesInOrder = pictures =>
  h('ol', { class: 'secret' }, pictures.map(id =>
    h('li', {}, picture(id, { size: 120 }), h('span', {}, PICTURES.find(one => one.id === id).name))));

/** The twelve animals as big round buttons. Only one of them can be chosen. */
function animalChooser(chosen, onChoose) {
  const buttons = AVATARS.map(({ id, name }) =>
    h('button', {
      type: 'button', class: 'animal', 'aria-label': name, title: name, 'aria-pressed': String(id === chosen),
      onclick(event) {
        buttons.forEach(one => one.setAttribute('aria-pressed', String(one === event.currentTarget)));
        onChoose(id);
      },
    }, avatar(id, { size: 64 })));
  return h('div', { class: 'animals', role: 'group', 'aria-label': T.animalLabel }, buttons);
}

const nameField = value =>
  h('input', { class: 'field', id: 'student-name', type: 'text', maxlength: LONGEST_NAME, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', value });

const starRow = (stars, all = 3) =>
  h('span', { class: 'star-row', role: 'img', 'aria-label': T.stars(stars) },
    Array.from({ length: all }, (_, i) => icon(i < stars ? 'star' : 'star-empty', { size: 20 })));

// ---------------------------------------------------------------- page 1: the class

function classPage(ctx, students, rounds) {
  const add = style => button(T.addStudent, 'plus', () => ctx.go('teacher', { adding: true }), style);
  const actions = [
    button(T.pianoConnection, 'cable', () => ctx.go('listen', { back: 'teacher' }), 'quiet'),
    students.length > 0 && add(),
  ];
  const lock = button(T.lock, 'lock', () => {
    ctx.teacherOk = false; // the next person needs the PIN again
    ctx.go('who');
  }, 'quiet');
  lock.setAttribute('aria-label', T.leave);
  lock.dataset.back = ''; // the Back button of the phone locks too, see js/ui/back.js
  const title = h('h1', {}, T.classTitle, students.length > 0 && h('small', {}, T.classSize(students.length)));

  return page({ back: lock, title, actions },
    storageWarning(ctx.store).el,
    students.length ? classList(ctx, students, rounds) : emptyClass(add('big')),
    h('p', { class: 'desk-note' }, icon('lock', { size: 20 }), T.oneDevice));
}

const emptyClass = addButton =>
  h('section', { class: 'sheet empty' },
    h('div', { class: 'empty-animals' }, ['horse', 'camel', 'sheep'].map(id => avatar(id, { size: 96 }))),
    h('h2', {}, T.nobody),
    h('p', {}, T.nobodyHelp),
    addButton);

function classList(ctx, students, rounds) {
  const monday = startOfWeek(new Date());

  // On a wide screen the headings stand once at the top. On a phone each number has its own.
  const headings = h('div', { class: 'pupil pupil-headings', 'aria-hidden': 'true' },
    [T.name, T.level, T.thisWeek, T.firstTryShort, T.lastRound].map(text => h('span', {}, text)));
  const fact = (heading, value, mark) => h('span', { class: `fact ${mark || ''}` }, h('small', {}, heading), h('span', {}, value));

  const rows = students.map(student => {
    const own = rounds.filter(round => round.studentId === student.id);
    const { accuracy, notes, lastPlayed } = summarise(own.slice(-LATEST_ROUNDS));
    const weekRounds = own.filter(round => round.startedAt >= monday).length;
    return h('li', {},
      h('button', { type: 'button', class: 'pupil', onclick: () => ctx.go('teacher', { studentId: student.id }) },
        h('span', { class: 'pupil-name' }, avatar(student.avatar, { size: 52 }), h('span', {}, student.name)),
        fact(T.level, student.openLevel),
        fact(T.thisWeek, T.rounds(weekRounds), weekRounds === 0 && 'none'),
        fact(T.firstTryShort, notes ? T.percent(accuracy) : T.nothing, isWeak({ asked: notes, accuracy }) && 'weak'),
        fact(T.lastRound, lastPlayed ? T.day(lastPlayed) : T.never, !lastPlayed && 'none')));
  });
  return h('section', { class: 'sheet class-list' }, headings, h('ul', {}, rows));
}

// ---------------------------------------------------------------- page 2: a new student

function addPage(ctx, students) {
  const warning = storageWarning(ctx.store);

  // Start with an animal nobody has yet, so the children can tell each other apart.
  const taken = students.map(student => student.avatar);
  let animal = (AVATARS.find(({ id }) => !taken.includes(id)) ?? AVATARS[0]).id;

  const name = nameField('');
  const missing = h('p', { class: 'field-help', role: 'status' }, T.nameHelp);

  async function add(event) {
    event.preventDefault();
    if (!name.value.trim()) {
      missing.textContent = T.nameMissing;
      missing.classList.add('strong');
      return name.focus();
    }
    event.submitter.disabled = true; // a double tap must not add the student twice
    const { student, pictures } = await ctx.store.addStudent({ name: name.value, avatar: animal });
    warning.refresh();
    const heading = h('h2', { tabindex: -1 }, T.picturesFor(student.name));
    sheet.replaceChildren(
      h('div', { class: 'new-student' },
        avatar(student.avatar, { size: 96 }),
        heading,
        h('p', {}, T.picturesHelp),
        picturesInOrder(pictures),
        h('p', { class: 'soft' }, T.picturesLater),
        h('div', { class: 'buttons' },
          button(T.addAnother, 'plus', () => ctx.go('teacher', { adding: true }), 'quiet'),
          button(T.done, 'tick', () => ctx.go('teacher')))));
    heading.focus(); // the button that had the focus is gone
    window.scrollTo(0, 0);
  }

  const sheet = h('section', { class: 'sheet' },
    h('form', { class: 'add-form', onsubmit: add },
      h('label', { for: 'student-name' }, T.nameLabel),
      name,
      missing,
      h('span', { class: 'field-title' }, T.animalLabel),
      animalChooser(animal, id => { animal = id; }),
      h('button', { type: 'submit', class: 'btn' }, icon('plus'), T.add)));

  return page({ back: backToClass(ctx), title: h('h1', {}, T.addStudent) }, warning.el, sheet);
}

// ---------------------------------------------------------------- page 3: one student

function studentPage(ctx, student, rounds) {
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
