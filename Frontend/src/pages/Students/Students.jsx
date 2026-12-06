
import { useEffect, useRef, useState } from "react";
import { csrfFetch } from "../../utils/csrf.js";
import "./Students.css";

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
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All Departments");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [viewingStudent, setViewingStudent] = useState(null);
  const [viewingStudentId, setViewingStudentId] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);
  const [submitError, setSubmitError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [deletingStudentId, setDeletingStudentId] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const isDeletingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const loadStudents = async () => {
      setIsLoading(true);
      setError("");

      const params = new URLSearchParams();
      if (search.trim()) {
        params.set("search", search.trim());
      }
      if (departmentFilter !== "All Departments") {
        params.set("department", departmentFilter);
      }
      if (statusFilter !== "All Status") {
        params.set("status", statusFilter.toLowerCase());
      }

      const query = params.toString();
      const url = query ? `/student/?${query}` : "/student/";

      try {
        const response = await csrfFetch(url, {
          credentials: "include",
          signal: controller.signal,
        });

        let data;
        try {
          data = await response.json();
        } catch {
          throw new Error("The server returned an invalid response.");
        }

        if (!response.ok) {
          throw new Error(data.error || "Unable to load students.");
        }
        if (!Array.isArray(data)) {
          throw new Error("The server returned an invalid student list.");
        }

        const records = data.map((student) => ({
          id: student.student_id,
          name: student.name,
          email: student.email || "",
          phone: student.phone || "",
          department: student.department,
          semester: `Semester ${student.semester}`,
          gender: student.gender
            ? student.gender.charAt(0).toUpperCase() +
              student.gender.slice(1).toLowerCase()
            : "",
          status:
            student.status.charAt(0).toUpperCase() +
            student.status.slice(1).toLowerCase(),
          courses: student.courses,
        }));

        setStudents(records);
        if (
          !search.trim() &&
          departmentFilter === "All Departments" &&
          statusFilter === "All Status"
        ) {
          setDepartments(
            [...new Set(records.map((student) => student.department))].sort()
          );
        }
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setStudents([]);
          setError(requestError.message || "Unable to load students.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    loadStudents();
    return () => controller.abort();
  }, [search, departmentFilter, statusFilter, refreshKey]);

  useEffect(() => {
    if (!viewingStudentId) {
      return undefined;
    }

    const controller = new AbortController();
    const loadStudentDetails = async () => {
      setIsLoadingDetails(true);
      setDetailsError("");
      setViewingStudent(null);

      try {
        const response = await csrfFetch(
          `/student/${encodeURIComponent(viewingStudentId)}/`,
          {
            method: "GET",
            credentials: "include",
            signal: controller.signal,
          }
        );

        const responseText = await response.text();
        let data = null;
        try {
          data = responseText ? JSON.parse(responseText) : {};
        } catch {
          data = null;
        }

        if (!response.ok) {
          throw new Error(
            data?.error ||
              data?.message ||
              `Unable to load student details (HTTP ${response.status}).`
          );
        }
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          throw new Error("The server returned invalid student details.");
        }

        setViewingStudent({
          id: data.student_id,
          name: data.name,
          email: data.email || "",
          phone: data.phone || "",
          department: data.department,
          semester: `Semester ${data.semester}`,
          gender: data.gender
            ? data.gender.charAt(0).toUpperCase() +
              data.gender.slice(1).toLowerCase()
            : "",
          status: data.status
            ? data.status.charAt(0).toUpperCase() +
              data.status.slice(1).toLowerCase()
            : "",
        });
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setDetailsError(
            requestError instanceof TypeError
              ? "Unable to connect to the server. Please try again."
              : requestError.message || "Unable to load student details."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingDetails(false);
        }
      }
    };

    loadStudentDetails();
    return () => controller.abort();
  }, [viewingStudentId]);

  const activeCount = students.filter(
    (student) => student.status === "Active"
  ).length;

  const inactiveCount = students.filter(
    (student) => student.status === "Inactive"
  ).length;

  const openAddModal = () => {
    setEditingStudent(null);
    setForm(emptyForm);
    setSubmitError("");
    setSuccessMessage("");
    setShowModal(true);
  };

  const openEditModal = (student) => {
    setEditingStudent(student);
    setForm({ ...student });
    setSubmitError("");
    setSuccessMessage("");
    setShowModal(true);
  };

  const openStudentDetails = (student) => {
    setViewingStudentId(student.id);
    setDetailsError("");
    setIsLoadingDetails(true);
  };

  const closeStudentDetails = () => {
    setViewingStudentId(null);
    setViewingStudent(null);
    setDetailsError("");
    setIsLoadingDetails(false);
  };

  const closeModal = () => {
    if (isSavingRef.current) {
      return;
    }

    setShowModal(false);
    setEditingStudent(null);
    setForm(emptyForm);
    setSubmitError("");
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setSubmitError("");
    setSuccessMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSavingRef.current) {
      return;
    }

    if (editingStudent) {
      const name = form.name.trim();
      const department = form.department.trim();
      const semesterMatch = /^Semester\s+(\d+)$/i.exec(form.semester);
      const semester = semesterMatch ? Number(semesterMatch[1]) : NaN;
      const email = form.email.trim();
      const phone = form.phone.trim();
      const gender = form.gender.toLowerCase();
      const status = form.status.toLowerCase();
      const emailInput = e.currentTarget.elements.namedItem("email");

      if (!name || !department) {
        setSubmitError("Name and department are required.");
        return;
      }
      if (!Number.isInteger(semester) || semester < 1) {
        setSubmitError("Semester must be a positive integer.");
        return;
      }
      if (email && emailInput && !emailInput.checkValidity()) {
        setSubmitError("Enter a valid email address.");
        return;
      }
      if (phone.length > 20) {
        setSubmitError("Phone number must be 20 characters or fewer.");
        return;
      }
      if (gender && !["male", "female", "other"].includes(gender)) {
        setSubmitError("Select a valid gender.");
        return;
      }
      if (!["active", "inactive"].includes(status)) {
        setSubmitError("Select a valid student status.");
        return;
      }

      setSubmitError("");
      isSavingRef.current = true;
      setIsSaving(true);

      try {
        const response = await csrfFetch(
          `/student/${encodeURIComponent(editingStudent.id)}/update/`,
          {
            method: "PUT",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              name,
              department,
              semester,
              email,
              phone,
              gender,
              status,
            }),
          }
        );

        let data;
        try {
          data = await response.json();
        } catch {
          throw new Error("The server returned an invalid response.");
        }

        if (!response.ok) {
          throw new Error(
            data.error || data.message || "Unable to update student."
          );
        }

        setShowModal(false);
        setEditingStudent(null);
        setForm(emptyForm);
        setRefreshKey((key) => key + 1);
        setSuccessMessage(data.message || "Student updated successfully.");
      } catch (requestError) {
        setSubmitError(requestError.message || "Unable to update student.");
      } finally {
        isSavingRef.current = false;
        setIsSaving(false);
      }
      return;
    }

    const name = form.name.trim();
    const studentId = form.id.trim();
    const department = form.department.trim();
    const semesterMatch = /^Semester\s+(\d+)$/i.exec(form.semester);
    const semester = semesterMatch ? Number(semesterMatch[1]) : NaN;
    const email = form.email.trim();
    const phone = form.phone.trim();
    const gender = form.gender.toLowerCase();
    const status = form.status.toLowerCase();
    const emailInput = e.currentTarget.elements.namedItem("email");

    if (!name || !studentId || !department) {
      setSubmitError("Name, Student ID, and department are required.");
      return;
    }
    if (!Number.isInteger(semester) || semester < 1) {
      setSubmitError("Semester must be a positive integer.");
      return;
    }
    if (email && emailInput && !emailInput.checkValidity()) {
      setSubmitError("Enter a valid email address.");
      return;
    }
    if (phone.length > 20) {
      setSubmitError("Phone number must be 20 characters or fewer.");
      return;
    }
    if (gender && !["male", "female", "other"].includes(gender)) {
      setSubmitError("Select a valid gender.");
      return;
    }
    if (!["active", "inactive"].includes(status)) {
      setSubmitError("Select a valid student status.");
      return;
    }

    setSubmitError("");
    isSavingRef.current = true;
    setIsSaving(true);

    try {
      const response = await csrfFetch("/student/create/", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          student_id: studentId,
          email,
          phone,
          department,
          semester,
          gender,
          status,
        }),
      });

      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(data.error || data.message || "Unable to add student.");
      }

      setShowModal(false);
      setEditingStudent(null);
      setForm(emptyForm);
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setSubmitError(requestError.message || "Unable to add student.");
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleDelete = async (student) => {
    if (isDeletingRef.current) {
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete ${student.name}?`
    );

    if (!confirmed) {
      return;
    }

    isDeletingRef.current = true;
    setDeletingStudentId(student.id);
    setDeleteError("");
    setSuccessMessage("");

    try {
      const response = await csrfFetch(
        `/student/${encodeURIComponent(student.id)}/delete/`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const responseText = await response.text();
      let data = null;
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        data = null;
      }

      if (!response.ok) {
        throw new Error(
          data?.error ||
            data?.message ||
            `Unable to delete student (HTTP ${response.status}).`
        );
      }
      if (!data || typeof data !== "object") {
        throw new Error("The server returned an invalid response.");
      }

      setRefreshKey((key) => key + 1);
      setSuccessMessage(data.message || "Student deleted successfully.");
    } catch (requestError) {
      setDeleteError(
        requestError instanceof TypeError
          ? "Unable to connect to the server. Please try again."
          : requestError.message || "Unable to delete student."
      );
    } finally {
      isDeletingRef.current = false;
      setDeletingStudentId(null);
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
          {deleteError && (
            <p
              role="alert"
              style={{ color: "#b42318", margin: "8px 0 0", fontSize: "13px" }}
            >
              {deleteError}
            </p>
          )}
          {successMessage && (
            <p
              role="status"
              style={{ color: "#247a3c", margin: "8px 0 0", fontSize: "13px" }}
            >
              {successMessage}
            </p>
          )}
        </div>

        <button
          className="add-student-btn"
          onClick={openAddModal}
          disabled={isSaving}
        >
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
            {isLoading ? "Loading..." : `${students.length} Students`}
          </span>
        </div>

        <div className="students-filters">
          <div className="student-search-box">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Search by name or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
          >
            <option>All Departments</option>
            {departments.map((department) => (
              <option key={department}>{department}</option>
            ))}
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
              {isLoading ? (
                <tr>
                  <td colSpan="6" className="no-students">
                    Loading students...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="6" className="no-students" role="alert">
                    {error}{" "}
                    <button
                      type="button"
                      onClick={() => setRefreshKey((key) => key + 1)}
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : students.length > 0 ? (
                students.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <div className="student-profile-cell">
                        <div className="student-profile-avatar">
                          {getInitials(student.name)}
                        </div>
                        <div>
                          <strong>{student.name}</strong>
                          <span>{student.email || "Not available"}</span>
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
                          onClick={() => openStudentDetails(student)}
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
                          title={
                            deletingStudentId === student.id
                              ? "Deleting..."
                              : "Delete"
                          }
                          onClick={() => handleDelete(student)}
                          disabled={deletingStudentId !== null}
                        >
                          {deletingStudentId === student.id ? "…" : "×"}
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
              <button type="button" onClick={closeModal} disabled={isSaving}>×</button>
            </div>

            <form onSubmit={handleSubmit}>
              {submitError && (
                <p
                  role="alert"
                  style={{ color: "#b42318", margin: "0 0 16px", fontSize: "13px" }}
                >
                  {submitError}
                </p>
              )}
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
                  Email Address
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleFormChange}
                    placeholder="Enter email address"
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
                <button
                  type="button"
                  className="cancel-student-btn"
                  onClick={closeModal}
                  disabled={isSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="save-student-btn"
                  disabled={isSaving}
                >
                  {isSaving
                    ? "Saving..."
                    : editingStudent
                      ? "Save Changes"
                      : "Add Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingStudentId && (
        <div className="student-modal-overlay">
          <div className="student-modal student-view-modal">
            <div className="student-modal-heading">
              <div>
                <h2>Student Details</h2>
                <p>Student profile information</p>
              </div>
              <button type="button" onClick={closeStudentDetails}>
                ×
              </button>
            </div>

            {isLoadingDetails ? (
              <p className="no-students" role="status">
                Loading student details...
              </p>
            ) : detailsError ? (
              <p
                role="alert"
                style={{ color: "#b42318", margin: "0 0 16px", fontSize: "13px" }}
              >
                {detailsError}
              </p>
            ) : viewingStudent ? (
              <>
                <div className="student-view-profile">
                  <div className="student-profile-avatar large-avatar">
                    {getInitials(viewingStudent.name)}
                  </div>
                  <h3>{viewingStudent.name}</h3>
                  <span>{viewingStudent.id}</span>
                </div>

                <div className="student-details-list">
                  <p><strong>Email:</strong> {viewingStudent.email || "Not available"}</p>
                  <p><strong>Phone:</strong> {viewingStudent.phone || "Not available"}</p>
                  <p><strong>Department:</strong> {viewingStudent.department}</p>
                  <p><strong>Semester:</strong> {viewingStudent.semester}</p>
                  <p><strong>Gender:</strong> {viewingStudent.gender || "Not available"}</p>
                  <p><strong>Status:</strong> {viewingStudent.status}</p>
                </div>
              </>
            ) : null}

            <button
              className="save-student-btn view-close-btn"
              onClick={closeStudentDetails}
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
