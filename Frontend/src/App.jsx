import { useState } from "react";
import "./App.css";

// Automatically load all pages from src/pages
const pageModules = import.meta.glob("./pages/*/*.jsx", {
  eager: true,
});

function getPageComponent(pageName) {
  const folderName =
    pageName === "Teacher Approvals" ? "TeacherApprovals" : pageName;

  const pagePath = `./pages/${folderName}/${folderName}.jsx`;
  return pageModules[pagePath]?.default ?? null;
}

const roles = {
  Admin: {
    email: "admin@university.edu",
    password: "admin123",
    color: "purple",
    placeholder: "Enter admin email",
  },
  Teacher: {
    email: "j.okafor@university.edu",
    password: "teacher123",
    color: "blue",
    placeholder: "Enter teacher email",
  },
  Student: {
    email: "e.richardson@student.edu",
    password: "student123",
    color: "green",
    placeholder: "Enter student email",
  },
};

const menuItems = [
  { name: "Dashboard", icon: "⌂" },
  { name: "Students", icon: "♙" },
  { name: "Teachers", icon: "♧" },
  { name: "Teacher Approvals", icon: "✓" },
  { name: "Departments", icon: "▣" },
  { name: "Courses", icon: "▤" },
  { name: "Notices", icon: "♧" },
  { name: "Reports", icon: "⚑" },
];

const students = [
  { name: "Emma Richardson", id: "U2023CSE001", dept: "CSE", semester: "Sem 3", initials: "ER", color: "violet" },
  { name: "Liam Okonkwo", id: "U2023CSE002", dept: "CSE", semester: "Sem 3", initials: "LO", color: "teal" },
  { name: "Sophia Martinez", id: "U2022CSE003", dept: "CSE", semester: "Sem 5", initials: "SM", color: "orange" },
  { name: "Noah Chen", id: "U2024MAT001", dept: "MAT", semester: "Sem 1", initials: "NC", color: "violet" },
  { name: "Ava Williams", id: "U2024EEE001", dept: "EEE", semester: "Sem 2", initials: "AW", color: "teal" },
];

const payments = [
  { name: "Emma Richardson", id: "U2023CSE001", amount: "$4,200", date: "2024-09-12", status: "Paid" },
  { name: "Liam Okonkwo", id: "U2023CSE002", amount: "$4,200", date: "2024-09-10", status: "Paid" },
  { name: "Sophia Martinez", id: "U2022CSE003", amount: "$4,200", date: "2024-09-08", status: "Paid" },
  { name: "Noah Chen", id: "U2024MAT001", amount: "$3,800", date: "2024-09-07", status: "Pending" },
  { name: "Ava Williams", id: "U2024EEE001", amount: "$4,000", date: "2024-09-05", status: "Paid" },
  { name: "Ethan Patel", id: "U2023CSE004", amount: "$4,200", date: "2024-09-04", status: "Overdue" },
];

const exams = [
  { day: "02", month: "OCT", title: "Data Structures & Algorithms", code: "CSE301", time: "09:00 AM", hall: "Exam Hall A", type: "Final" },
  { day: "04", month: "OCT", title: "Database Management Systems", code: "CSE302", time: "11:00 AM", hall: "Exam Hall B", type: "Final" },
  { day: "05", month: "OCT", title: "Circuit Analysis", code: "EEE201", time: "09:00 AM", hall: "Exam Hall C", type: "Midterm" },
  { day: "07", month: "OCT", title: "Principles of Management", code: "BBA201", time: "02:00 PM", hall: "Exam Hall D", type: "Final" },
  { day: "09", month: "OCT", title: "Calculus I", code: "MAT101", time: "09:00 AM", hall: "Exam Hall A", type: "Quiz" },
];

const notices = [
  { category: "Exam", date: "2024-09-14", title: "Mid-Semester Examinations Schedule Released", by: "Registrar's Office", color: "blue" },
  { category: "Academic", date: "2024-09-13", title: "Faculty Development Workshop – September 20", by: "Academic Affairs", color: "purple" },
  { category: "Holiday", date: "2024-09-12", title: "University Closed on September 17 – National Holiday", by: "Administration", color: "green" },
  { category: "Event", date: "2024-09-11", title: "Annual University Sports Festival – Registration Open", by: "Sports Committee", color: "orange" },
  { category: "Academic", date: "2024-09-10", title: "Course Enrollment for Spring 2025 Begins October 1", by: "Registrar's Office", color: "purple" },
];

function LoginPage({ onLogin }) {
  const [role, setRole] = useState("Admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const currentRole = roles[role];

  const selectRole = (selectedRole) => {
    setRole(selectedRole);
    setEmail("");
    setPassword("");
    setShowPassword(false);
  };

  const fillDemo = () => {
    setEmail(currentRole.email);
    setPassword(currentRole.password);
  };

  const handleLogin = (e) => {
    e.preventDefault();

    if (email.trim() === currentRole.email && password === currentRole.password) {
      if (role === "Admin") {
        onLogin();
      } else {
        alert(`${role} login successful! ${role} dashboard will be added later.`);
      }
    } else {
      alert("Incorrect email or password. Please try again.");
    }
  };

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

            <button type="button" className="demo-box" onClick={fillDemo}>
              <span>◎</span>
              <span>Demo credentials: {currentRole.email} / {currentRole.password} — click to fill</span>
            </button>

            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label htmlFor="email">Email Address <span>*</span></label>
                <input
                  id="email"
                  type="email"
                  placeholder={currentRole.placeholder}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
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
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? "◉" : "◎"}
                  </button>
                </div>
              </div>

              <button type="submit" className="login-button">
                Sign in as {role}
              </button>
            </form>

            <div className="signup-section">
              <p>New student or faculty member?</p>
              <button type="button" className="signup-link" onClick={() => alert("Registration page coming soon!")}>
                Create an account <span>›</span>
              </button>
            </div>

            <div className="login-footer">
              Academic Year 2024–2025 · UniManage University System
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
  const bars = [
    { day: "Mon", present: 142, absent: 5, late: 7 },
    { day: "Tue", present: 138, absent: 6, late: 8 },
    { day: "Wed", present: 151, absent: 4, late: 6 },
    { day: "Thu", present: 144, absent: 7, late: 5 },
    { day: "Fri", present: 127, absent: 9, late: 7 },
  ];

  return (
    <div className="chart-card">
      <div className="section-heading">
        <h3>Weekly Attendance Overview</h3>
        <div className="legend">
          <span><i className="blue-dot" />Present</span>
          <span><i className="pink-dot" />Absent</span>
          <span><i className="yellow-dot" />Late</span>
        </div>
      </div>
      <div className="weekly-chart">
        <div className="y-labels">
          <span>160</span>
          <span>120</span>
          <span>80</span>
          <span>40</span>
          <span>0</span>
        </div>
        <div className="chart-plot">
          {[0, 1, 2, 3, 4].map((line) => (
            <div className="grid-line" key={line} />
          ))}
          <div className="bar-groups">
            {bars.map((bar) => (
              <div className="bar-group" key={bar.day}>
                <div className="bars">
                  <span
                    className="bar present"
                    style={{ height: `${bar.present / 160 * 100}%` }}
                  />
                  <span
                    className="bar absent"
                    style={{ height: `${bar.absent / 160 * 100}%` }}
                  />
                  <span
                    className="bar late"
                    style={{ height: `${bar.late / 160 * 100}%` }}
                  />
                </div>
                <span className="bar-day">{bar.day}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function IncomeChart() {
  return (
    <div className="chart-card income-card">
      <h3>Income Trend</h3>
      <div className="income-chart">
        <div className="income-y-labels">
          <span>$60k</span>
          <span>$45k</span>
          <span>$30k</span>
          <span>$15k</span>
          <span>$0k</span>
        </div>
        <svg
          viewBox="0 0 900 220"
          preserveAspectRatio="none"
          className="income-svg"
        >
          {[10, 55, 100, 145, 190].map((y) => (
            <line
              key={y}
              x1="0"
              y1={y}
              x2="900"
              y2={y}
              className="income-grid"
            />
          ))}
          <path
            d="M0 100 L180 90 L360 95 L540 70 L720 64 L900 55 L900 190 L0 190 Z"
            className="income-area"
          />
          <path
            d="M0 100 L180 90 L360 95 L540 70 L720 64 L900 55"
            className="income-line"
          />
          {[0, 180, 360, 540, 720, 900].map((x, i) => {
            const y = [100, 90, 95, 70, 64, 55][i];
            return (
              <circle
                key={x}
                cx={x}
                cy={y}
                r="4"
                className="income-point"
              />
            );
          })}
        </svg>
        <div className="income-months">
          <span>Apr</span>
          <span>May</span>
          <span>Jun</span>
          <span>Jul</span>
          <span>Aug</span>
          <span>Sep</span>
        </div>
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

function Dashboard({ activePage, setActivePage, onLogout }) {
  const [search, setSearch] = useState("");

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

        <div className="admin-label"><span />Administrator Panel</div>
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
            <div className="avatar">SA</div>
            <div>
              <strong>System Administrator</strong>
              <span>Administrator</span>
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
            <p>University Management System · Academic Year 2024–2025</p>
          </div>
          <div className="topbar-right">
            <button className="notification-button" title="Notifications">
              ♧<i />
            </button>
            <div className="top-profile">
              <div className="avatar">SA</div>
              <div>
                <strong>System Administrator</strong>
                <span>Administrator</span>
              </div>
            </div>
          </div>
        </header>
                {activePage === "Dashboard" ? (
          <div className="dashboard-content">
            <div className="page-intro">
              <div>
                <h1>Admin Dashboard</h1>
                <p>University-wide overview · Academic Year 2024–2025</p>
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
                value="8"
                note="7 currently active"
                color="stat-blue"
              />
              <StatCard
                icon="♧"
                title="TOTAL TEACHERS"
                value="7"
                note="6 active faculty"
                color="stat-purple"
              />
              <StatCard
                icon="$"
                title="MONTHLY INCOME"
                value="$48,250"
                note="September 2024"
                color="stat-green"
              />
              <StatCard
                icon="⚠"
                title="PENDING FEES"
                value="$8,000"
                note="2 outstanding payments"
                color="stat-red"
              />
            </div>

            <WeeklyChart />
            <IncomeChart />

            <div className="mini-stats">
              <div className="mini-stat green-mini">
                <strong>68%</strong>
                <span>Attendance Rate</span>
              </div>
              <div className="mini-stat blue-mini">
                <strong>10</strong>
                <span>Total Courses</span>
              </div>
              <div className="mini-stat purple-mini">
                <strong>6</strong>
                <span>Active Notices</span>
              </div>
              <div className="mini-stat orange-mini">
                <strong>5</strong>
                <span>Upcoming Exams</span>
              </div>
            </div>

            <DataTable
              title="Recent Students"
              onViewAll={() => setActivePage("Students")}
            >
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
                    {students
                      .filter((s) =>
                        s.name.toLowerCase().includes(search.toLowerCase())
                      )
                      .map((student) => (
                        <tr key={student.id}>
                          <td>
                            <div className="student-cell">
                              <div className={`student-avatar ${student.color}`}>
                                {student.initials}
                              </div>
                              <div>
                                {student.name}
                                <span>{student.id}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="dept-badge">{student.dept}</span>
                          </td>
                          <td>{student.semester}</td>
                          <td>
                            <span className="status-badge paid">Active</span>
                          </td>
                        </tr>
                      ))}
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
                    {payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          <div className="payment-name">
                            {payment.name}
                            <span>{payment.id}</span>
                          </div>
                        </td>
                        <td><strong>{payment.amount}</strong></td>
                        <td className="muted-cell">{payment.date}</td>
                        <td>
                          <span className={`status-badge ${payment.status.toLowerCase()}`}>
                            {payment.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DataTable>

            <DataTable
              title="Upcoming Exams"
              onViewAll={() => setActivePage("Reports")}
            >
              <div className="exam-list">
                {exams.map((exam) => (
                  <div className="exam-row" key={exam.code}>
                    <div className="exam-date">
                      <strong>{exam.day}</strong>
                      <span>{exam.month}</span>
                    </div>
                    <div className="exam-info">
                      <div className="exam-title">
                        {exam.title}
                        <span className={`exam-type ${exam.type.toLowerCase()}`}>
                          {exam.type}
                        </span>
                      </div>
                      <p>{exam.code} · {exam.time} · {exam.hall}</p>
                    </div>
                  </div>
                ))}
              </div>
            </DataTable>

            <DataTable
              title="Recent Notices"
              onViewAll={() => setActivePage("Notices")}
            >
              <div className="notice-list">
                {notices.map((notice) => (
                  <div className="notice-row" key={notice.title}>
                    <div className={`notice-icon ${notice.color}`}>♧</div>
                    <div className="notice-info">
                      <div className="notice-meta">
                        <span className={`notice-category ${notice.color}`}>
                          {notice.category}
                        </span>
                        <span>{notice.date}</span>
                      </div>
                      <strong>{notice.title}</strong>
                      <p>By {notice.by}</p>
                    </div>
                  </div>
                ))}
              </div>
            </DataTable>
          </div>
        ) : (
          <div className="dashboard-content">
            {(() => {
              const PageComponent = getPageComponent(activePage);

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
  const [activePage, setActivePage] = useState("Dashboard");

  const handleLogout = () => {
    setIsLoggedIn(false);
    setActivePage("Dashboard");
  };

  return isLoggedIn ? (
    <Dashboard
      activePage={activePage}
      setActivePage={setActivePage}
      onLogout={handleLogout}
    />
  ) : (
    <LoginPage onLogin={() => setIsLoggedIn(true)} />
  );
}

export default App;