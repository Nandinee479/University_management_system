export function normalizeAssignableTeachers(data) {
  if (!data || !Array.isArray(data.teachers)) {
    throw new Error("The server returned an invalid teacher list.");
  }

  return data.teachers.filter(
    (teacher) =>
      Number.isInteger(teacher.id) &&
      teacher.id > 0 &&
      typeof teacher.full_name === "string" &&
      teacher.full_name.trim() &&
      typeof teacher.email === "string" &&
      teacher.status === "active"
  );
}

export function getCourseAssignmentFields(teacherId, teachers) {
  if (teacherId === "") {
    return {
      assigned_teacher_id: null,
      instructor_name: "",
      instructor_email: "",
    };
  }

  const parsedId = Number(teacherId);
  const teacher = teachers.find((item) => item.id === parsedId);
  if (!Number.isInteger(parsedId) || !teacher) {
    throw new Error("Select an active, approved teacher or clear the assignment.");
  }

  return {
    assigned_teacher_id: parsedId,
    instructor_name: teacher.full_name,
    instructor_email: teacher.email,
  };
}

export function getCourseTeacherSelection(course) {
  return course.assigned_teacher_id == null
    ? ""
    : String(course.assigned_teacher_id);
}
