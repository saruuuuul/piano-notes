// Which language does the app speak? It starts in Mongolian, and the choice is remembered.
//
// Changing the language loads the page again. That is the simplest way that cannot go wrong: every
// file reads its words once, when the app starts, and never has to think about them again.
//
// To add a language: copy the folder en/, translate the three files, and add it to LANGUAGES
// and to student.js, teacher.js and names.js in this folder.

const KEY = 'piano-notes-language';

/** Every language with its own name for itself. The first one is used until somebody chooses. */
export const LANGUAGES = { mn: 'Монгол', en: 'English' };

function savedChoice() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // no storage here, for example in a private window or in the tests
  }
}

const saved = savedChoice();
export const language = Object.hasOwn(LANGUAGES, saved ?? '') ? saved : Object.keys(LANGUAGES)[0];

/** Remember the language and start again with it. */
export function setLanguage(code) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    return; // it cannot be remembered, so loading again would change nothing
  }
  location.reload();
}

/** Take the words of the chosen language: pick({ mn, en }) */
export const pick = words => words[language];
