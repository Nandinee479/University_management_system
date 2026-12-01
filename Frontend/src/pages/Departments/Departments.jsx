
import { useState } from "react";
import "./Departments.css";

const initialDepartments = [
  {
    id: 1,
    name: "Computer Science & Engineering",
    shortName: "CSE",
    head: "Dr. Sarah Mitchell",
    students: 320,
    courses: 24,
    established: 1998,
    status: "Active",
  },
  {
    id: 2,
    name: "Electrical & Electronic Engineering",
    shortName: "EEE",
    head: "Mr. James Okafor",
    students: 280,
    courses: 20,
    established: 1999,
    status: "Active",
  },
  {
    id: 3,
    name: "Business Administration",
    shortName: "BBA",
    head: "Ms. Priya Sharma",
    students: 410,
    courses: 18,
    established: 2002,
    status: "Active",
  },
  {
    id: 4,
    name: "Mathematics & Physics",
    shortName: "MAT",
    head: "Mr. David Chen",
    students: 190,
    courses: 16,
    established: 2001,
    status: "Active",
  },
  {
    id: 5,
    name: "English & Linguistics",
    shortName: "ENG",
    head: "Ms. Laura Brooks",
    students: 160,
    courses: 14,
    established: 2005,
    status: "Active",
  },
  {
    id: 6,
    name: "Biological Sciences",
    shortName: "BIO",
    head: "Mr. Ali Hassan",
    students: 145,
    courses: 15,
    established: 2007,
    status: "Active",
  },
];

const emptyForm = {
  name: "",
  shortName: "",
  head: "",
  students: "",
  courses: "",
  established: "",
  status: "Active",
};

function Departments() {
  const [departments, setDepartments] = useState(initialDepartments);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const totalStudents = departments.reduce(
    (total, department) => total + Number(department.students),
    0
  );

  const totalCourses = departments.reduce(
    (total, department) => total + Number(department.courses),
    0
  );

  const filteredDepartments = departments.filter((department) =>
    `${department.name} ${department.shortName} ${department.head}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  function openAddModal() {
    setEditingId(null);
    setForm(emptyForm);
    setShowModal(true);
  }

  function openEditModal(department) {
    setEditingId(department.id);
    setForm({
      name: department.name,
      shortName: department.shortName,
      head: department.head,
      students: department.students,
      courses: department.courses,
      established: department.established,
      status: department.status,
    });
    setShowModal(true);
  }

  function handleSubmit(e) {
    e.preventDefault();

    const departmentData = {
      ...form,
      students: Number(form.students),
      courses: Number(form.courses),
      established: Number(form.established),
    };

    if (editingId) {
      setDepartments((previous) =>
        previous.map((department) =>
          department.id === editingId
            ? { ...department, ...departmentData }
            : department
        )
      );
    } else {
      setDepartments((previous) => [
        ...previous,
        { ...departmentData, id: Date.now() },
      ]);
    }

    setShowModal(false);
    setForm(emptyForm);
    setEditingId(null);
  }

  function deleteDepartment(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this department?"
    );

    if (confirmed) {
      setDepartments((previous) =>
        previous.filter((department) => department.id !== id)
      );
    }
  }

  return (
    <div className="departments-page">
      <div className="departments-heading">
        <div>
          <h1>Department Management</h1>
          <p>{departments.length} academic departments</p>
        </div>

        <button className="add-department-btn" onClick={openAddModal}>
          <span>＋</span> Add Department
        </button>
      </div>

      <div className="department-summary">
        <div className="summary-card">
          <div className="summary-inner summary-blue">
            <h2>{departments.length}</h2>
            <p>Total Departments</p>
          </div>
        </div>

        <div className="summary-card">
          <div className="summary-inner summary-green">
            <h2>{totalStudents}</h2>
            <p>Total Students</p>
          </div>
        </div>

        <div className="summary-card">
          <div className="summary-inner summary-purple">
            <h2>{totalCourses}</h2>
            <p>Total Courses</p>
          </div>
        </div>
      </div>

      <div className="departments-table-card">
        <div className="departments-table-heading">
          <h3>{filteredDepartments.length} Departments</h3>

          <input
            type="text"
            placeholder="Search departments..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search departments"
          />
        </div>

        <div className="departments-table-wrapper">
          <table className="departments-table">
            <thead>
              <tr>
                <th>DEPARTMENT</th>
                <th>SHORT NAME</th>
                <th>DEPARTMENT HEAD</th>
                <th>STUDENTS</th>
                <th>COURSES</th>
                <th>ESTABLISHED</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {filteredDepartments.map((department) => (
                <tr key={department.id}>
                  <td className="department-name-cell">
                    {department.name}
                  </td>

                  <td>
                    <span className="department-short-badge">
                      {department.shortName}
                    </span>
                  </td>

                  <td>{department.head}</td>

                  <td className="department-student-count">
                    {department.students}
                  </td>

                  <td>{department.courses}</td>

                  <td className="department-year">
                    {department.established}
                  </td>

                  <td>
                    <span
                      className={`department-status ${
                        department.status === "Active"
                          ? "department-active"
                          : "department-inactive"
                      }`}
                    >
                      {department.status}
                    </span>
                  </td>

                  <td>
                    <div className="department-actions">
                      <button
                        title="Edit"
                        onClick={() => openEditModal(department)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 20H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" />
                          <path d="m15 5 4 4M10 14l9-9 3 3-9 9-4 1z" />
                        </svg>
                      </button>

                      <button
                        title="Delete"
                        onClick={() => deleteDepartment(department.id)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredDepartments.length === 0 && (
                <tr>
                  <td colSpan="8" className="no-departments">
                    No departments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div
          className="department-modal-overlay"
          onClick={() => setShowModal(false)}
        >
          <div
            className="department-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="department-modal-heading">
              <h2>{editingId ? "Edit Department" : "Add Department"}</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Department Name
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  placeholder="Enter department name"
                />
              </label>

              <label>
                Short Name
                <input
                  required
                  value={form.shortName}
                  onChange={(e) =>
                    setForm({ ...form, shortName: e.target.value })
                  }
                  placeholder="e.g. CSE"
                />
              </label>

              <label>
                Department Head
                <input
                  required
                  value={form.head}
                  onChange={(e) =>
                    setForm({ ...form, head: e.target.value })
                  }
                  placeholder="Enter department head"
                />
              </label>

              <label>
                Total Students
                <input
                  required
                  type="number"
                  min="0"
                  value={form.students}
                  onChange={(e) =>
                    setForm({ ...form, students: e.target.value })
                  }
                  placeholder="Enter student count"
                />
              </label>

              <label>
                Total Courses
                <input
                  required
                  type="number"
                  min="0"
                  value={form.courses}
                  onChange={(e) =>
                    setForm({ ...form, courses: e.target.value })
                  }
                  placeholder="Enter course count"
                />
              </label>

              <label>
                Established Year
                <input
                  required
                  type="number"
                  min="1900"
                  max="2100"
                  value={form.established}
                  onChange={(e) =>
                    setForm({ ...form, established: e.target.value })
                  }
                  placeholder="e.g. 1998"
                />
              </label>

              <label className="department-status-field">
                Status
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value })
                  }
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </label>

              <div className="department-modal-actions">
                <button
                  type="button"
                  className="department-cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="department-save-btn">
                  {editingId ? "Save Changes" : "Add Department"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Departments;
