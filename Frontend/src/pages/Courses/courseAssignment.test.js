import assert from "node:assert/strict";
import test from "node:test";

import {
  getCourseAssignmentFields,
  getCourseTeacherSelection,
  normalizeAssignableTeachers,
} from "./courseAssignment.js";

test("normalizes the active approved Teacher list with database IDs", () => {
  const teachers = normalizeAssignableTeachers({
    teachers: [
      {
        id: 8,
        full_name: "Amina Teacher",
        email: "amina@example.edu",
        status: "active",
      },
      {
        id: 9,
        full_name: "Inactive Teacher",
        email: "inactive@example.edu",
        status: "inactive",
      },
    ],
  });

  assert.deepEqual(teachers.map((teacher) => teacher.id), [8]);
});

test("assignment payload uses the selected Teacher ID and synchronized details", () => {
  const teacher = {
    id: 8,
    full_name: "Amina Teacher",
    email: "amina@example.edu",
    status: "active",
  };

  assert.deepEqual(getCourseAssignmentFields("8", [teacher]), {
    assigned_teacher_id: 8,
    instructor_name: "Amina Teacher",
    instructor_email: "amina@example.edu",
  });
});

test("clearing assignment sends null and clears the instructor details", () => {
  assert.deepEqual(getCourseAssignmentFields("", []), {
    assigned_teacher_id: null,
    instructor_name: "",
    instructor_email: "",
  });
});

test("editing a Course preselects its existing Teacher assignment", () => {
  assert.equal(getCourseTeacherSelection({ assigned_teacher_id: 8 }), "8");
  assert.equal(getCourseTeacherSelection({ assigned_teacher_id: null }), "");
});

test("rejects IDs that are not in the active Teacher options", () => {
  assert.throws(
    () => getCourseAssignmentFields("999", []),
    /Select an active, approved teacher/
  );
});
