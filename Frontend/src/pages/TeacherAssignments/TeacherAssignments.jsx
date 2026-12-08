import { useEffect, useState } from "react";
import "../TeacherPanel.css";
import "./TeacherAssignments.css";
import { fetchTeacherApi } from "../teacherApi.js";

const EMPTY_FORM = {
  course: "",
  title: "",
  description: "",
  due_date: "",
  total_marks: "",
};

function localDateTimeValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function displayDate(value) {
  if (!value) return "Unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function validateAssignmentForm(form, editing) {
  if (!editing && !form.course) return "Choose a course.";
  if (!form.title.trim()) return "Enter an assignment title.";
  if (!form.due_date || Number.isNaN(new Date(form.due_date).getTime())) {
    return "Choose a valid due date and time.";
  }
  const marks = Number(form.total_marks);
  if (!Number.isFinite(marks) || marks <= 0) {
    return "Total marks must be a positive number.";
  }
  return "";
}

export default function TeacherAssignments() {
  const [courses, setCourses] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [submissionsError, setSubmissionsError] = useState("");
  const [gradeValues, setGradeValues] = useState({});
  const [gradingId, setGradingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPage() {
      setLoading(true);
      setLoadError("");
      try {
        const [courseData, assignmentData] = await Promise.all([
          fetchTeacherApi(
            "/teacher/courses/",
            { signal: controller.signal },
            "Unable to load assigned courses"
          ),
          fetchTeacherApi(
            "/teacher/assignments/",
            { signal: controller.signal },
            "Unable to load assignments"
          ),
        ]);
        if (!controller.signal.aborted) {
          setCourses(courseData.courses || []);
          setAssignments(assignmentData.assignments || []);
        }
      } catch (error) {
        if (error.name !== "AbortError") setLoadError(error.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadPage();
    return () => controller.abort();
  }, [refresh]);

  async function loadSubmissions(assignment) {
    setSelectedAssignment(assignment);
    setSubmissionsLoading(true);
    setSubmissionsError("");
    setSubmissions([]);
    try {
      const data = await fetchTeacherApi(
        `/teacher/assignments/${assignment.id}/submissions/`,
        {},
        "Unable to load student submissions"
      );
      setSubmissions(data.submissions || []);
      setGradeValues(Object.fromEntries((data.submissions || []).map((item) => [
        item.id,
        {
          marks: item.marks ?? "",
          feedback: item.feedback ?? "",
        },
      ])));
    } catch (error) {
      setSubmissionsError(error.message);
    } finally {
      setSubmissionsLoading(false);
    }
  }

  function startCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, course: courses.length ? String(courses[0].id) : "" });
    setActionError("");
    setMessage("");
    setFormOpen(true);
  }

  function startEdit(assignment) {
    setEditingId(assignment.id);
    setForm({
      course: String(assignment.course_id),
      title: assignment.title || "",
      description: assignment.description || "",
      due_date: localDateTimeValue(assignment.due_date),
      total_marks: String(assignment.total_marks ?? ""),
    });
    setActionError("");
    setMessage("");
    setFormOpen(true);
  }

  async function saveAssignment(event) {
    event.preventDefault();
    const validationError = validateAssignmentForm(form, editingId !== null);
    if (validationError) {
      setActionError(validationError);
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description,
      due_date: new Date(form.due_date).toISOString(),
      total_marks: form.total_marks,
    };
    const url = editingId === null
      ? "/teacher/assignments/"
      : `/teacher/assignments/${editingId}/`;
    if (editingId === null) payload.course = Number(form.course);

    setSaving(true);
    setActionError("");
    setMessage("");
    try {
      const data = await fetchTeacherApi(
        url,
        {
          method: editingId === null ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        editingId === null ? "Unable to create assignment" : "Unable to update assignment"
      );
      setMessage(data.message || (editingId === null ? "Assignment created." : "Assignment updated."));
      setFormOpen(false);
      setEditingId(null);
      setRefresh((value) => value + 1);
      if (selectedAssignment?.id === editingId) {
        setSelectedAssignment(null);
        setSubmissions([]);
      }
    } catch (error) {
      setActionError(error.message);
    } finally {
      setSaving(false);
    }
  }

  function updateGrade(submissionId, field, value) {
    setGradeValues((current) => ({
      ...current,
      [submissionId]: { ...current[submissionId], [field]: value },
    }));
  }

  async function submitGrade(submission) {
    const values = gradeValues[submission.id] || {};
    const marks = Number(values.marks);
    if (values.marks === "" || !Number.isFinite(marks) || marks < 0) {
      setSubmissionsError("Enter a valid non-negative mark.");
      return;
    }
    if (marks > Number(selectedAssignment.total_marks)) {
      setSubmissionsError(`Marks cannot exceed ${selectedAssignment.total_marks}.`);
      return;
    }

    setGradingId(submission.id);
    setSubmissionsError("");
    setMessage("");
    try {
      await fetchTeacherApi(
        `/teacher/assignment-submissions/${submission.id}/grade/`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ marks: values.marks, feedback: values.feedback || "" }),
        },
        "Unable to submit grade"
      );
      setMessage(`Grade saved for ${submission.student_name}.`);
      await loadSubmissions(selectedAssignment);
    } catch (error) {
      setSubmissionsError(error.message);
    } finally {
      setGradingId(null);
    }
  }

  async function downloadSubmission(submission) {
    setDownloadingId(submission.id);
    setSubmissionsError("");
    try {
      const { blob, filename } = await fetchTeacherApi(
        `/teacher/assignment-submissions/${submission.id}/download/`,
        { responseType: "blob" },
        "Unable to download submission"
      );
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      setSubmissionsError(error.message);
    } finally {
      setDownloadingId(null);
    }
  }

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setActionError("");
  };

  return (
    <div className="teacher-page teacher-assignments-page">
      <div className="teacher-header">
        <div>
          <h1>Assignment Management</h1>
          <p>Create coursework, review submissions, and provide grades.</p>
        </div>
        <button
          type="button"
          className="teacher-button"
          onClick={startCreate}
          disabled={!courses.length || loading}
        >
          Create assignment
        </button>
      </div>

      {message && <div className="teacher-assignment-success" role="status">{message}</div>}
      {actionError && <div className="teacher-error" role="alert">{actionError}</div>}

      {formOpen && (
        <section className="teacher-card teacher-assignment-form-card">
          <div className="teacher-assignment-section-heading">
            <div>
              <h2>{editingId === null ? "New assignment" : "Edit assignment"}</h2>
              <p>Set the course, instructions, deadline, and available marks.</p>
            </div>
            <button type="button" className="teacher-button secondary" onClick={closeForm}>
              Cancel
            </button>
          </div>
          <form className="teacher-assignment-form" onSubmit={saveAssignment}>
            <label>
              Course
              <select
                value={form.course}
                onChange={(event) => setForm({ ...form, course: event.target.value })}
                required
                disabled={editingId !== null}
              >
                <option value="">Select a course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.course_code} · {course.title}
                  </option>
                ))}
              </select>
              {editingId !== null && <small>Course is fixed after creation.</small>}
            </label>
            <label>
              Title
              <input
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                maxLength={200}
                required
              />
            </label>
            <label className="teacher-assignment-wide">
              Description
              <textarea
                rows="3"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </label>
            <label>
              Due date and time
              <input
                type="datetime-local"
                value={form.due_date}
                onChange={(event) => setForm({ ...form, due_date: event.target.value })}
                required
              />
            </label>
            <label>
              Total marks
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={form.total_marks}
                onChange={(event) => setForm({ ...form, total_marks: event.target.value })}
                required
              />
            </label>
            <div className="teacher-assignment-form-actions teacher-assignment-wide">
              <button type="submit" className="teacher-button" disabled={saving}>
                {saving ? "Saving..." : editingId === null ? "Create assignment" : "Save changes"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="teacher-card teacher-assignment-list-card">
        <div className="teacher-assignment-section-heading">
          <div>
            <h2>Your assignments</h2>
            <p>Assignments attached to courses currently assigned to you.</p>
          </div>
          <button
            type="button"
            className="teacher-button secondary"
            onClick={() => setRefresh((value) => value + 1)}
            disabled={loading}
          >
            Refresh
          </button>
        </div>
        {loading ? (
          <div className="teacher-empty">Loading assignments...</div>
        ) : loadError ? (
          <div className="teacher-error" role="alert">
            {loadError}<br />
            <button type="button" className="teacher-button" onClick={() => setRefresh((value) => value + 1)}>
              Retry
            </button>
          </div>
        ) : assignments.length === 0 ? (
          <div className="teacher-empty">No assignments yet. Create one to get started.</div>
        ) : (
          <div className="teacher-table-wrap">
            <table className="teacher-table teacher-assignment-table">
              <thead>
                <tr>
                  <th>Assignment</th>
                  <th>Course</th>
                  <th>Due</th>
                  <th>Total marks</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((assignment) => (
                  <tr key={assignment.id}>
                    <td>
                      <strong>{assignment.title}</strong>
                      <small>{assignment.description || "No description"}</small>
                    </td>
                    <td>{assignment.course_code} · {assignment.course_title}</td>
                    <td>{displayDate(assignment.due_date)}</td>
                    <td>{assignment.total_marks}</td>
                    <td>
                      <div className="teacher-assignment-actions">
                        <button type="button" className="teacher-button secondary" onClick={() => loadSubmissions(assignment)}>
                          Submissions
                        </button>
                        <button type="button" className="teacher-button secondary" onClick={() => startEdit(assignment)}>
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedAssignment && (
        <section className="teacher-card teacher-assignment-submissions-card">
          <div className="teacher-assignment-section-heading">
            <div>
              <h2>Submissions · {selectedAssignment.title}</h2>
              <p>
                {selectedAssignment.course_code} · Due {displayDate(selectedAssignment.due_date)} ·
                {" "}{selectedAssignment.total_marks} marks available
              </p>
            </div>
            <button
              type="button"
              className="teacher-button secondary"
              onClick={() => setSelectedAssignment(null)}
            >
              Close
            </button>
          </div>
          {selectedAssignment.description && (
            <p className="teacher-assignment-description">{selectedAssignment.description}</p>
          )}
          {submissionsLoading ? (
            <div className="teacher-empty">Loading submissions...</div>
          ) : submissionsError ? (
            <div className="teacher-error" role="alert">{submissionsError}</div>
          ) : submissions.length === 0 ? (
            <div className="teacher-empty">No student submissions yet.</div>
          ) : (
            <div className="teacher-assignment-submission-list">
              {submissions.map((submission) => {
                const values = gradeValues[submission.id] || { marks: "", feedback: "" };
                return (
                  <article className="teacher-assignment-submission" key={submission.id}>
                    <div className="teacher-assignment-submission-heading">
                      <div>
                        <h3>{submission.student_name}</h3>
                        <p>{submission.student_id} · Submitted {displayDate(submission.submitted_at)}</p>
                      </div>
                      <span className={`teacher-assignment-status ${submission.marks == null ? "is-pending" : "is-graded"}`}>
                        {submission.marks == null ? "Awaiting grade" : `Graded · ${submission.marks}/${selectedAssignment.total_marks}`}
                      </span>
                    </div>
                    {submission.submission_text && (
                      <div className="teacher-assignment-submission-text">{submission.submission_text}</div>
                    )}
                    {submission.has_file && (
                      <button
                        type="button"
                        className="teacher-button secondary"
                        onClick={() => downloadSubmission(submission)}
                        disabled={downloadingId === submission.id}
                      >
                        {downloadingId === submission.id ? "Downloading..." : "Download attachment"}
                      </button>
                    )}
                    {submission.marks != null && submission.feedback && (
                      <p className="teacher-assignment-existing-feedback">
                        Previous feedback: {submission.feedback}
                      </p>
                    )}
                    <div className="teacher-assignment-grade-form">
                      <label>
                        Marks
                        <input
                          type="number"
                          min="0"
                          max={selectedAssignment.total_marks}
                          step="0.01"
                          value={values.marks}
                          onChange={(event) => updateGrade(submission.id, "marks", event.target.value)}
                        />
                      </label>
                      <label>
                        Feedback
                        <textarea
                          rows="2"
                          value={values.feedback}
                          onChange={(event) => updateGrade(submission.id, "feedback", event.target.value)}
                        />
                      </label>
                      <button
                        type="button"
                        className="teacher-button"
                        onClick={() => submitGrade(submission)}
                        disabled={gradingId === submission.id}
                      >
                        {gradingId === submission.id ? "Saving..." : "Save grade"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
