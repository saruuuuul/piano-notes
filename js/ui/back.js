import { h } from './dom.js';
import { icon } from './pictures.js';

/**
 * The round button at the top left that goes back. It is the same on every screen.
 * The mark `data-back` lets app.js find it: the Back button of an Android phone presses this one.
 * @param {string} label what a screen reader says
 * @param {() => void} goBack
 */
export const backButton = (label, goBack) =>
  h('button', { class: 'round-btn', type: 'button', 'data-back': true, 'aria-label': label, onclick: goBack }, icon('back', { size: 28 }));
