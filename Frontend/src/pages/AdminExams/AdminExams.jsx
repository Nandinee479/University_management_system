import { useEffect, useMemo, useState } from "react";
import { fetchTeacherApi } from "../teacherApi.js";
import "../Reports/Reports.css";
import "./AdminExams.css";

const EMPTY_FORM = {
  course_id: "",
  title: "",
  exam_date: "",
  start_time: "",
  end_time: "",
  room: "",
};

const EMPTY_FILTERS = { course: "", date: "", status: "" };
const STATUSES = ["draft", "published", "cancelled"];

function ExamStatus({ status }) {
  const value = String(status || "").toLowerCase();
  return (
    <span className={`admin-exams-status ${value}`}>
      {value ? value.charAt(0).toUpperCase() + value.slice(1) : "Unknown"}
    </span>
  );
}

export default function AdminExams() {
  const [exams, setExams] = useState([]);
  const [courses, setCourses] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadData() {
      setLoading(true);
      setLoadError("");
      try {
        const [examData, courseData] = await Promise.all([
          fetchTeacherApi("/admin/exams/", { signal: controller.signal }, "Unable to load exams"),
          fetchTeacherApi("/admin/courses/", { signal: controller.signal }, "Unable to load courses"),
        ]);
        if (
          examData.success !== true || !Array.isArray(examData.exams) ||
          courseData.success !== true || !Array.isArray(courseData.courses)
        ) {
          throw new Error("The server returned incomplete exam management data.");
        }
        if (controller.signal.aborted) return;
        setExams(examData.exams);
        setCourses(courseData.courses);
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Unable to load exam data.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadData();
    return () => controller.abort();
  }, [reloadCount]);

  const filteredExams = useMemo(
    () => exams.filter((exam) =>
      (!filters.course || String(exam.course_id) === filters.course) &&
      (!filters.date || exam.exam_date === filters.date) &&
      (!filters.status || exam.status === filters.status)
    ),
    [exams, filters]
  );

  function openCreateForm() {
    setEditingExam(null);
    setForm({ ...EMPTY_FORM, course_id: courses.length ? String(courses[0].id) : "" });
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setModalOpen(true);
  }

  function openEditForm(exam) {
    setEditingExam(exam);
    setForm({
      course_id: String(exam.course_id),
      title: exam.title,
      exam_date: exam.exam_date,
      start_time: exam.start_time,
      end_time: exam.end_time,
      room: exam.room,
    });
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setModalOpen(true);
  }

  function closeForm() {
    if (saving) return;
    setModalOpen(false);
    setEditingExam(null);
    setForm(EMPTY_FORM);
    setFormError("");
  }

  async function saveExam(event) {
    event.preventDefault();
    if (saving) return;
    if (!form.course_id || !form.title.trim() || !form.exam_date || !form.start_time || !form.end_time || !form.room.trim()) {
      setFormError("Complete every field before saving the exam.");
      return;
    }
    if (form.end_time <= form.start_time) {
      setFormError("End time must be later than start time.");
      return;
    }

    const payload = {
      course_id: Number(form.course_id),
      title: form.title.trim(),
      exam_date: form.exam_date,
      start_time: form.start_time,
      end_time: form.end_time,
      room: form.room.trim(),
    };
    setSaving(true);
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    try {
      const data = await fetchTeacherApi(
        editingExam ? `/admin/exams/${editingExam.id}/update/` : "/admin/exams/create/",
        {
          method: editingExam ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        "Unable to save the exam"
      );
      if (data.success !== true || !data.exam) {
        throw new Error(data.error || "The server did not confirm the exam save.");
      }
      setSuccessMessage(data.message || (editingExam ? "Exam updated successfully." : "Exam created successfully."));
      setModalOpen(false);
      setEditingExam(null);
      setForm(EMPTY_FORM);
      setReloadCount((count) => count + 1);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to save the exam.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(exam, action) {
    if (busyAction) return;
    if (action === "cancel" && !window.confirm(`Cancel “${exam.title}” for ${exam.course_code}?`)) return;
    setBusyAction({ id: exam.id, action });
    setActionError("");
    setSuccessMessage("");
    try {
      const data = await fetchTeacherApi(
        `/admin/exams/${exam.id}/${action}/`,
        { method: "POST" },
        `Unable to ${action} the exam`
      );
      if (data.success !== true) {
        throw new Error(data.error || `Unable to ${action} the exam.`);
      }
      setSuccessMessage(data.message || `Exam ${action === "publish" ? "published" : "cancelled"} successfully.`);
      setReloadCount((count) => count + 1);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : `Unable to ${action} the exam.`);
    } finally {
      setBusyAction(null);
    }
  }

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormError("");
  }

  return (
    <div className="reports-page admin-exams-page">
      <header className="reports-heading">
        <div className="reports-title-area">
          <h1>Exam Management</h1>
          <p>Schedule, update, publish, and cancel course examinations.</p>
        </div>
        <button type="button" className="admin-exams-primary" onClick={openCreateForm} disabled={loading || courses.length === 0}>
          <span aria-hidden="true">＋</span> Add exam
        </button>
      </header>

      {successMessage && <div className="admin-exams-notice success" role="status">{successMessage}</div>}
      {actionError && <div className="admin-exams-notice error" role="alert">{actionError}</div>}

      {loading ? (
        <div className="admin-exams-state" role="status">Loading exams…</div>
      ) : loadError ? (
        <div className="admin-exams-state error" role="alert">
          <p>{loadError}</p>
          <button type="button" className="admin-exams-button" onClick={() => setReloadCount((count) => count + 1)}>Retry</button>
        </div>
      ) : (
        <>
          <form className="report-panel admin-exams-filter-panel" onSubmit={(event) => event.preventDefault()}>
            <div className="report-panel-heading">
              <div><h3>Filter exams</h3><p>Find exams by course, date, or publication status.</p></div>
            </div>
            <div className="admin-exams-filter-grid">
              <label><span>Course</span>
                <select value={filters.course} onChange={(event) => setFilters((current) => ({ ...current, course: event.target.value }))}>
                  <option value="">All courses</option>
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.course_code} — {course.title}</option>)}
                </select>
              </label>
              <label><span>Date</span>
                <input type="date" value={filters.date} onChange={(event) => setFilters((current) => ({ ...current, date: event.target.value }))} />
              </label>
              <label><span>Status</span>
                <select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
                  <option value="">All statuses</option>
                  {STATUSES.map((status) => <option key={status} value={status}>{status.charAt(0).toUpperCase() + status.slice(1)}</option>)}
                </select>
              </label>
            </div>
            <div className="admin-exams-filter-actions">
              <span>{filteredExams.length} exam{filteredExams.length === 1 ? "" : "s"}</span>
              <button type="button" className="admin-exams-button secondary" onClick={() => setFilters(EMPTY_FILTERS)} disabled={!filters.course && !filters.date && !filters.status}>Clear filters</button>
            </div>
          </form>

          <section className="report-panel admin-exams-table-panel">
            <div className="report-panel-heading">
              <div><h3>Scheduled exams</h3><p>Manage the exam calendar and publication status.</p></div>
            </div>
            {filteredExams.length === 0 ? (
              <div className="admin-exams-state" role="status">{exams.length ? "No exams match the selected filters." : "No exams have been scheduled yet."}</div>
            ) : (
              <div className="admin-exams-table-wrap">
                <table className="admin-exams-table">
                  <thead><tr><th>Exam</th><th>Course</th><th>Assigned teacher</th><th>Date</th><th>Time</th><th>Room</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>{filteredExams.map((exam) => (
                    <tr key={exam.id}>
                      <td><strong>{exam.title}</strong></td>
                      <td><strong>{exam.course_code}</strong><span>{exam.course_title}</span></td>
                      <td>{exam.teacher_name || "No assigned teacher"}</td>
                      <td>{exam.exam_date}</td>
                      <td>{exam.start_time} – {exam.end_time}</td>
                      <td>{exam.room}</td>
                      <td><ExamStatus status={exam.status} /></td>
                      <td><div className="admin-exams-row-actions">
                        <button type="button" className="admin-exams-button secondary" onClick={() => openEditForm(exam)} disabled={Boolean(busyAction)}>Edit</button>
                        {exam.status === "draft" && <button type="button" className="admin-exams-button" onClick={() => changeStatus(exam, "publish")} disabled={Boolean(busyAction)}>{busyAction?.id === exam.id && busyAction.action === "publish" ? "Publishing…" : "Publish"}</button>}
                        {exam.status !== "cancelled" && <button type="button" className="admin-exams-button danger" onClick={() => changeStatus(exam, "cancel")} disabled={Boolean(busyAction)}>{busyAction?.id === exam.id && busyAction.action === "cancel" ? "Cancelling…" : "Cancel"}</button>}
                      </div></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {modalOpen && (
        <div className="admin-exams-modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}>
          <section className="admin-exams-modal" role="dialog" aria-modal="true" aria-labelledby="admin-exam-form-title">
            <header className="admin-exams-modal-heading">
              <div><h2 id="admin-exam-form-title">{editingExam ? "Edit exam" : "Add exam"}</h2><p>Enter the course and exam schedule details.</p></div>
              <button type="button" aria-label="Close exam form" onClick={closeForm} disabled={saving}>×</button>
            </header>
            <form onSubmit={saveExam}>
              <label><span>Course</span>
                <select required value={form.course_id} onChange={(event) => setField("course_id", event.target.value)}>
                  <option value="" disabled>Select a course</option>
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.course_code} — {course.title}</option>)}
                </select>
              </label>
              <label><span>Exam title</span><input required maxLength={100} value={form.title} onChange={(event) => setField("title", event.target.value)} placeholder="e.g. Midterm Examination" /></label>
              <label><span>Exam date</span><input required type="date" value={form.exam_date} onChange={(event) => setField("exam_date", event.target.value)} /></label>
              <label><span>Start time</span><input required type="time" value={form.start_time} onChange={(event) => setField("start_time", event.target.value)} /></label>
              <label><span>End time</span><input required type="time" value={form.end_time} onChange={(event) => setField("end_time", event.target.value)} /></label>
              <label><span>Room</span><input required maxLength={100} value={form.room} onChange={(event) => setField("room", event.target.value)} placeholder="Building and room" /></label>
              {formError && <div className="admin-exams-form-error" role="alert">{formError}</div>}
              <div className="admin-exams-modal-actions">
                <button type="button" className="admin-exams-button secondary" onClick={closeForm} disabled={saving}>Cancel</button>
                <button type="submit" className="admin-exams-button" disabled={saving || courses.length === 0}>{saving ? "Saving…" : editingExam ? "Save changes" : "Create exam"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
