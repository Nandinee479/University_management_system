
import { useEffect, useState } from "react";
import { csrfFetch } from "../../utils/csrf.js";
import "./Teachers.css";

const emptyForm = {
  username: "",
  password: "",
  name: "",
  email: "",
  department: "CSE",
  designation: "",
  qualification: "",
  phone: "",
  status: "Active",
  join_date: "",
  date_of_birth: "",
  gender: "male",
  employee_id: "",
  experience: "0",
};

function Teachers() {
  const [teachers, setTeachers] = useState([]);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [designationFilter, setDesignationFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deletingTeacherUsername, setDeletingTeacherUsername] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [selectedTeacherUsername, setSelectedTeacherUsername] = useState(null);
  const [teacherDetails, setTeacherDetails] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadTeachers() {
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        if (departmentFilter.trim()) {
          params.set("department", departmentFilter.trim());
        }
        if (designationFilter.trim()) {
          params.set("designation", designationFilter.trim());
        }
        if (statusFilter) params.set("status", statusFilter);
        const query = params.toString();

        const response = await csrfFetch(
          `/admin/teachers/search/${query ? `?${query}` : ""}`,
          {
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
              `Unable to load teachers (HTTP ${response.status}).`
          );
        }
        if (
          !data ||
          typeof data !== "object" ||
          Array.isArray(data) ||
          !Array.isArray(data.teachers)
        ) {
          throw new Error("The server returned an invalid teacher list.");
        }

        const avatarColors = ["orange", "pink", "purple", "teal"];
        setTeachers(
          data.teachers.map((teacher, index) => ({
            id: teacher.username,
            name: teacher.full_name,
            email: teacher.email,
            phone: teacher.phone,
            department: teacher.department,
            designation: teacher.designation,
            qualification: teacher.qualification || "",
            status:
              teacher.status.charAt(0).toUpperCase() +
              teacher.status.slice(1).toLowerCase(),
            join_date: teacher.join_date || "",
            color: avatarColors[index % avatarColors.length],
          }))
        );
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setTeachers([]);
          setError(requestError.message || "Unable to load teachers.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    setIsLoading(true);
    setError("");
    const timeoutId = window.setTimeout(loadTeachers, 300);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    search,
    departmentFilter,
    designationFilter,
    statusFilter,
    refreshKey,
  ]);

  useEffect(() => {
    if (!selectedTeacherUsername) {
      return undefined;
    }

    const controller = new AbortController();

    async function loadTeacherDetails() {
      setIsLoadingDetails(true);
      setDetailsError("");
      setTeacherDetails(null);

      try {
        const response = await csrfFetch(
          `/admin/teachers/${encodeURIComponent(selectedTeacherUsername)}/`,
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
              `Unable to load teacher details (HTTP ${response.status}).`
          );
        }
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          throw new Error("The server returned invalid teacher details.");
        }

        setTeacherDetails(data);
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setDetailsError(
            requestError instanceof TypeError
              ? "Unable to connect to the server. Please try again."
              : requestError.message || "Unable to load teacher details."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingDetails(false);
        }
      }
    }

    loadTeacherDetails();
    return () => controller.abort();
  }, [selectedTeacherUsername]);

  const filteredTeachers = teachers;

  const activeCount = teachers.filter(
    (teacher) => teacher.status === "Active"
  ).length;

  const detailsFields = teacherDetails
    ? [
        ["Full Name", teacherDetails.full_name],
        ["Username", teacherDetails.username],
        ["Email", teacherDetails.email],
        ["Phone", teacherDetails.phone],
        ["Date of Birth", teacherDetails.date_of_birth],
        [
          "Gender",
          teacherDetails.gender
            ? teacherDetails.gender.charAt(0).toUpperCase() +
              teacherDetails.gender.slice(1).toLowerCase()
            : "",
        ],
        ["Employee ID", teacherDetails.employee_id],
        ["Department", teacherDetails.department],
        ["Designation", teacherDetails.designation],
        ["Qualification", teacherDetails.qualification],
        ["Experience", teacherDetails.experience],
        ["Join Date", teacherDetails.join_date],
        [
          "Status",
          teacherDetails.status
            ? teacherDetails.status.charAt(0).toUpperCase() +
              teacherDetails.status.slice(1).toLowerCase()
            : "",
        ],
      ]
    : [];

  function openTeacherDetails(username) {
    setDetailsError("");
    setTeacherDetails(null);
    setIsLoadingDetails(true);
    setSelectedTeacherUsername(username);
  }

  function closeTeacherDetails() {
    setSelectedTeacherUsername(null);
    setTeacherDetails(null);
    setDetailsError("");
    setIsLoadingDetails(false);
  }

  function openAddModal() {
    setEditingId(null);
    setForm(emptyForm);
    setSubmitError("");
    setSuccessMessage("");
    setShowModal(true);
  }

  function openEditModal(teacher) {
    setEditingId(teacher.id);
    setSubmitError("");
    setSuccessMessage("");
    setForm({
      name: teacher.name,
      email: teacher.email,
      department: teacher.department,
      designation: teacher.designation,
      qualification: teacher.qualification,
      phone: teacher.phone,
      status: teacher.status,
      join_date: teacher.join_date || "",
    });
    setShowModal(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (editingId) {
      if (isSaving) {
        return;
      }

      setIsSaving(true);
      setSubmitError("");

      try {
        const response = await csrfFetch(
          `/admin/teachers/${encodeURIComponent(editingId)}/update/`,
          {
            method: "PUT",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              full_name: form.name,
              email: form.email,
              phone: form.phone,
              department: form.department,
              designation: form.designation,
              qualification: form.qualification,
              status: form.status.toLowerCase(),
              join_date: form.join_date,
            }),
          }
        );

        const responseText = await response.text();
        let data;
        try {
          data = responseText ? JSON.parse(responseText) : {};
        } catch {
          throw new Error("The server returned an invalid response.");
        }

        if (!response.ok) {
          throw new Error(
            data.error ||
              data.message ||
              `Unable to update teacher (HTTP ${response.status}).`
          );
        }

        if (data.success !== true) {
          throw new Error(data.error || "Unable to update teacher.");
        }

        setShowModal(false);
        setForm(emptyForm);
        setEditingId(null);
        setSuccessMessage("Teacher updated successfully.");
        setRefreshKey((key) => key + 1);
      } catch (requestError) {
        setSubmitError(
          requestError instanceof TypeError
            ? "Unable to connect to the server. Please try again."
            : requestError.message || "Unable to update teacher."
        );
      } finally {
        setIsSaving(false);
      }

      return;
    }

    if (isSaving) {
      return;
    }

    setIsSaving(true);
    setSubmitError("");

    try {
      const response = await csrfFetch("/admin/teachers/create/", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: form.username,
          password: form.password,
          email: form.email,
          full_name: form.name,
          phone: form.phone,
          date_of_birth: form.date_of_birth,
          gender: form.gender,
          employee_id: form.employee_id,
          department: form.department,
          designation: form.designation,
          qualification: form.qualification,
          experience: Number(form.experience),
          join_date: form.join_date,
          status: form.status.toLowerCase(),
        }),
      });

      const responseText = await response.text();
      let data;
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            `Unable to create teacher (HTTP ${response.status}).`
        );
      }

      if (data.success !== true) {
        throw new Error(data.error || "Unable to create teacher.");
      }

      setShowModal(false);
      setForm(emptyForm);
      setSuccessMessage("Teacher created successfully.");
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setSubmitError(
        requestError instanceof TypeError
          ? "Unable to connect to the server. Please try again."
          : requestError.message || "Unable to create teacher."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteTeacher(username) {
    if (deletingTeacherUsername) {
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this faculty member?"
    );

    if (!confirmed) {
      return;
    }

    setDeletingTeacherUsername(username);
    setDeleteError("");
    setSuccessMessage("");

    try {
      const response = await csrfFetch(
        `/admin/teachers/${encodeURIComponent(username)}/delete/`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const responseText = await response.text();
      let data;
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            `Unable to delete teacher (HTTP ${response.status}).`
        );
      }

      if (data.success !== true) {
        throw new Error(data.error || "Unable to delete teacher.");
      }

      setSuccessMessage("Teacher deleted successfully.");
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setDeleteError(
        requestError instanceof TypeError
          ? "Unable to connect to the server. Please try again."
          : requestError.message || "Unable to delete teacher."
      );
    } finally {
      setDeletingTeacherUsername(null);
    }
  }

  return (
    <div className="teachers-page">
      <div className="teachers-heading">
        <div>
          <h1>Teacher Management</h1>
          <p>
            {isLoading
              ? "Loading faculty..."
              : error
                ? "Unable to load faculty"
                : `${teachers.length} faculty members · ${activeCount} active`}
          </p>
        </div>

        <button className="add-faculty-btn" onClick={openAddModal}>
          <span>＋</span> Add Faculty
        </button>
      </div>

      {successMessage && (
        <p role="status" style={{ color: "#067647" }}>
          {successMessage}
        </p>
      )}
      {deleteError && (
        <p role="alert" style={{ color: "#b42318" }}>
          {deleteError}
        </p>
      )}
      {deletingTeacherUsername && (
        <p role="status">Deleting teacher {deletingTeacherUsername}...</p>
      )}

      <div className="teachers-search-card">
        <div className="teacher-search-box">
          <span>⌕</span>
          <input
            type="text"
            placeholder="Search name, email, ID, department or designation..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search teachers"
          />
        </div>

        <div className="teacher-search-box">
          <input
            type="text"
            placeholder="Filter by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
          />
        </div>

        <div className="teacher-search-box">
          <input
            type="text"
            placeholder="Filter by designation"
            value={designationFilter}
            onChange={(e) => setDesignationFilter(e.target.value)}
            aria-label="Filter by designation"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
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
              {isLoading ? (
                <tr>
                  <td colSpan="7" className="no-teachers">
                    Loading teachers...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="7" className="no-teachers" role="alert">
                    {error}{" "}
                    <button
                      type="button"
                      onClick={() => setRefreshKey((key) => key + 1)}
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((teacher) => (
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
                        className="details-teacher"
                        title="Details"
                        onClick={() => openTeacherDetails(teacher.id)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </button>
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
                        disabled={Boolean(deletingTeacherUsername)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
                ))
              )}

              {!isLoading && !error && filteredTeachers.length === 0 && (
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
              {!editingId && (
                <>
                  <label>
                    Username
                    <input
                      required
                      autoComplete="username"
                      value={form.username}
                      onChange={(e) =>
                        setForm({ ...form, username: e.target.value })
                      }
                      placeholder="Enter username"
                    />
                  </label>

                  <label>
                    Initial Password
                    <input
                      required
                      type="password"
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(e) =>
                        setForm({ ...form, password: e.target.value })
                      }
                      placeholder="Set initial password"
                    />
                  </label>
                </>
              )}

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

              {!editingId && (
                <>
                  <label>
                    Date of Birth
                    <input
                      type="date"
                      value={form.date_of_birth}
                      onChange={(e) =>
                        setForm({ ...form, date_of_birth: e.target.value })
                      }
                    />
                  </label>

                  <label>
                    Gender
                    <select
                      required
                      value={form.gender}
                      onChange={(e) =>
                        setForm({ ...form, gender: e.target.value })
                      }
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </label>

                  <label>
                    Employee ID
                    <input
                      value={form.employee_id}
                      onChange={(e) =>
                        setForm({ ...form, employee_id: e.target.value })
                      }
                      placeholder="Enter employee ID"
                    />
                  </label>

                  <label>
                    Experience (Years)
                    <input
                      required
                      type="number"
                      min="0"
                      step="1"
                      value={form.experience}
                      onChange={(e) =>
                        setForm({ ...form, experience: e.target.value })
                      }
                    />
                  </label>
                </>
              )}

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
                Join Date
                <input
                  type="date"
                  value={form.join_date}
                  onChange={(e) =>
                    setForm({ ...form, join_date: e.target.value })
                  }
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
                  <option value="Inactive">Inactive</option>
                </select>
              </label>

              {submitError && (
                <p role="alert" style={{ color: "#b42318" }}>
                  {submitError}
                </p>
              )}

              <div className="teacher-modal-actions">
                <button
                  type="button"
                  className="cancel-teacher-btn"
                  onClick={() => setShowModal(false)}
                  disabled={isSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="save-teacher-btn"
                  disabled={isSaving}
                >
                  {isSaving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Add Faculty"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedTeacherUsername && (
        <div
          className="teacher-modal-overlay"
          onClick={closeTeacherDetails}
        >
          <div
            className="teacher-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="teacher-modal-heading">
              <h2>Teacher Details</h2>
              <button type="button" onClick={closeTeacherDetails}>
                ×
              </button>
            </div>

            {isLoadingDetails ? (
              <p role="status">Loading teacher details...</p>
            ) : detailsError ? (
              <p role="alert" style={{ color: "#b42318" }}>
                {detailsError}
              </p>
            ) : teacherDetails ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: "16px",
                }}
              >
                {detailsFields.map(([label, value]) => (
                  <div key={label}>
                    <div
                      style={{
                        marginBottom: "6px",
                        color: "#425875",
                        fontSize: "14px",
                        fontWeight: 600,
                      }}
                    >
                      {label}
                    </div>
                    <div style={{ color: "#263b59", overflowWrap: "anywhere" }}>
                      {value === null || value === undefined || value === ""
                        ? "Not available"
                        : value}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="teacher-modal-actions">
              <button
                type="button"
                className="cancel-teacher-btn"
                onClick={closeTeacherDetails}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Teachers;
