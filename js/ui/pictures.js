// Every drawing in the app: 12 animal portraits, 9 password pictures and the small icons.
// They are drawn with code, not loaded as image files, so they stay sharp at any size.
//
// THE BIG IDEA: one lamp for everything. Each solid part is painted twice: first in its own
// colour, then again with one see-through "light" that is pale at the top left and dark at the
// bottom right. Because every part uses the same light, all the drawings look like one toy set.
//
// All portraits and pictures use a 100 x 100 grid: (0, 0) is the top left, (50, 50) the middle.

import { N } from '../strings/names.js';
import { s } from './dom.js';

// ---------------------------------------------------------------- the paint box

/** Put the shared light and the round frame on the page, once. Drawings point to them by id. */
function openPaintBox() {
  if (document.getElementById('paint-box')) return;
  document.body.append(
    s('svg', { id: 'paint-box', width: 0, height: 0, style: 'position:absolute;top:0', 'aria-hidden': 'true' },
      s('radialGradient', { id: 'light', cx: 0.32, cy: 0.22, r: 0.95 },
        s('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.42 }),
        s('stop', { offset: 0.42, 'stop-color': '#fff', 'stop-opacity': 0 }),
        s('stop', { offset: 0.62, 'stop-color': '#3a1030', 'stop-opacity': 0.03 }),
        s('stop', { offset: 1, 'stop-color': '#3a1030', 'stop-opacity': 0.42 })),
      s('clipPath', { id: 'round-frame' }, s('circle', { cx: 50, cy: 50, r: 50 }))),
  );
}

// ---------------------------------------------------------------- the brushes

const turned = (turn, x, y) => (turn ? `rotate(${turn} ${x} ${y})` : null);

/** A flat mark without light: pupils, spots, blush. */
const dot = (cx, cy, rx, ry, fill, turn, opacity) =>
  s('ellipse', { cx, cy, rx, ry, fill, opacity, transform: turned(turn, cx, cy) });

/** A round, solid part: paint first, then the light. */
const ball = (cx, cy, rx, ry, fill, turn) => [dot(cx, cy, rx, ry, fill, turn), dot(cx, cy, rx, ry, 'url(#light)', turn)];

/** A flat mark of any shape. */
const flat = (d, fill, opacity) => s('path', { d, fill, opacity });

/** A solid part of any shape. */
const form = (d, fill) => [flat(d, fill), flat(d, 'url(#light)')];

/** A brush stroke with round ends. */
const line = (d, stroke, width) =>
  s('path', { d, stroke, 'stroke-width': width, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

/** The same path in a mirror: every first number of a pair is an x, and x becomes 100 - x. */
function flip(d) {
  let isX = false;
  return d.replace(/-?[\d.]+/g, number => ((isX = !isX) ? 100 - number : number));
}

/** Faces are symmetrical, so draw the left part and its mirror image. The light is NOT mirrored. */
const bothForms = (d, fill) => [form(d, fill), form(flip(d), fill)];
const bothLines = (d, stroke, width) => [line(d, stroke, width), line(flip(d), stroke, width)];
const bothBalls = (cx, cy, rx, ry, fill, turn = 0) => [ball(cx, cy, rx, ry, fill, turn), ball(100 - cx, cy, rx, ry, fill, -turn)];
const bothDots = (cx, cy, rx, ry, fill, turn = 0, opacity) => [dot(cx, cy, rx, ry, fill, turn, opacity), dot(100 - cx, cy, rx, ry, fill, -turn, opacity)];

const DARK = '#2b1916';

/** A shiny dark eye. The big glint sits at the top left, where the lamp is. */
const eye = (x, y, size = 5.4) => [
  dot(x, y, size * 0.9, size, DARK),
  dot(x - size * 0.28, y - size * 0.36, size * 0.36, size * 0.36, '#fff'),
  dot(x + size * 0.34, y + size * 0.42, size * 0.17, size * 0.17, '#fff', 0, 0.75),
];
const bothEyes = (x, y, size) => [eye(x, y, size), eye(100 - x, y, size)];

const shoulders = fill => form('M12 106 C13 86 30 78 50 78 C70 78 87 86 88 106 Z', fill);

/** The soft shadow a head drops on the shoulders. It falls a little to the right, away from the lamp. */
const chinShadow = () => flat('M25 84 C32 79.5 41 78 50 78 C60 78 70 80 78 86 C72 92 60 94 50 93 C39 92 30 89 25 84 Z', '#4a1626', 0.18);

const blush = (x, y, size = 5.5) => bothDots(x, y, size, size * 0.68, '#ff6f6f', 0, 0.42);

// ---------------------------------------------------------------- the animals

const ANIMALS = {
  cat: { wall: '#5fa9c9', draw: () => [
    shoulders('#f0913a'), chinShadow(),
    bothForms('M20 48 C16 33 15 20 18 12 C19.5 8.5 23.5 8.5 27 11 C35 17 42 24 47 32 Z', '#f0913a'),
    bothForms('M24.5 38 C22 29 21.5 22 23 17.5 C29 21 35 27 39 32 Z', '#f7a79c'),
    form('M50 24 C71 24 85 37 85 54 C85 71 69 80 50 80 C31 80 15 71 15 54 C15 37 29 24 50 24 Z', '#f6a045'),
    line('M50 26 L50 38 ', '#cf6a1c', 5), bothLines('M40.5 27.5 L42.5 35.5', '#cf6a1c', 4.4),
    bothLines('M17 50 L25 52.5 M18 59.5 L25.5 59.5', '#cf6a1c', 4),
    bothDots(34.5, 50, 7.6, 8.2, '#d9ec6b'), bothDots(35.5, 50, 4.6, 7, DARK),
    dot(33.4, 46.6, 2.3, 2.3, '#fff'), dot(62.4, 46.6, 2.3, 2.3, '#fff'),
    ball(50, 71, 9, 6, '#fff1dc'), bothBalls(42.5, 65.5, 9.5, 7.5, '#fff6e8'),
    form('M44.5 59 C44.5 56.4 55.5 56.4 55.5 59 C55.5 62 52 64.5 50 64.5 C48 64.5 44.5 62 44.5 59 Z', '#e8626c'),
    line('M50 64.5 C50 69.5 44 70.5 41 67.5 M50 64.5 C50 69.5 56 70.5 59 67.5', '#7a3a1c', 1.9),
    bothLines('M32 64 L11 60.5 M32 68 L12 71', '#fff6e8', 1.5),
  ] },

  dog: { wall: '#f2c14e', draw: () => [
    shoulders('#f3e3c8'), chinShadow(),
    line('M30 82 C40 90 60 90 70 82', '#d3383f', 7), ball(50, 92.5, 5.5, 5.5, '#ffc93d'),
    s('g', { transform: 'rotate(-7 50 60)' },
      form('M50 19 C69 19 79 32 79 49 C79 66 68 79 50 79 C32 79 21 66 21 49 C21 32 31 19 50 19 Z', '#fbeed8'),
      flat('M58 20.2 C71 23 79 34 79 49 C79 53 78.4 56.5 77.4 59.5 C74 57 71 60.5 66 59 C58 57 54.5 53 54.2 45 C54 35 53.5 25 58 20.2 Z', '#c07c47'),
      bothForms('M30 23 C17 20 8 34 8 52 C8 65 13 74 20 73 C28 71.5 29 59 30 48 C30.5 40 33 30 30 23 Z', '#8a4e2a'),
      ball(50, 64, 18, 13.5, '#fffaf0'),
      flat('M43.5 69.5 L56.5 69.5 C57.5 81 53.5 84 50 84 C46.5 84 42.5 81 43.5 69.5 Z', '#f0727d'), line('M50 72 L50 78', '#cf4f60', 1.6),
      line('M50 61 L50 67 C48 71.5 41.5 72 38.5 67.5 M50 67 C52 71.5 58.5 72 61.5 67.5', DARK, 2.2),
      ball(50, 57, 7.4, 5.4, '#3a2622'), dot(47.4, 55, 2.2, 1.4, '#fff', -20, 0.8),
      bothEyes(37.5, 45, 5.8),
      line('M32 35.5 C34 33 38 32.5 40 34', '#c99e6d', 2.4), line('M60.5 33 C62.5 30.5 66.5 31 68.5 33.5', '#6e3b1d', 2.4)),
  ] },

  rabbit: { wall: '#74bd93', draw: () => [
    shoulders('#efe6df'), chinShadow(),
    ball(36, 27, 9.5, 24, '#f4ece6', -8), dot(36.3, 28.5, 5, 18, '#f59fab', -8),
    form('M56 46 C53 32 53 17 59 11 C65 6 73 11 75 20 C77 29 75 38 71 47 Z', '#f4ece6'), flat('M60.5 42 C58.5 32 59 22 64 18 C70 20 71 32 67.5 42 Z', '#f59fab'),
    form('M57.5 13 C64 2.5 81 6 87.5 21 C90.5 28.5 86 33.5 80.5 30 C74 25.5 67 24 60 24.5 C55 23 55 16.5 57.5 13 Z', '#e9ded7'),
    form('M50 39 C68 39 79 49 79 63 C79 77 67 86 50 86 C33 86 21 77 21 63 C21 49 32 39 50 39 Z', '#fbf5f0'),
    bothEyes(37, 61, 6.2), blush(29, 72),
    flat('M46 77 L54 77 L53.6 83.5 C53.4 85 46.6 85 46.4 83.5 Z', '#fff'), line('M46 77.5 L46.4 83.5 C46.6 85 53.4 85 53.6 83.5 L54 77.5 M50 78 L50 84', '#b79a96', 1.2),
    bothBalls(43.5, 73.5, 8, 6, '#fffdfa'),
    form('M45 68 C45 65.6 55 65.6 55 68 C55 70.6 51.8 72.6 50 72.6 C48.2 72.6 45 70.6 45 68 Z', '#ee6f86'),
    line('M50 72.6 C50 77 44.5 78.2 41.5 75.6 M50 72.6 C50 77 55.5 78.2 58.5 75.6', '#8d5a5c', 1.9),
  ] },

  bear: { wall: '#f0d9a0', draw: () => [
    shoulders('#8b522d'), chinShadow(),
    bothBalls(23, 28, 12.5, 12.5, '#8b522d'), bothBalls(24.5, 29.5, 7, 7, '#d99c6c'),
    form('M50 20 C70 20 84 34 84 52 C84 70 69 81 50 81 C31 81 16 70 16 52 C16 34 30 20 50 20 Z', '#9f6238'),
    ball(50, 65, 17, 13, '#eccb9f'),
    line('M50 63 L50 68 C48 72 43 72.5 40.5 69 M50 68 C52 72 57 72.5 59.5 69', '#4b2716', 2.3),
    ball(50, 58.5, 7.6, 5.4, '#3a2320'), dot(47.4, 56.4, 2.3, 1.4, '#fff', -20, 0.8),
    bothEyes(34.5, 48, 5.4), bothLines('M29 38.5 C31.5 35.8 36 35.5 38.5 37.2', '#6d3c1d', 2.8), blush(26, 60, 6),
  ] },

  fox: { wall: '#2f7566', draw: () => [
    shoulders('#e2621c'), form('M32 82 C40 78 60 78 68 82 C64 92 58 98 50 104 C42 98 36 92 32 82 Z', '#fff4e4'), chinShadow(),
    bothForms('M19 48 C15 36 15.5 24 19 14.5 C20.3 11.5 24 11 27 13.5 C35 20 42 27 46 35 Z', '#e2621c'),
    bothForms('M17 22.5 C17.5 19.5 18.2 16.8 19 14.5 C20.3 11.5 24 11 27 13.5 C30.3 16.2 33.4 19 36.2 21.8 C30 23.5 23 24.5 17 22.5 Z', '#47251c'),
    bothDots(27, 33, 4.6, 7.5, '#7d3216', -24),
    form('M50 25 C68 25 80 34 88 53 C82 67 65 72 56 84 C53 88 47 88 44 84 C35 72 18 67 12 53 C20 34 32 25 50 25 Z', '#f27a2a'),
    form('M12 53 C24 48 37 52 43 62 C46 67 54 67 57 62 C63 52 76 48 88 53 C82 67 65 72 56 84 C53 88 47 88 44 84 C35 72 18 67 12 53 Z', '#fff6e9'),
    line('M50 82 C48 86.4 44.5 85 42.5 81.5 M50 82 C52 86.4 55.5 85 57.5 81.5', '#5b2b18', 2),
    ball(50, 77, 6.4, 5, '#33201d'), dot(47.8, 75.2, 2, 1.3, '#fff', -20, 0.8),
    bothEyes(34.5, 52, 5.6), line('M28 45 C30.5 42 36 42 39 44.6 M60.5 42.5 C63.5 39 69 39.4 72 43', '#47251c', 2.6),
  ] },

  owl: { wall: '#3d4488', draw: () => [
    form('M12 106 C10 84 24 74 50 74 C76 74 90 84 88 106 Z', '#a5673a'),
    form('M28 106 C28 84 38 78 50 78 C62 78 72 84 72 106 Z', '#f2d9ae'),
    line('M37 91 C39 95 43 95 45 91 M46.5 91 C48 95 52 95 53.5 91 M55 91 C57 95 61 95 63 91', '#c08a55', 2.2), chinShadow(),
    form('M50 23 C58 23 64 21.5 70 17 C75 13 79.5 11 81 14 C82.5 19 82.5 25 83 31 C87 41 87 56 81 65 C74 76 63 82 50 82 C37 82 26 76 19 65 C13 56 13 41 17 31 C17.5 25 17.5 19 19 14 C20.5 11 25 13 30 17 C36 21.5 42 23 50 23 Z', '#a5673a'),
    flat('M50 23 C56 23 61 22 66 19 C61 28 55 33 50 44 C45 33 39 28 34 19 C39 22 44 23 50 23 Z', '#7c4524'),
    bothBalls(33, 50, 18, 18.5, '#f7e3bf'),
    bothBalls(34, 50, 12.5, 12.5, '#ffb81f'), bothDots(35, 50, 8, 8.4, DARK),
    dot(32.2, 46.4, 3.2, 3.2, '#fff'), dot(62.2, 46.4, 3.2, 3.2, '#fff'), bothDots(38, 53.6, 1.4, 1.4, '#fff', 0, 0.75),
    form('M50 52 C54.5 53 57 57 55.5 61.5 C54.5 65.5 52 69 50 71 C48 69 45.5 65.5 44.5 61.5 C43 57 45.5 53 50 52 Z', '#f28a1f'),
  ] },

  frog: { wall: '#f59c93', draw: () => [
    shoulders('#56a83d'), flat('M31 106 C31 90 39 84 50 84 C61 84 69 90 69 106 Z', '#d6eb9b'), chinShadow(),
    bothBalls(29, 31, 15, 15, '#5fb344'),
    form('M50 32 C74 32 90 43 90 58 C90 74 73 83 50 83 C27 83 10 74 10 58 C10 43 26 32 50 32 Z', '#6cc24d'),
    bothBalls(29, 30.5, 10.8, 10.8, '#fffbe6'), bothDots(31, 31.5, 6.8, 7.2, DARK),
    dot(28.6, 28.6, 2.7, 2.7, '#fff'), dot(66.6, 28.6, 2.7, 2.7, '#fff'),
    flat('M21 59 C33 78 67 78 79 59 C67 67 33 67 21 59 Z', '#7a2030'), flat('M38 71 C41 66.5 59 66.5 62 71 C55 74.2 45 74.2 38 71 Z', '#f0727d'),
    line('M19 57.5 C32 68.5 68 68.5 81 57.5', '#2f6a22', 2.4),
    bothDots(45, 49.5, 1.5, 1.9, '#2f6a22', 20), bothDots(18, 65, 5.5, 3.8, '#ffa58f', 0, 0.75),
  ] },

  penguin: { wall: '#a9dcee', draw: () => [
    form('M10 106 C11 84 28 76 50 76 C72 76 89 84 90 106 Z', '#2f3a5c'), form('M30 106 C30 88 38 82 50 82 C62 82 70 88 70 106 Z', '#fffdf8'),
    line('M50 18 C48 12 51 8 55 7 M51 18 C52 13 56 11.5 60 12.5', '#2f3a5c', 4),
    form('M50 15 C70 15 83 29 83 48 C83 68 69 80 50 80 C31 80 17 68 17 48 C17 29 30 15 50 15 Z', '#2f3a5c'),
    form('M50 38 C54 29 62 26 68 29 C76 33 78 46 75 56 C71 69 62 76 50 76 C38 76 29 69 25 56 C22 46 24 33 32 29 C38 26 46 29 50 38 Z', '#fffdf8'),
    bothEyes(37, 47, 5.6), blush(33, 58.5, 5),
    flat('M41 59.5 C45 68 55 68 59 59.5 Z', '#c4551a'),
    form('M38.5 58.5 C42 52.5 46 50.5 50 50.5 C54 50.5 58 52.5 61.5 58.5 C57 63 43 63 38.5 58.5 Z', '#ff9a24'),
    form('M59 86 L72 83 C75 90 76.5 97 77 106 L63 106 Z', '#c22f38'), line('M64 97.5 L75 95', '#ffd9a0', 3.4),
    form('M28 74 C38 82 62 82 72 74 C77 77 78 83.5 74 87 C62 94 38 94 26 87 C22 83.5 23 77 28 74 Z', '#d9404a'),
    line('M36.5 80.5 L35 90 M50 82.5 L50 91.5 M63.5 80.5 L65 90', '#ffd9a0', 3.4),
  ] },

  panda: { wall: '#d9705f', draw: () => [
    shoulders('#2f2a33'), chinShadow(),
    bothBalls(22, 27, 12.5, 12.5, '#2f2a33'),
    form('M50 19 C71 19 85 33 85 51 C85 70 70 81 50 81 C30 81 15 70 15 51 C15 33 29 19 50 19 Z', '#fffaf3'),
    bothDots(33.5, 51, 10.5, 13, '#2f2a33', 32),
    bothDots(35.5, 49.5, 6.6, 6.8, '#fff'), bothDots(36.4, 50, 5, 5.4, '#4a2a1c'),
    dot(34.4, 47.6, 2, 2, '#fff'), dot(61.6, 47.6, 2, 2, '#fff'), blush(25, 67, 5.5),
    ball(50, 60.5, 6.6, 4.6, '#2f2a33'), dot(47.8, 58.8, 2, 1.2, '#fff', -20, 0.8),
    line('M50 64.5 L50 67.5 C48 71 43.5 71.5 41 68.5 M50 67.5 C52 71 56.5 71.5 59 68.5', '#2f2a33', 2.2),
    line('M57 71.5 L78 80', '#4f8f35', 4), form('M74 78 C78 68 88 66 95 69 C92 77 84 82 74 78 Z', '#6fbf4b'), form('M73 79 C80 80 87 87 87 94 C79 94 73 88 73 79 Z', '#5dab3d'),
  ] },

  sheep: { wall: '#7fb6e6', draw: () => [
    ball(24, 94, 17, 14, '#efe7d6'), ball(76, 94, 17, 14, '#efe7d6'), ball(50, 95, 20, 15, '#f4eddf'),
    bothBalls(20, 50, 14, 7, '#6b4a3d', 24), bothDots(20, 51, 8.5, 3.4, '#c98a80', 24),
    ball(31, 38, 14, 13, '#f1e9d8'), ball(69, 38, 14, 13, '#f1e9d8'), ball(33, 24, 13, 12, '#f7f1e4'), ball(67, 24, 13, 12, '#f7f1e4'), ball(50, 18, 14, 12, '#fbf6ec'),
    form('M50 33 C66 33 72 43 71 57 C70 73 62 85 50 85 C38 85 30 73 29 57 C28 43 34 33 50 33 Z', '#7a5647'),
    ball(38, 33, 9.5, 8.5, '#fbf6ec'), ball(62, 33, 9.5, 8.5, '#f7f1e4'), ball(50, 34, 10.5, 9.5, '#fffaf0'),
    bothDots(39, 55, 6.6, 7, '#fffaf0'), bothDots(39.8, 55.6, 4.7, 5.2, DARK), dot(38, 53.2, 1.9, 1.9, '#fff'), dot(58.4, 53.2, 1.9, 1.9, '#fff'),
    dot(50, 74, 11, 8, '#a07a68'), form('M45 69.5 C46 67.6 54 67.6 55 69.5 C55 72 52 74 50 74 C48 74 45 72 45 69.5 Z', '#3a2320'),
    line('M50 74 L50 76 C47.5 80 43 79.5 41 76 M50 76 C52.5 80 57 79.5 59 76', '#3a2320', 2.1),
  ] },

  horse: { wall: '#b9cf8d', draw: () => [
    form('M20 106 C24 84 30 66 34 52 L66 52 C70 66 76 84 80 106 Z', '#a04f24'),
    form('M64 14 C80 20 86 40 84 62 C83 78 90 90 86 106 L70 106 C74 84 68 60 62 40 Z', '#40231a'),
    bothForms('M34 36 C27 28 25.5 17 29 9 C30 6.5 33 7 35 9 C41 15 45 22 45 29 Z', '#a95526'), bothDots(34.5, 21.5, 2.8, 7.5, '#6b2f15', -14),
    form('M50 17 C64 17 72 26 72 41 C72 52 68 58 69 68 C71 84 63 93 50 93 C37 93 29 84 31 68 C32 58 28 52 28 41 C28 26 36 17 50 17 Z', '#b9622f'),
    form('M50 26 C55 32 56 42 54.5 52 C54 58 58 62 58 68 L42 68 C42 62 46 58 45.5 52 C44 42 45 32 50 26 Z', '#fff4e4'),
    form('M50 62 C64 62 71 69 71 78 C71 88 62 94 50 94 C38 94 29 88 29 78 C29 69 36 62 50 62 Z', '#ecc9a8'),
    bothDots(41, 74.5, 3.3, 4.3, '#6b3a28', 22), line('M38 84 C43 89 57 89 62 84', '#6b3a28', 2.4),
    bothEyes(35.5, 47, 6),
    form('M42 12 C50 5 62 8 63 15 C58 18 54 24 49 32 C45 38 37 40 32 38 C37 32 36 20 42 12 Z', '#40231a'), form('M50 11 C58 8 66 14 65 22 C62 28 58 30 55 31 C55 24 53 17 50 11 Z', '#54301f'),
  ] },

  camel: { wall: '#8f7cc8', draw: () => [
    bothForms('M-8 106 C-7 76 2 54 14 53 C27 53 36 78 39 106 Z', '#c08340'),
    bothBalls(9.5, 56, 4.5, 3.6, '#a0642f'), bothBalls(19, 56.5, 4.5, 3.6, '#a0642f'), bothBalls(14.3, 53.5, 5.5, 4.4, '#ab6d36'),
    form('M27 106 C33 90 35 76 36 56 L64 56 C65 76 67 90 73 106 Z', '#cf9350'), form('M35 76 C42 84 58 84 65 76 C65 86 67 94 70 106 L30 106 C33 94 35 86 35 76 Z', '#8a5327'),
    s('g', { transform: 'translate(4.5 2) scale(0.91)' },
      bothBalls(25, 31, 9, 6, '#c98a45', 28), bothDots(25, 31.5, 5, 3, '#8a4f3a', 28),
      form('M50 17 C64 17 71 25 71 37 C71 46 67 50 70 60 L30 60 C33 50 29 46 29 37 C29 25 36 17 50 17 Z', '#dba35a'),
      form('M50 52 C66 52 77 59 77 70 C77 81 66 88 50 88 C34 88 23 81 23 70 C23 59 34 52 50 52 Z', '#efc98c'),
      line('M26 61 C37 56 63 56 74 61', '#d3383f', 5),
      bothForms('M23 62 C27.5 62 29 67 29 76 L18 76 C18 67 19 62 23 62 Z', '#ffc93d'), bothBalls(23.5, 61, 4.6, 4.6, '#d3383f'),
      bothLines('M38.5 67.5 C41 65.5 44 66.5 45 69.5', '#7a4522', 2.8),
      line('M50 70 L50 76 M33 74.5 C37 82.5 46 82 50 76 C54 82 63 82.5 67 74.5', '#7a4522', 2.8),
      bothEyes(37.5, 41, 7), bothForms('M30 38.5 C31 29.5 44 29.5 45 38.5 C41.5 33.8 34 33.8 30 38.5 Z', '#c98a45'),
      bothLines('M30 38.5 C34 33.5 41.5 33.5 45 38.5 M30.5 38 L25.5 37.5 M32.5 36 L28 32.5', '#5a3018', 2.2),
      ball(38, 17, 8, 7.5, '#8a5327'), ball(62, 17, 8, 7.5, '#8a5327'), ball(50, 13, 10, 9, '#9c6130'), ball(50, 21, 8, 6.5, '#8a5327')),
  ] },
};

/** The animals a student can pick, in the order they are shown. */
export const AVATARS = Object.keys(ANIMALS).map(id => ({ id, name: N.animals[id] }));

/** A round animal portrait. It is decoration: put the name in the button's aria-label. */
export function avatar(id, { size = 96 } = {}) {
  openPaintBox();
  const { wall, draw } = ANIMALS[id];
  return s('svg', { class: 'avatar', viewBox: '0 0 100 100', width: size, height: size, 'aria-hidden': 'true' },
    s('g', { 'clip-path': 'url(#round-frame)' }, ball(50, 50, 50, 50, wall), draw()));
}

// ---------------------------------------------------------------- the password pictures

/** A thick wooden shape: the same outline lower down in a darker colour makes the side edge. */
const block = (d, face, side) => [s('g', { transform: 'translate(0 6)' }, flat(d, side)), form(d, face)];

const STAR = 'M46.2 9.5 C47.7 6.2 52.3 6.2 53.8 9.5 L62.7 29.4 C63.3 30.8 64.6 31.7 66 31.9 L87.6 34.2 C91.2 34.6 92.6 39.1 89.9 41.5 L73.7 56 C72.6 57 72.1 58.5 72.4 59.9 L77 81.2 C77.8 84.7 74 87.5 70.9 85.7 L52.1 74.8 C50.8 74 49.2 74 47.9 74.8 L29.1 85.7 C26 87.5 22.2 84.7 23 81.2 L27.6 59.9 C27.9 58.5 27.4 57 26.3 56 L10.1 41.5 C7.4 39.1 8.8 34.6 12.4 34.2 L34 31.9 C35.4 31.7 36.7 30.8 37.3 29.4 Z';

const THINGS = {
  star: { draw: () => block(STAR, '#ffc928', '#c98500') },

  sun: { draw: () => [
    [0, 45, 90, 135, 180, 225, 270, 315].map(turn =>
      s('g', { transform: `rotate(${turn} 50 47)` }, flat('M41.5 21 L48 6.5 C48.9 4.5 51.1 4.5 52 6.5 L58.5 21 Z', '#ffb300'))),
    dot(50, 52, 25, 25, '#c65a00'), ball(50, 47, 25, 25, '#ff8f1f'),
  ] },

  moon: { draw: () => [
    block('M58 7 C61.5 6.2 63.5 10 61 12.5 C46 26 47 56 74 65 C78 66.3 78.3 71 75 73.2 C50 90 14 75 14 45 C14 24 34 10.5 58 7 Z', '#d5dcfa', '#7f8ac4'),
    dot(29, 40, 5, 5.5, '#a9b4e6'), dot(38, 62, 6.5, 6, '#a9b4e6'), dot(40, 27, 3.2, 3.2, '#a9b4e6'),
  ] },

  fish: { draw: () => [
    block('M66 47 C76 40 82 27 90 25 C94 24 96 28 94.5 32 C91 42 91 52 94.5 62 C96 66 94 70 90 69 C82 67 76 54 66 47 Z', '#0f8f9e', '#07606b'),
    form('M34 26 C42 12 58 12 64 20 C66 23 62 27 60 32 Z', '#0f8f9e'),
    block('M5 48 C10 32 25 22 42 22 C60 22 74 36 78 47 C74 58 60 73 42 73 C25 73 10 64 5 48 Z', '#1fbac4', '#07606b'),
    line('M44 26 C51 38 51 57 44 69 M58 31 C63 41 63 54 58 64', '#d9fbf6', 5),
    dot(24, 42, 7, 7, '#fff'), dot(23, 42.5, 4.2, 4.6, DARK), dot(21.6, 40.6, 1.7, 1.7, '#fff'), line('M8 55 C12 58 16 58 19 55.5', '#07606b', 2.6),
  ] },

  flower: { draw: () => [
    line('M50 50 L50 91', '#2f7d32', 8), form('M50 84 C40 84 27 78 24 66 C38 63 50 70 50 84 Z', '#4fae46'), form('M50 88 C60 88 73 82 76 70 C62 67 50 74 50 88 Z', '#3f9a3a'),
    [0, 60, 120, 180, 240, 300].map(turn => {
      const angle = turn * Math.PI / 180;
      return ball(50 + 18 * Math.sin(angle), 34 - 18 * Math.cos(angle), 12.5, 12.5, '#f2609f');
    }),
    ball(50, 34, 11, 11, '#ffd23c'),
  ] },

  apple: { draw: () => [
    block('M50 30 C58 22 74 21 83 32 C93 45 87 68 74 81 C66 89 58 87 50 84 C42 87 34 89 26 81 C13 68 7 45 17 32 C26 21 42 22 50 30 Z', '#e4382f', '#8f1717'),
    dot(50, 30.5, 11, 4, '#8f1717', 0, 0.55), line('M50 31 C50 23 51 16 55 10', '#6b3d1e', 6), form('M55 22 C58 10 72 5 84 9 C81 21 68 27 55 22 Z', '#5cb544'),
    dot(28, 43, 4.5, 8, '#fff', 25, 0.55),
  ] },

  car: { draw: () => [
    block('M6 62 C5 53 9 49 17 47 L25 45 C30 33 36 24 45 23 L60 23 C70 23 76 33 81 45 C91 47 95 51 95 60 L95 68 C95 71 93 72 91 72 L10 72 C8 72 6 71 6 68 Z', '#2f74dd', '#163f86'),
    form('M33 45 C36 36 40 31 46 31 L51 31 L51 45 Z', '#d8f1fb'), form('M57 31 L60 31 C66 31 70 38 73 45 L57 45 Z', '#d8f1fb'),
    dot(10, 57, 4, 4.5, '#ffd23c'), line('M54 52 L60 52', '#163f86', 3),
    [27, 74].map(x => [ball(x, 76, 13, 13, '#2c2a33'), ball(x, 76, 6, 6, '#e9e4da')]),
  ] },

  house: { draw: () => [
    form('M66 12 L78 12 L78 40 L66 32 Z', '#b0713c'),
    block('M17 42 L83 42 L83 85 C83 87 82 88 80 88 L20 88 C18 88 17 87 17 85 Z', '#fbe6bd', '#b98a4d'),
    block('M46 11 C48.5 9 51.5 9 54 11 L93 43 C96.5 46 94.5 51 90 51 L10 51 C5.5 51 3.5 46 7 43 Z', '#8d5bd1', '#54308c'),
    form('M42 88 L42 70 C42 60 60 60 60 70 L60 88 Z', '#a5622a'), dot(55.5, 77, 1.8, 1.8, '#ffd23c'),
    [24, 65].map(x => form(`M${x} 64 L${x + 12} 64 L${x + 12} 76 L${x} 76 Z`, '#8ad2ee')),
  ] },

  tree: { draw: () => [
    form('M42 74 L58 74 L60 93 C60 95 40 95 40 93 Z', '#96592b'),
    block('M50 38 L80 70 C83 74 81 78 76 78 L24 78 C19 78 17 74 20 70 Z', '#2f9a48', '#175f2b'),
    block('M50 22 L74 50 C77 54 75 57.5 71 57.5 L29 57.5 C25 57.5 23 54 26 50 Z', '#37a850', '#175f2b'),
    block('M47 7 C48.5 5 51.5 5 53 7 L68 30 C70 34 68.5 37 65 37 L35 37 C31.5 37 30 34 32 30 Z', '#45b85c', '#175f2b'),
  ] },
};

/** The nine pictures a password is made of. */
export const PICTURES = Object.keys(THINGS).map(id => ({ id, name: N.pictures[id] }));

/** One password picture, on a see-through background. */
export function picture(id, { size = 72 } = {}) {
  openPaintBox();
  return s('svg', { class: 'picture', viewBox: '0 0 100 100', width: size, height: size, 'aria-hidden': 'true' }, THINGS[id].draw());
}

// ---------------------------------------------------------------- the icons

// Icons use a 24 x 24 grid and one pen: round ends, the same thickness, in the text colour around them.
// `fill` is the part that is also filled in.
const SPEAKER = 'M4 9.5 H7.2 L12 5.3 V18.7 L7.2 14.5 H4 Z';
const SMALL_STAR = 'M12 3.4 L14.6 8.9 L20.7 9.7 L16.3 13.9 L17.4 20 L12 17 L6.6 20 L7.7 13.9 L3.3 9.7 L9.4 8.9 Z';

const SMALL_SUN = 'M7.2 12 A4.8 4.8 0 1 1 16.8 12 A4.8 4.8 0 1 1 7.2 12 Z';
const RAYS = 'M12 1.8 V4.2 M12 19.8 V22.2 M1.8 12 H4.2 M19.8 12 H22.2 M4.8 4.8 L6.5 6.5 M17.5 17.5 L19.2 19.2 M4.8 19.2 L6.5 17.5 M17.5 6.5 L19.2 4.8';

const ICONS = {
  tick: { line: 'M4.8 12.8 L9.9 17.9 L19.4 6.8' },
  star: { fill: SMALL_STAR },
  'star-empty': { line: SMALL_STAR },
  sun: { fill: SMALL_SUN, line: RAYS }, // a practice day
  'sun-empty': { line: `${SMALL_SUN} ${RAYS}` },
  back: { line: 'M19.5 12 H5 M11 5.5 L4.5 12 L11 18.5' },
  again: { line: 'M19 12.5 A7.2 7.2 0 1 1 16.4 6.6 L18.8 8.8 M19.2 3.6 V9.2 H13.6' },
  play: { fill: 'M8 5.2 V18.8 L19 12 Z' },
  sound: { fill: SPEAKER, line: 'M15.6 9.3 A4 4 0 0 1 15.6 14.7 M18.3 6.5 A8 8 0 0 1 18.3 17.5' },
  mute: { fill: SPEAKER, line: 'M16 9.5 L21 14.5 M21 9.5 L16 14.5' },
  mic: { fill: 'M9.2 6.3 A2.8 2.8 0 0 1 14.8 6.3 V11 A2.8 2.8 0 0 1 9.2 11 Z', line: 'M5.5 11 A6.5 6.5 0 0 0 18.5 11 M12 17.5 V21 M8.5 21 H15.5' },
  cable: { fill: 'M7 8.5 H17 V13 A3 3 0 0 1 14 16 H10 A3 3 0 0 1 7 13 Z', line: 'M9 8.5 V3 H15 V8.5 M12 16 V18 A3 3 0 0 0 18 18 A2 2 0 0 1 21 17' },
  bluetooth: { line: 'M6.5 7.5 L17.5 16.5 L12 21 V3 L17.5 7.5 L6.5 16.5' },
  touch: { line: 'M9 14 V6.8 A1.8 1.8 0 0 1 12.6 6.8 V11.5 L17 12.3 A2.5 2.5 0 0 1 19 15.2 L18.4 18.8 A2.8 2.8 0 0 1 15.6 21.2 H12.3 A3.2 3.2 0 0 1 9.7 19.9 L5.9 15 A1.7 1.7 0 0 1 8.4 12.8 L9 13.4 M5.5 7.5 A5.3 5.3 0 0 1 16.1 7.5' },
  lock: { fill: 'M5.5 11 H18.5 V20 H5.5 Z', line: 'M8 11 V7.5 A4 4 0 0 1 16 7.5 V11' },
  teacher: { fill: 'M12 2.8 L21 6.5 L12 10.2 L3 6.5 Z', line: 'M7.5 8.8 V11 A4.5 4.5 0 0 0 16.5 11 V8.8 M21 6.5 V11.5 M4 21 A8 5 0 0 1 20 21' },
  trophy: { fill: 'M7.2 3.5 H16.8 V9.5 A4.8 4.8 0 0 1 7.2 9.5 Z', line: 'M7.2 5.5 H3.5 A4 4 0 0 0 7.5 10.5 M16.8 5.5 H20.5 A4 4 0 0 1 16.5 10.5 M12 14.5 V18 M8 20.5 H16 M9.5 20.5 A2.5 2.5 0 0 1 14.5 20.5' },
  plus: { line: 'M12 4.5 V19.5 M4.5 12 H19.5' },
  trash: { line: 'M4 6.5 H20 M9 6.5 V4 H15 V6.5 M6 6.5 L7 20.5 H17 L18 6.5 M10.2 10.5 V16.5 M13.8 10.5 V16.5' },
  key: { line: 'M3.5 15.5 A4.5 4.5 0 1 1 12.5 15.5 A4.5 4.5 0 1 1 3.5 15.5 M11.3 12.3 L20 3.8 M16.3 7.5 L19.3 10.5' },
  close: { line: 'M6 6 L18 18 M18 6 L6 18' },
  up: { line: 'M12 19.5 V5 M5.5 11 L12 4.5 L18.5 11' },
  down: { line: 'M12 4.5 V19 M5.5 13 L12 19.5 L18.5 13' },
  wave: { line: 'M3.5 10.5 V13.5 M7.75 7.5 V16.5 M12 4 V20 M16.25 7.5 V16.5 M20.5 10.5 V13.5' },
  crown: { fill: 'M4.5 18 L3 7.5 L8.2 11.5 L12 5 L15.8 11.5 L21 7.5 L19.5 18 Z' },
  letter: { line: 'M3.5 5.8 H20.5 V18.4 H3.5 Z M4.2 6.6 L12 13 L19.8 6.6' },
  share: { fill: 'M3.6 12 a2.4 2.4 0 1 1 4.8 0 a2.4 2.4 0 1 1 -4.8 0 M15.6 5.5 a2.4 2.4 0 1 1 4.8 0 a2.4 2.4 0 1 1 -4.8 0 M15.6 18.5 a2.4 2.4 0 1 1 4.8 0 a2.4 2.4 0 1 1 -4.8 0', line: 'M6 12 L18 5.5 M6 12 L18 18.5' },
  copy: { line: 'M9 8.5 H20 V20.5 H9 Z M15.5 8 V3.5 H4 V15.5 H8.5' },
};

/** Which icon belongs to which way of playing. */
export const INPUT_ICON = { screen: 'touch', midi: 'cable', bluetooth: 'bluetooth', mic: 'mic' };

/** A small one-colour sign. It takes the colour of the text around it. */
export function icon(name, { size = 24 } = {}) {
  const { fill, line: strokes } = ICONS[name];
  return s('svg', {
    class: `icon icon-${name}`, viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true',
    fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  }, fill && s('path', { d: fill, fill: 'currentColor' }), strokes && s('path', { d: strokes }));
}
