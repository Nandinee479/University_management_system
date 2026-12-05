import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';

test('renders the student dashboard at the root route', () => {
  render(<App />);
  expect(screen.getByTitle('Student Dashboard')).toBeInTheDocument();
  expect(screen.getByTitle('Student Dashboard').getAttribute('srcdoc')).toContain('Welcome back, Emma!');
});

test('renders the profile page at /myprofile', () => {
  window.history.pushState({}, '', '/myprofile/');
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Personal Information' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Enrolled Courses' })).toBeInTheDocument();
  window.history.pushState({}, '', '/');
});

test('makes every standalone student and teacher page available', () => {
  const pages = [
    ['studentDashboard', 'Student Dashboard'],
    ['studentCourses', 'Student My Courses'],
    ['studentAttendance', 'Student Attendance'],
    ['studentResults', 'Student Results'],
    ['studentRoutine', 'Student Class Routine'],
    ['studentNotices', 'Student Notice Board'],
    ['teacherAttendance', 'Teacher Attendance'],
    ['teacherRoutine', 'Teacher Class Routine'],
    ['teacherCourses', 'Teacher My Courses'],
    ['teacherStudents', 'Teacher My Students'],
    ['teacherResults', 'Teacher Results and Marks'],
    ['teacherDashboard', 'Teacher Dashboard'],
  ];

  render(<App />);
  const pagePicker = screen.getByRole('combobox', { name: 'Open page' });

  pages.forEach(([pageId, title]) => {
    fireEvent.change(pagePicker, { target: { value: pageId } });
    const frame = screen.getByTitle(title);
    const source = frame.getAttribute('srcdoc');

    expect(source).toContain('<style>');
    expect(source).toContain('</html>');
  });

  fireEvent.change(pagePicker, { target: { value: 'studentCourses' } });
  const studentCoursesSource = screen.getByTitle('Student My Courses').getAttribute('srcdoc');
  expect(studentCoursesSource).toContain('function setActivePage');
  expect(studentCoursesSource).toContain("setActivePage('courses')");
  expect(studentCoursesSource).not.toContain("setActivePage('dashboard')");
  expect(studentCoursesSource).toContain('data-page="attendance"');
  expect(studentCoursesSource).toContain('id="attendance-page"');
  expect(studentCoursesSource).toContain('data-page="results"');
  expect(studentCoursesSource).toContain('id="results-page"');

  fireEvent.change(pagePicker, { target: { value: 'teacherAttendance' } });
  expect(screen.getByTitle('Teacher Attendance').getAttribute('srcdoc')).toContain('ReactDOM.createRoot');
});

test('resolves every student and teacher page through its original folder URL', () => {
  const legacyPaths = [
    ['/uni%20students/my%20profile/index.html', 'profile'],
    ['/uni%20students/student%20dashboard/index.html', 'Student Dashboard'],
    ['/uni%20students/student%20my%20course/index.html', 'Student My Courses'],
    ['/uni%20students/student%20attendance/index.html', 'Student Attendance'],
    ['/uni%20students/student%20result/index.html', 'Student Results'],
    ['/uni%20students/student%20class%20routine/index.html', 'Student Class Routine'],
    ['/uni%20students/notice%20board/index.html', 'Student Notice Board'],
    ['/uni%20teachers/attendance/index.html', 'Teacher Attendance'],
    ['/uni%20teachers/class%20routine/index.html', 'Teacher Class Routine'],
    ['/uni%20teachers/my%20course/index.html', 'Teacher My Courses'],
    ['/uni%20teachers/my%20students/index.html', 'Teacher My Students'],
    ['/uni%20teachers/result/index.html', 'Teacher Results and Marks'],
    ['/uni%20teachers/dashboard/index.html', 'Teacher Dashboard'],
  ];

  legacyPaths.forEach(([path, pageTitle]) => {
    window.history.pushState({}, '', path);
    const { unmount } = render(<App />);

    if (pageTitle === 'profile') {
      expect(screen.getByRole('heading', { name: 'My Profile', level: 1 })).toBeInTheDocument();
    } else {
      expect(screen.getByTitle(pageTitle)).toBeInTheDocument();
    }

    unmount();
  });

  window.history.pushState({}, '', '/');
});
