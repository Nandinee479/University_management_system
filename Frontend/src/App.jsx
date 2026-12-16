import { useEffect, useState } from "react";
import "./App.css";
import StudentPanel from "./pages/StudentPanel/StudentPanel.jsx";
import StudentRegistration from "./pages/StudentRegistration/StudentRegistration.jsx";

// Automatically load all pages from src/pages
const pageModules = import.meta.glob("./pages/*/*.jsx", {
  eager: true,
});

function getPageComponent(pageName, role) {
  if (role === "teacher" && pageName === "Dashboard") {
    return pageModules["./pages/TeacherDashboard/TeacherDashboard.jsx"]?.default ?? null;
  }
  if (role === "admin" && pageName === "Attendance") {
    return pageModules["./pages/AdminAttendance/AdminAttendance.jsx"]?.default ?? null;
  }
  if (role === "admin" && pageName === "Results") {
    return pageModules["./pages/AdminResults/AdminResults.jsx"]?.default ?? null;
  }
  if (role === "admin" && pageName === "Class Routine") {
    return pageModules["./pages/AdminSchedule/AdminSchedule.jsx"]?.default ?? null;
  }
  if (role === "admin" && pageName === "Exams") {
    return pageModules["./pages/AdminExams/AdminExams.jsx"]?.default ?? null;
  }
  const folderMap = {
    "Student Approvals": "StudentApprovals",
    "Teacher Approvals": "TeacherApprovals",
    "My Courses": "TeacherCourses",
    "My Students": "TeacherStudents",
    Assignments: "TeacherAssignments",
    "Attendance": "TeacherAttendance",
    "Results / Marks": "TeacherResults",
    "Class Routine": "TeacherSchedule",
    Exams: "TeacherExams",
  };
  const folderName = folderMap[pageName] ?? pageName;

  const pagePath = `./pages/${folderName}/${folderName}.jsx`;
  return pageModules[pagePath]?.default ?? null;
}

const roles = {
  Admin: {
    color: "purple",
    placeholder: "Enter admin email",
  },
  Teacher: {
    color: "blue",
    placeholder: "Enter teacher email",
  },
  Student: {
    color: "green",
    placeholder: "Enter student email",
  },
};

const adminMenuItems = [
  { name: "Dashboard", icon: "⌂" },
  { name: "Students", icon: "♙" },
  { name: "Teachers", icon: "♧" },
  { name: "Teacher Approvals", icon: "✓" },
  { name: "Student Approvals", icon: "✓" },
  { name: "Departments", icon: "▣" },
  { name: "Courses", icon: "▤" },
  { name: "Class Routine", icon: "◷" },
  { name: "Exams", icon: "▤" },
  { name: "Attendance", icon: "✓" },
  { name: "Results", icon: "▥" },
  { name: "Notices", icon: "♧" },
  { name: "Reports", icon: "⚑" },
];

const teacherMenuItems = [
  { name: "Dashboard", icon: "⌂" },
  { name: "My Courses", icon: "▤" },
  { name: "My Students", icon: "♙" },
  { name: "Assignments", icon: "▣" },
  { name: "Attendance", icon: "✓" },
  { name: "Results / Marks", icon: "▥" },
  { name: "Class Routine", icon: "◷" },
  { name: "Exams", icon: "▤" },
];

function LoginPage({ onLogin }) {
  const [role, setRole] = useState("Admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [error, setError] = useState("");
  const [loginMessage, setLoginMessage] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);

  const currentRole = roles[role];

  const selectRole = (selectedRole) => {
    setRole(selectedRole);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setError("");
    setLoginMessage("");
    setIsRegistering(false);
  };

  const handleLogin = async (e) => {
    e.preventDefault();

    if (isLoading || isRedirecting) {
      return;
    }

    setError("");
    setLoginMessage("");
    setIsLoading(true);

    try {
      const { ensureCsrfToken, getCsrfToken } = await import("./utils/csrf.js");
      const csrfToken = (await ensureCsrfToken()) || getCsrfToken();
      const response = await fetch("/login/", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrfToken ? { "X-CSRFToken": csrfToken } : {}),
        },
        body: JSON.stringify({
          username: email.trim(),
          password,
        }),
      });

      let data;
      try {
        data = await response.json();
      } catch {
        setError("The server returned an invalid response.");
        return;
      }

      if (!response.ok) {
        setError(data.error || data.message || "Unable to sign in.");
        return;
      }

      if (!["admin", "teacher", "student"].includes(data.role)) {
        setError("This account does not have panel access.");
        return;
      }

      const selectedRole = role.toLowerCase();
      if (selectedRole !== data.role) {
        const roleName = data.role.charAt(0).toUpperCase() + data.role.slice(1);
        setLoginMessage(`This account is registered as ${roleName}. Opening the ${roleName} panel…`);
        setIsRedirecting(true);
        window.setTimeout(() => onLogin(data.role), 1200);
        return;
      }

      onLogin(data.role);
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  if (isRegistering) {
    return <StudentRegistration initialAccountType={role === "Teacher" ? "teacher" : "student"} onBack={() => setIsRegistering(false)} />;
  }

  return (
    <div className={`login-page ${currentRole.color}`}>
      <div className="login-container">
        <div className="welcome-panel">
          <div className="brand">
            <div className="brand-icon">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M12 3L2.5 8.5L12 14L21.5 8.5L12 3Z" stroke="white" strokeWidth="2" strokeLinejoin="round" />
                <path d="M5 10V15L12 19L19 15V10" stroke="white" strokeWidth="2" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <h3>UniManage</h3>
              <p>Management System</p>
            </div>
          </div>

          <div className="welcome-content">
            <h1>University<br />Management System</h1>
            <p>
              A unified platform for administrators, teachers,
              and students to manage academic operations
              efficiently.
            </p>
          </div>

          <div className="feature-list">
            <div className="feature"><span>♧</span><p>Manage teachers and students in one place</p></div>
            <div className="feature"><span>☑</span><p>Track attendance and generate reports</p></div>
            <div className="feature"><span>$</span><p>Streamlined fee collection and tracking</p></div>
            <div className="feature"><span>▥</span><p>Publish and view examination results</p></div>
          </div>
        </div>

        <div className="login-card">
          <div className="role-tabs">
            {["Admin", "Teacher", "Student"].map((item) => (
              <button
                key={item}
                className={`role-tab ${role === item ? "active" : ""}`}
                onClick={() => selectRole(item)}
                type="button"
                disabled={isLoading || isRedirecting}
              >
                <span className="role-icon">
                  {item === "Admin" ? "⌂" : item === "Teacher" ? "♧" : "♙"}
                </span>
                <span>{item}</span>
              </button>
            ))}
          </div>

          <div className="login-content">
            <h2>{role} Login</h2>
            <p className="subtitle">Sign in to access the {role.toLowerCase()} panel</p>

            <div className="demo-box">
              <span>◎</span>
              <span>
                {role === "Admin"
                  ? "Admin sign-in uses your university account credentials."
                  : `${role} sign-in uses your university account credentials.`}
              </span>
            </div>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}
            {loginMessage && <p className="login-message" role="status">{loginMessage}</p>}

            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label htmlFor="email">Email Address <span>*</span></label>
                <input
                  id="email"
                  type="email"
                  placeholder={currentRole.placeholder}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                  }}
                  required
                  disabled={isLoading || isRedirecting}
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Password <span>*</span></label>
                <div className="password-wrapper">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                    required
                    disabled={isLoading || isRedirecting}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isLoading || isRedirecting}
                  >
                    {showPassword ? "◉" : "◎"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="login-button"
                disabled={isLoading || isRedirecting}
              >
                {isRedirecting ? "Opening your panel…" : isLoading ? "Signing in..." : `Sign in as ${role}`}
              </button>
            </form>

            {role !== "Admin" && (
              <div className="signup-section">
                <p>{role === "Student" ? "New student?" : "New faculty member?"}</p>
                <button type="button" className="signup-link" onClick={() => setIsRegistering(true)}>
                  {role === "Student" ? "Create Student Account" : "Teacher/Faculty Registration"} <span>›</span>
                </button>
              </div>
            )}

            <div className="login-footer">
              UniManage University System
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
function StatCard({ icon, title, value, note, color }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}>{icon}</div>
      <div>
        <p className="stat-title">{title}</p>
        <h2>{value}</h2>
        <p className="stat-note">{note}</p>
      </div>
    </div>
  );
}

function WeeklyChart() {
  return (
    <div className="chart-card">
      <div className="section-heading">
        <h3>Weekly Attendance Overview</h3>
      </div>
      <div className="weekly-chart">
        <p className="chart-unavailable-message">
          Attendance data unavailable
        </p>
      </div>
    </div>
  );
}

function IncomeChart() {
  return (
    <div className="chart-card income-card">
      <h3>Income Trend</h3>
      <div className="income-chart">
        <p className="chart-unavailable-message">
          Income data unavailable
        </p>
      </div>
    </div>
  );
}

function DataTable({ title, children, onViewAll }) {
  return (
    <div className="data-card">
      <div className="data-card-heading">
        <h3>{title}</h3>
        <button onClick={onViewAll}>View All</button>
      </div>
      {children}
    </div>
  );
}

async function fetchApiData(url, signal, resourceName) {
  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
    signal,
  });

  let data;
  try {
    data = await response.json();
  } catch {
    if (response.ok) {
      throw new Error(`${resourceName} returned an invalid response.`);
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your session has expired. Please sign in again.");
    }
    if (response.status === 403) {
      throw new Error("You do not have permission to load this data.");
    }
    throw new Error(
      data?.error ||
        data?.message ||
        `Unable to load ${resourceName.toLowerCase()} (HTTP ${response.status}).`
    );
  }

  return data;
}

function validateDashboardResponse(data) {
  const dashboard = data?.dashboard;
  const countFields = [
    "total_students",
    "total_active_students",
    "total_teachers",
    "total_departments",
    "total_courses",
    "total_notices",
    "pending_teachers",
  ];

  if (data?.success !== true || !dashboard || typeof dashboard !== "object") {
    throw new Error("Dashboard data is missing from the response.");
  }

  for (const field of countFields) {
    if (!Number.isInteger(dashboard[field]) || dashboard[field] < 0) {
      throw new Error(`Dashboard response has an invalid "${field}" value.`);
    }
  }

  for (const field of ["attendance_rate", "average_score", "pass_rate"]) {
    if (
      dashboard[field] !== null &&
      (typeof dashboard[field] !== "number" ||
        !Number.isFinite(dashboard[field]))
    ) {
      throw new Error(`Dashboard response has an invalid "${field}" value.`);
    }
  }

  return dashboard;
}

function validateStudentResponse(data) {
  if (!Array.isArray(data)) {
    throw new Error("Student response must be a list.");
  }

  return data.map((student, index) => {
    if (
      !student ||
      typeof student !== "object" ||
      Array.isArray(student) ||
      typeof student.name !== "string" ||
      !student.name.trim() ||
      typeof student.student_id !== "string" ||
      !student.student_id.trim() ||
      typeof student.department !== "string" ||
      !student.department.trim() ||
      !Number.isInteger(student.semester) ||
      student.semester < 1 ||
      !["active", "inactive"].includes(student.status)
    ) {
      throw new Error(`Student response contains an invalid record at row ${index + 1}.`);
    }

    return {
      name: student.name,
      student_id: student.student_id,
      department: student.department,
      semester: student.semester,
      status: student.status,
    };
  });
}

function validateNoticeResponse(data) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    data.success !== true ||
    !Array.isArray(data.notices) ||
    !Number.isInteger(data.total_notices) ||
    data.total_notices < 0 ||
    data.total_notices !== data.notices.length
  ) {
    throw new Error("Notice response has an invalid format.");
  }

  return data.notices.map((notice, index) => {
    if (
      !notice ||
      typeof notice !== "object" ||
      Array.isArray(notice) ||
      !Number.isInteger(notice.id) ||
      typeof notice.title !== "string" ||
      !notice.title.trim() ||
      typeof notice.created_by !== "string" ||
      !notice.created_by.trim() ||
      typeof notice.created_at !== "string" ||
      Number.isNaN(Date.parse(notice.created_at))
    ) {
      throw new Error(`Notice response contains an invalid record at row ${index + 1}.`);
    }

    return {
      id: notice.id,
      title: notice.title,
      created_by: notice.created_by,
      created_at: notice.created_at,
    };
  });
}

function getErrorMessage(error, fallback) {
  if (error instanceof TypeError) {
    return "Unable to connect to the server. Please try again.";
  }
  return error instanceof Error ? error.message : fallback;
}

function formatNoticeDate(createdAt) {
  return new Date(createdAt).toLocaleDateString();
}

function DashboardListState({ message, error, onRetry }) {
  return (
    <div
      className={`dashboard-list-state ${error ? "has-error" : ""}`}
      role={error ? "alert" : "status"}
    >
      <span>{error || message}</span>
      {error && (
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

function Dashboard({ activePage, setActivePage, onLogout, role }) {
  const menuItems = role === "teacher" ? teacherMenuItems : adminMenuItems;
  const [search, setSearch] = useState("");
  const [dashboardData, setDashboardData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const [dashboardRetry, setDashboardRetry] = useState(0);
  const [students, setStudents] = useState(null);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState("");
  const [studentsRetry, setStudentsRetry] = useState(0);
  const [notices, setNotices] = useState(null);
  const [noticesLoading, setNoticesLoading] = useState(true);
  const [noticesError, setNoticesError] = useState("");
  const [noticesRetry, setNoticesRetry] = useState(0);

  useEffect(() => {
    if (activePage !== "Dashboard" || role !== "admin") {
      return undefined;
    }

    const controller = new AbortController();

    async function loadDashboard() {
      setIsLoading(true);
      setDashboardError("");
      setDashboardData(null);

      try {
        const responseData = await fetchApiData(
          "/admin/dashboard/",
          controller.signal,
          "Dashboard data"
        );
        setDashboardData(validateDashboardResponse(responseData));
      } catch (error) {
        if (!controller.signal.aborted) {
          setDashboardError(getErrorMessage(error, "Unable to load dashboard data."));
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadDashboard();

    return () => controller.abort();
  }, [activePage, dashboardRetry]);

  useEffect(() => {
    if (activePage !== "Dashboard" || role !== "admin") {
      return undefined;
    }

    const controller = new AbortController();
    setStudents(null);
    setStudentsLoading(true);
    setStudentsError("");

    async function loadStudents() {
      try {
        const responseData = await fetchApiData(
          "/student/",
          controller.signal,
          "Students"
        );
        const records = validateStudentResponse(responseData);
        if (!controller.signal.aborted) {
          setStudents(records);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setStudentsError(getErrorMessage(error, "Unable to load students."));
        }
      } finally {
        if (!controller.signal.aborted) {
          setStudentsLoading(false);
        }
      }
    }

    loadStudents();
    return () => controller.abort();
  }, [activePage, studentsRetry]);

  useEffect(() => {
    if (activePage !== "Dashboard" || role !== "admin") {
      return undefined;
    }

    const controller = new AbortController();
    setNotices(null);
    setNoticesLoading(true);
    setNoticesError("");

    async function loadNotices() {
      try {
        const responseData = await fetchApiData(
          "/admin/notices/",
          controller.signal,
          "Notices"
        );
        const records = validateNoticeResponse(responseData);
        if (!controller.signal.aborted) {
          setNotices(records);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setNoticesError(getErrorMessage(error, "Unable to load notices."));
        }
      } finally {
        if (!controller.signal.aborted) {
          setNoticesLoading(false);
        }
      }
    }

    loadNotices();
    return () => controller.abort();
  }, [activePage, noticesRetry]);

  const metricValue = (value) => {
    if (isLoading && !dashboardData) {
      return "Loading...";
    }
    return value ?? "Unavailable";
  };
  const metricPercentage = (value) => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return metricValue(value);
    }
    return `${value.toLocaleString(undefined, {
      maximumFractionDigits: 2,
    })}%`;
  };
  const filteredStudents = (students || [])
    .filter((student) => {
      const query = search.trim().toLowerCase();
      return (
        student.name.toLowerCase().includes(query) ||
        student.student_id.toLowerCase().includes(query)
      );
    })
    .slice(0, 5);
  const visibleNotices = (notices || []).slice(0, 5);
  const avatarColors = ["violet", "teal", "orange"];

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon small-brand">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3L2.5 8.5L12 14L21.5 8.5L12 3Z"
                stroke="white"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M5 10V15L12 19L19 15V10"
                stroke="white"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <h3>UniManage</h3>
            <p>University System</p>
          </div>
        </div>

        <div className="admin-label"><span />{role === "teacher" ? "Teacher Panel" : "Administrator Panel"}</div>
        <div className="nav-label">NAVIGATION</div>

        <nav className="side-nav">
          {menuItems.map((item) => (
            <button
              key={item.name}
              className={`nav-item ${activePage === item.name ? "selected" : ""}`}
              onClick={() => setActivePage(item.name)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.name}</span>
              {activePage === item.name && <i className="active-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="profile-row">
            <div className="avatar">{role === "teacher" ? "T" : "SA"}</div>
            <div>
              <strong>{role === "teacher" ? "Teacher" : "System Administrator"}</strong>
              <span>{role === "teacher" ? "Teacher" : "Administrator"}</span>
            </div>
          </div>
          <button className="signout-button" onClick={onLogout}>
            ⇥ <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="topbar">
          <div>
            <h3>{activePage}</h3>
            <p>University Management System</p>
          </div>
          <div className="topbar-right">
            <button className="notification-button" title="Notifications">
              ♧<i />
            </button>
            <div className="top-profile">
              <div className="avatar">{role === "teacher" ? "T" : "SA"}</div>
              <div>
                <strong>{role === "teacher" ? "Teacher" : "System Administrator"}</strong>
                <span>{role === "teacher" ? "Teacher" : "Administrator"}</span>
              </div>
            </div>
          </div>
        </header>
                {activePage === "Dashboard" && role === "admin" ? (
          <div className="dashboard-content">
            <div className="page-intro">
              <div>
                <h1>Admin Dashboard</h1>
                <p role={dashboardError ? "alert" : "status"}>
                  {dashboardError
                    ? `Unable to load dashboard data: ${dashboardError}`
                    : isLoading && !dashboardData
                      ? "Loading dashboard data..."
                      : "University-wide overview"}
                </p>
                {dashboardError && (
                  <button
                    className="dashboard-retry-button"
                    onClick={() => setDashboardRetry((count) => count + 1)}
                  >
                    Retry
                  </button>
                )}
              </div>
              <div className="quick-search">
                <span>⌕</span>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Quick search..."
                />
              </div>
            </div>

            <div className="stats-grid">
              <StatCard
                icon="♙"
                title="TOTAL STUDENTS"
                value={metricValue(dashboardData?.total_students)}
                note={`${metricValue(dashboardData?.total_active_students)} active · ${metricValue(dashboardData?.total_departments)} departments`}
                color="stat-blue"
              />
              <StatCard
                icon="♧"
                title="TOTAL TEACHERS"
                value={metricValue(dashboardData?.total_teachers)}
                note={`${metricValue(dashboardData?.pending_teachers)} pending approvals`}
                color="stat-purple"
              />
              <StatCard
                icon="$"
                title="MONTHLY INCOME"
                value="Unavailable"
                note="Income data unavailable"
                color="stat-green"
              />
              <StatCard
                icon="⚠"
                title="PENDING FEES"
                value="Unavailable"
                note="Fee data unavailable"
                color="stat-red"
              />
            </div>

            <WeeklyChart />
            <IncomeChart />

            <div className="mini-stats">
              <div className="mini-stat green-mini">
                <strong>{metricValue(dashboardData?.attendance_rate)}</strong>
                <span>Attendance Rate</span>
              </div>
              <div className="mini-stat blue-mini">
                <strong>{metricValue(dashboardData?.total_courses)}</strong>
                <span>Total Courses</span>
              </div>
              <div className="mini-stat purple-mini">
                <strong>{metricValue(dashboardData?.total_notices)}</strong>
                <span>Total Notices</span>
              </div>
              <div className="mini-stat orange-mini">
                <strong>Unavailable</strong>
                <span>Upcoming Exams</span>
              </div>
              <div className="mini-stat purple-mini">
                <strong>{metricPercentage(dashboardData?.average_score)}</strong>
                <span>Average Score</span>
              </div>
              <div className="mini-stat green-mini">
                <strong>{metricPercentage(dashboardData?.pass_rate)}</strong>
                <span>Pass Rate</span>
              </div>
            </div>

            <DataTable title="Students" onViewAll={() => setActivePage("Students")}>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>STUDENT</th>
                      <th>DEPT</th>
                      <th>SEMESTER</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentsLoading ? (
                      <tr>
                        <td colSpan="4">
                          <DashboardListState message="Loading students..." />
                        </td>
                      </tr>
                    ) : studentsError ? (
                      <tr>
                        <td colSpan="4">
                          <DashboardListState
                            error={`Unable to load students: ${studentsError}`}
                            onRetry={() => setStudentsRetry((count) => count + 1)}
                          />
                        </td>
                      </tr>
                    ) : filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan="4">
                          <DashboardListState
                            message={
                              search.trim()
                                ? "No students match your search."
                                : "No student records available."
                            }
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((student, index) => {
                        const initials = student.name
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part.charAt(0))
                          .join("")
                          .toUpperCase();
                        const statusClass =
                          student.status === "active" ? "paid" : "inactive";
                        const statusLabel =
                          student.status.charAt(0).toUpperCase() +
                          student.status.slice(1);

                        return (
                          <tr key={student.student_id}>
                            <td>
                              <div className="student-cell">
                                <div
                                  className={`student-avatar ${avatarColors[index % avatarColors.length]}`}
                                >
                                  {initials}
                                </div>
                                <div>
                                  {student.name}
                                  <span>{student.student_id}</span>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="dept-badge">
                                {student.department}
                              </span>
                            </td>
                            <td>Sem {student.semester}</td>
                            <td>
                              <span className={`status-badge ${statusClass}`}>
                                {statusLabel}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </DataTable>

            <DataTable
              title="Recent Fee Payments"
              onViewAll={() => setActivePage("Reports")}
            >
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>STUDENT</th>
                      <th>AMOUNT</th>
                      <th>DATE</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan="4" className="muted-cell">
                        Fee payment data unavailable.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </DataTable>

            <DataTable
              title="Upcoming Exams"
              onViewAll={() => setActivePage("Reports")}
            >
              <div className="exam-list">
                <div className="exam-row muted-cell">
                  Exam schedule data unavailable.
                </div>
              </div>
            </DataTable>

            <DataTable
              title="Recent Notices"
              onViewAll={() => setActivePage("Notices")}
            >
              <div className="notice-list">
                {noticesLoading ? (
                  <DashboardListState message="Loading notices..." />
                ) : noticesError ? (
                  <DashboardListState
                    error={`Unable to load notices: ${noticesError}`}
                    onRetry={() => setNoticesRetry((count) => count + 1)}
                  />
                ) : visibleNotices.length === 0 ? (
                  <DashboardListState message="No notices available." />
                ) : (
                  visibleNotices.map((notice) => (
                    <div className="notice-row" key={notice.id}>
                      <div className="notice-icon blue">♧</div>
                      <div className="notice-info">
                        <div className="notice-meta">
                          <span>{formatNoticeDate(notice.created_at)}</span>
                        </div>
                        <strong>{notice.title}</strong>
                        <p>By {notice.created_by}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </DataTable>
          </div>
        ) : (
          <div className="dashboard-content">
            {(() => {
              const PageComponent = getPageComponent(activePage, role);

              return PageComponent ? (
                <PageComponent />
              ) : (
                <div className="coming-soon">
                  <div className="coming-icon">▤</div>
                  <h1>{activePage}</h1>
                  <p>
                    This page will be designed next according to your Figma layout.
                  </p>
                  <button onClick={() => setActivePage("Dashboard")}>
                    Back to Dashboard
                  </button>
                </div>
              );
            })()}
          </div>
        )}
      </main>
    </div>
  );
}

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [role, setRole] = useState("admin");
  const [activePage, setActivePage] = useState("Dashboard");

  const resetLogin = () => {
    setIsLoggedIn(false);
    setRole("admin");
    setActivePage("Dashboard");
  };

  const handleLogout = async () => {
    try {
      const { ensureCsrfToken, getCsrfToken } = await import("./utils/csrf.js");
      const token = (await ensureCsrfToken()) || getCsrfToken();
      await fetch("/logout/", {
        method: "POST",
        credentials: "include",
        headers: token ? { "X-CSRFToken": token } : {},
      });
    } catch {
      // Clear local session state even if the network request fails.
    }
    resetLogin();
  };

  return isLoggedIn && role === "student" ? (
    <StudentPanel onLogout={resetLogin} />
  ) : isLoggedIn ? (
    <Dashboard
      activePage={activePage}
      setActivePage={setActivePage}
      onLogout={handleLogout}
      role={role}
    />
  ) : (
    <LoginPage onLogin={(nextRole) => {
      setRole(nextRole);
      setIsLoggedIn(true);
    }} />
  );
}

export default App;
