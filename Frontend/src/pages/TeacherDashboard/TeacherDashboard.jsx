import { useEffect, useState } from "react";
import "../TeacherPanel.css";

export default function TeacherDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError("");
      try {
        const response = await fetch("/teacher/dashboard/", { credentials:"include", signal:controller.signal });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || "Unable to load dashboard");
        setData(json);
      } catch (e) {
        if (e.name !== "AbortError") setError(e.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [retry]);

  if (loading) return <div className="teacher-empty">Loading dashboard...</div>;
  if (error) return <div className="teacher-error">{error}<br/><button className="teacher-button" onClick={() => setRetry(v => v + 1)}>Retry</button></div>;
  if (!data) return <div className="teacher-empty">Dashboard data unavailable.</div>;
  return (
    <div className="teacher-page">
      <div className="teacher-header"><div><h1>Teacher Dashboard</h1><p>{data.teacher.name} · {data.teacher.designation}</p></div></div>
      <div className="teacher-grid">
        <div className="teacher-card"><h3>My Courses</h3><strong>{data.my_courses_count}</strong></div>
        <div className="teacher-card"><h3>My Students</h3><strong>{data.my_students_count}</strong></div>
        <div className="teacher-card"><h3>Attendance Rate</h3><strong>{data.attendance_rate == null ? "Unavailable" : `${data.attendance_rate}%`}</strong></div>
        <div className="teacher-card"><h3>Average Class Score</h3><strong>{data.average_class_score == null ? "Unavailable" : `${data.average_class_score}%`}</strong></div>
      </div>
      <div className="teacher-grid" style={{gridTemplateColumns:"2fr 1fr"}}>
        <div className="teacher-card"><h3>Attendance by Course</h3>{data.attendance_by_course.length ? data.attendance_by_course.map(c => <p key={c.course_code}>{c.course_code}: {c.attendance_rate == null ? "Unavailable" : `${c.attendance_rate}%`}</p>) : <p>No attendance records.</p>}</div>
        <div className="teacher-card"><h3>Today's Schedule</h3>{data.today_schedule.length ? data.today_schedule.map(s => <p key={s.id}>{s.start_time}-{s.end_time} · {s.course_code} · {s.room}</p>) : <p>No classes scheduled today.</p>}</div>
      </div>
      <div className="teacher-card"><h3>Recent Marks Entered</h3>{data.recent_marks.length ? <div className="teacher-table-wrap"><table className="teacher-table"><thead><tr><th>Student</th><th>Course</th><th>Exam</th><th>Marks</th><th>Exam Date</th></tr></thead><tbody>{data.recent_marks.map(r => <tr key={r.id}><td>{r.student_name}<br/><small>{r.student_id}</small></td><td>{r.course_code}</td><td>{r.exam_type}</td><td>{r.marks_obtained}/{r.total_marks}</td><td>{r.exam_date}</td></tr>)}</tbody></table></div> : <p>No marks entered.</p>}</div>
    </div>
  );
}
