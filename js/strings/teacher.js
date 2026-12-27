// The words on the teacher's screens and on "how do you play?", in the chosen language.
import { pick } from './language.js';
import en from './en/teacher.js';
import mn from './mn/teacher.js';

export const T = pick({ mn, en });
