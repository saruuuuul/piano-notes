// The teacher area. This file only decides which page to show. Each page has its own file:
//   teacher                    the class list and what belongs to the whole class   teacher/class.js
//   teacher { adding: true }   add a student, then show the secret pictures         teacher/add.js
//   teacher { studentId }      one student: what to practise, and the account       teacher/student.js
// What the pages share is in teacher/parts.js. `news` is a sentence to show at the top: "it worked".
// One more page is opened by js/screens/letter.js: teacher/results.js, when results come by link.

import { addPage } from './teacher/add.js';
import { classPage } from './teacher/class.js';
import { studentPage } from './teacher/student.js';

export default async function teacher(ctx, { studentId, adding = false, news } = {}) {
  if (!ctx.teacherOk) {
    ctx.go('gate');
    return {}; // app.js never shows this one, because the gate was asked for after it
  }
  const { store } = ctx;
  const students = await store.listStudents();
  if (adding) return { el: addPage(ctx, students) };

  const student = students.find(one => one.id === studentId);
  if (student) return { el: studentPage(ctx, student, await store.listRounds(studentId), news) };

  const [rounds, settings] = await Promise.all([store.listRounds(), store.getSettings()]);
  return { el: classPage(ctx, { students, rounds, settings, news }) };
}
