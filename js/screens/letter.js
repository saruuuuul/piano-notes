// A letter has arrived: somebody opened a link from js/share/letter.js. Which one is it?
//
//   homework  for the child's device. "Start" makes the student there, or brings them the new homework.
//   results   for the teacher's device, behind the PIN. See js/screens/teacher/results.js.
//
// Only looking at a letter never changes anything. Links also get tapped twice, weeks later, or on the
// wrong device. Each of these cases has one friendly sentence and a button that goes on.

import { homeworkProgress } from '../game/homework.js';
import { readLetter } from '../share/letter.js';
import { T } from '../strings/student.js';
import { T as TEACHER } from '../strings/teacher.js';
import { backButton } from '../ui/back.js';
import { h } from '../ui/dom.js';
import { AVATARS, avatar, icon } from '../ui/pictures.js';
import { suns, whatToPlay } from '../ui/progress.js';
import { askToKeepData } from './teacher/copy.js';
import { storageWarning } from './teacher/parts.js';
import { resultsPage } from './teacher/results.js';
import { enter } from './who.js';

const { letter: PROBLEMS } = TEACHER;

/**
 * @param {object} ctx
 * @param {{letter: string}} params the letter as it was found by letterIn()
 */
export default async function letter(ctx, params) {
  const { store } = ctx;
  const content = readLetter(params.letter);
  const id = content.student?.id ?? content.studentId;
  const student = (await store.listStudents()).find(one => one.id === id);

  if (content.kind === 'homework') {
    // Only a link makes students who are "at home". Any other student here was added by the teacher.
    const madeHere = student && !student.atHome;
    return madeHere ? problem(ctx, PROBLEMS.madeHere, student) : homeworkPage(ctx, content.student, student);
  }

  if (content.kind === 'results' && content.rounds.length > 0) {
    // The family tapped their own link. On this device the rounds are saved already.
    if (student?.atHome && !ctx.teacherOk) return problem(ctx, PROBLEMS.ownResults, student);
    const hasTeacher = await store.hasTeacher();
    if (hasTeacher && !ctx.teacherOk) {
      ctx.go('gate', params); // it comes back here after the PIN
      return {}; // app.js never shows this one, because the gate was asked for after it
    }
    if (!hasTeacher || !student) return problem(ctx, PROBLEMS.unknownStudent);
    const news = await store.onlyNew(student.id, content.rounds);
    if (news.length === 0) return problem(ctx, TEACHER.results.known, student);
    return { el: resultsPage(ctx, student, news, content.openLevel) };
  }

  return problem(ctx, PROBLEMS.broken);
}

// ---------------------------------------------------------------- the pages

/** Back to where the person was before the letter came. */
const goOn = ctx => ctx.go(ctx.teacherOk ? 'teacher' : ctx.student ? 'home' : 'who');

/** An animal looks over the edge of a sheet of paper. On a phone on its side the parts stand side by side. */
const page = (ctx, animal, ...parts) =>
  h('section', { class: 'mail' },
    backButton(T.back, () => goOn(ctx)),
    h('div', { class: 'sitter' }, avatar(animal)),
    h('div', { class: 'mail-paper paper' }, parts.map(part => h('div', { class: 'mail-part' }, part))));

/** One sentence, and a way on. */
function problem(ctx, sentence, student) {
  return { el: page(ctx, student?.avatar ?? 'owl', [
    student && h('h1', {}, student.name),
    h('p', {}, sentence),
    h('button', { class: 'btn', type: 'button', onclick: () => goOn(ctx) }, PROBLEMS.goOn),
  ]) };
}

/**
 * @param {object} ctx
 * @param {object} sent the student in the letter: no name, but with the homework
 * @param {object} [known] the same student on this device, when this is not the first letter
 */
async function homeworkPage(ctx, sent, known) {
  // The first letter names the student after the animal. The teacher can change that on this device.
  const name = known?.name ?? AVATARS.find(({ id }) => id === sent.avatar).name;

  // Tapped twice, or a link from last month? Then the homework that is here stays, and it is the one to show.
  const isHere = sent.homework?.givenAt <= known?.homework?.givenAt;
  const homework = isHere ? known.homework : sent.homework;
  const progress = homework && homeworkProgress(homework, await ctx.store.listRounds(sent.id), Date.now());

  const start = h('button', { class: 'btn big-start', type: 'button', async onclick() {
    start.disabled = true; // small fingers tap twice
    const student = await ctx.store.addFromLetter(sent, name);
    askToKeepData();
    enter(ctx, student);
  } }, icon('play', { size: 34 }), T.start);

  return { el: page(ctx, sent.avatar,
    [
      h('h1', {}, name),
      homework && [h('p', {}, isHere ? T.homeworkIsHere : T.homework), whatToPlay(homework), suns(progress.days, progress.of)],
    ],
    [
      start,
      storageWarning(ctx.store).el,
      h('p', { class: 'mail-small' }, T.forGrownUps),
    ]) };
}
