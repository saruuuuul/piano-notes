// Who practised most? The points of this week, or of all time. Guests are not on it.

import { leaderboard, startOfWeek } from '../game/stats.js';
import { T } from '../strings/student.js';
import { backButton } from '../ui/back.js';
import { h } from '../ui/dom.js';
import { avatar, icon } from '../ui/pictures.js';

export default async function scoreboard(ctx) {
  const [students, rounds] = await Promise.all([ctx.store.listStudents(), ctx.store.listRounds()]);
  const list = h('ol', { class: 'ranking' });

  function drawRow({ student, points, rank }) {
    const own = student.id === ctx.student?.id;
    return h('li', { class: own ? 'rank-row own' : 'rank-row', 'aria-current': own && 'true' },
      // Without points there is no place yet. A row of zeros should not look like a last place.
      h('span', { class: 'rank' }, points === 0 ? '–' : rank === 1 ? icon('crown', { size: 34 }) : rank),
      avatar(student.avatar, { size: 48 }),
      h('span', { class: 'rank-name' }, student.name),
      h('span', { class: 'rank-points', 'aria-label': T.points(points) }, icon('star', { size: 22 }), points));
  }

  function show(tab) {
    for (const button of tabs) button.setAttribute('aria-pressed', button === tab.button);
    const rows = leaderboard(students, rounds, { since: tab.since });
    list.replaceChildren(...rows.map(drawRow));
    // One frame later, because the very first time the list is not on the page yet.
    requestAnimationFrame(() => list.querySelector('.own')?.scrollIntoView({ block: 'nearest' }));
  }

  const makeTab = (name, since) => {
    const button = h('button', { type: 'button', onclick: () => show({ button, since }) }, name);
    return { button, since };
  };
  const week = makeTab(T.thisWeek, startOfWeek(new Date()));
  const always = makeTab(T.allTime, 0);
  const tabs = [week.button, always.button];
  show(week);

  return {
    el: h('section', { class: 'scores' },
      h('header', { class: 'bar' },
        backButton(T.back, () => ctx.go('home')),
        h('h1', {}, icon('trophy', { size: 40 }), h('span', { class: 'only-spoken' }, T.scores)),
        h('div', { class: 'tabs' }, tabs)),
      students.length ? list : h('p', { class: 'nobody' }, T.nobodyYet)),
  };
}
