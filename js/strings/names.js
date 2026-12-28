// The names of things: animals, password pictures, levels, colours and notes, in the chosen language.
import { pick } from './language.js';
import en from './en/names.js';
import mn from './mn/names.js';

export const N = pick({ mn, en });
