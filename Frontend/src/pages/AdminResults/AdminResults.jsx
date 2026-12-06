import { useEffect, useMemo, useState } from "react";
import { csrfFetch } from "../../utils/csrf.js";
import "../Reports/Reports.css";
import "./AdminResults.css";

const EMPTY_FILTERS = {
  course: "",
  student: "",
  teacher: "",
  examType: "",
  status: "",
};

const RESULT_STATUSES = ["draft", "submitted", "published"];

async function fetchAdminJson(url, options = {}) {
  const response = await csrfFetch(url, {
    ...options,
    credentials: "include",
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
      throw new Error("You do not have permission to manage results.");
    }
    throw new Error(
      data?.error ||
        data?.message ||
        `Unable to load result data (HTTP ${response.status}).`
    );
  }

  if (!data || typeof data !== "object") {
    throw new Error("The server returned an invalid result response.");
  }

  return data;
}

function getCsrfToken() {
  const cookie = document.cookie
    .split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith("csrftoken="));

  if (!cookie) {
    throw new Error("Security token unavailable. Refresh the page and try again.");
  }

  try {
    return decodeURIComponent(cookie.slice("csrftoken=".length));
  } catch {
    throw new Error("Security token is invalid. Refresh the page and try again.");
  }
}

function displayValue(value) {
  return value === null || value === undefined || value === "" ? "—" : value;
}

function formatCount(value) {
  return Number(value).toLocaleString();
}

function StatusPill({ status }) {
  const normalizedStatus = String(status || "").toLowerCase();
  const label = normalizedStatus
    ? normalizedStatus.charAt(0).toUpperCase() + normalizedStatus.slice(1)
    : "Unknown";

  return (
    <span className={`admin-results-status ${normalizedStatus}`}>
      {label}
    </span>
  );
}

function AdminResults() {
  const [results, setResults] = useState([]);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionResultId, setActionResultId] = useState(null);
  const [actionType, setActionType] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPageData() {
      setLoading(true);
      setLoadError("");

      try {
        const [resultData, courseData, studentData, teacherData] =
          await Promise.all([
            fetchAdminJson("/admin/results/", { signal: controller.signal }),
            fetchAdminJson("/admin/courses/", { signal: controller.signal }),
            fetchAdminJson("/student/", { signal: controller.signal }),
            fetchAdminJson("/admin/teachers/search/", {
              signal: controller.signal,
            }),
          ]);

        if (
          resultData.success !== true ||
          !Array.isArray(resultData.results) ||
          !resultData.results.every(
            (result) =>
              result &&
              typeof result === "object" &&
              RESULT_STATUSES.includes(result.status)
          ) ||
          courseData.success !== true ||
          !Array.isArray(courseData.courses) ||
          !Array.isArray(studentData) ||
          !Array.isArray(teacherData.teachers)
        ) {
          throw new Error("The server returned incomplete result management data.");
        }

        if (controller.signal.aborted) return;

        setResults(resultData.results);
        setCourses(courseData.courses);
        setStudents(
          studentData
            .filter(
              (student) =>
                typeof student.student_id === "string" &&
                student.student_id.trim()
            )
            .sort((first, second) => first.name.localeCompare(second.name))
        );
        setTeachers(teacherData.teachers);
        setHasLoaded(true);
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load result management data."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadPageData();
    return () => controller.abort();
  }, [reloadCount]);

  const examTypes = useMemo(
    () =>
      [...new Set(results.map((result) => result.exam_type).filter(Boolean))]
        .sort((first, second) => first.localeCompare(second)),
    [results]
  );

  const statusCounts = useMemo(
    () =>
      results.reduce(
        (counts, result) => {
          counts[result.status] += 1;
          return counts;
        },
        { draft: 0, submitted: 0, published: 0 }
      ),
    [results]
  );

  const filteredResults = useMemo(
    () =>
      results.filter((result) => {
        if (
          filters.course &&
          String(result.course_id) !== filters.course
        ) {
          return false;
        }
        if (filters.student && result.student_id !== filters.student) {
          return false;
        }
        if (
          filters.teacher &&
          String(result.teacher_id) !== filters.teacher
        ) {
          return false;
        }
        if (filters.examType && result.exam_type !== filters.examType) {
          return false;
        }
        if (filters.status && result.status !== filters.status) {
          return false;
        }
        return true;
      }),
    [filters, results]
  );

  function retryLoad() {
    setReloadCount((count) => count + 1);
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
  }

  async function reviewResult(result, action) {
    if (result.status !== "submitted" || actionResultId !== null) {
      return;
    }

    const actionLabel = action === "publish" ? "publish" : "return to draft";
    const confirmed = window.confirm(
      `Are you sure you want to ${actionLabel} the result for ${result.student_name} in ${result.course_code}?`
    );
    if (!confirmed) return;

    setActionResultId(result.id);
    setActionType(action);
    setActionError("");
    setActionMessage("");

    try {
      const csrfToken = getCsrfToken();
      const response = await fetchAdminJson(
        `/admin/results/${result.id}/${action}/`,
        {
          method: "POST",
          headers: { "X-CSRFToken": csrfToken },
        }
      );

      if (response.success !== true) {
        throw new Error(response.error || "The result review action failed.");
      }

      setActionMessage(
        response.message ||
          (action === "publish"
            ? "Result published successfully."
            : "Result returned to draft.")
      );
      setReloadCount((count) => count + 1);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Unable to review this result."
      );
    } finally {
      setActionResultId(null);
      setActionType("");
    }
  }

  const summaryCards = [
    { label: "Total Results", value: results.length, icon: "▦", tone: "stat-blue" },
    { label: "Draft", value: statusCounts.draft, icon: "◷", tone: "stat-orange" },
    { label: "Submitted", value: statusCounts.submitted, icon: "↗", tone: "stat-purple" },
    { label: "Published", value: statusCounts.published, icon: "✓", tone: "stat-green" },
  ];

  return (
    <div className="reports-page admin-results-page">
      <header className="reports-heading">
        <div className="reports-title-area">
          <h1>Result Management</h1>
          <p>Review submitted results and manage publication across all courses.</p>
        </div>
      </header>

      {loading && !hasLoaded ? (
        <div className="admin-results-state" role="status">
          Loading results…
        </div>
      ) : loadError && !hasLoaded ? (
        <div className="admin-results-state admin-results-error" role="alert">
          <p>{loadError}</p>
          <button
            type="button"
            className="admin-results-button"
            onClick={retryLoad}
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {loadError && (
            <div className="admin-results-inline-error" role="alert">
              <span>{loadError}</span>
              <button
                type="button"
                className="admin-results-button secondary"
                onClick={retryLoad}
                disabled={loading}
              >
                Retry
              </button>
            </div>
          )}

          <section
            className="report-stats-grid admin-results-stat-grid"
            aria-label="Result workflow summary"
          >
            {summaryCards.map((card) => (
              <article
                className="report-stat-card admin-results-stat-card"
                key={card.label}
              >
                <div className={`report-stat-icon ${card.tone}`} aria-hidden="true">
                  {card.icon}
                </div>
                <h2>{formatCount(card.value)}</h2>
                <p>{card.label}</p>
                <small>Across all results</small>
              </article>
            ))}
          </section>

          <form
            className="report-panel admin-results-filter-panel"
            onSubmit={(event) => event.preventDefault()}
          >
            <div className="report-panel-heading">
              <div>
                <h3>Filter results</h3>
                <p>Combine filters to narrow the results list.</p>
              </div>
            </div>
            <div className="admin-results-filter-grid">
              <label>
                <span>Course</span>
                <select
                  value={filters.course}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      course: event.target.value,
                    }))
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
                    setFilters((current) => ({
                      ...current,
                      student: event.target.value,
                    }))
                  }
                >
                  <option value="">All students</option>
                  {students.map((student) => (
                    <option key={student.student_id} value={student.student_id}>
                      {student.name} ({student.student_id})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Teacher</span>
                <select
                  value={filters.teacher}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      teacher: event.target.value,
                    }))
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
                <span>Exam type</span>
                <select
                  value={filters.examType}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      examType: event.target.value,
                    }))
                  }
                >
                  <option value="">All exam types</option>
                  {examTypes.map((examType) => (
                    <option key={examType} value={examType}>
                      {examType}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Status</span>
                <select
                  value={filters.status}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      status: event.target.value,
                    }))
                  }
                >
                  <option value="">All statuses</option>
                  {RESULT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="admin-results-filter-actions">
              <button
                type="button"
                className="admin-results-button secondary"
                onClick={clearFilters}
                disabled={
                  Object.values(filters).every((value) => !value)
                }
              >
                Clear filters
              </button>
              <span aria-live="polite">
                Showing {formatCount(filteredResults.length)} of{" "}
                {formatCount(results.length)} results
                {loading ? " · refreshing…" : ""}
              </span>
            </div>
          </form>

          {actionError && (
            <div className="admin-results-inline-error" role="alert">
              {actionError}
            </div>
          )}
          {actionMessage && (
            <div className="admin-results-success" role="status">
              {actionMessage}
            </div>
          )}

          <section className="report-panel admin-results-table-panel">
            <div className="report-panel-heading">
              <div>
                <h3>All results</h3>
                <p>
                  {loading
                    ? "Refreshing results…"
                    : `${formatCount(filteredResults.length)} result${
                        filteredResults.length === 1 ? "" : "s"
                      }`}
                </p>
              </div>
            </div>

            {filteredResults.length === 0 ? (
              <div className="admin-results-state" role="status">
                {results.length === 0
                  ? "No results are available."
                  : "No results match the selected filters."}
              </div>
            ) : (
              <div className="academic-table-wrapper">
                <table className="academic-table admin-results-records-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Course</th>
                      <th>Teacher</th>
                      <th>Exam</th>
                      <th>Marks</th>
                      <th>Percentage</th>
                      <th>Grade</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredResults.map((result) => {
                      const isWorking = actionResultId === result.id;

                      return (
                        <tr key={result.id}>
                          <td>
                            <strong>{displayValue(result.student_name)}</strong>
                            <span>{displayValue(result.student_id)}</span>
                          </td>
                          <td>
                            <strong>{displayValue(result.course_title)}</strong>
                            <span>{displayValue(result.course_code)}</span>
                          </td>
                          <td>
                            <strong>{displayValue(result.teacher_name)}</strong>
                            <span>{displayValue(result.employee_id)}</span>
                          </td>
                          <td>{displayValue(result.exam_type)}</td>
                          <td>
                            {displayValue(result.marks_obtained)} /{" "}
                            {displayValue(result.total_marks)}
                          </td>
                          <td>
                            {result.percentage === null ||
                            result.percentage === undefined
                              ? "—"
                              : `${result.percentage}%`}
                          </td>
                          <td>{displayValue(result.grade)}</td>
                          <td>{displayValue(result.exam_date)}</td>
                          <td><StatusPill status={result.status} /></td>
                          <td>
                            {result.status === "submitted" ? (
                              <div className="admin-results-row-actions">
                                <button
                                  type="button"
                                  className="admin-results-button"
                                  onClick={() => reviewResult(result, "publish")}
                                  disabled={actionResultId !== null || loading}
                                >
                                  {isWorking && actionType === "publish"
                                    ? "Publishing…"
                                    : "Publish"}
                                </button>
                                <button
                                  type="button"
                                  className="admin-results-button secondary"
                                  onClick={() => reviewResult(result, "reject")}
                                  disabled={actionResultId !== null || loading}
                                >
                                  {isWorking && actionType === "reject"
                                    ? "Returning…"
                                    : "Reject"}
                                </button>
                              </div>
                            ) : (
                              <span className="admin-results-readonly">
                                Read-only
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default AdminResults;
