import { useEffect, useState } from 'react';
import embeddedPages from './embeddedPages.generated';

const profileCss = [
  "* {",
  "    margin: 0;",
  "    padding: 0;",
  "    box-sizing: border-box;",
  "    font-family: 'Inter', sans-serif;",
  "}",
  "",
  ".app-layout {",
  "    display: flex;",
  "    min-height: 100vh;",
  "    background-color: #f8fafc;",
  "}",
  "",
  "/* ─── SIDEBAR STYLE ─── */",
  ".sidebar {",
  "    width: 260px;",
  "    background-color: #ffffff;",
  "    border-right: 1px solid #e2e8f0;",
  "    display: flex;",
  "    flex-direction: column;",
  "    padding: 24px 16px;",
  "    position: fixed;",
  "    height: 100vh;",
  "    left: 0;",
  "    top: 0;",
  "    z-index: 100;",
  "}",
  "",
  ".sidebar-brand {",
  "    display: flex;",
  "    align-items: center;",
  "    gap: 12px;",
  "    margin-bottom: 24px;",
  "    padding-left: 8px;",
  "}",
  "",
  ".brand-text h2 { font-size: 16px; font-weight: 700; color: #0f172a; }",
  ".brand-text p { font-size: 12px; color: #94a3b8; }",
  ".panel-tag { color: #475569; padding: 10px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 8px; margin-bottom: 32px; }",
  ".student-tag { background-color: #faf5ff; }",
  ".dot-purple { width: 8px; height: 8px; background-color: #7c3aed; border-radius: 50%; }",
  "",
  ".sidebar-nav { flex: 1; }",
  ".nav-section-title { font-size: 11px; font-weight: 700; color: #94a3b8; letter-spacing: 1px; display: block; margin-bottom: 12px; padding-left: 8px; }",
  ".sidebar-nav ul { list-style: none; display: flex; flex-direction: column; gap: 4px; }",
  ".sidebar-nav li { display: flex; align-items: center; padding: 12px 14px; font-size: 14px; font-weight: 500; color: #475569; border-radius: 8px; cursor: pointer; transition: all 0.2s; }",
  ".nav-item { width: 100%; display: flex; align-items: center; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }",
  ".menu-icon { margin-right: 12px; font-size: 16px; }",
  ".sidebar-nav li:hover { background-color: #f8fafc; color: #0f172a; }",
  ".active-menu-student { background-color: #faf5ff; color: #7c3aed !important; font-weight: 600; }",
  "",
  ".sidebar-footer { border-top: 1px solid #f1f5f9; padding-top: 16px; display: flex; flex-direction: column; gap: 16px; }",
  ".footer-profile { display: flex; align-items: center; gap: 10px; padding-left: 4px; }",
  ".footer-avatar { width: 32px; height: 32px; color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: bold; background-color: #7c3aed; }",
  ".f-name { font-size: 13px; font-weight: 600; color: #1e293b; }",
  ".f-role { font-size: 11px; color: #94a3b8; }",
  ".signout-btn { background: none; border: none; text-align: left; padding: 8px 14px; font-size: 14px; color: #64748b; cursor: pointer; display: flex; align-items: center; gap: 8px; }",
  "",
  "/* ─── MAIN CONTENT AREA ─── */",
  ".main-content {",
  "    flex: 1;",
  "    margin-left: 260px;",
  "    padding: 32px;",
  "}",
  "",
  ".navbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }",
  ".nav-left h1 { font-size: 22px; font-weight: 700; color: #0f172a; }",
  ".nav-left p { font-size: 13px; color: #94a3b8; }",
  ".nav-right { display: flex; align-items: center; gap: 20px; }",
  ".notification-icon-wrapper { position: relative; font-size: 20px; cursor: pointer; }",
  ".noti-dot { position: absolute; top: 2px; right: 2px; width: 6px; height: 6px; background-color: #ef4444; border-radius: 50%; }",
  ".profile-badge { display: flex; align-items: center; gap: 10px; }",
  ".avatar { width: 36px; height: 36px; color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; background-color: #7c3aed; }",
  ".profile-info { display: flex; flex-direction: column; }",
  ".profile-info .name { font-size: 13px; font-weight: 600; }",
  ".profile-info .role { font-size: 11px; color: #64748b; }",
  "",
  ".section-heading { margin-bottom: 24px; }",
  ".section-heading h2 { font-size: 22px; font-weight: 700; color: #1e293b; }",
  ".section-heading p { font-size: 14px; color: #64748b; margin-top: 2px; }",
  ".no-class-message { color: #94a3b8; font-size: 14px; text-align: center; padding: 32px 0; }",
  "",
  "/* ─── MY PROFILE DETAILS STYLES (IMAGE 1 & 2) ─── */",
  "",
  ".card { background: white; padding: 24px; border-radius: 16px; border: 1px solid #e2e8f0; margin-bottom: 24px; }",
  "",
  "/* Top Header Profile Meta Card */",
  ".profile-meta-top-card {",
  "    display: flex;",
  "    justify-content: space-between;",
  "    align-items: center;",
  "    padding: 24px;",
  "}",
  "",
  ".prof-left-meta {",
  "    display: flex;",
  "    align-items: center;",
  "    gap: 20px;",
  "}",
  "",
  ".prof-large-avatar {",
  "    width: 56px;",
  "    height: 56px;",
  "    background-color: #7c3aed;",
  "    color: white;",
  "    font-size: 20px;",
  "    font-weight: 700;",
  "    border-radius: 50%;",
  "    display: flex;",
  "    align-items: center;",
  "    justify-content: center;",
  "    box-shadow: 0 4px 12px rgba(124, 58, 237, 0.15);",
  "}",
  "",
  ".prof-name-id-block {",
  "    display: flex;",
  "    flex-direction: column;",
  "}",
  "",
  ".prof-row-title-flex {",
  "    display: flex;",
  "    align-items: center;",
  "    gap: 12px;",
  "}",
  "",
  ".prof-row-title-flex h2 {",
  "    font-size: 20px;",
  "    font-weight: 700;",
  "    color: #0f172a;",
  "}",
  "",
  ".status-active-badge-pill {",
  "    background-color: #e6f4ea;",
  "    color: #137333;",
  "    padding: 2px 10px;",
  "    border-radius: 20px;",
  "    font-size: 12px;",
  "    font-weight: 600;",
  "}",
  "",
  ".prof-sub-dept { font-size: 14px; color: #64748b; margin-top: 2px; }",
  ".prof-sub-id { font-size: 13px; color: #94a3b8; margin-top: 4px; }",
  ".prof-sub-id strong { color: #334155; }",
  "",
  "/* Right Enrolled Blue Badge Box */",
  ".prof-right-joined-badge {",
  "    background-color: #eff6ff;",
  "    border: 1px solid #bfdbfe;",
  "    padding: 12px 20px;",
  "    border-radius: 12px;",
  "    text-align: center;",
  "    display: flex;",
  "    flex-direction: column;",
  "}",
  "",
  ".joined-lbl { font-size: 12px; color: #2563eb; font-weight: 500; }",
  ".joined-date-val { font-size: 15px; font-weight: 700; color: #1e40af; margin-top: 4px; }",
  "",
  "/* Info Split Layout Data Rows Grid */",
  ".profile-split-margin { margin-bottom: 24px; }",
  ".main-layout { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }",
  "",
  ".info-details-block h3 {",
  "    font-size: 15px;",
  "    font-weight: 700;",
  "    color: #1e293b;",
  "    margin-bottom: 20px;",
  "}",
  "",
  ".meta-info-row-item {",
  "    display: flex;",
  "    flex-direction: column;",
  "    padding: 12px 0;",
  "    border-bottom: 1px solid #f1f5f9;",
  "}",
  ".meta-info-row-item:last-child { border-bottom: none; padding-bottom: 0; }",
  "",
  ".meta-row-label { font-size: 11px; font-weight: 700; color: #94a3b8; letter-spacing: 0.5px; }",
  ".meta-row-value { font-size: 14px; font-weight: 500; color: #334155; margin-top: 4px; }",
  ".text-blue-email { color: #2563eb; }",
  "",
  "/* Enrolled Courses layout (Image 2) */",
  ".enrolled-courses-wrapper-card h3 {",
  "    font-size: 15px;",
  "    font-weight: 700;",
  "    color: #1e293b;",
  "    margin-bottom: 20px;",
  "}",
  "",
  ".profile-courses-grid-layout {",
  "    display: grid;",
  "    grid-template-columns: repeat(2, 1fr);",
  "    gap: 16px;",
  "}",
  "",
  "@media(max-width: 768px) {",
  "    .profile-courses-grid-layout { grid-template-columns: 1fr; }",
  "}",
  "",
  ".p-course-mini-card {",
  "    background-color: #ffffff;",
  "    border: 1px solid #e2e8f0;",
  "    border-radius: 12px;",
  "    padding: 16px;",
  "    display: flex;",
  "    align-items: center;",
  "    gap: 16px;",
  "}",
  "",
  ".p-course-credit-badge {",
  "    background-color: #dbeafe;",
  "    color: #1e40af;",
  "    font-size: 13px;",
  "    font-weight: 700;",
  "    padding: 10px 12px;",
  "    border-radius: 8px;",
  "    min-width: 44px;",
  "    text-align: center;",
  "}",
  "",
  ".p-course-meta-data h4 { font-size: 14px; font-weight: 600; color: #1e293b; }",
  ".p-course-meta-data p { font-size: 12px; color: #94a3b8; margin-top: 2px; }",
  "",
  "/* Faculty Contacts stack structure (Image 2) */",
  ".faculty-contacts-stack-list {",
  "    display: flex;",
  "    flex-direction: column;",
  "    gap: 12px;",
  "}",
  "",
  ".faculty-row-contact-pill {",
  "    background-color: #f8fafc;",
  "    border: 1px solid #f1f5f9;",
  "    padding: 14px 16px;",
  "    border-radius: 12px;",
  "    display: flex;",
  "    align-items: center;",
  "    gap: 14px;",
  "}",
  "",
  ".fac-avatar-circle {",
  "    width: 36px;",
  "    height: 36px;",
  "    color: white;",
  "    font-weight: 700;",
  "    font-size: 12px;",
  "    border-radius: 50%;",
  "    display: flex;",
  "    align-items: center;",
  "    justify-content: center;",
  "}",
  ".orange-fac-bg { background-color: #f97316; }",
  ".purple-fac-bg { background-color: #a855f7; }",
  "",
  ".fac-contact-meta-info h4 { font-size: 14px; font-weight: 600; color: #1e293b; }",
  ".fac-contact-meta-info p { font-size: 12px; color: #64748b; margin-top: 1px; }",
  ".text-gray-email { color: #94a3b8; }"
].join('\n');

const pageDefinitions = [
  {
    id: 'profile',
    label: 'My Profile',
    group: 'Student',
    path: '/myprofile/',
    aliases: ['/myprofile', '/student/myprofile', '/uni students/my profile'],
  },
  {
    id: 'studentDashboard',
    label: 'Student Dashboard',
    group: 'Student',
    path: '/student/dashboard',
    aliases: ['/', '/student/student dashboard', '/uni students/student dashboard'],
  },
  {
    id: 'studentCourses',
    label: 'Student My Courses',
    group: 'Student',
    path: '/student/courses',
    aliases: ['/student/studentmycourse', '/uni students/student my course'],
  },
  {
    id: 'studentAttendance',
    label: 'Student Attendance',
    group: 'Student',
    path: '/student/attendance',
    aliases: ['/student/studentattendance', '/uni students/student attendance'],
  },
  {
    id: 'studentResults',
    label: 'Student Results',
    group: 'Student',
    path: '/results',
    aliases: ['/student/results', '/uni students/student result'],
  },
  {
    id: 'studentRoutine',
    label: 'Student Class Routine',
    group: 'Student',
    path: '/student/class-routine',
    aliases: ['/student/studentclassroutine', '/uni students/student class routine'],
  },
  {
    id: 'studentNotices',
    label: 'Student Notice Board',
    group: 'Student',
    path: '/student/notices',
    aliases: ['/student/studentnoticeboard', '/uni students/notice board'],
  },
  {
    id: 'teacherAttendance',
    label: 'Teacher Attendance',
    group: 'Teacher',
    path: '/teacher/attendance',
    aliases: ['/teacher/attendence', '/uni teachers/attendance'],
  },
  {
    id: 'teacherRoutine',
    label: 'Teacher Class Routine',
    group: 'Teacher',
    path: '/teacher/class-routine',
    aliases: ['/teacher/classroutine', '/uni teachers/class routine'],
  },
  {
    id: 'teacherCourses',
    label: 'Teacher My Courses',
    group: 'Teacher',
    path: '/teacher/courses',
    aliases: ['/teacher/mycourse', '/uni teachers/my course'],
  },
  {
    id: 'teacherStudents',
    label: 'Teacher My Students',
    group: 'Teacher',
    path: '/teacher/students',
    aliases: ['/teacher/mystudents', '/uni teachers/my students'],
  },
  {
    id: 'teacherResults',
    label: 'Teacher Results and Marks',
    group: 'Teacher',
    path: '/teacher/results',
    aliases: ['/teacher/resultandmarks', '/uni teachers/result'],
  },
  {
    id: 'teacherDashboard',
    label: 'Teacher Dashboard',
    group: 'Teacher',
    path: '/teacher/dashboard',
    aliases: ['/teacher/universityteacherdashboard', '/uni teachers/dashboard'],
  },
];



const navigationItems = [
  { page: 'Dashboard', icon: '\u{1F3E0}', pageId: 'studentDashboard' },
  { page: 'My Courses', icon: '\u{1F4D6}', pageId: 'studentCourses' },
  { page: 'Attendance Overview', icon: '\u2705', pageId: 'studentAttendance' },
  { page: 'Recent Results', icon: '\u{1F4CA}', pageId: 'studentResults' },
  { page: 'Class Routine', icon: '\u{1F4C5}', pageId: 'studentRoutine' },
  { page: 'Notice Board', icon: '\u{1F4E3}', pageId: 'studentNotices' },
  { page: 'My Profile', icon: '\u{1F464}', pageId: 'profile' },
];

const courses = [
  { name: 'Data Structures & Algorithms', code: 'CSE301', semester: 'Sem 3' },
  { name: 'Database Management Systems', code: 'CSE302', semester: 'Sem 3' },
  { name: 'Software Engineering', code: 'CSE401', semester: 'Sem 4' },
];

const faculty = [
  {
    initials: 'JW',
    name: 'Dr. James Wilson',
    details: 'Data Structures · j.wilson@university.edu',
    color: 'orange-fac-bg',
  },
  {
    initials: 'MC',
    name: 'Prof. Maria Chen',
    details: 'Database Systems · m.chen@university.edu',
    color: 'purple-fac-bg',
  },
];

function normalizePath(path) {
  const normalized = path
    .replace(/%20/gi, ' ')
    .replace(/\/index\.html$/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
  return normalized || '/';
}

function getPageIdFromPath(path) {
  const normalizedPath = normalizePath(path);
  const match = pageDefinitions.find(({ path: pagePath, aliases }) => (
    [pagePath, ...aliases].some((alias) => normalizePath(alias) === normalizedPath)
  ));
  return match ? match.id : 'notFound';
}

function scrollToTop() {
  try {
    window.scrollTo({ top: 0, behavior: 'auto' });
  } catch (error) {
    // Some test environments do not implement window.scrollTo.
  }
}

function App() {
  const [activePageId, setActivePageId] = useState(() => (
    typeof window === 'undefined' ? 'studentDashboard' : getPageIdFromPath(window.location.pathname)
  ));

  const navigateToPage = (pageId) => {
    const page = pageDefinitions.find(({ id }) => id === pageId);
    if (!page) {
      return;
    }

    setActivePageId(page.id);
    if (window.location.pathname !== page.path) {
      window.history.pushState(null, '', page.path);
    }
    scrollToTop();
  };

  useEffect(() => {
    const handleLocationChange = () => {
      setActivePageId(getPageIdFromPath(window.location.pathname));
    };

    const handleEmbeddedPageMessage = (event) => {
      const data = event.data;
      if (!data || data.type !== 'unimanage:navigate' || typeof data.pageId !== 'string') {
        return;
      }

      const page = pageDefinitions.find(({ id }) => id === data.pageId);
      if (!page) {
        return;
      }

      setActivePageId(page.id);
      if (window.location.pathname !== page.path) {
        window.history.pushState(null, '', page.path);
      }
      scrollToTop();
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('message', handleEmbeddedPageMessage);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('message', handleEmbeddedPageMessage);
    };
  }, []);

  const activePage = pageDefinitions.find(({ id }) => id === activePageId);

  useEffect(() => {
    document.title = activePage
      ? `${activePage.label} | UniManage`
      : 'Page not found | UniManage';
  }, [activePage]);

  const studentPages = pageDefinitions.filter(({ group }) => group === 'Student');
  const teacherPages = pageDefinitions.filter(({ group }) => group === 'Teacher');

  return (
    <>
      <style>{profileCss}</style>
      <style>{`
        body {
          margin: 0;
          min-width: 320px;
          background: #f8fafc;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
            'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
            sans-serif;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }

        code {
          font-family: source-code-pro, Menlo, Monaco, Consolas, 'Courier New',
            monospace;
        }

        .university-shell {
          min-height: 100vh;
        }

        .university-toolbar {
          align-items: center;
          background: #0f172a;
          box-shadow: 0 2px 8px rgba(15, 23, 42, 0.18);
          color: #fff;
          display: flex;
          gap: 20px;
          height: 56px;
          justify-content: space-between;
          padding: 0 24px;
          position: sticky;
          top: 0;
          z-index: 1000;
        }

        .university-toolbar strong {
          font-size: 15px;
          white-space: nowrap;
        }

        .university-page-picker {
          align-items: center;
          display: flex;
          gap: 10px;
        }

        .university-page-picker label {
          color: #cbd5e1;
          font-size: 12px;
        }

        .university-page-picker select {
          background: #fff;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          color: #0f172a;
          font: inherit;
          max-width: min(60vw, 320px);
          padding: 7px 10px;
        }

        .university-shell > .app-layout .sidebar {
          top: 56px;
          height: calc(100vh - 56px);
        }

        .university-shell > .app-layout {
          min-height: calc(100vh - 56px);
        }

        .university-shell > .app-layout > .main-content {
          padding-top: 32px;
        }

        .university-frame {
          border: 0;
          display: block;
          height: calc(100vh - 56px);
          width: 100%;
        }

        .university-not-found {
          margin: 40px auto;
          max-width: 600px;
          padding: 24px;
        }

        @media (max-width: 600px) {
          .university-toolbar {
            gap: 8px;
            padding: 0 12px;
          }

          .university-toolbar strong {
            font-size: 13px;
          }

          .university-page-picker {
            gap: 6px;
          }

          .university-page-picker label {
            display: none;
          }
        }
      `}</style>

      <div className="university-shell">
        <header className="university-toolbar">
          <strong>UniManage · University System</strong>
          <div className="university-page-picker">
            <label htmlFor="page-picker">Open page</label>
            <select
              id="page-picker"
              value={activePageId === 'notFound' ? '' : activePageId}
              onChange={(event) => navigateToPage(event.target.value)}
            >
              <option value="" disabled>Select a page</option>
              <optgroup label="Student">
                {studentPages.map(({ id, label }) => (
                  <option value={id} key={id}>{label}</option>
                ))}
              </optgroup>
              <optgroup label="Teacher">
                {teacherPages.map(({ id, label }) => (
                  <option value={id} key={id}>{label}</option>
                ))}
              </optgroup>
            </select>
          </div>
        </header>

        {activePageId === 'profile' ? (
          <div className="app-layout">
            <aside className="sidebar">
              <div className="sidebar-brand">
                <div className="brand-logo" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="#2563eb" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M2 17L12 22L22 17" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M2 12L12 17L22 12" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="brand-text">
                  <h2>UniManage</h2>
                  <p>University System</p>
                </div>
              </div>

              <div className="panel-tag student-tag"><span className="dot-purple" /> Student Panel</div>

              <nav className="sidebar-nav" aria-label="Main navigation">
                <span className="nav-section-title">NAVIGATION</span>
                <ul>
                  {navigationItems.map(({ page, icon, pageId }) => (
                    <li key={page}>
                      <button
                        className={`nav-item${activePageId === pageId ? ' active-menu-student' : ''}`}
                        type="button"
                        aria-current={activePageId === pageId ? 'page' : undefined}
                        onClick={() => navigateToPage(pageId)}
                      >
                        <span className="menu-icon">{icon}</span>{page}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="sidebar-footer">
                <div className="footer-profile">
                  <span className="footer-avatar student-avatar-bg">ER</span>
                  <div className="footer-profile-info">
                    <span className="f-name">Emma Richardson</span>
                    <span className="f-role">Student</span>
                  </div>
                </div>
                <button className="signout-btn" type="button"><span className="signout-icon">🚪</span>Sign Out</button>
              </div>
            </aside>

            <main className="main-content">
              <header className="navbar">
                <div className="nav-left">
                  <h1>My Profile</h1>
                  <p>University Management System · Academic Year 2024-2025</p>
                </div>
                <div className="nav-right">
                  <div className="notification-icon-wrapper" aria-label="Notifications">
                    <span className="notification-icon">🔔</span>
                    <span className="noti-dot" />
                  </div>
                  <div className="profile-badge">
                    <span className="avatar student-avatar-bg">ER</span>
                    <div className="profile-info">
                      <span className="name">Emma Richardson</span>
                      <span className="role">Student</span>
                    </div>
                  </div>
                </div>
              </header>

              <section aria-live="polite">
                <div className="section-heading">
                  <h2>My Profile</h2>
                  <p>Your personal and academic information</p>
                </div>

                <div className="card profile-meta-top-card">
                  <div className="prof-left-meta">
                    <span className="prof-large-avatar">ER</span>
                    <div className="prof-name-id-block">
                      <div className="prof-row-title-flex">
                        <h2>Emma Richardson</h2>
                        <span className="status-active-badge-pill">Active</span>
                      </div>
                      <p className="prof-sub-dept">CSE Department · Semester 3</p>
                      <p className="prof-sub-id">Student ID: <strong>U2023CSE001</strong></p>
                    </div>
                  </div>
                  <div className="prof-right-joined-badge">
                    <span className="joined-lbl">Enrolled Since</span>
                    <span className="joined-date-val">2023-08-20</span>
                  </div>
                </div>

                <div className="main-layout profile-split-margin">
                  <section className="card info-details-block">
                    <h3>Personal Information</h3>
                    <div className="meta-info-row-item"><span className="meta-row-label">FULL NAME</span><span className="meta-row-value">Emma Richardson</span></div>
                    <div className="meta-info-row-item"><span className="meta-row-label">EMAIL ADDRESS</span><span className="meta-row-value text-blue-email">e.richardson@student.edu</span></div>
                    <div className="meta-info-row-item"><span className="meta-row-label">PHONE NUMBER</span><span className="meta-row-value">+1-555-1001</span></div>
                  </section>

                  <section className="card info-details-block">
                    <h3>Academic Information</h3>
                    <div className="meta-info-row-item"><span className="meta-row-label">STUDENT ID</span><span className="meta-row-value">U2023CSE001</span></div>
                    <div className="meta-info-row-item"><span className="meta-row-label">DEPARTMENT</span><span className="meta-row-value">CSE</span></div>
                    <div className="meta-info-row-item"><span className="meta-row-label">CURRENT SEMESTER</span><span className="meta-row-value">Semester 3</span></div>
                    <div className="meta-info-row-item"><span className="meta-row-label">JOIN DATE</span><span className="meta-row-value">2023-08-20</span></div>
                    <div className="meta-info-row-item"><span className="meta-row-label">ENROLLED COURSES</span><span className="meta-row-value">3 courses</span></div>
                  </section>
                </div>

                <section className="card enrolled-courses-wrapper-card">
                  <h3>Enrolled Courses</h3>
                  <div className="profile-courses-grid-layout">
                    {courses.map(({ name, code, semester }) => (
                      <article className="p-course-mini-card" key={code}>
                        <span className="p-course-credit-badge">3cr</span>
                        <div className="p-course-meta-data">
                          <h4>{name}</h4>
                          <p>{code} · {semester}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>

                <section className="card enrolled-courses-wrapper-card">
                  <h3>My Faculty</h3>
                  <div className="faculty-contacts-stack-list">
                    {faculty.map(({ initials, name, details, color }) => (
                      <article className="faculty-row-contact-pill" key={initials}>
                        <span className={`fac-avatar-circle ${color}`}>{initials}</span>
                        <div className="fac-contact-meta-info">
                          <h4>{name}</h4>
                          <p>{details}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              </section>
            </main>
          </div>
        ) : embeddedPages[activePageId] ? (
          <iframe
            className="university-frame"
            key={activePageId}
            title={activePage ? activePage.label : 'University page'}
            srcDoc={embeddedPages[activePageId]}
            sandbox="allow-scripts allow-forms"
          />
        ) : (
          <main className="university-not-found">
            <h1>Page not found</h1>
            <button type="button" onClick={() => navigateToPage('studentDashboard')}>Go to Dashboard</button>
          </main>
        )}
      </div>
    </>
  );
}

export default App;
