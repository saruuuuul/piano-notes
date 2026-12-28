// The words on the student's screens, in the chosen language.
import { pick } from './language.js';
import en from './en/student.js';
import mn from './mn/student.js';

export const T = pick({ mn, en });
