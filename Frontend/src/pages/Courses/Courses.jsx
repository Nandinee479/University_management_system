
import { useState } from "react";
import "./Courses.css";

const initialCourses = [
  {
    id: 1,
    code: "CSE301",
    name: "Data Structures & Algorithms",
    description: "Fundamental data structures and algorithm design techniques.",
    department: "CSE",
    credits: 3,
    semester: "Sem 3",
    assigned: "Dr. Sarah Mitchell",
  },
  {
    id: 2,
    code: "CSE302",
    name: "Database Management Systems",
    description: "Relational databases, SQL, and database design.",
    department: "CSE",
    credits: 3,
    semester: "Sem 3",
    assigned: "Dr. Sarah Mitchell",
  },
  {
    id: 3,
    code: "EEE201",
    name: "Circuit Analysis",
    description: "Analysis of DC and AC circuits.",
    department: "EEE",
    credits: 3,
    semester: "Sem 2",
    assigned: "Mr. James Okafor",
  },
  {
    id: 4,
    code: "EEE301",
    name: "Digital Electronics",
    description: "Logic gates, flip-flops, and digital circuit design.",
    department: "EEE",
    credits: 3,
    semester: "Sem 3",
    assigned: "Mr. James Okafor",
  },
  {
    id: 5,
    code: "BBA201",
    name: "Principles of Management",
    description: "Fundamentals of organizational management.",
    department: "BBA",
    credits: 3,
    semester: "Sem 2",
    assigned: "Ms. Priya Sharma",
  },
  {
    id: 6,
    code: "MAT101",
    name: "Calculus I",
    description: "Differential and integral calculus.",
    department: "MAT",
    credits: 3,
    semester: "Sem 1",
    assigned: "Mr. David Chen",
  },
  {
    id: 7,
    code: "MAT201",
    name: "Linear Algebra",
    description: "Vectors, matrices, and linear transformations.",
    department: "MAT",
    credits: 3,
    semester: "Sem 2",
    assigned: "Mr. David Chen",
  },
  {
    id: 8,
    code: "BIO101",
    name: "Cell Biology",
    description: "Structure and function of cells.",
    department: "BIO",
    credits: 3,
    semester: "Sem 1",
    assigned: "Mr. Ali Hassan",
  },
  {
    id: 9,
    code: "CSE401",
    name: "Software Engineering",
    description: "Software development lifecycle and methodologies.",
    department: "CSE",
    credits: 3,
    semester: "Sem 4",
    assigned: "Dr. Rachel Evans",
  },
  {
    id: 10,
    code: "CSE402",
    name: "Computer Networks",
    description: "Network protocols, architecture, and design.",
    department: "CSE",
    credits: 3,
    semester: "Sem 4",
    assigned: "Dr. Rachel Evans",
  },
];

const emptyForm = {
  code: "",
  name: "",
  description: "",
  department: "CSE",
  credits: 3,
  semester: "Sem 1",
  assigned: "",
};

function Courses() {
  const [courses, setCourses] = useState(initialCourses);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const filteredCourses = courses.filter((course) => {
    const searchText =
      `${course.name} ${course.code}`.toLowerCase();

    const matchesSearch = searchText.includes(search.toLowerCase());

    const matchesDepartment =
      departmentFilter === "All" ||
      course.department === departmentFilter;

    return matchesSearch && matchesDepartment;
  });

  const departmentCount = new Set(
    courses.map((course) => course.department)
  ).size;

  function openAddModal() {
    setEditingId(null);
    setForm(emptyForm);
    setShowModal(true);
  }

  function openEditModal(course) {
    setEditingId(course.id);
    setForm({
      code: course.code,
      name: course.name,
      description: course.description,
      department: course.department,
      credits: course.credits,
      semester: course.semester,
      assigned: course.assigned,
    });
    setShowModal(true);
  }

  function handleSubmit(e) {
    e.preventDefault();

    const courseData = {
      ...form,
      code: form.code.toUpperCase(),
      credits: Number(form.credits),
    };

    if (editingId) {
      setCourses((previous) =>
        previous.map((course) =>
          course.id === editingId
            ? { ...course, ...courseData }
            : course
        )
      );
    } else {
      setCourses((previous) => [
        ...previous,
        { ...courseData, id: Date.now() },
      ]);
    }

    setShowModal(false);
    setForm(emptyForm);
    setEditingId(null);
  }

  function deleteCourse(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this course?"
    );

    if (confirmed) {
      setCourses((previous) =>
        previous.filter((course) => course.id !== id)
      );
    }
  }

  return (
    <div className="courses-page">
      <div className="courses-heading">
        <div>
          <h1>Course Management</h1>
          <p>
            {courses.length} courses across {departmentCount} departments
          </p>
        </div>

        <button className="add-course-btn" onClick={openAddModal}>
          <span>＋</span> Add Course
        </button>
      </div>

      <div className="courses-search-card">
        <div className="course-search-box">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>

          <input
            type="text"
            placeholder="Search by course name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          aria-label="Filter by department"
        >
          <option value="All">All Departments</option>
          <option value="CSE">CSE</option>
          <option value="EEE">EEE</option>
          <option value="BBA">BBA</option>
          <option value="MAT">MAT</option>
          <option value="ENG">ENG</option>
          <option value="BIO">BIO</option>
        </select>
      </div>

      <div className="courses-table-card">
        <div className="courses-table-title">
          <h3>{filteredCourses.length} Courses</h3>
        </div>

        <div className="courses-table-wrapper">
          <table className="courses-table">
            <thead>
              <tr>
                <th>COURSE CODE</th>
                <th>COURSE NAME</th>
                <th>DEPARTMENT</th>
                <th>CREDITS</th>
                <th>SEMESTER</th>
                <th>ASSIGNED TO</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {filteredCourses.map((course) => (
                <tr key={course.id}>
                  <td>
                    <span className="course-code">
                      {course.code}
                    </span>
                  </td>

                  <td className="course-name-cell">
                    <div className="course-name">
                      {course.name}
                    </div>
                    <div className="course-description">
                      {course.description}
                    </div>
                  </td>

                  <td>
                    <span className="course-department">
                      {course.department}
                    </span>
                  </td>

                  <td className="course-credits">
                    {course.credits} cr
                  </td>

                  <td>{course.semester}</td>

                  <td className="course-assigned">
                    {course.assigned}
                  </td>

                  <td>
                    <div className="course-actions">
                      <button
                        title="Edit"
                        onClick={() => openEditModal(course)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 20H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" />
                          <path d="m15 5 4 4M10 14l9-9 3 3-9 9-4 1z" />
                        </svg>
                      </button>

                      <button
                        title="Delete"
                        onClick={() => deleteCourse(course.id)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredCourses.length === 0 && (
                <tr>
                  <td colSpan="7" className="no-courses">
                    No courses found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div
          className="course-modal-overlay"
          onClick={() => setShowModal(false)}
        >
          <div
            className="course-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="course-modal-heading">
              <h2>{editingId ? "Edit Course" : "Add Course"}</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Course Code
                <input
                  required
                  value={form.code}
                  onChange={(e) =>
                    setForm({ ...form, code: e.target.value })
                  }
                  placeholder="e.g. CSE301"
                />
              </label>

              <label>
                Course Name
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  placeholder="Enter course name"
                />
              </label>

              <label className="course-description-field">
                Description
                <textarea
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Enter course description"
                  rows="3"
                />
              </label>

              <label>
                Department
                <select
                  value={form.department}
                  onChange={(e) =>
                    setForm({ ...form, department: e.target.value })
                  }
                >
                  <option value="CSE">CSE</option>
                  <option value="EEE">EEE</option>
                  <option value="BBA">BBA</option>
                  <option value="MAT">MAT</option>
                  <option value="ENG">ENG</option>
                  <option value="BIO">BIO</option>
                </select>
              </label>

              <label>
                Credits
                <input
                  required
                  type="number"
                  min="1"
                  max="10"
                  value={form.credits}
                  onChange={(e) =>
                    setForm({ ...form, credits: e.target.value })
                  }
                />
              </label>

              <label>
                Semester
                <select
                  value={form.semester}
                  onChange={(e) =>
                    setForm({ ...form, semester: e.target.value })
                  }
                >
                  <option value="Sem 1">Sem 1</option>
                  <option value="Sem 2">Sem 2</option>
                  <option value="Sem 3">Sem 3</option>
                  <option value="Sem 4">Sem 4</option>
                  <option value="Sem 5">Sem 5</option>
                  <option value="Sem 6">Sem 6</option>
                  <option value="Sem 7">Sem 7</option>
                  <option value="Sem 8">Sem 8</option>
                </select>
              </label>

              <label className="course-assigned-field">
                Assigned To
                <input
                  required
                  value={form.assigned}
                  onChange={(e) =>
                    setForm({ ...form, assigned: e.target.value })
                  }
                  placeholder="Enter teacher name"
                />
              </label>

              <div className="course-modal-actions">
                <button
                  type="button"
                  className="course-cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="course-save-btn">
                  {editingId ? "Save Changes" : "Add Course"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Courses;
