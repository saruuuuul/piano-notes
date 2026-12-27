// A tiny helper for building the page, so the app needs no framework.
//
//   h('button', { class: 'big', onclick: save }, 'Save')
//
// makes <button class="big">Save</button> and wires up the click.
// Text always goes in as text, never as HTML, so a student named "<b>Bob" cannot break the page.

const SVG_NS = 'http://www.w3.org/2000/svg';

function fill(el, props, children) {
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style' && typeof value === 'object') {
      for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    } else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

/** Make an HTML element. */
export const h = (tag, props, ...children) => fill(document.createElement(tag), props, children);

/** Make an SVG element. SVG needs its own namespace, otherwise the browser draws nothing. */
export const s = (tag, props, ...children) => fill(document.createElementNS(SVG_NS, tag), props, children);
