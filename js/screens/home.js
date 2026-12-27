// The student's own path: a ribbon of sheet music with ten stops on it, one for each level.

import { LEVELS } from '../game/levels.js';
import { GLYPHS } from '../music/glyphs.js';
import { T } from '../strings/student.js';
import { backButton } from '../ui/back.js';
import { h, s } from '../ui/dom.js';
import { INPUT_ICON, avatar, icon } from '../ui/pictures.js';

// Where the stops are, as parts of the width and the height: [0.5, 0.5] is the middle.
// Move a stop here and the ribbon follows. Most screens get a winding road, a very wide one a wave.
const TALL = [
  [0.34, 0.13], [0.70, 0.16],
  [0.83, 0.36], [0.50, 0.38], [0.17, 0.41],
  [0.32, 0.62], [0.68, 0.61],
  [0.83, 0.83], [0.50, 0.86], [0.17, 0.87],
];
const WIDE = [
  [0.105, 0.67], [0.193, 0.40], [0.281, 0.70], [0.369, 0.43], [0.457, 0.73],
  [0.545, 0.45], [0.633, 0.74], [0.721, 0.43], [0.809, 0.70], [0.905, 0.40],
];
// The ribbon comes in from outside the picture before stop 1.
const BEFORE = { tall: [-0.12, 0.17], wide: [-0.05, 0.5] };

/**
 * A smooth curve through all the points. Between two points the line leaves the first one in the
 * direction "from the point before it to the point after it", so there is never a corner.
 */
function curve(points) {
  const at = i => points[Math.min(points.length - 1, Math.max(0, i))];
  const part = points.slice(1).map((end, i) => {
    const [before, start, after] = [at(i - 1), at(i), at(i + 2)];
    const out = [start[0] + (end[0] - before[0]) / 6, start[1] + (end[1] - before[1]) / 6];
    const into = [end[0] - (after[0] - start[0]) / 6, end[1] - (after[1] - start[1]) / 6];
    return `C${out} ${into} ${end}`;
  });
  return `M${points[0]} ${part.join(' ')}`;
}

// Five lines that stay side by side in every bend: draw the same curve again and again, each time
// thinner, by turns in ink and in paper colour. Numbers are parts of the width of the ribbon.
const RIBBON = [
  [1, 'edge'], [0.94, 'paper'],
  [0.66, 'ink'], [0.62, 'paper'],
  [0.35, 'ink'], [0.31, 'paper'],
  [0.04, 'ink'],
];

export default async function home(ctx, { levelId } = {}) {
  const { store } = ctx;
  // Read the student again: the teacher may have opened a level in the meantime. A guest is not in the list.
  const students = await store.listStudents();
  ctx.student = students.find(one => one.id === ctx.student.id) ?? ctx.student;
  const { student } = ctx;
  const guest = student.id === 'guest';

  const { input: saved } = await store.getSettings();
  const way = saved === ctx.touchInstead ? 'screen' : saved;

  // The animal waits at the newest open level. For a guest everything is open, so it waits
  // where the guest played last.
  const here = guest ? levelId ?? 1 : student.openLevel;

  function makeStop({ id, name }) {
    if (id > student.openLevel) {
      return h('span', { class: 'stop closed', role: 'img', 'aria-label': T.closedStop(id) }, h('span', { class: 'disc' }, icon('lock')));
    }
    const stars = student.stars[id] ?? 0;
    return h('button', {
      class: id === here ? 'stop here' : 'stop', type: 'button', 'data-level': id,
      'aria-label': T.stop(id, name, stars),
      onclick: () => ctx.go('practice', { levelId: id }),
    },
      id === here && h('span', { class: 'sitter' }, avatar(student.avatar)),
      h('span', { class: 'disc' }, id),
      id === here && stars === 0
        ? h('span', { class: 'go' }, icon('play', { size: 22 }))
        : h('span', { class: 'stars' }, [1, 2, 3].map(n => icon(n <= stars ? 'star' : 'star-empty', { size: 18 }))));
  }

  const stops = LEVELS.map(makeStop);
  const ribbon = s('svg', { class: 'ribbon', 'aria-hidden': 'true' });
  const path = h('div', { class: 'path' }, ribbon, stops);

  function layOut() {
    const { width, height } = path.getBoundingClientRect();
    const shape = width > height * 2 ? 'wide' : 'tall';
    const places = (shape === 'wide' ? WIDE : TALL).map(([x, y]) => [x * width, y * height]);
    stops.forEach((stop, i) => {
      stop.style.left = `${places[i][0]}px`;
      stop.style.top = `${places[i][1]}px`;
    });

    const thick = stops[0].offsetWidth; // the ribbon is as wide as a stop
    const start = [BEFORE[shape][0] * width, BEFORE[shape][1] * height];
    const d = curve([start, ...places]);
    const gap = thick * 0.155; // between two staff lines
    // The clef stands on the way in to stop 1. On a wide road that way is short, so it goes further back.
    const back = shape === 'wide' ? 0.55 : 0.43;
    const clef = [0, 1].map(i => places[0][i] + (start[i] - places[0][i]) * back);
    ribbon.replaceChildren(
      ...RIBBON.map(([part, colour]) => s('path', { d, class: colour, 'stroke-width': part * thick })),
      s('path', { class: 'clef', d: GLYPHS.trebleClef.d, transform: `translate(${clef}) scale(${gap})` }));
  }
  // Runs once when the screen appears, and again whenever the tablet is turned.
  const watcher = new ResizeObserver(layOut);
  watcher.observe(path);

  const el = h('section', { class: 'home' },
    h('header', { class: 'bar' },
      backButton(T.back, () => ctx.go('who')),
      h('h1', {}, student.name),
      h('button', { class: 'way', type: 'button', 'aria-label': T.howYouPlay(T.ways[way]), onclick: () => ctx.go('listen', { back: 'home' }) },
        icon(INPUT_ICON[way], { size: 28 }), h('span', {}, T.ways[way])),
      h('button', { class: 'round-btn trophy', type: 'button', 'aria-label': T.scores, onclick: () => ctx.go('scoreboard') }, icon('trophy', { size: 28 }))),
    path);

  return { el, leave: () => watcher.disconnect() };
}
