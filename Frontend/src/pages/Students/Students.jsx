
import { useState } from "react";
import "./Students.css";

const initialStudents = [
  {
    id: "U2023CSE001",
    name: "Emma Richardson",
    email: "emma.richardson@email.com",
    phone: "+1 234 567 8901",
    department: "Computer Science",
    semester: "Semester 3",
    gender: "Female",
    status: "Active",
  },
  {
    id: "U2023CSE002",
    name: "Liam Okonkwo",
    email: "liam.okonkwo@email.com",
    phone: "+1 234 567 8902",
    department: "Computer Science",
    semester: "Semester 3",
    gender: "Male",
    status: "Active",
  },
  {
    id: "U2022CSE003",
    name: "Sophia Martinez",
    email: "sophia.martinez@email.com",
    phone: "+1 234 567 8903",
    department: "Computer Science",
    semester: "Semester 5",
    gender: "Female",
    status: "Active",
  },
  {
    id: "U2024MAT001",
    name: "Noah Chen",
    email: "noah.chen@email.com",
    phone: "+1 234 567 8904",
    department: "Business Administration",
    semester: "Semester 1",
    gender: "Male",
    status: "Inactive",
  },
  {
    id: "U2024EEE001",
    name: "Ava Williams",
    email: "ava.williams@email.com",
    phone: "+1 234 567 8905",
    department: "Electrical Engineering",
    semester: "Semester 2",
    gender: "Female",
    status: "Active",
  },
  {
    id: "U2023BBA001",
    name: "Ethan Patel",
    email: "ethan.patel@email.com",
    phone: "+1 234 567 8906",
    department: "Business Administration",
    semester: "Semester 4",
    gender: "Male",
    status: "Active",
  },
];

const emptyForm = {
  id: "",
  name: "",
  email: "",
  phone: "",
  department: "Computer Science",
  semester: "Semester 1",
  gender: "Male",
  status: "Active",
};

function Students() {
  const [students, setStudents] = useState(initialStudents);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All Departments");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [showModal, setShowModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [viewingStudent, setViewingStudent] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const activeCount = students.filter(
    (student) => student.status === "Active"
  ).length;

  const inactiveCount = students.filter(
    (student) => student.status === "Inactive"
  ).length;

  const filteredStudents = students.filter((student) => {
    const matchesSearch =
      student.name.toLowerCase().includes(search.toLowerCase()) ||
      student.id.toLowerCase().includes(search.toLowerCase()) ||
      student.email.toLowerCase().includes(search.toLowerCase());

    const matchesDepartment =
      departmentFilter === "All Departments" ||
      student.department === departmentFilter;

    const matchesStatus =
      statusFilter === "All Status" ||
      student.status === statusFilter;

    return matchesSearch && matchesDepartment && matchesStatus;
  });

  const openAddModal = () => {
    setEditingStudent(null);
    setForm(emptyForm);
    setShowModal(true);
  };

  const openEditModal = (student) => {
    setEditingStudent(student);
    setForm({ ...student });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingStudent(null);
    setForm(emptyForm);
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (editingStudent) {
      setStudents((previous) =>
        previous.map((student) =>
          student.id === editingStudent.id ? { ...form } : student
        )
      );
    } else {
      const newStudent = {
        ...form,
        id: form.id.trim(),
      };

      if (students.some((student) => student.id === newStudent.id)) {
        alert("This Student ID already exists. Please use another ID.");
        return;
      }

      setStudents((previous) => [newStudent, ...previous]);
    }

    closeModal();
  };

  const handleDelete = (student) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${student.name}?`
    );

    if (confirmed) {
      setStudents((previous) =>
        previous.filter((item) => item.id !== student.id)
      );
    }
  };

  const getInitials = (name) =>
    name
      .split(" ")
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

  return (
    <div className="students-page">
      <div className="students-page-heading">
        <div>
          <h1>Students Management</h1>
          <p>Manage and monitor all university students</p>
        </div>

        <button className="add-student-btn" onClick={openAddModal}>
          <span>＋</span> Add New Student
        </button>
      </div>

      <div className="student-stat-grid">
        <div className="student-stat-card">
          <div className="student-stat-icon total-icon">♙</div>
          <div>
            <p>Total Students</p>
            <h2>{students.length}</h2>
            <span>Registered students</span>
          </div>
        </div>

        <div className="student-stat-card">
          <div className="student-stat-icon active-icon">✓</div>
          <div>
            <p>Active Students</p>
            <h2>{activeCount}</h2>
            <span>Currently enrolled</span>
          </div>
        </div>

        <div className="student-stat-card">
          <div className="student-stat-icon inactive-icon">◷</div>
          <div>
            <p>Inactive Students</p>
            <h2>{inactiveCount}</h2>
            <span>Not currently active</span>
          </div>
        </div>
      </div>

      <div className="students-table-card">
        <div className="students-table-heading">
          <div>
            <h2>All Students</h2>
            <p>View and manage student information</p>
          </div>
          <span className="student-count">
            {filteredStudents.length} Students
          </span>
        </div>

        <div className="students-filters">
          <div className="student-search-box">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Search by name, ID or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
          >
            <option>All Departments</option>
            <option>Computer Science</option>
            <option>Electrical Engineering</option>
            <option>Business Administration</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option>All Status</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
        </div>

        <div className="students-table-scroll">
          <table className="students-table">
            <thead>
              <tr>
                <th>STUDENT</th>
                <th>STUDENT ID</th>
                <th>DEPARTMENT</th>
                <th>SEMESTER</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {filteredStudents.length > 0 ? (
                filteredStudents.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <div className="student-profile-cell">
                        <div className="student-profile-avatar">
                          {getInitials(student.name)}
                        </div>
                        <div>
                          <strong>{student.name}</strong>
                          <span>{student.email}</span>
                        </div>
                      </div>
                    </td>

                    <td>{student.id}</td>

                    <td>
                      <span className="student-department">
                        {student.department}
                      </span>
                    </td>

                    <td>{student.semester}</td>

                    <td>
                      <span
                        className={`student-status ${
                          student.status === "Active" ? "active" : "inactive"
                        }`}
                      >
                        {student.status}
                      </span>
                    </td>

                    <td>
                      <div className="student-action-buttons">
                        <button
                          className="view-action"
                          title="View"
                          onClick={() => setViewingStudent(student)}
                        >
                          ◉
                        </button>
                        <button
                          className="edit-action"
                          title="Edit"
                          onClick={() => openEditModal(student)}
                        >
                          ✎
                        </button>
                        <button
                          className="delete-action"
                          title="Delete"
                          onClick={() => handleDelete(student)}
                        >
                          ×
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="no-students">
                    No students found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="student-modal-overlay">
          <div className="student-modal">
            <div className="student-modal-heading">
              <div>
                <h2>{editingStudent ? "Edit Student" : "Add New Student"}</h2>
                <p>Enter the student's information below</p>
              </div>
              <button type="button" onClick={closeModal}>×</button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="student-form-grid">
                <label>
                  Student Name *
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleFormChange}
                    placeholder="Enter full name"
                    required
                  />
                </label>

                <label>
                  Student ID *
                  <input
                    name="id"
                    value={form.id}
                    onChange={handleFormChange}
                    placeholder="e.g. U2025CSE001"
                    required
                    disabled={Boolean(editingStudent)}
                  />
                </label>

                <label>
                  Email Address *
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleFormChange}
                    placeholder="Enter email address"
                    required
                  />
                </label>

                <label>
                  Phone Number
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleFormChange}
                    placeholder="Enter phone number"
                  />
                </label>

                <label>
                  Department
                  <select
                    name="department"
                    value={form.department}
                    onChange={handleFormChange}
                  >
                    <option>Computer Science</option>
                    <option>Electrical Engineering</option>
                    <option>Business Administration</option>
                  </select>
                </label>

                <label>
                  Semester
                  <select
                    name="semester"
                    value={form.semester}
                    onChange={handleFormChange}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((number) => (
                      <option key={number}>Semester {number}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Gender
                  <select
                    name="gender"
                    value={form.gender}
                    onChange={handleFormChange}
                  >
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </label>

                <label>
                  Status
                  <select
                    name="status"
                    value={form.status}
                    onChange={handleFormChange}
                  >
                    <option>Active</option>
                    <option>Inactive</option>
                  </select>
                </label>
              </div>

              <div className="student-modal-actions">
                <button type="button" className="cancel-student-btn" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="save-student-btn">
                  {editingStudent ? "Save Changes" : "Add Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingStudent && (
        <div className="student-modal-overlay">
          <div className="student-modal student-view-modal">
            <div className="student-modal-heading">
              <div>
                <h2>Student Details</h2>
                <p>Student profile information</p>
              </div>
              <button type="button" onClick={() => setViewingStudent(null)}>
                ×
              </button>
            </div>

            <div className="student-view-profile">
              <div className="student-profile-avatar large-avatar">
                {getInitials(viewingStudent.name)}
              </div>
              <h3>{viewingStudent.name}</h3>
              <span>{viewingStudent.id}</span>
            </div>

            <div className="student-details-list">
              <p><strong>Email:</strong> {viewingStudent.email}</p>
              <p><strong>Phone:</strong> {viewingStudent.phone || "Not provided"}</p>
              <p><strong>Department:</strong> {viewingStudent.department}</p>
              <p><strong>Semester:</strong> {viewingStudent.semester}</p>
              <p><strong>Gender:</strong> {viewingStudent.gender}</p>
              <p><strong>Status:</strong> {viewingStudent.status}</p>
            </div>

            <button
              className="save-student-btn view-close-btn"
              onClick={() => setViewingStudent(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Students;
