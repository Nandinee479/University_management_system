import { useEffect, useMemo, useState } from "react";
import "../TeacherPanel.css";
import "./TeacherResults.css";
import { fetchTeacherApi } from "../teacherApi.js";

const EXAM_TYPES = ["Midterm", "Final", "Quiz", "Assignment"];

function getTodayDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

function isEditableDraft(result) {
  return result?.status === "draft" && result.editable === true;
}

export default function TeacherResults() {
  const [courses, setCourses] = useState([]);
  const [formCourse, setFormCourse] = useState("");
  const [examType, setExamType] = useState(EXAM_TYPES[0]);
  const [examDate, setExamDate] = useState(getTodayDate);
  const [students, setStudents] = useState([]);
  const [courseResults, setCourseResults] = useState([]);
  const [results, setResults] = useState([]);
  const [summary, setSummary] = useState(null);
  const [filters, setFilters] = useState({
    course: "",
    examType: "",
    search: "",
  });
  const [entryValues, setEntryValues] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [courseResultsLoading, setCourseResultsLoading] = useState(false);
  const [resultsLoading, setResultsLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [coursesError, setCoursesError] = useState("");
  const [studentsError, setStudentsError] = useState("");
  const [courseResultsError, setCourseResultsError] = useState("");
  const [resultsError, setResultsError] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [savingStudentId, setSavingStudentId] = useState("");
  const [submittingResultId, setSubmittingResultId] = useState(null);
  const [deletingResultId, setDeletingResultId] = useState(null);
  const [courseRetry, setCourseRetry] = useState(0);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCourses() {
      setCoursesLoading(true);
      setCoursesError("");
      try {
        const data = await fetchTeacherApi(
          "/teacher/courses/",
          { signal: controller.signal },
          "Unable to load assigned courses"
        );
        const assignedCourses = data.courses || [];
        setCourses(assignedCourses);
        setFormCourse((currentCourse) => {
          if (
            currentCourse &&
            assignedCourses.some((course) => String(course.id) === currentCourse)
          ) {
            return currentCourse;
          }
          return assignedCourses.length ? String(assignedCourses[0].id) : "";
        });
      } catch (error) {
        if (error.name !== "AbortError") {
          setCoursesError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCoursesLoading(false);
        }
      }
    }

    loadCourses();
    return () => controller.abort();
  }, [courseRetry]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStudents() {
      if (!formCourse) {
        setStudents([]);
        setStudentsError("");
        setStudentsLoading(false);
        return;
      }

      const params = new URLSearchParams({ course: formCourse });
      setStudentsLoading(true);
      setStudentsError("");
      try {
        const data = await fetchTeacherApi(
          `/teacher/students/?${params}`,
          { signal: controller.signal },
          "Unable to load enrolled students"
        );
        setStudents(data.students || []);
      } catch (error) {
        if (error.name !== "AbortError") {
          setStudents([]);
          setStudentsError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setStudentsLoading(false);
        }
      }
    }

    loadStudents();

    return () => controller.abort();
  }, [formCourse]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCourseResults() {
      if (!formCourse) {
        setCourseResults([]);
        setCourseResultsError("");
        setCourseResultsLoading(false);
        return;
      }

      const params = new URLSearchParams({ course: formCourse });
      setCourseResultsLoading(true);
      setCourseResultsError("");
      try {
        const data = await fetchTeacherApi(
          `/teacher/results/?${params}`,
          { signal: controller.signal },
          "Unable to check existing course results"
        );
        setCourseResults(data.results || []);
      } catch (error) {
        if (error.name !== "AbortError") {
          setCourseResults([]);
          setCourseResultsError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCourseResultsLoading(false);
        }
      }
    }

    loadCourseResults();

    return () => controller.abort();
  }, [formCourse, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (filters.course) params.set("course", filters.course);
    if (filters.examType) params.set("exam_type", filters.examType);
    if (filters.search.trim()) params.set("search", filters.search.trim());

    async function loadResults() {
      setResultsLoading(true);
      setResultsError("");
      try {
        const data = await fetchTeacherApi(
          `/teacher/results/?${params}`,
          { signal: controller.signal },
          "Unable to load results"
        );
        setResults(data.results || []);
      } catch (error) {
        if (error.name !== "AbortError") {
          setResultsError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setResultsLoading(false);
        }
      }
    }

    loadResults();
    return () => controller.abort();
  }, [filters, refresh]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSummary() {
      setSummaryLoading(true);
      setSummaryError("");
      try {
        const data = await fetchTeacherApi(
          "/teacher/results/summary/",
          { signal: controller.signal },
          "Unable to load result summary"
        );
        setSummary(data);
      } catch (error) {
        if (error.name !== "AbortError") {
          setSummaryError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSummaryLoading(false);
        }
      }
    }

    loadSummary();
    return () => controller.abort();
  }, [refresh]);

  const matchingResults = useMemo(() => {
    const matches = new Map();
    for (const result of courseResults) {
      if (result.exam_type === examType && result.exam_date === examDate) {
        matches.set(result.student_id, result);
      }
    }
    return matches;
  }, [courseResults, examDate, examType]);

  function changeEntryScope(change) {
    setEntryValues({});
    setFieldErrors({});
    setActionError("");
    setMessage("");
    change();
  }

  function updateEntry(studentId, field, value) {
    setEntryValues((current) => ({
      ...current,
      [studentId]: {
        ...current[studentId],
        [field]: value,
      },
    }));
    setFieldErrors((current) => ({
      ...current,
      [studentId]: "",
    }));
    setActionError("");
    setMessage("");
  }

  function getStudentEntry(studentId, existingResult) {
    const defaults = {
      marks_obtained: isEditableDraft(existingResult)
        ? existingResult.marks_obtained
        : "",
      total_marks: isEditableDraft(existingResult)
        ? existingResult.total_marks
        : "",
    };
    return { ...defaults, ...entryValues[studentId] };
  }

  async function saveDraft(student) {
    if (savingStudentId) {
      return;
    }
    if (!formCourse || !examType.trim() || !examDate) {
      setActionError("Select a course, exam type, and exam date before saving.");
      return;
    }

    const existingResult = matchingResults.get(student.student_id);
    const editable = existingResult && isEditableDraft(existingResult);
    if (existingResult && !editable) {
      setActionError("This result already exists and is read-only.");
      return;
    }

    const values = getStudentEntry(student.student_id, existingResult);
    if (values.marks_obtained === "" || values.total_marks === "") {
      setFieldErrors((current) => ({
        ...current,
        [student.student_id]: "Enter both obtained marks and total marks.",
      }));
      return;
    }

    const marks = Number(values.marks_obtained);
    const total = Number(values.total_marks);
    let validationError = "";
    if (!Number.isFinite(marks) || marks < 0) {
      validationError = "Obtained marks must be a valid number of zero or more.";
    } else if (!Number.isFinite(total) || total <= 0) {
      validationError = "Total marks must be greater than zero.";
    } else if (marks > total) {
      validationError = "Obtained marks cannot exceed total marks.";
    }

    if (validationError) {
      setFieldErrors((current) => ({
        ...current,
        [student.student_id]: validationError,
      }));
      return;
    }

    setSavingStudentId(student.student_id);
    setActionError("");
    setMessage("");
    try {
      const payload = {
        course: Number(formCourse),
        student_id: student.student_id,
        exam_type: examType,
        marks_obtained: marks,
        total_marks: total,
        exam_date: examDate,
      };
      const url = editable
        ? `/teacher/results/${existingResult.id}/update/`
        : "/teacher/results/create/";
      const response = await fetchTeacherApi(
        url,
        {
          method: editable ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        "Unable to save draft result"
      );
      setMessage(response.message || "Draft result saved.");
      setFieldErrors((current) => ({
        ...current,
        [student.student_id]: "",
      }));
      setRefresh((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setSavingStudentId("");
    }
  }

  async function submitResult(result) {
    if (!isEditableDraft(result) || submittingResultId !== null) {
      return;
    }
    if (
      !window.confirm(
        "Submit this draft for Admin review? It cannot be edited or deleted after submission."
      )
    ) {
      return;
    }

    setSubmittingResultId(result.id);
    setActionError("");
    setMessage("");
    try {
      const response = await fetchTeacherApi(
        `/teacher/results/${result.id}/submit/`,
        { method: "POST" },
        "Unable to submit result"
      );
      setMessage(response.message || "Result submitted for Admin review.");
      setRefresh((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setSubmittingResultId(null);
    }
  }

  async function deleteResult(result) {
    if (!isEditableDraft(result) || deletingResultId !== null) {
      return;
    }
    if (!window.confirm("Delete this draft result? This action cannot be undone.")) {
      return;
    }

    setDeletingResultId(result.id);
    setActionError("");
    setMessage("");
    try {
      const response = await fetchTeacherApi(
        `/teacher/results/${result.id}/delete/`,
        { method: "DELETE" },
        "Unable to delete draft result"
      );
      setMessage(response.message || "Draft result deleted.");
      setRefresh((current) => current + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setDeletingResultId(null);
    }
  }

  const entryUnavailable =
    !formCourse || studentsLoading || courseResultsLoading || Boolean(studentsError) ||
    Boolean(courseResultsError);

  return (
    <div className="teacher-page teacher-results-page">
      <div className="teacher-header">
        <div>
          <h1>Results / Marks</h1>
          <p>Enter course results, save drafts, and submit them for Admin review.</p>
        </div>
      </div>

      <section className="teacher-grid teacher-result-summary" aria-label="Result summary">
        {[
          ["Average score", summary?.average_score],
          ["Top score", summary?.top_score],
          ["Pass rate", summary?.pass_rate],
          ["Total results", summary?.total_result_entries],
        ].map(([label, value]) => (
          <div className="teacher-card" key={label}>
            <h3>{label}</h3>
            <strong>
              {summaryLoading
                ? "Loading..."
                : summaryError
                  ? "Unavailable"
                  : value == null
                    ? label === "Total results"
                      ? "0"
                      : "Unavailable"
                    : label === "Total results"
                      ? value
                      : `${value}%`}
            </strong>
          </div>
        ))}
      </section>
      {summaryError && <div className="teacher-error" role="alert">{summaryError}</div>}

      <section className="teacher-card teacher-result-entry" id="result-entry">
        <div className="teacher-result-section-heading">
          <div>
            <h2>Enter course results</h2>
            <p>Students are loaded from the selected course’s enrolled roster.</p>
          </div>
        </div>

        <div className="teacher-result-controls">
          <label>
            Assigned course
            <select
              value={formCourse}
              disabled={coursesLoading || !courses.length}
              onChange={(event) =>
                changeEntryScope(() => setFormCourse(event.target.value))
              }
            >
              <option value="">Select a course</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.course_code} — {course.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Exam type
            <select
              value={EXAM_TYPES.includes(examType) ? examType : "Other"}
              onChange={(event) =>
                changeEntryScope(() =>
                  setExamType(event.target.value === "Other" ? "" : event.target.value)
                )
              }
            >
              {EXAM_TYPES.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
              <option value="Other">Other</option>
            </select>
            {!EXAM_TYPES.includes(examType) && (
              <input
                type="text"
                required
                maxLength="50"
                aria-label="Custom exam type"
                placeholder="Enter exam type"
                value={examType}
                onChange={(event) =>
                  changeEntryScope(() => setExamType(event.target.value))
                }
              />
            )}
          </label>
          <label>
            Exam date
            <input
              type="date"
              required
              value={examDate}
              onChange={(event) =>
                changeEntryScope(() => setExamDate(event.target.value))
              }
            />
          </label>
        </div>

        {coursesLoading ? (
          <div className="teacher-empty" role="status">Loading assigned courses...</div>
        ) : coursesError ? (
          <div className="teacher-error" role="alert">
            {coursesError}
            <button
              className="teacher-button secondary"
              type="button"
              onClick={() => setCourseRetry((current) => current + 1)}
            >
              Retry
            </button>
          </div>
        ) : !courses.length ? (
          <div className="teacher-empty">No courses are assigned to your account.</div>
        ) : studentsLoading || courseResultsLoading ? (
          <div className="teacher-empty" role="status">
            {studentsLoading ? "Loading enrolled students..." : "Checking existing results..."}
          </div>
        ) : studentsError || courseResultsError ? (
          <div className="teacher-error" role="alert">
            {studentsError || courseResultsError}
            <button
              className="teacher-button secondary"
              type="button"
              onClick={() => setRefresh((current) => current + 1)}
            >
              Retry
            </button>
          </div>
        ) : !students.length ? (
          <div className="teacher-empty">No students are enrolled in this course.</div>
        ) : (
          <div className="teacher-table-wrap teacher-result-roster-wrap">
            <table className="teacher-table teacher-result-roster">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Obtained marks</th>
                  <th>Total marks</th>
                  <th>Draft action</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => {
                  const existingResult = matchingResults.get(student.student_id);
                  const editable = existingResult && isEditableDraft(existingResult);
                  const entry = getStudentEntry(student.student_id, existingResult);
                  const rowSaving = savingStudentId === student.student_id;

                  return (
                    <tr key={student.student_id}>
                      <td>
                        <strong>{student.name}</strong>
                        <small>{student.student_id}</small>
                      </td>
                      <td>
                        <input
                          aria-label={`Obtained marks for ${student.name}`}
                          type="number"
                          min="0"
                          step="0.01"
                          value={entry.marks_obtained}
                          disabled={entryUnavailable || Boolean(existingResult && !editable) || rowSaving}
                          onChange={(event) =>
                            updateEntry(student.student_id, "marks_obtained", event.target.value)
                          }
                        />
                      </td>
                      <td>
                        <input
                          aria-label={`Total marks for ${student.name}`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={entry.total_marks}
                          disabled={entryUnavailable || Boolean(existingResult && !editable) || rowSaving}
                          onChange={(event) =>
                            updateEntry(student.student_id, "total_marks", event.target.value)
                          }
                        />
                      </td>
                      <td>
                        {existingResult && !editable ? (
                          <span className={`teacher-result-status status-${existingResult.status}`}>
                            Existing {existingResult.status} result
                          </span>
                        ) : (
                          <button
                            className="teacher-button"
                            type="button"
                            disabled={entryUnavailable || rowSaving}
                            onClick={() => saveDraft(student)}
                          >
                            {rowSaving
                              ? "Saving..."
                              : editable
                                ? "Update draft"
                                : "Save draft"}
                          </button>
                        )}
                        {fieldErrors[student.student_id] && (
                          <small className="teacher-result-field-error" role="alert">
                            {fieldErrors[student.student_id]}
                          </small>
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

      {actionError && <div className="teacher-error" role="alert">{actionError}</div>}
      {message && <div className="teacher-result-success" role="status">{message}</div>}

      <section className="teacher-page teacher-result-list">
        <div className="teacher-result-section-heading">
          <div>
            <h2>Existing results</h2>
            <p>Only your own draft results can be changed or deleted.</p>
          </div>
        </div>

        <div className="teacher-toolbar teacher-result-filters">
          <label>
            Course
            <select
              value={filters.course}
              onChange={(event) =>
                setFilters((current) => ({ ...current, course: event.target.value }))
              }
            >
              <option value="">All assigned courses</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.course_code} — {course.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Exam type
            <select
              value={filters.examType}
              onChange={(event) =>
                setFilters((current) => ({ ...current, examType: event.target.value }))
              }
            >
              <option value="">All exam types</option>
              {EXAM_TYPES.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </label>
          <label className="teacher-result-search">
            Search student
            <input
              type="search"
              placeholder="Name or student ID"
              value={filters.search}
              onChange={(event) =>
                setFilters((current) => ({ ...current, search: event.target.value }))
              }
            />
          </label>
        </div>

        {resultsError ? (
          <div className="teacher-error" role="alert">
            {resultsError}
            <button
              className="teacher-button secondary"
              type="button"
              onClick={() => setRefresh((current) => current + 1)}
            >
              Retry
            </button>
          </div>
        ) : resultsLoading ? (
          <div className="teacher-empty" role="status">Loading results...</div>
        ) : !results.length ? (
          <div className="teacher-empty">No results match the selected filters.</div>
        ) : (
          <div className="teacher-table-wrap">
            <table className="teacher-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Course</th>
                  <th>Exam</th>
                  <th>Marks</th>
                  <th>Percentage</th>
                  <th>Grade</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {results.map((result) => {
                  const editable = isEditableDraft(result);
                  const submitting = submittingResultId === result.id;
                  const deleting = deletingResultId === result.id;

                  return (
                    <tr key={result.id}>
                      <td>
                        <strong>{result.student_name}</strong>
                        <small>{result.student_id}</small>
                      </td>
                      <td>
                        <strong>{result.course_code}</strong>
                        <small>{result.course_title}</small>
                      </td>
                      <td>{result.exam_type}</td>
                      <td>{result.marks_obtained} / {result.total_marks}</td>
                      <td>{result.percentage}%</td>
                      <td>{result.grade}</td>
                      <td>{result.exam_date}</td>
                      <td>
                        <span className={`teacher-result-status status-${result.status}`}>
                          {result.status}
                        </span>
                      </td>
                      <td>
                        {editable ? (
                          <div className="teacher-result-row-actions">
                            <button
                              className="teacher-button secondary"
                              type="button"
                              disabled={submitting || deleting || submittingResultId !== null || deletingResultId !== null}
                              onClick={() => {
                                changeEntryScope(() => {
                                  setFormCourse(String(result.course_id));
                                  setExamType(result.exam_type);
                                  setExamDate(result.exam_date);
                                  setEntryValues({
                                    [result.student_id]: {
                                      marks_obtained: result.marks_obtained,
                                      total_marks: result.total_marks,
                                    },
                                  });
                                });
                                document.getElementById("result-entry")?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "start",
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="teacher-button"
                              type="button"
                              disabled={submitting || deleting || submittingResultId !== null || deletingResultId !== null}
                              onClick={() => submitResult(result)}
                            >
                              {submitting ? "Submitting..." : "Submit"}
                            </button>
                            <button
                              className="teacher-button danger"
                              type="button"
                              disabled={submitting || deleting || submittingResultId !== null || deletingResultId !== null}
                              onClick={() => deleteResult(result)}
                            >
                              {deleting ? "Deleting..." : "Delete"}
                            </button>
                          </div>
                        ) : (
                          <span className="teacher-result-readonly">Read-only</span>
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
    </div>
  );
}
