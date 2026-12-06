import { useEffect, useState } from "react";
import "./StudentPanel.css";
import { csrfFetch } from "../../utils/csrf.js";

const menuItems = [
  { name: "Dashboard", icon: "⌂" },
  { name: "My Profile", icon: "◌" },
  { name: "My Courses", icon: "▤" },
  { name: "Attendance", icon: "✓" },
  { name: "Results", icon: "▥" },
  { name: "Class Routine", icon: "◷" },
  { name: "Notice Board", icon: "◉" },
];

const emptyResource = { data: null, error: "", loading: true };

async function requestStudentApi(url, signal) {
  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
    signal,
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(response.ok ? "The server returned an invalid response." : `Request failed (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your session has expired. Please sign in again.");
    }
    if (response.status === 403) {
      throw new Error("You do not have permission to view this student information.");
    }
    throw new Error(data?.error || data?.message || `Request failed (HTTP ${response.status}).`);
  }

  return data;
}

function initials(name) {
  return (name || "Student")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

function displayValue(value) {
  return value === null || value === undefined || value === "" ? "Unavailable" : value;
}

function formatPercent(value) {
  return value === null || value === undefined ? "Unavailable" : `${value}%`;
}

function formatDate(value) {
  if (!value) return "Unavailable";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function PageIntro({ title, description, children }) {
  return (
    <div className="student-page-intro">
      <div>
        <p className="student-eyebrow">STUDENT PORTAL</p>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

function Panel({ title, action, children, className = "" }) {
  return (
    <section className={`student-card ${className}`}>
      {(title || action) && (
        <div className="student-card-heading">
          {title && <h3>{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function ResourceMessage({ resource, onRetry, emptyText }) {
  if (resource.loading) {
    return <p className="student-state" role="status">Loading information…</p>;
  }
  if (resource.error) {
    return (
      <div className="student-state student-state-error" role="alert">
        <span>{resource.error}</span>
        <button type="button" onClick={onRetry}>Retry</button>
      </div>
    );
  }
  if (emptyText) return <p className="student-state">{emptyText}</p>;
  return null;
}

function StatCard({ icon, label, value, note, tone }) {
  return (
    <article className="student-stat-card">
      <span className={`student-stat-icon ${tone}`} aria-hidden="true">{icon}</span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        {note && <small>{note}</small>}
      </div>
    </article>
  );
}

function StudentDashboard({ profile, dashboard, courses, attendance, results, notices, onNavigate, onRetry }) {
  const [todayName] = useState(() =>
    new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(new Date())
  );
  const todayClasses = (courses.data || []).flatMap((course) =>
    (Array.isArray(course.schedules) ? course.schedules : [])
      .filter((schedule) => schedule.day?.toLowerCase() === todayName.toLowerCase())
      .map((schedule) => ({ ...schedule, course }))
  );
  const attendanceSummary = dashboard.data?.attendance_summary || attendance.data?.summary;
  const resultsSummary = dashboard.data?.results_summary || results.data?.summary;
  const recentResults = dashboard.data?.recent_results || results.data?.results || [];
  const recentNotices = notices.data?.notices || [];
  const courseCount = dashboard.data?.enrolled_course_count ?? courses.data?.length;
  const canShowToday = !courses.loading && !courses.error;

  return (
    <div className="student-content">
      <section className="student-welcome">
        <div className="student-avatar student-avatar-large">{initials(profile.name)}</div>
        <div>
          <p className="student-eyebrow">YOUR UNIVERSITY AT A GLANCE</p>
          <h2>Welcome back, {displayValue(profile.name)}!</h2>
          <p>{displayValue(profile.student_id)} <span>·</span> {displayValue(profile.department)} <span>·</span> Semester {displayValue(profile.semester)}</p>
        </div>
      </section>

      <section className="student-stats">
        <StatCard icon="▤" label="ENROLLED COURSES" value={courseCount ?? (courses.loading ? "Loading…" : "Unavailable")} note={courses.error ? "Course data unavailable" : "Based on your enrollment"} tone="blue" />
        <StatCard icon="✓" label="ATTENDANCE RATE" value={formatPercent(attendanceSummary?.attendance_rate)} note={attendanceSummary?.total != null ? `${attendanceSummary.total} recorded classes` : "Summary unavailable"} tone="rose" />
        <StatCard icon="▥" label="AVERAGE SCORE" value={formatPercent(resultsSummary?.average_percentage)} note={resultsSummary?.total != null ? `${resultsSummary.total} results recorded` : "Summary unavailable"} tone="purple" />
        <StatCard icon="◷" label="CLASSES TODAY" value={canShowToday ? todayClasses.length : courses.loading ? "Loading…" : "Unavailable"} note={todayName} tone="amber" />
      </section>

      <div className="student-dashboard-grid">
        <Panel title="Attendance Overview">
          <ResourceMessage resource={attendance} onRetry={onRetry} />
          {!attendance.loading && !attendance.error && (
            <div className="student-summary-row">
              <div className="student-attendance-meter">
                <strong>{formatPercent(attendanceSummary?.attendance_rate)}</strong>
                <span>Overall attendance</span>
              </div>
              <div className="student-counts">
                {["present", "absent", "late"].map((status) => (
                  <div key={status}><strong>{displayValue(attendanceSummary?.[status])}</strong><span>{status}</span></div>
                ))}
              </div>
            </div>
          )}
          <button type="button" className="student-text-link" onClick={() => onNavigate("Attendance")}>View attendance <span>→</span></button>
        </Panel>

        <Panel title="Classes Today" action={<span className="student-date-pill">{todayName}</span>}>
          <ResourceMessage resource={courses} onRetry={onRetry} emptyText={canShowToday && todayClasses.length === 0 ? "No scheduled classes were found for today." : ""} />
          {canShowToday && todayClasses.map((item, index) => (
            <article className="student-list-row" key={`${item.course.course_code}-${item.start_time}-${index}`}>
              <div className="student-time">{displayValue(item.start_time)}<small>{displayValue(item.end_time)}</small></div>
              <div><strong>{displayValue(item.course.title)}</strong><small>{displayValue(item.course.course_code)}{item.room ? ` · ${item.room}` : ""}</small></div>
            </article>
          ))}
          <button type="button" className="student-text-link" onClick={() => onNavigate("Class Routine")}>View class routine <span>→</span></button>
        </Panel>

        <Panel title="Recent Results">
          <ResourceMessage resource={results} onRetry={onRetry} emptyText={!results.loading && !results.error && recentResults.length === 0 ? "No results are available yet." : ""} />
          {recentResults.slice(0, 4).map((result) => (
            <article className="student-list-row" key={result.id}>
              <span className="student-grade-badge">{displayValue(result.grade)}</span>
              <div><strong>{displayValue(result.course_title)}</strong><small>{displayValue(result.exam_type)} · {displayValue(result.course_code)}</small></div>
              <strong className="student-row-end">{result.percentage == null ? "Unavailable" : `${result.percentage}%`}</strong>
            </article>
          ))}
          <button type="button" className="student-text-link" onClick={() => onNavigate("Results")}>View all results <span>→</span></button>
        </Panel>

        <Panel title="Recent Notices">
          <ResourceMessage resource={notices} onRetry={onRetry} emptyText={!notices.loading && !notices.error && recentNotices.length === 0 ? "There are no notices to display." : ""} />
          {recentNotices.slice(0, 4).map((notice) => (
            <article className="student-notice-preview" key={notice.id}>
              <strong>{displayValue(notice.title)}</strong>
              <small>{formatDate(notice.created_at)}</small>
            </article>
          ))}
          <button type="button" className="student-text-link" onClick={() => onNavigate("Notice Board")}>Open notice board <span>→</span></button>
        </Panel>
      </div>
    </div>
  );
}

function StudentProfile({ profile, courses, onRetry }) {
  const fields = [
    ["Full name", profile.name],
    ["Email address", profile.email],
    ["Phone number", profile.phone],
    ["Gender", profile.gender],
    ["Student ID", profile.student_id],
    ["Department", profile.department],
    ["Current semester", profile.semester],
    ["Status", profile.status],
  ];

  return (
    <div className="student-content">
      <PageIntro title="My Profile" description="Your personal and academic information" />
      <section className="student-profile-card">
        <div className="student-avatar student-avatar-large">{initials(profile.name)}</div>
        <div><p className="student-eyebrow">STUDENT PROFILE</p><h2>{displayValue(profile.name)}</h2><p>{displayValue(profile.department)} Department · Semester {displayValue(profile.semester)}</p></div>
        <span className="student-status">{displayValue(profile.status)}</span>
      </section>
      <Panel title="Personal and Academic Information">
        <dl className="student-field-grid">
          {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayValue(value)}</dd></div>)}
        </dl>
      </Panel>
      <Panel title="Enrolled Courses">
        <ResourceMessage resource={courses} onRetry={onRetry} emptyText={!courses.loading && !courses.error && courses.data?.length === 0 ? "No enrolled courses are available." : ""} />
        <div className="student-course-list">
          {(courses.data || []).map((course) => (
            <article key={course.course_code}>
              <span className="student-course-mark">▤</span>
              <div><strong>{displayValue(course.title)}</strong><small>{displayValue(course.course_code)} · Semester {displayValue(course.semester)}</small></div>
              <span className="student-credit">{displayValue(course.credits)} credits</span>
            </article>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function StudentCourses({ courses, onRetry }) {
  return (
    <div className="student-content">
      <PageIntro title="My Courses" description="Course information for your enrolled classes" />
      <ResourceMessage resource={courses} onRetry={onRetry} emptyText={!courses.loading && !courses.error && courses.data?.length === 0 ? "You are not currently enrolled in any courses." : ""} />
      <div className="student-course-grid">
        {(courses.data || []).map((course) => (
          <Panel key={course.course_code} className="student-course-card">
            <div className="student-course-card-top"><span className="student-course-code">{displayValue(course.course_code)}</span><span>{displayValue(course.credits)} credits</span></div>
            <h3>{displayValue(course.title)}</h3>
            {course.description && <p className="student-course-description">{course.description}</p>}
            <div className="student-course-meta"><span>Semester {displayValue(course.semester)}</span><span>{displayValue(course.department)}</span></div>
            <div className="student-course-instructor"><strong>Instructor</strong><span>{displayValue(course.instructor_name)}</span>{course.instructor_email && <span>{course.instructor_email}</span>}</div>
          </Panel>
        ))}
      </div>
    </div>
  );
}

function StudentAttendance({ attendance, onRetry }) {
  const summary = attendance.data?.summary;
  const courseSummaries = Array.isArray(attendance.data?.course_summaries)
    ? attendance.data.course_summaries
    : [];
  const records = attendance.data?.attendance || [];
  return (
    <div className="student-content">
      <PageIntro title="Attendance" description="Your recorded attendance information" />
      <ResourceMessage resource={attendance} onRetry={onRetry} />
      {!attendance.loading && !attendance.error && (
        <>
          <section className="student-stats student-summary-stats">
            <StatCard icon="▦" label="TOTAL RECORDS" value={displayValue(summary?.total)} tone="blue" />
            <StatCard icon="✓" label="PRESENT" value={displayValue(summary?.present)} tone="green" />
            <StatCard icon="×" label="ABSENT" value={displayValue(summary?.absent)} tone="rose" />
            <StatCard icon="◷" label="LATE" value={displayValue(summary?.late)} tone="amber" />
          </section>
          <section className="student-course-attendance-section" aria-labelledby="student-course-attendance-title">
            <h3 id="student-course-attendance-title">Course-wise Attendance</h3>
            {courseSummaries.length === 0 ? (
              <p className="student-state">No course-wise attendance summaries are available.</p>
            ) : (
              <div className="student-course-attendance-grid">
                {courseSummaries.map((course) => (
                  <article className="student-card student-course-attendance-card" key={course.course_id}>
                    <div className="student-course-attendance-heading">
                      <div>
                        <h4>{displayValue(course.course_title)}</h4>
                        <small>{displayValue(course.course_code)}</small>
                      </div>
                      <strong>{formatPercent(course.attendance_percentage)}</strong>
                    </div>
                    <dl className="student-course-attendance-stats">
                      <div><dt>Total classes</dt><dd>{displayValue(course.total_classes)}</dd></div>
                      <div><dt>Present</dt><dd>{displayValue(course.present)}</dd></div>
                      <div><dt>Absent</dt><dd>{displayValue(course.absent)}</dd></div>
                      <div><dt>Late</dt><dd>{displayValue(course.late)}</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </section>
          <Panel title="Attendance Records">
            {records.length === 0 ? <p className="student-state">No attendance records are available.</p> : (
              <div className="student-table-wrap">
                <table className="student-table">
                  <thead><tr><th>Date</th><th>Course</th><th>Status</th></tr></thead>
                  <tbody>{records.map((record) => (
                    <tr key={record.id}><td>{formatDate(record.date)}</td><td><strong>{displayValue(record.course_title)}</strong><small>{displayValue(record.course_code)}</small></td><td><span className={`student-record-status ${String(record.status || "").toLowerCase()}`}>{displayValue(record.status)}</span></td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

function StudentResults({ results, onRetry }) {
  const summary = results.data?.summary;
  const records = results.data?.results || [];
  return (
    <div className="student-content">
      <PageIntro title="Results" description="Your examination results and academic performance" />
      <ResourceMessage resource={results} onRetry={onRetry} />
      {!results.loading && !results.error && (
        <>
          <section className="student-stats student-results-summary">
            <StatCard icon="▥" label="AVERAGE SCORE" value={formatPercent(summary?.average_percentage)} tone="blue" />
            <StatCard icon="▤" label="RESULTS RECORDED" value={displayValue(summary?.total ?? results.data?.total_results)} tone="purple" />
          </section>
          <Panel title="Detailed Results">
            {records.length === 0 ? <p className="student-state">No results are available yet.</p> : (
              <div className="student-table-wrap">
                <table className="student-table">
                  <thead><tr><th>Course</th><th>Exam type</th><th>Marks</th><th>Percentage</th><th>Grade</th><th>Date</th></tr></thead>
                  <tbody>{records.map((result) => (
                    <tr key={result.id}><td><strong>{displayValue(result.course_title)}</strong><small>{displayValue(result.course_code)}</small></td><td>{displayValue(result.exam_type)}</td><td>{displayValue(result.marks_obtained)} / {displayValue(result.total_marks)}</td><td>{formatPercent(result.percentage)}</td><td><span className="student-grade-badge">{displayValue(result.grade)}</span></td><td>{formatDate(result.exam_date)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

function StudentRoutine({ courses, onRetry }) {
  const daysOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const entries = (courses.data || []).flatMap((course) =>
    (Array.isArray(course.schedules) ? course.schedules : [])
      .filter((schedule) => schedule.day)
      .map((schedule) => ({ ...schedule, course }))
  );
  const dayNames = [...new Set(entries.map((entry) => entry.day))].sort((a, b) => {
    const ai = daysOrder.findIndex((day) => day.toLowerCase() === a.toLowerCase());
    const bi = daysOrder.findIndex((day) => day.toLowerCase() === b.toLowerCase());
    return (ai < 0 ? daysOrder.length : ai) - (bi < 0 ? daysOrder.length : bi) || a.localeCompare(b);
  });

  return (
    <div className="student-content">
      <PageIntro title="Class Routine" description="Your weekly schedule from enrolled course schedules" />
      <ResourceMessage resource={courses} onRetry={onRetry} emptyText={!courses.loading && !courses.error && entries.length === 0 ? "No class schedules are available for your courses." : ""} />
      {dayNames.length > 0 && (
        <div className="student-routine-grid">
          {dayNames.map((day) => (
            <Panel key={day} className="student-day-card">
              <div className="student-day-heading"><h3>{day}</h3><span>{entries.filter((entry) => entry.day === day).length} classes</span></div>
              {entries.filter((entry) => entry.day === day).sort((a, b) => (a.start_time || "").localeCompare(b.start_time || "")).map((entry, index) => (
                <article className="student-schedule-slot" key={`${entry.course.course_code}-${entry.start_time}-${index}`}>
                  <div className="student-schedule-time"><strong>{displayValue(entry.start_time)}</strong><span>{displayValue(entry.end_time)}</span></div>
                  <div><strong>{displayValue(entry.course.title)}</strong><small>{displayValue(entry.course.course_code)}{entry.room ? ` · ${entry.room}` : ""}</small></div>
                </article>
              ))}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}

function StudentNotices({ notices, onRetry }) {
  const records = notices.data?.notices || [];
  return (
    <div className="student-content">
      <PageIntro title="Notice Board" description={`${notices.data?.total_notices ?? ""}${notices.data ? " notices from the university" : "University updates and announcements"}`} />
      <ResourceMessage resource={notices} onRetry={onRetry} emptyText={!notices.loading && !notices.error && records.length === 0 ? "There are no notices to display." : ""} />
      <div className="student-notices-list">
        {records.map((notice) => (
          <Panel key={notice.id} className="student-notice-card">
            <div className="student-notice-meta"><span>Posted by {displayValue(notice.created_by)}</span><time dateTime={notice.created_at}>{formatDate(notice.created_at)}</time></div>
            <h3>{displayValue(notice.title)}</h3>
            <p>{displayValue(notice.message)}</p>
          </Panel>
        ))}
      </div>
    </div>
  );
}

function StudentPanel({ onLogout }) {
  const [activePage, setActivePage] = useState("Dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [dashboard, setDashboard] = useState(emptyResource);
  const [courses, setCourses] = useState(emptyResource);
  const [attendance, setAttendance] = useState(emptyResource);
  const [results, setResults] = useState(emptyResource);
  const [notices, setNotices] = useState(emptyResource);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadResource(url, setter, label, isValid) {
      try {
        const data = await requestStudentApi(url, signal);
        if (!isValid(data)) throw new Error(`${label} returned an invalid response.`);
        if (!signal.aborted) setter({ data, error: "", loading: false });
      } catch (error) {
        if (!signal.aborted) {
          setter({ data: null, error: error instanceof Error ? error.message : `Unable to load ${label.toLowerCase()}.`, loading: false });
        }
      }
    }

    async function initializeStudentPanel() {
      try {
        const response = await requestStudentApi("/student/me/", signal);
        const student = response?.student;
        if (!student || typeof student !== "object" || typeof student.student_id !== "string" || !student.student_id.trim()) {
          throw new Error("Your student identity is missing from the server response.");
        }
        if (signal.aborted) return;
        setProfile(student);
        setProfileLoading(false);
        const studentId = encodeURIComponent(student.student_id);
        await Promise.all([
          loadResource("/student/dashboard/", setDashboard, "Dashboard", (data) => data && typeof data === "object" && !Array.isArray(data)),
          loadResource(`/student/${studentId}/courses/`, setCourses, "Courses", Array.isArray),
          loadResource("/student/attendance/", setAttendance, "Attendance", (data) => data && Array.isArray(data.attendance)),
          loadResource("/student/results/", setResults, "Results", (data) => data && Array.isArray(data.results)),
          loadResource("/student/notices/", setNotices, "Notices", (data) => data && Array.isArray(data.notices)),
        ]);
      } catch (error) {
        if (!signal.aborted) {
          setProfileError(error instanceof Error ? error.message : "Unable to load your student profile.");
        }
      } finally {
        if (!signal.aborted) setProfileLoading(false);
      }
    }

    initializeStudentPanel();
    return () => controller.abort();
  }, [retry]);

  async function handleStudentLogout() {
    if (logoutLoading) return;
    setLogoutLoading(true);
    setLogoutError("");
    try {
      const response = await csrfFetch("/logout/", {
        method: "POST",
      });
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("The server returned an invalid logout response.");
      }
      if (!response.ok || data?.success !== true) {
        throw new Error(data?.error || data?.message || `Unable to sign out (HTTP ${response.status}).`);
      }
      onLogout();
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "Unable to sign out.");
    } finally {
      setLogoutLoading(false);
    }
  }

  const triggerRetry = () => {
    setProfile(null);
    setProfileLoading(true);
    setProfileError("");
    setDashboard(emptyResource);
    setCourses(emptyResource);
    setAttendance(emptyResource);
    setResults(emptyResource);
    setNotices(emptyResource);
    setRetry((count) => count + 1);
  };
  const displayName = profile?.name || "Student";
  const currentPage = menuItems.find((item) => item.name === activePage) || menuItems[0];

  if (profileLoading) {
    return <main className="student-auth-state" role="status"><span className="student-loader" />Loading your student profile…</main>;
  }

  if (profileError || !profile) {
    return (
      <main className="student-auth-state student-auth-error" role="alert">
        <div><span className="student-brand-mark">U</span><h1>Student Panel</h1><p>{profileError || "Your student profile could not be loaded."}</p><button type="button" onClick={triggerRetry}>Retry</button></div>
      </main>
    );
  }

  return (
    <div className="student-panel">
      {menuOpen && <button type="button" className="student-sidebar-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <aside className={`student-sidebar ${menuOpen ? "is-open" : ""}`}>
        <div className="student-brand">
          <span className="student-brand-mark">U</span>
          <span><strong>UniManage</strong><small>University System</small></span>
        </div>
        <div className="student-panel-tag"><i /> Student Panel</div>
        <nav className="student-nav" aria-label="Student navigation">
          <p className="student-nav-label">NAVIGATION</p>
          {menuItems.map((item) => (
            <button type="button" key={item.name} className={`student-nav-item ${activePage === item.name ? "is-active" : ""}`} onClick={() => { setActivePage(item.name); setMenuOpen(false); }}>
              <span aria-hidden="true">{item.icon}</span>{item.name}
            </button>
          ))}
        </nav>
        <div className="student-sidebar-footer">
          <div className="student-sidebar-user"><span className="student-avatar">{initials(displayName)}</span><span><strong>{displayName}</strong><small>Student</small></span></div>
          <button type="button" className="student-signout" onClick={handleStudentLogout} disabled={logoutLoading}>
            <span aria-hidden="true">⇥</span>{logoutLoading ? "Signing out…" : "Sign Out"}
          </button>
        </div>
      </aside>

      <main className="student-main">
        <header className="student-topbar">
          <button type="button" className="student-menu-toggle" aria-label="Open navigation" onClick={() => setMenuOpen(true)}>☰</button>
          <div><p className="student-eyebrow">UNIVERSITY MANAGEMENT SYSTEM</p><h1>{currentPage.name}</h1></div>
          <div className="student-top-user"><span className="student-avatar">{initials(displayName)}</span><span><strong>{displayName}</strong><small>Student · {displayValue(profile.department)}</small></span></div>
        </header>
        {logoutError && <div className="student-logout-error" role="alert">{logoutError}</div>}
        {activePage === "Dashboard" && <StudentDashboard profile={profile} dashboard={dashboard} courses={courses} attendance={attendance} results={results} notices={notices} onNavigate={setActivePage} onRetry={triggerRetry} />}
        {activePage === "My Profile" && <StudentProfile profile={profile} courses={courses} onRetry={triggerRetry} />}
        {activePage === "My Courses" && <StudentCourses courses={courses} onRetry={triggerRetry} />}
        {activePage === "Attendance" && <StudentAttendance attendance={attendance} onRetry={triggerRetry} />}
        {activePage === "Results" && <StudentResults results={results} onRetry={triggerRetry} />}
        {activePage === "Class Routine" && <StudentRoutine courses={courses} onRetry={triggerRetry} />}
        {activePage === "Notice Board" && <StudentNotices notices={notices} onRetry={triggerRetry} />}
      </main>
    </div>
  );
}

export default StudentPanel;
