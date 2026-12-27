// "For my teacher". A child who practises at home shows this page in the lesson, or sends it as a link.
//
// The number of rounds is read back from the finished letter. So this page and the teacher's page
// always say the same number, also when an old or damaged round had to stay behind.

import { sinceLesson } from '../game/advice.js';
import { MOST_ROUNDS, readLetter, writeResults } from '../share/letter.js';
import { T } from '../strings/student.js';
import { backButton } from '../ui/back.js';
import { h } from '../ui/dom.js';
import { avatar, icon } from '../ui/pictures.js';
import { suns, whatToPlay } from '../ui/progress.js';
import { sendLink } from '../ui/sendlink.js';

export default async function send(ctx) {
  const { student, store } = ctx;
  const { homework } = student;
  const now = Date.now();
  const all = await store.listRounds(student.id);
  const { since, days, homework: progress } = sinceLesson(student, all, now);

  // `since` comes from the clock of the teacher's device. When ours is a little slow, the first round
  // seems older than the homework. It carries the number of the homework, so it still counts.
  const rounds = all.filter(round => round.startedAt >= since || (homework && round.homeworkId === homework.id));
  const letter = writeResults(student, rounds, now);
  const sent = readLetter(letter, now).rounds.length;

  const goHome = () => ctx.go('home');
  /** To look at together, also in the lesson. */
  const summary = () => [
    homework && whatToPlay(homework),
    progress ? suns(progress.days, progress.of) : days > 0 && suns(days, days),
    sent > 0 && h('p', { class: 'mail-number' }, T.rounds(sent)),
    rounds.length > MOST_ROUNDS && h('p', { class: 'mail-small' }, T.newestOnly(MOST_ROUNDS)),
  ];
  const waysToSend = () => [h('p', {}, T.showOrSend), sendLink(letter, T.resultsMessage)];
  const nothingYet = () => [
    h('p', {}, T.playFirst),
    h('button', { class: 'btn big-start', type: 'button', onclick: goHome }, icon('play', { size: 34 }), T.play),
  ];

  const el = h('section', { class: 'mail' },
    backButton(T.back, goHome),
    h('div', { class: 'sitter' }, progress?.allDone && icon('sun'), avatar(student.avatar)),
    h('div', { class: 'mail-paper paper' },
      h('div', { class: 'mail-part' }, h('h1', {}, student.name), summary()),
      h('div', { class: 'mail-part' }, sent > 0 ? waysToSend() : nothingYet())));
  return { el };
}
