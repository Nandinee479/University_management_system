import { useEffect, useRef, useState } from "react";
import { fetchTeacherApi } from "../teacherApi.js";
import "../Reports/Reports.css";
import "./AdminSchedule.css";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const EMPTY_FILTERS = {
  day: "",
  course: "",
  teacher: "",
};

const EMPTY_FORM = {
  course_id: "",
  day: "Monday",
  start_time: "",
  end_time: "",
  room: "",
};

function describeTeacher(teacher) {
  if (!teacher) return "No assigned teacher";
  return teacher.employee_id
    ? `${teacher.full_name} (${teacher.employee_id})`
    : teacher.full_name;
}

function AdminSchedule() {
  const [schedules, setSchedules] = useState([]);
  const [courses, setCourses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const scheduleController = useRef(null);

  const assignableTeacherIds = new Set(teachers.map((teacher) => teacher.id));
  const assignableCourses = courses.filter(
    (course) =>
      Number.isInteger(course.assigned_teacher_id) &&
      assignableTeacherIds.has(course.assigned_teacher_id)
  );
  const assignableCourseIds = new Set(
    assignableCourses.map((course) => course.id)
  );
  const filterTeachers = new Map(
    teachers.map((teacher) => [teacher.id, teacher])
  );
  schedules.forEach((schedule) => {
    if (schedule.teacher_id && !filterTeachers.has(schedule.teacher_id)) {
      filterTeachers.set(schedule.teacher_id, {
        id: schedule.teacher_id,
        full_name: schedule.teacher_name,
        employee_id: schedule.teacher_employee_id,
      });
    }
  });

  useEffect(() => {
    const controller = new AbortController();

    async function loadPage() {
      setPageLoading(true);
      setPageError("");
      try {
        const [scheduleData, courseData, teacherData] = await Promise.all([
          fetchTeacherApi(
            "/admin/schedules/",
            { signal: controller.signal },
            "Unable to load class schedules"
          ),
          fetchTeacherApi(
            "/admin/courses/",
            { signal: controller.signal },
            "Unable to load courses"
          ),
          fetchTeacherApi(
            "/admin/teachers/search/?status=active&assignable=true",
            { signal: controller.signal },
            "Unable to load active teachers"
          ),
        ]);

        if (
          scheduleData.success !== true ||
          !Array.isArray(scheduleData.schedules) ||
          courseData.success !== true ||
          !Array.isArray(courseData.courses) ||
          !Array.isArray(teacherData.teachers)
        ) {
          throw new Error("The server returned incomplete class routine data.");
        }

        if (!controller.signal.aborted) {
          setSchedules(scheduleData.schedules);
          setCourses(courseData.courses);
          setTeachers(
            teacherData.teachers.filter(
              (teacher) =>
                teacher.status === "active" &&
                Number.isInteger(teacher.id) &&
                typeof teacher.full_name === "string"
            )
          );
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setPageError(
            error instanceof Error
              ? error.message
              : "Unable to load class routine data."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setPageLoading(false);
        }
      }
    }

    loadPage();
    return () => controller.abort();
  }, [retryCount]);

  useEffect(
    () => () => scheduleController.current?.abort(),
    []
  );

  async function loadSchedules(nextFilters = appliedFilters) {
    scheduleController.current?.abort();
    const controller = new AbortController();
    scheduleController.current = controller;
    const params = new URLSearchParams();
    Object.entries(nextFilters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const query = params.toString();
    const url = query
      ? `/admin/schedules/?${query}`
      : "/admin/schedules/";

    setScheduleLoading(true);
    setScheduleError("");
    try {
      const data = await fetchTeacherApi(
        url,
        { signal: controller.signal },
        "Unable to load class schedules"
      );
      if (data.success !== true || !Array.isArray(data.schedules)) {
        throw new Error("The server returned an invalid class schedule list.");
      }
      if (!controller.signal.aborted) {
        setSchedules(data.schedules);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setScheduleError(
          error instanceof Error
            ? error.message
            : "Unable to load class schedules."
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setScheduleLoading(false);
      }
    }
  }

  function applyFilters(event) {
    event.preventDefault();
    const nextFilters = { ...filters };
    setAppliedFilters(nextFilters);
    loadSchedules(nextFilters);
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    loadSchedules(EMPTY_FILTERS);
  }

  function openCreateForm() {
    setEditingSchedule(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setModalOpen(true);
  }

  function openEditForm(schedule) {
    if (!assignableCourseIds.has(schedule.course_id)) {
      setActionError(
        "This schedule cannot be edited because its course has no currently assigned active teacher."
      );
      setSuccessMessage("");
      return;
    }
    setEditingSchedule(schedule);
    setForm({
      course_id: String(schedule.course_id),
      day: schedule.day,
      start_time: schedule.start_time,
      end_time: schedule.end_time,
      room: schedule.room,
    });
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setModalOpen(true);
  }

  async function saveSchedule(event) {
    event.preventDefault();
    setFormError("");
    if (!form.course_id || !form.day || !form.start_time || !form.end_time || !form.room.trim()) {
      setFormError("Complete all fields before saving.");
      return;
    }
    if (form.start_time >= form.end_time) {
      setFormError("Start time must be earlier than end time.");
      return;
    }

    const payload = {
      course_id: Number(form.course_id),
      day: form.day,
      start_time: form.start_time,
      end_time: form.end_time,
      room: form.room.trim(),
    };
    setSaving(true);
    setActionError("");
    setSuccessMessage("");
    try {
      await fetchTeacherApi(
        editingSchedule
          ? `/admin/schedules/${editingSchedule.id}/update/`
          : "/admin/schedules/create/",
        {
          method: editingSchedule ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        "Unable to save the class schedule"
      );
      setSuccessMessage(
        editingSchedule
          ? "Class schedule updated successfully."
          : "Class schedule created successfully."
      );
      setModalOpen(false);
      await loadSchedules(appliedFilters);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to save the class schedule."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteSchedule(schedule) {
    const confirmed = window.confirm(
      `Delete the schedule for ${schedule.course_code} on ${schedule.day}?`
    );
    if (!confirmed) return;

    setDeletingId(schedule.id);
    setActionError("");
    setSuccessMessage("");
    try {
      await fetchTeacherApi(
        `/admin/schedules/${schedule.id}/delete/`,
        { method: "DELETE" },
        "Unable to delete the class schedule"
      );
      setSuccessMessage("Class schedule deleted successfully.");
      await loadSchedules(appliedFilters);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to delete the class schedule."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const schedulesByDay = DAYS.map((day) => ({
    day,
    entries: schedules.filter(
      (schedule) => schedule.day.toLowerCase() === day.toLowerCase()
    ),
  }));

  return (
    <div className="reports-page admin-schedule-page">
      <header className="reports-heading">
        <div className="reports-title-area">
          <h1>Class Routine Management</h1>
          <p>Manage weekly class schedules, assigned teachers, times, and rooms.</p>
        </div>
        <button
          type="button"
          className="admin-schedule-primary-button"
          onClick={openCreateForm}
          disabled={pageLoading || pageError || assignableCourses.length === 0}
        >
          <span aria-hidden="true">＋</span> Add schedule
        </button>
      </header>

      {pageLoading ? (
        <div className="admin-schedule-state" role="status">
          Loading class routine…
        </div>
      ) : pageError ? (
        <div className="admin-schedule-state admin-schedule-error" role="alert">
          <p>{pageError}</p>
          <button
            type="button"
            className="admin-schedule-button"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {successMessage && (
            <div className="admin-schedule-notice success" role="status">
              {successMessage}
            </div>
          )}
          {actionError && (
            <div className="admin-schedule-notice error" role="alert">
              {actionError}
            </div>
          )}
          {assignableCourses.length === 0 && (
            <div className="admin-schedule-notice info" role="status">
              No courses with an assigned active teacher are available for scheduling.
            </div>
          )}

          <form
            className="report-panel admin-schedule-filter-panel"
            onSubmit={applyFilters}
          >
            <div className="report-panel-heading">
              <div>
                <h3>Filter schedules</h3>
                <p>Combine filters to find schedules by day, course, or teacher.</p>
              </div>
            </div>
            <div className="admin-schedule-filter-grid">
              <label>
                <span>Day</span>
                <select
                  value={filters.day}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, day: event.target.value }))
                  }
                >
                  <option value="">All days</option>
                  {DAYS.map((day) => (
                    <option key={day} value={day}>{day}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Course</span>
                <select
                  value={filters.course}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, course: event.target.value }))
                  }
                >
                  <option value="">All courses</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.course_code} — {course.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Teacher</span>
                <select
                  value={filters.teacher}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, teacher: event.target.value }))
                  }
                >
                  <option value="">All teachers</option>
                  {[...filterTeachers.values()]
                    .sort((first, second) =>
                      first.full_name.localeCompare(second.full_name)
                    )
                    .map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {describeTeacher(teacher)}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <div className="admin-schedule-filter-actions">
              <button
                type="submit"
                className="admin-schedule-button"
                disabled={scheduleLoading}
              >
                {scheduleLoading ? "Applying…" : "Apply filters"}
              </button>
              <button
                type="button"
                className="admin-schedule-button secondary"
                onClick={clearFilters}
                disabled={scheduleLoading}
              >
                Clear filters
              </button>
            </div>
          </form>

          {scheduleError && (
            <div className="admin-schedule-notice error" role="alert">
              <span>{scheduleError}</span>
              <button
                type="button"
                className="admin-schedule-button secondary"
                onClick={() => loadSchedules(appliedFilters)}
                disabled={scheduleLoading}
              >
                Retry
              </button>
            </div>
          )}

          <section className="report-panel admin-schedule-week-panel">
            <div className="report-panel-heading">
              <div>
                <h3>Weekly timetable</h3>
                <p>
                  {scheduleLoading
                    ? "Updating schedules…"
                    : `${schedules.length} schedule${schedules.length === 1 ? "" : "s"}`}
                </p>
              </div>
            </div>
            {scheduleLoading ? (
              <div className="admin-schedule-state" role="status">
                Loading schedules…
              </div>
            ) : schedules.length === 0 ? (
              <div className="admin-schedule-state" role="status">
                No schedules match the selected filters.
              </div>
            ) : (
              <div className="admin-schedule-week-grid">
                {schedulesByDay.map(({ day, entries }) => (
                  <section className="admin-schedule-day" key={day}>
                    <header className="admin-schedule-day-heading">
                      <h4>{day}</h4>
                      <span>{entries.length}</span>
                    </header>
                    {entries.length === 0 ? (
                      <p className="admin-schedule-day-empty">No classes</p>
                    ) : (
                      <div className="admin-schedule-day-list">
                        {entries.map((schedule) => (
                          <article className="admin-schedule-card" key={schedule.id}>
                            <div className="admin-schedule-card-time">
                              <span>{schedule.start_time}</span>
                              <span aria-hidden="true">–</span>
                              <span>{schedule.end_time}</span>
                            </div>
                            <strong className="admin-schedule-course-code">
                              {schedule.course_code}
                            </strong>
                            <h5>{schedule.course_title}</h5>
                            <dl>
                              <div>
                                <dt>Teacher</dt>
                                <dd>
                                  {schedule.teacher_name || "No assigned teacher"}
                                  {schedule.teacher_employee_id
                                    ? ` (${schedule.teacher_employee_id})`
                                    : ""}
                                </dd>
                              </div>
                              <div>
                                <dt>Room</dt>
                                <dd>{schedule.room}</dd>
                              </div>
                            </dl>
                            <div className="admin-schedule-card-actions">
                              <button
                                type="button"
                                onClick={() => openEditForm(schedule)}
                                disabled={
                                  !assignableCourseIds.has(schedule.course_id) ||
                                  deletingId !== null
                                }
                                title={
                                  assignableCourseIds.has(schedule.course_id)
                                    ? "Edit schedule"
                                    : "Course must have an assigned active teacher to edit"
                                }
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="delete"
                                onClick={() => deleteSchedule(schedule)}
                                disabled={deletingId !== null}
                              >
                                {deletingId === schedule.id ? "Deleting…" : "Delete"}
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {modalOpen && (
        <div
          className="admin-schedule-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setModalOpen(false);
            }
          }}
        >
          <section
            className="admin-schedule-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-schedule-modal-title"
          >
            <header className="admin-schedule-modal-heading">
              <h2 id="admin-schedule-modal-title">
                {editingSchedule ? "Edit schedule" : "Add schedule"}
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setModalOpen(false)}
                disabled={saving}
              >
                ×
              </button>
            </header>
            <form onSubmit={saveSchedule}>
              {formError && (
                <div className="admin-schedule-form-error" role="alert">
                  {formError}
                </div>
              )}
              <label>
                <span>Course</span>
                <select
                  value={form.course_id}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      course_id: event.target.value,
                    }))
                  }
                  required
                >
                  <option value="">Select a course</option>
                  {assignableCourses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.course_code} — {course.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Day</span>
                <select
                  value={form.day}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, day: event.target.value }))
                  }
                  required
                >
                  {DAYS.map((day) => (
                    <option key={day} value={day}>{day}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Start time</span>
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      start_time: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <label>
                <span>End time</span>
                <input
                  type="time"
                  value={form.end_time}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      end_time: event.target.value,
                    }))
                  }
                  required
                />
              </label>
              <label className="admin-schedule-room-field">
                <span>Room</span>
                <input
                  type="text"
                  value={form.room}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, room: event.target.value }))
                  }
                  maxLength={30}
                  required
                />
              </label>
              <div className="admin-schedule-modal-actions">
                <button
                  type="button"
                  className="admin-schedule-button secondary"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-schedule-button"
                  disabled={saving || assignableCourses.length === 0}
                >
                  {saving ? "Saving…" : editingSchedule ? "Save changes" : "Create schedule"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default AdminSchedule;
