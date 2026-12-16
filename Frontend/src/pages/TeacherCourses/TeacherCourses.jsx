import { useEffect, useState } from "react";
import "../TeacherPanel.css";
import { fetchTeacherApi } from "../teacherApi.js";

export default function TeacherCourses() {
  const [courses, setCourses] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchTeacherApi(
          "/teacher/courses/",
          { signal: controller.signal },
          "Unable to load courses"
        );
        setCourses(data.courses || []);
      } catch (requestError) {
        if (requestError.name !== "AbortError") setError(requestError.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [retry]);

  if (loading) return <div className="teacher-empty">Loading courses...</div>;
  if (error) {
    return (
      <div className="teacher-error">
        {error}
        <br />
        <button className="teacher-button" onClick={() => setRetry((value) => value + 1)}>Retry</button>
      </div>
    );
  }

  return (
    <div className="teacher-page teacher-courses-page">
      <div className="teacher-header">
        <div>
          <h1>My Courses</h1>
          <p>Courses assigned to you</p>
        </div>
      </div>
      {courses.length ? (
        <div className="teacher-course-grid">
          {courses.map((course) => (
            <article className="teacher-card teacher-course-card" key={course.id}>
              <header className="teacher-course-heading">
                <div>
                  <span className="teacher-course-code">{course.course_code}</span>
                  <h2>{course.title}</h2>
                </div>
                <span className="teacher-course-credits">{course.credits} credits</span>
              </header>

              <dl className="teacher-course-details">
                <div><dt>Department</dt><dd>{course.department}</dd></div>
                <div><dt>Semester</dt><dd>{course.semester}</dd></div>
                <div><dt>Credits</dt><dd>{course.credits}</dd></div>
              </dl>

              <p className="teacher-course-description">{course.description || "No description."}</p>

              <section className="teacher-course-stats" aria-label="Course performance">
                <div><span>Students</span><strong>{course.enrolled_students}</strong></div>
                <div><span>Attendance</span><strong>{course.attendance_percentage == null ? "Unavailable" : `${course.attendance_percentage}%`}</strong></div>
                <div><span>Average result</span><strong>{course.average_score == null ? "Unavailable" : `${course.average_score}%`}</strong></div>
                <div><span>Results recorded</span><strong>{course.total_result_count}</strong></div>
              </section>
            </article>
          ))}
        </div>
      ) : (
        <div className="teacher-empty">No courses are assigned to you.</div>
      )}
    </div>
  );
}
