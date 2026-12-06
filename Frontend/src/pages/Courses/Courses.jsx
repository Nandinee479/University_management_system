import { useEffect, useRef, useState } from "react";
import "./Courses.css";
import {
  getCourseAssignmentFields,
  getCourseTeacherSelection,
  normalizeAssignableTeachers,
} from "./courseAssignment.js";

const emptyForm = {
  code: "",
  name: "",
  description: "",
  departmentId: "",
  credits: "3",
  semester: "1",
  assignedTeacherId: "",
  assignedTeacherLabel: "",
  assignedTeacherEmail: "",
};

const semesterOptions = [1, 2, 3, 4, 5, 6, 7, 8];

async function readApiResponse(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(`Request failed (HTTP ${response.status}).`);
    }
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      data?.error ||
        data?.message ||
        `Request failed (HTTP ${response.status}).`
    );
  }

  return data;
}

function mapCourse(course) {
  return {
    id: course.id,
    code: course.course_code,
    name: course.title,
    description: course.description || "",
    department: course.department_name || "",
    departmentCode: course.department_code || "",
    departmentId: course.department_id,
    credits: course.credits,
    semester: `Sem ${course.semester}`,
    semesterValue: course.semester,
    assigned: course.instructor_name || "",
    assignedTeacherId: getCourseTeacherSelection(course),
    assignedTeacherLabel: course.instructor_name || "",
    assignedTeacherEmail: course.instructor_email || "",
  };
}

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("csrftoken="));

  return csrfCookie
    ? decodeURIComponent(csrfCookie.slice("csrftoken=".length))
    : "";
}

function Courses() {
  const [courses, setCourses] = useState([]);
  const [totalCourses, setTotalCourses] = useState(0);
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(true);
  const [departmentsError, setDepartmentsError] = useState("");
  const [departmentRetry, setDepartmentRetry] = useState(0);
  const [teachers, setTeachers] = useState([]);
  const [teachersLoading, setTeachersLoading] = useState(true);
  const [teachersError, setTeachersError] = useState("");
  const [teacherRetry, setTeacherRetry] = useState(0);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [semesterFilter, setSemesterFilter] = useState("All");
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [modalMode, setModalMode] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [detailsId, setDetailsId] = useState(null);
  const [courseDetails, setCourseDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [detailsRetry, setDetailsRetry] = useState(0);
  const [studentManagerOpen, setStudentManagerOpen] = useState(false);
  const [courseRoster, setCourseRoster] = useState([]);
  const [courseRosterLoading, setCourseRosterLoading] = useState(false);
  const [courseRosterError, setCourseRosterError] = useState("");
  const [courseRosterRetry, setCourseRosterRetry] = useState(0);
  const [availableStudents, setAvailableStudents] = useState([]);
  const [availableStudentsLoading, setAvailableStudentsLoading] = useState(false);
  const [availableStudentsError, setAvailableStudentsError] = useState("");
  const [availableStudentsRetry, setAvailableStudentsRetry] = useState(0);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [isAssigningStudents, setIsAssigningStudents] = useState(false);
  const [removingStudentId, setRemovingStudentId] = useState("");
  const [studentActionMessage, setStudentActionMessage] = useState("");
  const [studentActionError, setStudentActionError] = useState("");
  const courseRequestId = useRef(0);

  const activeDepartments = departments.filter(
    (department) => department.status === "active"
  );
  const currentlyAssignedTeacherUnavailable =
    form.assignedTeacherId &&
    !teachers.some((teacher) => teacher.id === Number(form.assignedTeacherId));
  const departmentCount = departments.length;
  const semesterFilterOptions = [
    ...new Set([
      ...semesterOptions,
      ...courses.map((course) => course.semesterValue),
      Number(semesterFilter),
    ]),
  ]
    .filter((semester) => Number.isInteger(semester) && semester > 0)
    .sort((first, second) => first - second);
  const formSemesterOptions = [
    ...new Set([...semesterOptions, Number(form.semester)]),
  ]
    .filter((semester) => Number.isInteger(semester) && semester > 0)
    .sort((first, second) => first - second);

  useEffect(() => {
    const controller = new AbortController();
    setDepartmentsLoading(true);
    setDepartmentsError("");

    async function loadDepartments() {
      try {
        const response = await fetch("/admin/departments/", {
          credentials: "include",
          signal: controller.signal,
        });
        const data = await readApiResponse(response);
        if (!data || !Array.isArray(data.departments)) {
          throw new Error("The server returned an invalid department list.");
        }

        if (!controller.signal.aborted) {
          setDepartments(data.departments);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setDepartmentsError(error.message || "Unable to load departments.");
          setDepartments([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setDepartmentsLoading(false);
        }
      }
    }

    loadDepartments();
    return () => controller.abort();
  }, [departmentRetry]);

  useEffect(() => {
    const controller = new AbortController();
    setTeachersLoading(true);
    setTeachersError("");

    async function loadTeachers() {
      try {
        const response = await fetch(
          "/admin/teachers/search/?status=active&assignable=true",
          {
            credentials: "include",
            signal: controller.signal,
          }
        );
        const data = await readApiResponse(response);
        const availableTeachers = normalizeAssignableTeachers(data);
        if (!controller.signal.aborted) {
          setTeachers(availableTeachers);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setTeachersError(error.message || "Unable to load active teachers.");
          setTeachers([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setTeachersLoading(false);
        }
      }
    }

    loadTeachers();
    return () => controller.abort();
  }, [teacherRetry]);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++courseRequestId.current;
    const params = new URLSearchParams();
    const normalizedSearch = search.trim();

    if (normalizedSearch) {
      params.set("search", normalizedSearch);
    }
    if (departmentFilter !== "All") {
      params.set("department", departmentFilter);
    }
    if (semesterFilter !== "All") {
      params.set("semester", semesterFilter);
    }

    const hasFilters = Boolean(
      normalizedSearch ||
        departmentFilter !== "All" ||
        semesterFilter !== "All"
    );
    const endpoint = hasFilters
      ? `/admin/courses/search/?${params.toString()}`
      : "/admin/courses/";

    setCoursesLoading(true);
    setCoursesError("");

    async function loadCourses() {
      try {
        const response = await fetch(endpoint, {
          credentials: "include",
          signal: controller.signal,
        });
        const data = await readApiResponse(response);
        if (!data || !Array.isArray(data.courses)) {
          throw new Error("The server returned an invalid course list.");
        }

        if (requestId === courseRequestId.current) {
          setCourses(data.courses.map(mapCourse));
          setTotalCourses(
            Number.isInteger(data.total_courses)
              ? data.total_courses
              : data.courses.length
          );
        }
      } catch (error) {
        if (
          error.name !== "AbortError" &&
          requestId === courseRequestId.current
        ) {
          setCoursesError(error.message || "Unable to load courses.");
        }
      } finally {
        if (requestId === courseRequestId.current) {
          setCoursesLoading(false);
        }
      }
    }

    const timeout = window.setTimeout(loadCourses, hasFilters ? 300 : 0);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
      if (requestId === courseRequestId.current) {
        courseRequestId.current += 1;
      }
    };
  }, [search, departmentFilter, semesterFilter, refreshKey]);

  useEffect(() => {
    if (detailsId === null) {
      return undefined;
    }

    const controller = new AbortController();
    setDetailsLoading(true);
    setDetailsError("");
    setCourseDetails(null);

    async function loadDetails() {
      try {
        const response = await fetch(`/admin/courses/${detailsId}/`, {
          credentials: "include",
          signal: controller.signal,
        });
        const data = await readApiResponse(response);
        if (
          !data?.course ||
          typeof data.course !== "object" ||
          Array.isArray(data.course)
        ) {
          throw new Error("The server returned invalid course details.");
        }
        if (!controller.signal.aborted) {
          setCourseDetails(data.course);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setDetailsError(error.message || "Unable to load course details.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setDetailsLoading(false);
        }
      }
    }

    loadDetails();
    return () => controller.abort();
  }, [detailsId, detailsRetry]);

  useEffect(() => {
    if (detailsId === null || !studentManagerOpen) {
      return undefined;
    }

    const controller = new AbortController();

    async function loadCourseRoster() {
      try {
        const response = await fetch(
          `/admin/courses/${detailsId}/students/`,
          {
            credentials: "include",
            signal: controller.signal,
          }
        );
        const data = await readApiResponse(response);
        if (data?.success !== true || !Array.isArray(data.students)) {
          throw new Error("The server returned an invalid course roster.");
        }
        if (!controller.signal.aborted) {
          setCourseRoster(data.students);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setCourseRosterError(error.message || "Unable to load enrolled students.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setCourseRosterLoading(false);
        }
      }
    }

    loadCourseRoster();
    return () => controller.abort();
  }, [detailsId, studentManagerOpen, courseRosterRetry]);

  useEffect(() => {
    if (detailsId === null || !studentManagerOpen) {
      return undefined;
    }

    const controller = new AbortController();

    async function loadAvailableStudents() {
      try {
        const response = await fetch("/student/", {
          credentials: "include",
          signal: controller.signal,
        });
        const data = await readApiResponse(response);
        if (!Array.isArray(data)) {
          throw new Error("The server returned an invalid student list.");
        }
        if (!controller.signal.aborted) {
          setAvailableStudents(data);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setAvailableStudentsError(error.message || "Unable to load students.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setAvailableStudentsLoading(false);
        }
      }
    }

    loadAvailableStudents();
    return () => controller.abort();
  }, [detailsId, studentManagerOpen, availableStudentsRetry]);

  function openAddModal() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setFormError("");
    setModalMode("add");
  }

  function openEditModal(course) {
    setEditingId(course.id);
    setForm({
      code: course.code,
      name: course.name,
      description: course.description,
      departmentId: String(course.departmentId),
      credits: String(course.credits),
      semester: String(course.semesterValue),
      assigned: course.assigned,
      assignedTeacherId: course.assignedTeacherId,
      assignedTeacherLabel: course.assigned,
      assignedTeacherEmail: course.assignedTeacherEmail,
    });
    setFormError("");
    setModalMode("edit");
  }

  function closeFormModal() {
    if (!isSaving) {
      setModalMode(null);
      setEditingId(null);
      setFormError("");
    }
  }

  function updateForm(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    setFormError("");
    const credits = Number(form.credits);
    const semester = Number(form.semester);
    const departmentId = Number(form.departmentId);

    if (
      !form.code.trim() ||
      !form.name.trim() ||
      !form.departmentId
    ) {
      setFormError("Complete all required fields before saving.");
      return;
    }
    if (!Number.isInteger(credits) || credits <= 0) {
      setFormError("Credits must be a positive whole number.");
      return;
    }
    if (!Number.isInteger(semester) || semester <= 0) {
      setFormError("Semester must be a positive whole number.");
      return;
    }
    if (
      !activeDepartments.some((department) => department.id === departmentId)
    ) {
      setFormError("Select an active department.");
      return;
    }

    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setFormError("Security token unavailable. Refresh the page and try again.");
      return;
    }

    let assignmentFields;
    try {
      assignmentFields = getCourseAssignmentFields(
        form.assignedTeacherId,
        teachers
      );
    } catch (error) {
      setFormError(error.message);
      return;
    }

    const payload = {
      course_code: form.code.trim(),
      title: form.name.trim(),
      credits,
      semester,
      department_id: departmentId,
      description: form.description.trim(),
      ...assignmentFields,
    };

    setIsSaving(true);
    try {
      const response = await fetch(
        modalMode === "edit"
          ? `/admin/courses/${editingId}/update/`
          : "/admin/courses/create/",
        {
          method: modalMode === "edit" ? "PUT" : "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken,
          },
          body: JSON.stringify(payload),
        }
      );
      const data = await readApiResponse(response);
      if (data.success !== true) {
        throw new Error(data.error || "Unable to save course.");
      }

      setModalMode(null);
      setEditingId(null);
      setRefreshKey((previous) => previous + 1);
    } catch (error) {
      setFormError(error.message || "Unable to save course.");
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteCourse(course) {
    if (deletingId !== null) {
      return;
    }

    const confirmed = window.confirm(
      `Delete ${course.code} — ${course.name}? This also permanently deletes its related class schedules and student enrollment records.`
    );
    if (!confirmed) {
      return;
    }

    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setActionError("Security token unavailable. Refresh the page and try again.");
      return;
    }

    setDeletingId(course.id);
    setActionError("");
    try {
      const response = await fetch(
        `/admin/courses/${course.id}/delete/`,
        {
          method: "DELETE",
          credentials: "include",
          headers: { "X-CSRFToken": csrfToken },
        }
      );
      const data = await readApiResponse(response);
      if (data.success !== true) {
        throw new Error(data.error || "Unable to delete course.");
      }
      setRefreshKey((previous) => previous + 1);
    } catch (error) {
      setActionError(error.message || "Unable to delete course.");
    } finally {
      setDeletingId(null);
    }
  }

  function closeDetailsModal() {
    setStudentManagerOpen(false);
    setDetailsId(null);
  }

  function toggleStudentManager() {
    setStudentActionError("");
    setStudentActionMessage("");
    setSelectedStudentIds([]);
    const shouldOpen = !studentManagerOpen;
    if (shouldOpen) {
      setCourseRosterLoading(true);
      setCourseRosterError("");
      setAvailableStudentsLoading(true);
      setAvailableStudentsError("");
    }
    setStudentManagerOpen(shouldOpen);
  }

  function toggleStudentSelection(studentId) {
    setSelectedStudentIds((selectedIds) =>
      selectedIds.includes(studentId)
        ? selectedIds.filter((id) => id !== studentId)
        : [...selectedIds, studentId]
    );
  }

  async function assignSelectedStudents() {
    if (!detailsId || !selectedStudentIds.length || isAssigningStudents) {
      return;
    }

    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setStudentActionError(
        "Security token unavailable. Refresh the page and try again."
      );
      return;
    }

    setIsAssigningStudents(true);
    setStudentActionError("");
    setStudentActionMessage("");
    try {
      const response = await fetch(
        `/admin/courses/${detailsId}/students/`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken,
          },
          body: JSON.stringify({ student_ids: selectedStudentIds }),
        }
      );
      const data = await readApiResponse(response);
      if (
        data?.success !== true ||
        !Array.isArray(data.assigned_student_ids) ||
        !Array.isArray(data.already_enrolled_student_ids)
      ) {
        throw new Error("The server returned an invalid assignment response.");
      }

      const messages = [];
      if (data.assigned_student_ids.length) {
        messages.push(
          `Assigned ${data.assigned_student_ids.length} student(s).`
        );
      }
      if (data.already_enrolled_student_ids.length) {
        messages.push(
          `Already enrolled: ${data.already_enrolled_student_ids.join(", ")}.`
        );
      }
      setStudentActionMessage(
        messages.length ? messages.join(" ") : "No roster changes were needed."
      );
      setSelectedStudentIds([]);
      setCourseRosterRetry((previous) => previous + 1);
    } catch (error) {
      setStudentActionError(error.message || "Unable to assign students.");
    } finally {
      setIsAssigningStudents(false);
    }
  }

  async function removeStudentFromCourse(student) {
    if (!detailsId || removingStudentId) {
      return;
    }
    if (
      !window.confirm(
        `Remove ${student.name} (${student.student_id}) from this course?`
      )
    ) {
      return;
    }

    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setStudentActionError(
        "Security token unavailable. Refresh the page and try again."
      );
      return;
    }

    setRemovingStudentId(student.student_id);
    setStudentActionError("");
    setStudentActionMessage("");
    try {
      const response = await fetch(
        `/admin/courses/${detailsId}/students/${encodeURIComponent(student.student_id)}/`,
        {
          method: "DELETE",
          credentials: "include",
          headers: { "X-CSRFToken": csrfToken },
        }
      );
      const data = await readApiResponse(response);
      if (data?.success !== true) {
        throw new Error(data.error || "Unable to remove student.");
      }

      setStudentActionMessage(
        `${student.name} was removed from this course.`
      );
      setCourseRosterRetry((previous) => previous + 1);
    } catch (error) {
      setStudentActionError(error.message || "Unable to remove student.");
    } finally {
      setRemovingStudentId("");
    }
  }

  const enrolledStudentIds = new Set(
    courseRoster.map((student) => student.student_id)
  );
  const studentsToAssign = availableStudents.filter(
    (student) =>
      typeof student.student_id === "string" &&
      !enrolledStudentIds.has(student.student_id)
  );

  const selectedCourseDepartmentIsInactive =
    modalMode === "edit" &&
    form.departmentId &&
    !activeDepartments.some(
      (department) => department.id === Number(form.departmentId)
    );

  return (
    <div className="courses-page">
      <div className="courses-heading">
        <div>
          <h1>Course Management</h1>
          <p>
            {totalCourses} courses across {departmentCount} departments
          </p>
        </div>

        <button className="add-course-btn" onClick={openAddModal}>
          <span>＋</span> Add Course
        </button>
      </div>

      <div className="courses-search-card">
        <div className="course-search-box">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>

          <input
            type="text"
            placeholder="Search by course name or code..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select
          value={departmentFilter}
          onChange={(event) => setDepartmentFilter(event.target.value)}
          aria-label="Filter by department"
          disabled={departmentsLoading || Boolean(departmentsError)}
        >
          <option value="All">All Departments</option>
          {departments.map((department) => (
            <option key={department.id} value={String(department.id)}>
              {department.name} ({department.code})
              {department.status !== "active" ? " — Inactive" : ""}
            </option>
          ))}
        </select>

        <select
          value={semesterFilter}
          onChange={(event) => setSemesterFilter(event.target.value)}
          aria-label="Filter by semester"
        >
          <option value="All">All Semesters</option>
          {semesterFilterOptions.map((semester) => (
            <option key={semester} value={String(semester)}>
              Sem {semester}
            </option>
          ))}
        </select>
      </div>

      {departmentsError && (
        <div className="course-alert" role="alert">
          <span>Unable to load departments: {departmentsError}</span>
          <button
            type="button"
            onClick={() => setDepartmentRetry((previous) => previous + 1)}
          >
            Retry
          </button>
        </div>
      )}

      {actionError && (
        <div className="course-alert" role="alert">
          {actionError}
        </div>
      )}

      <div className="courses-table-card">
        <div className="courses-table-title">
          <h3>{totalCourses} Courses</h3>
        </div>

        <div className="courses-table-wrapper">
          <table className="courses-table">
            <thead>
              <tr>
                <th>COURSE CODE</th>
                <th>COURSE NAME</th>
                <th>DEPARTMENT</th>
                <th>CREDITS</th>
                <th>SEMESTER</th>
                <th>ASSIGNED TO</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {coursesLoading ? (
                <tr>
                  <td colSpan="7" className="no-courses">
                    Loading courses...
                  </td>
                </tr>
              ) : coursesError ? (
                <tr>
                  <td colSpan="7" className="no-courses" role="alert">
                    {coursesError}{" "}
                    <button
                      type="button"
                      onClick={() => setRefreshKey((previous) => previous + 1)}
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : courses.length === 0 ? (
                <tr>
                  <td colSpan="7" className="no-courses">
                    No courses found.
                  </td>
                </tr>
              ) : (
                courses.map((course) => (
                  <tr key={course.id}>
                    <td>
                      <span className="course-code">{course.code}</span>
                    </td>

                    <td className="course-name-cell">
                      <div className="course-name">{course.name}</div>
                      <div className="course-description">
                        {course.description}
                      </div>
                    </td>

                    <td>
                      <span
                        className="course-department"
                        title={course.department}
                      >
                        {course.departmentCode || course.department}
                      </span>
                    </td>

                    <td className="course-credits">{course.credits} cr</td>
                    <td>{course.semester}</td>
                    <td className="course-assigned">{course.assigned}</td>

                    <td>
                      <div className="course-actions">
                        <button
                          type="button"
                          title="Edit"
                          aria-label={`Edit ${course.code}`}
                          onClick={() => openEditModal(course)}
                          disabled={deletingId === course.id}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M12 20H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" />
                            <path d="m15 5 4 4M10 14l9-9 3 3-9 9-4 1z" />
                          </svg>
                        </button>

                        <button
                          type="button"
                          title="Details"
                          aria-label={`Details for ${course.code}`}
                          onClick={() => {
                            setDetailsError("");
                            setCourseDetails(null);
                            setStudentManagerOpen(false);
                            setDetailsId(course.id);
                          }}
                          disabled={deletingId === course.id}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 11v5m0-8h.01" />
                          </svg>
                        </button>

                        <button
                          type="button"
                          title={deletingId === course.id ? "Deleting" : "Delete"}
                          aria-label={`Delete ${course.code}`}
                          onClick={() => deleteCourse(course)}
                          disabled={deletingId !== null}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalMode && (
        <div
          className="course-modal-overlay"
          onClick={closeFormModal}
        >
          <div
            className="course-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="course-form-title"
          >
            <div className="course-modal-heading">
              <h2 id="course-form-title">
                {modalMode === "edit" ? "Edit Course" : "Add Course"}
              </h2>
              <button
                type="button"
                onClick={closeFormModal}
                disabled={isSaving}
                aria-label="Close course form"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Course Code
                <input
                  required
                  maxLength="20"
                  value={form.code}
                  onChange={(event) => updateForm("code", event.target.value)}
                  placeholder="e.g. CSE301"
                  disabled={isSaving}
                />
              </label>

              <label>
                Course Name
                <input
                  required
                  maxLength="100"
                  value={form.name}
                  onChange={(event) => updateForm("name", event.target.value)}
                  placeholder="Enter course name"
                  disabled={isSaving}
                />
              </label>

              <label className="course-description-field">
                Description
                <textarea
                  value={form.description}
                  onChange={(event) =>
                    updateForm("description", event.target.value)
                  }
                  placeholder="Enter course description"
                  rows="3"
                  disabled={isSaving}
                />
              </label>

              <label>
                Department
                <select
                  required
                  value={form.departmentId}
                  onChange={(event) =>
                    updateForm("departmentId", event.target.value)
                  }
                  disabled={
                    isSaving ||
                    departmentsLoading ||
                    Boolean(departmentsError) ||
                    activeDepartments.length === 0
                  }
                >
                  <option value="">
                    {departmentsLoading
                      ? "Loading departments..."
                      : "Select active department"}
                  </option>
                  {activeDepartments.map((department) => (
                    <option key={department.id} value={String(department.id)}>
                      {department.name} ({department.code})
                    </option>
                  ))}
                </select>
                {selectedCourseDepartmentIsInactive && (
                  <small className="course-field-note">
                    The current department is inactive. Choose an active department.
                  </small>
                )}
                {departmentsError && (
                  <small className="course-field-note" role="alert">
                    {departmentsError}{" "}
                    <button
                      type="button"
                      onClick={() =>
                        setDepartmentRetry((previous) => previous + 1)
                      }
                    >
                      Retry
                    </button>
                  </small>
                )}
              </label>

              <label>
                Credits
                <input
                  required
                  type="number"
                  min="1"
                  max="10"
                  step="1"
                  value={form.credits}
                  onChange={(event) => updateForm("credits", event.target.value)}
                  disabled={isSaving}
                />
              </label>

              <label>
                Semester
                <select
                  required
                  value={form.semester}
                  onChange={(event) =>
                    updateForm("semester", event.target.value)
                  }
                  disabled={isSaving}
                >
                  {formSemesterOptions.map((semester) => (
                    <option key={semester} value={String(semester)}>
                      Sem {semester}
                    </option>
                  ))}
                </select>
              </label>

              <label className="course-assigned-field">
                Assigned Teacher
                <select
                  value={form.assignedTeacherId}
                  onChange={(event) =>
                    updateForm("assignedTeacherId", event.target.value)
                  }
                  disabled={isSaving || teachersLoading || Boolean(teachersError)}
                >
                  <option value="">Unassigned</option>
                  {currentlyAssignedTeacherUnavailable && (
                    <option value={form.assignedTeacherId} disabled>
                      {form.assignedTeacherLabel || "Current teacher"}{" "}
                      {form.assignedTeacherEmail
                        ? `(${form.assignedTeacherEmail}) `
                        : ""}
                      (not active or approved)
                    </option>
                  )}
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={String(teacher.id)}>
                      {teacher.full_name} ({teacher.email})
                    </option>
                  ))}
                </select>
                {teachersLoading && (
                  <small className="course-field-note" role="status">
                    Loading active approved teachers...
                  </small>
                )}
                {teachersError && (
                  <small className="course-field-note" role="alert">
                    {teachersError}{" "}
                    <button
                      type="button"
                      onClick={() =>
                        setTeacherRetry((previous) => previous + 1)
                      }
                    >
                      Retry
                    </button>
                  </small>
                )}
                {!teachersLoading && !teachersError && teachers.length === 0 && (
                  <small className="course-field-note">
                    No active, approved teachers are available. This course will remain unassigned.
                  </small>
                )}
                {currentlyAssignedTeacherUnavailable && (
                  <small className="course-field-note">
                    Choose an active teacher or clear this inactive assignment.
                  </small>
                )}
              </label>

              {formError && (
                <div className="course-modal-error" role="alert">
                  {formError}
                </div>
              )}

              <div className="course-modal-actions">
                <button
                  type="button"
                  className="course-cancel-btn"
                  onClick={closeFormModal}
                  disabled={isSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="course-save-btn"
                  disabled={
                    isSaving ||
                    departmentsLoading ||
                    Boolean(departmentsError) ||
                    teachersLoading ||
                    Boolean(teachersError)
                  }
                >
                  {isSaving
                    ? "Saving..."
                    : modalMode === "edit"
                      ? "Save Changes"
                      : "Add Course"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailsId !== null && (
        <div
          className="course-modal-overlay"
          onClick={closeDetailsModal}
        >
          <div
            className={`course-modal course-details-modal${studentManagerOpen ? " course-roster-open" : ""}`}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="course-details-title"
          >
            <div className="course-modal-heading">
              <h2 id="course-details-title">Course Details</h2>
              <button
                type="button"
                onClick={closeDetailsModal}
                aria-label="Close course details"
              >
                ×
              </button>
            </div>

            {detailsLoading ? (
              <p className="course-detail-status" aria-live="polite">
                Loading course details...
              </p>
            ) : detailsError ? (
              <div className="course-modal-error" role="alert">
                {detailsError}{" "}
                <button
                  type="button"
                  onClick={() => setDetailsRetry((previous) => previous + 1)}
                >
                  Retry
                </button>
              </div>
            ) : (
              courseDetails && (
                <>
                  <dl className="course-details-grid">
                    <div>
                      <dt>Course code</dt>
                      <dd>{courseDetails.course_code}</dd>
                    </div>
                    <div>
                      <dt>Title</dt>
                      <dd>{courseDetails.title}</dd>
                    </div>
                    <div>
                      <dt>Credits</dt>
                      <dd>{courseDetails.credits}</dd>
                    </div>
                    <div>
                      <dt>Semester</dt>
                      <dd>Sem {courseDetails.semester}</dd>
                    </div>
                    <div>
                      <dt>Department</dt>
                      <dd>
                        {courseDetails.department_name}
                        {courseDetails.department_code
                          ? ` (${courseDetails.department_code})`
                          : ""}
                      </dd>
                    </div>
                    <div>
                      <dt>Instructor name</dt>
                      <dd>{courseDetails.instructor_name}</dd>
                    </div>
                    <div>
                      <dt>Instructor email</dt>
                      <dd>{courseDetails.instructor_email || "Not provided"}</dd>
                    </div>
                    <div className="course-detail-description">
                      <dt>Description</dt>
                      <dd>{courseDetails.description || "Not provided"}</dd>
                    </div>
                  </dl>

                  <div className="course-details-management">
                    <div>
                      <h3>Student roster</h3>
                      <p>Manage students enrolled in this course.</p>
                    </div>
                    <button
                      type="button"
                      className="course-save-btn"
                      onClick={toggleStudentManager}
                      aria-expanded={studentManagerOpen}
                    >
                      {studentManagerOpen ? "Hide Student Manager" : "Manage Students"}
                    </button>
                  </div>

                  {studentManagerOpen && (
                    <section
                      className="course-roster-manager"
                      aria-label={`Manage students for ${courseDetails.course_code}`}
                    >
                      {studentActionError && (
                        <div className="course-modal-error" role="alert">
                          {studentActionError}
                        </div>
                      )}
                      {studentActionMessage && (
                        <div className="course-roster-success" role="status">
                          {studentActionMessage}
                        </div>
                      )}

                      <div className="course-roster-columns">
                        <div className="course-roster-card">
                          <div className="course-roster-card-heading">
                            <h4>Enrolled Students</h4>
                            <span>{courseRoster.length}</span>
                          </div>
                          {courseRosterLoading ? (
                            <p className="course-roster-status" role="status">
                              Loading enrolled students...
                            </p>
                          ) : courseRosterError ? (
                            <div className="course-roster-error" role="alert">
                              {courseRosterError}{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  setCourseRosterLoading(true);
                                  setCourseRosterError("");
                                  setCourseRosterRetry((previous) => previous + 1);
                                }}
                              >
                                Retry
                              </button>
                            </div>
                          ) : courseRoster.length ? (
                            <ul className="course-roster-list">
                              {courseRoster.map((student) => (
                                <li
                                  className="course-roster-row"
                                  key={student.student_id}
                                >
                                  <div className="course-student-identity">
                                    <strong>{student.name}</strong>
                                    <span>{student.student_id}</span>
                                  </div>
                                  <button
                                    type="button"
                                    className="course-roster-remove"
                                    onClick={() =>
                                      removeStudentFromCourse(student)
                                    }
                                    disabled={
                                      Boolean(removingStudentId) ||
                                      isAssigningStudents
                                    }
                                  >
                                    {removingStudentId === student.student_id
                                      ? "Removing..."
                                      : "Remove"}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="course-roster-status">
                              No students are enrolled in this course yet.
                            </p>
                          )}
                        </div>

                        <div className="course-roster-card">
                          <div className="course-roster-card-heading">
                            <h4>Assign Students</h4>
                          </div>
                          {availableStudentsLoading ? (
                            <p className="course-roster-status" role="status">
                              Loading available students...
                            </p>
                          ) : availableStudentsError ? (
                            <div className="course-roster-error" role="alert">
                              {availableStudentsError}{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  setAvailableStudentsLoading(true);
                                  setAvailableStudentsError("");
                                  setAvailableStudentsRetry(
                                    (previous) => previous + 1
                                  );
                                }}
                              >
                                Retry
                              </button>
                            </div>
                          ) : studentsToAssign.length ? (
                            <>
                              <div className="course-student-options">
                                {studentsToAssign.map((student) => (
                                  <label
                                    className="course-student-option"
                                    key={student.student_id}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selectedStudentIds.includes(
                                        student.student_id
                                      )}
                                      onChange={() =>
                                        toggleStudentSelection(
                                          student.student_id
                                        )
                                      }
                                      disabled={
                                        isAssigningStudents ||
                                        Boolean(removingStudentId)
                                      }
                                    />
                                    <span className="course-student-identity">
                                      <strong>{student.name}</strong>
                                      <span>{student.student_id}</span>
                                    </span>
                                  </label>
                                ))}
                              </div>
                              <button
                                type="button"
                                className="course-save-btn course-assign-students-btn"
                                onClick={assignSelectedStudents}
                                disabled={
                                  !selectedStudentIds.length ||
                                  isAssigningStudents ||
                                  Boolean(removingStudentId)
                                }
                              >
                                {isAssigningStudents
                                  ? "Assigning..."
                                  : `Assign ${selectedStudentIds.length || ""} Student${selectedStudentIds.length === 1 ? "" : "s"}`}
                              </button>
                            </>
                          ) : (
                            <p className="course-roster-status">
                              No available students to assign.
                            </p>
                          )}
                        </div>
                      </div>
                    </section>
                  )}
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Courses;
