
import { useState } from "react";
import "./Teachers.css";

const initialTeachers = [
  {
    id: 1,
    name: "Dr. Sarah Mitchell",
    email: "s.mitchell@university.edu",
    department: "CSE",
    designation: "Professor",
    qualification: "PhD Computer Science",
    phone: "+1-555-0101",
    status: "Active",
    color: "orange",
  },
  {
    id: 2,
    name: "Mr. James Okafor",
    email: "j.okafor@university.edu",
    department: "EEE",
    designation: "Associate Professor",
    qualification: "MSc Electrical Engineering",
    phone: "+1-555-0102",
    status: "Active",
    color: "pink",
  },
  {
    id: 3,
    name: "Ms. Priya Sharma",
    email: "p.sharma@university.edu",
    department: "BBA",
    designation: "Assistant Professor",
    qualification: "MBA",
    phone: "+1-555-0103",
    status: "Active",
    color: "purple",
  },
  {
    id: 4,
    name: "Mr. David Chen",
    email: "d.chen@university.edu",
    department: "MAT",
    designation: "Lecturer",
    qualification: "MSc Mathematics",
    phone: "+1-555-0104",
    status: "Active",
    color: "pink",
  },
  {
    id: 5,
    name: "Ms. Laura Brooks",
    email: "l.brooks@university.edu",
    department: "ENG",
    designation: "Senior Lecturer",
    qualification: "MA English",
    phone: "+1-555-0105",
    status: "On Leave",
    color: "orange",
  },
  {
    id: 6,
    name: "Mr. Ali Hassan",
    email: "a.hassan@university.edu",
    department: "BIO",
    designation: "Assistant Professor",
    qualification: "MSc Biology",
    phone: "+1-555-0106",
    status: "Active",
    color: "teal",
  },
  {
    id: 7,
    name: "Dr. Rachel Evans",
    email: "r.evans@university.edu",
    department: "CSE",
    designation: "Associate Professor",
    qualification: "PhD Software Engineering",
    phone: "+1-555-0107",
    status: "Active",
    color: "purple",
  },
];

const emptyForm = {
  name: "",
  email: "",
  department: "CSE",
  designation: "",
  qualification: "",
  phone: "",
  status: "Active",
};

function Teachers() {
  const [teachers, setTeachers] = useState(initialTeachers);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const filteredTeachers = teachers.filter((teacher) => {
    const text = `${teacher.name} ${teacher.email} ${teacher.department}`.toLowerCase();
    const matchesSearch = text.includes(search.toLowerCase());
    const matchesFilter = filter === "All" || teacher.status === filter;
    return matchesSearch && matchesFilter;
  });

  const activeCount = teachers.filter(
    (teacher) => teacher.status === "Active"
  ).length;

  function openAddModal() {
    setEditingId(null);
    setForm(emptyForm);
    setShowModal(true);
  }

  function openEditModal(teacher) {
    setEditingId(teacher.id);
    setForm({
      name: teacher.name,
      email: teacher.email,
      department: teacher.department,
      designation: teacher.designation,
      qualification: teacher.qualification,
      phone: teacher.phone,
      status: teacher.status,
    });
    setShowModal(true);
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (editingId) {
      setTeachers((previous) =>
        previous.map((teacher) =>
          teacher.id === editingId ? { ...teacher, ...form } : teacher
        )
      );
    } else {
      const newTeacher = {
        ...form,
        id: Date.now(),
        color: "blue",
      };
      setTeachers((previous) => [...previous, newTeacher]);
    }

    setShowModal(false);
    setForm(emptyForm);
    setEditingId(null);
  }

  function deleteTeacher(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this faculty member?"
    );

    if (confirmed) {
      setTeachers((previous) =>
        previous.filter((teacher) => teacher.id !== id)
      );
    }
  }

  return (
    <div className="teachers-page">
      <div className="teachers-heading">
        <div>
          <h1>Teacher Management</h1>
          <p>
            {teachers.length} faculty members · {activeCount} active
          </p>
        </div>

        <button className="add-faculty-btn" onClick={openAddModal}>
          <span>＋</span> Add Faculty
        </button>
      </div>

      <div className="teachers-search-card">
        <div className="teacher-search-box">
          <span>⌕</span>
          <input
            type="text"
            placeholder="Search by name, email or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="All">All</option>
          <option value="Active">Active</option>
          <option value="On Leave">On Leave</option>
        </select>
      </div>

      <div className="teachers-table-card">
        <div className="teachers-results">
          <h3>Results ({filteredTeachers.length})</h3>
        </div>

        <div className="teachers-table-wrapper">
          <table className="teachers-table">
            <thead>
              <tr>
                <th>FACULTY</th>
                <th>DEPARTMENT</th>
                <th>DESIGNATION</th>
                <th>QUALIFICATION</th>
                <th>PHONE</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {filteredTeachers.map((teacher) => (
                <tr key={teacher.id}>
                  <td>
                    <div className="faculty-info">
                      <div className={`faculty-avatar ${teacher.color}`}>
                        {teacher.name
                          .split(" ")
                          .filter((word) =>
                            ["Dr.", "Mr.", "Ms."].includes(word)
                          )
                          .length > 0
                          ? teacher.name
                              .split(" ")
                              .filter((word) =>
                                !["Dr.", "Mr.", "Ms."].includes(word)
                              )
                              .map((word) => word[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()
                          : teacher.name.slice(0, 2).toUpperCase()}
                      </div>

                      <div>
                        <div className="faculty-name">{teacher.name}</div>
                        <div className="faculty-email">{teacher.email}</div>
                      </div>
                    </div>
                  </td>

                  <td>
                    <span className="department-badge">
                      {teacher.department}
                    </span>
                  </td>

                  <td>{teacher.designation}</td>
                  <td className="qualification-cell">
                    {teacher.qualification}
                  </td>
                  <td className="phone-cell">{teacher.phone}</td>

                  <td>
                    <span
                      className={`teacher-status ${
                        teacher.status === "Active" ? "active" : "on-leave"
                      }`}
                    >
                      {teacher.status}
                    </span>
                  </td>

                  <td>
                    <div className="teacher-actions">
                      <button
                        className="edit-teacher"
                        title="Edit"
                        onClick={() => openEditModal(teacher)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 20H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" />
                          <path d="m15 5 4 4M10 14l9-9 3 3-9 9-4 1z" />
                        </svg>
                      </button>

                      <button
                        className="delete-teacher"
                        title="Delete"
                        onClick={() => deleteTeacher(teacher.id)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredTeachers.length === 0 && (
                <tr>
                  <td colSpan="7" className="no-teachers">
                    No faculty members found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div
          className="teacher-modal-overlay"
          onClick={() => setShowModal(false)}
        >
          <div
            className="teacher-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="teacher-modal-heading">
              <h2>{editingId ? "Edit Faculty" : "Add Faculty"}</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Faculty Name
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  placeholder="Enter faculty name"
                />
              </label>

              <label>
                Email
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    setForm({ ...form, email: e.target.value })
                  }
                  placeholder="Enter email address"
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
                Designation
                <input
                  required
                  value={form.designation}
                  onChange={(e) =>
                    setForm({ ...form, designation: e.target.value })
                  }
                  placeholder="e.g. Professor"
                />
              </label>

              <label>
                Qualification
                <input
                  required
                  value={form.qualification}
                  onChange={(e) =>
                    setForm({ ...form, qualification: e.target.value })
                  }
                  placeholder="Enter qualification"
                />
              </label>

              <label>
                Phone
                <input
                  required
                  value={form.phone}
                  onChange={(e) =>
                    setForm({ ...form, phone: e.target.value })
                  }
                  placeholder="Enter phone number"
                />
              </label>

              <label>
                Status
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value })
                  }
                >
                  <option value="Active">Active</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </label>

              <div className="teacher-modal-actions">
                <button
                  type="button"
                  className="cancel-teacher-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="save-teacher-btn">
                  {editingId ? "Save Changes" : "Add Faculty"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Teachers;
