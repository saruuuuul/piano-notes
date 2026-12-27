// The teacher area. This file only decides which page to show. Each page has its own file:
//   teacher                    the class list                                    teacher/class.js
//   teacher { adding: true }   add a student, then show the secret pictures     teacher/add.js
//   teacher { studentId }      one student: what to practise, and the account   teacher/student.js
// What the pages share is in teacher/parts.js.

import { addPage } from './teacher/add.js';
import { classPage } from './teacher/class.js';
import { studentPage } from './teacher/student.js';

export default async function teacher(ctx, { studentId, adding = false } = {}) {
  if (!ctx.teacherOk) {
    ctx.go('gate');
    return {}; // app.js never shows this one, because the gate was asked for after it
  }
  const students = await ctx.store.listStudents();
  if (adding) return { el: addPage(ctx, students) };

  const student = students.find(one => one.id === studentId);
  if (!student) return { el: classPage(ctx, students, await ctx.store.listRounds()) };
  return { el: studentPage(ctx, student, await ctx.store.listRounds(studentId)) };
}
