import { useEffect, useRef, useState } from "react";
import "../Reports/Reports.css";
import "./AdminAttendance.css";

const EMPTY_FILTERS = {
  course: "",
  student: "",
  teacher: "",
  date: "",
  status: "",
};

async function fetchAdminJson(url, signal) {
  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
    signal,
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      response.ok
        ? "The server returned an invalid response."
        : `Request failed (HTTP ${response.status}).`
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your session has expired. Please sign in again.");
    }
    if (response.status === 403) {
      throw new Error("You do not have permission to view attendance data.");
    }
    throw new Error(
      data?.error ||
        data?.message ||
        `Unable to load attendance data (HTTP ${response.status}).`
    );
  }

  if (!data || typeof data !== "object") {
    throw new Error("The server returned an invalid attendance response.");
  }

  return data;
}

function formatCount(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString() : "—";
}

function formatPercent(value) {
  const number = Number(value);
  return Number.isFinite(number)
    ? `${number.toLocaleString(undefined, { maximumFractionDigits: 2 })}%`
    : "—";
}

function displayValue(value) {
  return value === null || value === undefined || value === "" ? "—" : value;
}

function StatusPill({ status }) {
  const normalizedStatus = String(status || "").toLowerCase();
  const label = normalizedStatus
    ? normalizedStatus.charAt(0).toUpperCase() + normalizedStatus.slice(1)
    : "Unknown";
  return (
    <span className={`admin-attendance-status ${normalizedStatus}`}>
      {label}
    </span>
  );
}

function AdminAttendance() {
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [records, setRecords] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState("");
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const recordsController = useRef(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadAttendancePage() {
      try {
        const [courseData, studentData, teacherData, recordData, summaryData] =
          await Promise.all([
            fetchAdminJson("/admin/courses/", controller.signal),
            fetchAdminJson("/student/", controller.signal),
            fetchAdminJson("/admin/teachers/search/", controller.signal),
            fetchAdminJson("/admin/attendance/", controller.signal),
            fetchAdminJson("/admin/attendance/summary/", controller.signal),
          ]);

        if (
          courseData.success !== true ||
          !Array.isArray(courseData.courses) ||
          !Array.isArray(studentData) ||
          !Array.isArray(teacherData.teachers) ||
          recordData.success !== true ||
          !Array.isArray(recordData.attendance) ||
          summaryData.success !== true ||
          !Array.isArray(summaryData.student_wise_summary) ||
          !Array.isArray(summaryData.course_wise_summary)
        ) {
          throw new Error("The server returned incomplete attendance data.");
        }

        if (controller.signal.aborted) return;

        setCourses(courseData.courses);
        const studentPks = new Map(
          summaryData.student_wise_summary.map((student) => [
            student.student_id,
            student.student_pk,
          ])
        );
        setStudents(
          studentData
            .filter((student) => studentPks.has(student.student_id))
            .map((student) => ({
              id: studentPks.get(student.student_id),
              name: student.name,
              studentId: student.student_id,
            }))
        );
        setTeachers(teacherData.teachers);
        setRecords(recordData.attendance);
        setSummary(summaryData);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setInitialError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load attendance data."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setInitialLoading(false);
        }
      }
    }

    loadAttendancePage();
    return () => controller.abort();
  }, [retryCount]);

  useEffect(
    () => () => {
      recordsController.current?.abort();
    },
    []
  );

  async function loadFilteredRecords(nextFilters) {
    recordsController.current?.abort();
    const controller = new AbortController();
    recordsController.current = controller;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(nextFilters)) {
      if (value) params.set(key, value);
    }
    const query = params.toString();
    const url = query
      ? `/admin/attendance/?${query}`
      : "/admin/attendance/";

    setRecordsLoading(true);
    setRecordsError("");
    try {
      const data = await fetchAdminJson(url, controller.signal);
      if (data.success !== true || !Array.isArray(data.attendance)) {
        throw new Error("The server returned an invalid attendance record list.");
      }
      if (!controller.signal.aborted) {
        setRecords(data.attendance);
      }
    } catch (requestError) {
      if (!controller.signal.aborted) {
        setRecordsError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to load attendance records."
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setRecordsLoading(false);
      }
    }
  }

  function applyFilters(event) {
    event.preventDefault();
    loadFilteredRecords(filters);
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    loadFilteredRecords(EMPTY_FILTERS);
  }

  function retryInitialLoad() {
    setInitialLoading(true);
    setInitialError("");
    setRetryCount((count) => count + 1);
  }

  const summaryCards = [
    { label: "Total Records", value: summary?.total_records, icon: "▦", tone: "stat-blue" },
    { label: "Present", value: summary?.present, icon: "✓", tone: "stat-green" },
    { label: "Absent", value: summary?.absent, icon: "×", tone: "stat-orange" },
    { label: "Late", value: summary?.late, icon: "◷", tone: "stat-purple" },
    {
      label: "Overall Attendance",
      value: formatPercent(summary?.attendance_percentage),
      icon: "%",
      tone: "stat-blue",
      isFormatted: true,
    },
  ];

  return (
    <div className="reports-page admin-attendance-page">
      <header className="reports-heading">
        <div className="reports-title-area">
          <h1>Attendance Management</h1>
          <p>Review attendance records and summaries across all courses.</p>
        </div>
      </header>

      {initialLoading ? (
        <div className="admin-attendance-state" role="status">
          Loading attendance data…
        </div>
      ) : initialError ? (
        <div className="admin-attendance-state admin-attendance-error" role="alert">
          <p>{initialError}</p>
          <button
            type="button"
            className="admin-attendance-button"
            onClick={retryInitialLoad}
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <section className="report-stats-grid admin-attendance-stat-grid" aria-label="Overall attendance summary">
            {summaryCards.map((card) => (
              <article className="report-stat-card admin-attendance-stat-card" key={card.label}>
                <div className={`report-stat-icon ${card.tone}`} aria-hidden="true">
                  {card.icon}
                </div>
                <h2>{card.isFormatted ? card.value : formatCount(card.value)}</h2>
                <p>{card.label}</p>
                <small>Across all courses</small>
              </article>
            ))}
          </section>

          <form className="report-panel admin-attendance-filter-panel" onSubmit={applyFilters}>
            <div className="report-panel-heading">
              <div>
                <h3>Filter attendance</h3>
                <p>Combine filters to narrow the attendance records.</p>
              </div>
            </div>
            <div className="admin-attendance-filter-grid">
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
                <span>Student</span>
                <select
                  value={filters.student}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, student: event.target.value }))
                  }
                >
                  <option value="">All students</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name} ({student.studentId})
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
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.full_name}
                      {teacher.employee_id ? ` (${teacher.employee_id})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Date</span>
                <input
                  type="date"
                  value={filters.date}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, date: event.target.value }))
                  }
                />
              </label>
              <label>
                <span>Status</span>
                <select
                  value={filters.status}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, status: event.target.value }))
                  }
                >
                  <option value="">All statuses</option>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="late">Late</option>
                </select>
              </label>
            </div>
            <div className="admin-attendance-filter-actions">
              <button
                type="submit"
                className="admin-attendance-button"
                disabled={recordsLoading}
              >
                {recordsLoading ? "Applying…" : "Apply filters"}
              </button>
              <button
                type="button"
                className="admin-attendance-button secondary"
                onClick={clearFilters}
                disabled={recordsLoading}
              >
                Clear filters
              </button>
            </div>
          </form>

          {recordsError && (
            <div className="admin-attendance-inline-error" role="alert">
              <span>{recordsError}</span>
              <button
                type="button"
                className="admin-attendance-button secondary"
                onClick={() => loadFilteredRecords(filters)}
                disabled={recordsLoading}
              >
                Retry
              </button>
            </div>
          )}

          <section className="report-panel admin-attendance-table-panel">
            <div className="report-panel-heading">
              <div>
                <h3>Attendance records</h3>
                <p>
                  {recordsLoading
                    ? "Updating records…"
                    : `${formatCount(records.length)} record${records.length === 1 ? "" : "s"}`}
                </p>
              </div>
            </div>
            {recordsLoading ? (
              <div className="admin-attendance-state" role="status">
                Loading attendance records…
              </div>
            ) : records.length === 0 ? (
              <div className="admin-attendance-empty" role="status">
                No attendance records match the selected filters.
              </div>
            ) : (
              <div className="academic-table-wrapper">
                <table className="academic-table admin-attendance-records-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Course</th>
                      <th>Department</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Marked by</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((record) => (
                      <tr key={record.id}>
                        <td>
                          <strong>{displayValue(record.student_name)}</strong>
                          <span>{displayValue(record.student_id)}</span>
                        </td>
                        <td>
                          <strong>{displayValue(record.course_title)}</strong>
                          <span>{displayValue(record.course_code)}</span>
                        </td>
                        <td>{displayValue(record.department)}</td>
                        <td>{displayValue(record.date)}</td>
                        <td><StatusPill status={record.status} /></td>
                        <td>
                          <strong>{displayValue(record.teacher_name)}</strong>
                          <span>{displayValue(record.teacher_employee_id)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="admin-attendance-summary-sections">
            <section className="report-panel">
              <div className="report-panel-heading">
                <div>
                  <h3>Course-wise summary</h3>
                  <p>Attendance counts and percentage for each course.</p>
                </div>
              </div>
              {summary.course_wise_summary.length === 0 ? (
                <div className="admin-attendance-empty" role="status">
                  No course summaries are available.
                </div>
              ) : (
                <div className="academic-table-wrapper">
                  <table className="academic-table admin-attendance-summary-table">
                    <thead>
                      <tr>
                        <th>Course</th>
                        <th>Total</th>
                        <th>Present</th>
                        <th>Absent</th>
                        <th>Late</th>
                        <th>Attendance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.course_wise_summary.map((course) => (
                        <tr key={course.course_id}>
                          <td>
                            <strong>{displayValue(course.course_title)}</strong>
                            <span>{displayValue(course.course_code)}</span>
                          </td>
                          <td>{formatCount(course.total_records)}</td>
                          <td>{formatCount(course.present)}</td>
                          <td>{formatCount(course.absent)}</td>
                          <td>{formatCount(course.late)}</td>
                          <td>{formatPercent(course.attendance_percentage)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="report-panel">
              <div className="report-panel-heading">
                <div>
                  <h3>Student-wise summary</h3>
                  <p>Attendance counts and percentage for each student.</p>
                </div>
              </div>
              {summary.student_wise_summary.length === 0 ? (
                <div className="admin-attendance-empty" role="status">
                  No student summaries are available.
                </div>
              ) : (
                <div className="academic-table-wrapper">
                  <table className="academic-table admin-attendance-summary-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Total</th>
                        <th>Present</th>
                        <th>Absent</th>
                        <th>Late</th>
                        <th>Attendance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.student_wise_summary.map((student) => (
                        <tr key={student.student_pk}>
                          <td>
                            <strong>{displayValue(student.student_name)}</strong>
                            <span>{displayValue(student.student_id)}</span>
                          </td>
                          <td>{formatCount(student.total_records)}</td>
                          <td>{formatCount(student.present)}</td>
                          <td>{formatCount(student.absent)}</td>
                          <td>{formatCount(student.late)}</td>
                          <td>{formatPercent(student.attendance_percentage)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default AdminAttendance;
