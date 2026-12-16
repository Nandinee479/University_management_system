import { useEffect, useMemo, useState } from "react";
import "../TeacherPanel.css";
import { fetchTeacherApi } from "../teacherApi.js";
import "./TeacherExams.css";

const EMPTY_FILTERS = { course: "", date: "", status: "" };
const STATUSES = ["draft", "published", "cancelled"];

function formatDate(value) {
  if (!value) return "Unavailable";
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString();
}

export default function TeacherExams() {
  const [exams, setExams] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadExams() {
      setLoading(true);
      setError("");
      try {
        const data = await fetchTeacherApi(
          "/teacher/exams/",
          { signal: controller.signal },
          "Unable to load exams"
        );
        if (data.success !== true || !Array.isArray(data.exams)) {
          throw new Error("The server returned an invalid exam list.");
        }
        if (!controller.signal.aborted) setExams(data.exams);
      } catch (loadError) {
        if (!controller.signal.aborted && loadError.name !== "AbortError") {
          setError(loadError instanceof Error ? loadError.message : "Unable to load exams.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadExams();
    return () => controller.abort();
  }, [retry]);

  const courses = useMemo(() => {
    const byId = new Map();
    exams.forEach((exam) => byId.set(String(exam.course_id), exam));
    return [...byId.values()].sort((a, b) => a.course_code.localeCompare(b.course_code));
  }, [exams]);

  const filteredExams = exams.filter((exam) =>
    (!filters.course || String(exam.course_id) === filters.course) &&
    (!filters.date || exam.exam_date === filters.date) &&
    (!filters.status || exam.status === filters.status)
  );

  return (
    <div className="teacher-page teacher-exams-page">
      <div className="teacher-header">
        <div><h1>Exams</h1><p>Exam schedule for your assigned courses</p></div>
      </div>

      <section className="teacher-card teacher-exams-filters" aria-label="Filter exams">
        <h3>Filter exams</h3>
        <div className="teacher-exams-filter-grid">
          <label>Course
            <select value={filters.course} onChange={(event) => setFilters((current) => ({ ...current, course: event.target.value }))}>
              <option value="">All courses</option>
              {courses.map((exam) => <option key={exam.course_id} value={exam.course_id}>{exam.course_code} · {exam.course_name}</option>)}
            </select>
          </label>
          <label>Date
            <input type="date" value={filters.date} onChange={(event) => setFilters((current) => ({ ...current, date: event.target.value }))} />
          </label>
          <label>Status
            <select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
              <option value="">All statuses</option>
              {STATUSES.map((status) => <option key={status} value={status}>{status.charAt(0).toUpperCase() + status.slice(1)}</option>)}
            </select>
          </label>
        </div>
        <div className="teacher-exams-filter-footer">
          <span>{filteredExams.length} exam{filteredExams.length === 1 ? "" : "s"}</span>
          <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} disabled={!filters.course && !filters.date && !filters.status}>Clear filters</button>
        </div>
      </section>

      <section className="teacher-card teacher-exams-list">
        <div className="teacher-exams-section-heading"><div><h3>Exam schedule</h3><p>Draft, published, and cancelled exams for your courses.</p></div></div>
        {loading ? (
          <p className="teacher-empty" role="status">Loading exams…</p>
        ) : error ? (
          <div className="teacher-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRetry((count) => count + 1)}>Retry</button></div>
        ) : filteredExams.length === 0 ? (
          <p className="teacher-empty" role="status">{exams.length ? "No exams match the selected filters." : "No exams are scheduled for your assigned courses."}</p>
        ) : (
          <div className="teacher-table-wrap teacher-exams-table-wrap">
            <table className="teacher-table teacher-exams-table">
              <thead><tr><th>Course</th><th>Exam</th><th>Date</th><th>Time</th><th>Room</th><th>Status</th></tr></thead>
              <tbody>{filteredExams.map((exam) => (
                <tr key={exam.id}>
                  <td><strong>{exam.course_name}</strong><small>{exam.course_code}</small></td>
                  <td>{exam.title}</td>
                  <td>{formatDate(exam.exam_date)}</td>
                  <td>{exam.start_time} – {exam.end_time}</td>
                  <td>{exam.room}</td>
                  <td><span className={`teacher-exam-status ${exam.status}`}>{exam.status}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
