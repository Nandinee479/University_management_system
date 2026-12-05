import { useState } from 'react';
import './Profile.css';

const navigationItems = [
  { page: 'Dashboard', icon: '\u{1F3E0}' },
  { page: 'My Courses', icon: '\u{1F4D6}' },
  { page: 'Attendance Overview', icon: '\u2705' },
  { page: 'Recent Results', icon: '\u{1F4CA}' },
  { page: 'Class Routine', icon: '\u{1F4C5}' },
  { page: 'Notice Board', icon: '\u{1F4E3}' },
  { page: 'My Profile', icon: '\u{1F464}' },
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

function MyProfilePage() {
  const [activePage, setActivePage] = useState('My Profile');

  const handleNavigation = (page) => {
    setActivePage(page);

    if (page === 'My Profile') {
      if (window.location.pathname !== '/myprofile/' && window.location.pathname !== '/myprofile') {
        window.history.pushState(null, '', '/myprofile/');
      }
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }

    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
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
            {navigationItems.map(({ page, icon }) => (
              <li key={page}>
                <button
                  className={`nav-item${activePage === page ? ' active-menu-student' : ''}`}
                  type="button"
                  aria-current={activePage === page ? 'page' : undefined}
                  onClick={() => handleNavigation(page)}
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
            <h1>{activePage}</h1>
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
          {activePage === 'My Profile' ? (
            <>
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
            </>
          ) : (
            <div className="no-class-message">{activePage} Content</div>
          )}
        </section>
      </main>
    </div>
  );
}

export default MyProfilePage;
