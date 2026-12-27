// Two rankings. "This week" counts the days with enough practice, shown as suns: every child can win
// that one, also a beginner. "All time" counts points, shown as stars. Guests are not on it.

import { ROUNDS_FOR_A_DAY } from '../game/homework.js';
import { leaderboard, startOfWeek } from '../game/stats.js';
import { T } from '../strings/student.js';
import { backButton } from '../ui/back.js';
import { h } from '../ui/dom.js';
import { avatar, icon } from '../ui/pictures.js';
import { dots } from '../ui/progress.js';

export default async function scoreboard(ctx) {
  const [students, rounds] = await Promise.all([ctx.store.listStudents(), ctx.store.listRounds()]);
  const list = h('ol', { class: 'ranking' });

  // Three rounds in one day make a sun. A child cannot guess that, so the picture shows it.
  const sunRule = h('p', { class: 'sun-rule', role: 'img', 'aria-label': T.sunRule(ROUNDS_FOR_A_DAY) }, dots(ROUNDS_FOR_A_DAY), '=', icon('sun', { size: 34 }));

  function drawRow({ student, points, days, rank }, by) {
    const own = student.id === ctx.student?.id;
    const [number, spoken, sign] = by === 'days' ? [days, T.practiceDays(days), 'sun'] : [points, T.points(points), 'star'];
    return h('li', { class: own ? 'rank-row own' : 'rank-row', 'aria-current': own && 'true' },
      // With nothing yet there is no place either. A row of zeros should not look like a last place.
      h('span', { class: 'rank' }, number === 0 ? '–' : rank === 1 ? icon('crown', { size: 34 }) : rank),
      avatar(student.avatar, { size: 48 }),
      h('span', { class: 'rank-name' }, student.name),
      h('span', { class: 'rank-points', 'aria-label': spoken }, icon(sign, { size: 24 }), number));
  }

  function show(tab) {
    for (const button of tabs) button.setAttribute('aria-pressed', button === tab.button);
    const rows = leaderboard(students, rounds, { since: tab.since, by: tab.by });
    list.replaceChildren(...rows.map(row => drawRow(row, tab.by)));
    sunRule.hidden = tab.by !== 'days';
    // One frame later, because the very first time the list is not on the page yet.
    requestAnimationFrame(() => list.querySelector('.own')?.scrollIntoView({ block: 'nearest' }));
  }

  const makeTab = (name, since, by) => {
    const button = h('button', { type: 'button', onclick: () => show({ button, since, by }) }, name);
    return { button, since, by };
  };
  const week = makeTab(T.thisWeek, startOfWeek(new Date()), 'days');
  const always = makeTab(T.allTime, 0, 'points');
  const tabs = [week.button, always.button];
  show(week);

  return {
    el: h('section', { class: 'scores' },
      h('header', { class: 'bar' },
        backButton(T.back, () => ctx.go('home')),
        h('h1', {}, icon('trophy', { size: 40 }), h('span', { class: 'only-spoken' }, T.scores)),
        h('div', { class: 'tabs' }, tabs)),
      students.length ? [sunRule, list] : h('p', { class: 'nobody' }, T.nobodyYet)),
  };
}
