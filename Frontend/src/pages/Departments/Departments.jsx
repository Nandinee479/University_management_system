
import { useEffect, useState } from "react";
import { csrfFetch } from "../../utils/csrf.js";
import "./Departments.css";

const emptyForm = {
  name: "",
  shortName: "",
  description: "",
  head: "",
  status: "active",
};

function formatCreatedAt(value) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function Departments() {
  const [departments, setDepartments] = useState([]);
  const [totalDepartments, setTotalDepartments] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [successMessage, setSuccessMessage] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deletingDepartmentId, setDeletingDepartmentId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(null);
  const [departmentDetails, setDepartmentDetails] = useState(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadDepartments() {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      const query = params.toString();
      const endpoint = query
        ? `/admin/departments/search/?${query}`
        : "/admin/departments/";

      try {
        const response = await csrfFetch(endpoint, {
          credentials: "include",
          signal: controller.signal,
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
            data?.error ||
              data?.message ||
              `Unable to load departments (HTTP ${response.status}).`
          );
        }
        if (!data || !Array.isArray(data.departments)) {
          throw new Error("The server returned an invalid department list.");
        }

        setDepartments(
          data.departments.map((department) => ({
            id: department.id,
            name: department.name,
            shortName: department.code,
            description: department.description || "",
            head: department.head_of_department || "",
            status:
              department.status === "active" ? "Active" : "Inactive",
            created_at: department.created_at || "",
          }))
        );
        setTotalDepartments(data.total_departments);
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setDepartments([]);
          setTotalDepartments(0);
          setError(
            requestError instanceof TypeError
              ? "Unable to connect to the server. Please try again."
              : requestError.message || "Unable to load departments."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    setIsLoading(true);
    setError("");
    const timeoutId = window.setTimeout(loadDepartments, 300);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [search, statusFilter, refreshKey]);

  useEffect(() => {
    if (selectedDepartmentId === null) {
      return undefined;
    }

    const controller = new AbortController();

    async function loadDepartmentDetails() {
      setIsLoadingDetails(true);
      setDetailsError("");
      setDepartmentDetails(null);

      try {
        const response = await csrfFetch(
          `/admin/departments/${selectedDepartmentId}/`,
          {
            credentials: "include",
            signal: controller.signal,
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
            data?.error ||
              data?.message ||
              `Unable to load department details (HTTP ${response.status}).`
          );
        }
        if (
          !data?.department ||
          typeof data.department !== "object" ||
          Array.isArray(data.department)
        ) {
          throw new Error("The server returned invalid department details.");
        }

        setDepartmentDetails(data.department);
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setDetailsError(
            requestError instanceof TypeError
              ? "Unable to connect to the server. Please try again."
              : requestError.message || "Unable to load department details."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingDetails(false);
        }
      }
    }

    loadDepartmentDetails();
    return () => controller.abort();
  }, [selectedDepartmentId]);

  const filteredDepartments = departments;

  function openAddModal() {
    setEditingId(null);
    setForm(emptyForm);
    setSubmitError("");
    setSuccessMessage("");
    setShowModal(true);
  }

  function openEditModal(department) {
    setEditingId(department.id);
    setSubmitError("");
    setSuccessMessage("");
    setForm({
      name: department.name,
      shortName: department.shortName,
      description: department.description,
      head: department.head,
      status: department.status.toLowerCase(),
    });
    setShowModal(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (isSaving) {
      return;
    }

    const name = form.name.trim();
    const code = form.shortName.trim();
    if (!name || !code) {
      setSubmitError("Department name and code are required.");
      return;
    }
    if (name.length > 100 || code.length > 20 || form.head.trim().length > 100) {
      setSubmitError(
        "Name and department head must be 100 characters or fewer; code must be 20 characters or fewer."
      );
      return;
    }

    setIsSaving(true);
    setSubmitError("");
    const payload = {
      name,
      code,
      description: form.description.trim(),
      head_of_department: form.head.trim(),
      status: form.status,
    };

    try {
      const response = await csrfFetch(
        editingId
          ? `/admin/departments/${editingId}/update/`
          : "/admin/departments/create/",
        {
          method: editingId ? "PUT" : "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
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
          data?.error ||
            data?.message ||
            `Unable to ${editingId ? "update" : "create"} department (HTTP ${response.status}).`
        );
      }
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        data.success !== true
      ) {
        throw new Error(data?.error || "Unable to save department.");
      }

      setShowModal(false);
      setForm(emptyForm);
      setEditingId(null);
      setSuccessMessage(
        editingId
          ? "Department updated successfully."
          : "Department created successfully."
      );
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setSubmitError(
        requestError instanceof TypeError
          ? "Unable to connect to the server. Please try again."
          : requestError.message || "Unable to save department."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteDepartment(id) {
    if (deletingDepartmentId !== null) {
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this department?"
    );

    if (!confirmed) {
      return;
    }

    setDeletingDepartmentId(id);
    setDeleteError("");
    setSuccessMessage("");

    try {
      const response = await csrfFetch(`/admin/departments/${id}/delete/`, {
        method: "DELETE",
        credentials: "include",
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
          data?.error ||
            data?.message ||
            `Unable to delete department (HTTP ${response.status}).`
        );
      }
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        data.success !== true
      ) {
        throw new Error(data?.error || "Unable to delete department.");
      }

      setSuccessMessage("Department deleted successfully.");
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setDeleteError(
        requestError instanceof TypeError
          ? "Unable to connect to the server. Please try again."
          : requestError.message || "Unable to delete department."
      );
    } finally {
      setDeletingDepartmentId(null);
    }
  }

  function openDepartmentDetails(id) {
    setDetailsError("");
    setDepartmentDetails(null);
    setIsLoadingDetails(true);
    setSelectedDepartmentId(id);
  }

  function closeDepartmentDetails() {
    setSelectedDepartmentId(null);
    setDepartmentDetails(null);
    setDetailsError("");
    setIsLoadingDetails(false);
  }

  return (
    <div className="departments-page">
      <div className="departments-heading">
        <div>
          <h1>Department Management</h1>
          <p>
            {isLoading
              ? "Loading departments..."
              : error
                ? "Unable to load departments"
                : `${totalDepartments} academic departments`}
          </p>
        </div>

        <button className="add-department-btn" onClick={openAddModal}>
          <span>＋</span> Add Department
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
      {deletingDepartmentId !== null && (
        <p role="status">Deleting department...</p>
      )}

      <div className="department-summary">
        <div className="summary-card">
          <div className="summary-inner summary-blue">
            <h2>{totalDepartments}</h2>
            <p>Total Departments</p>
          </div>
        </div>

        <div className="summary-card">
          <div className="summary-inner summary-green">
            <h2>Not available</h2>
            <p>Total Students</p>
          </div>
        </div>

        <div className="summary-card">
          <div className="summary-inner summary-purple">
            <h2>Not available</h2>
            <p>Total Courses</p>
          </div>
        </div>
      </div>

      <div className="departments-table-card">
        <div className="departments-table-heading">
          <h3>{filteredDepartments.length} Departments</h3>

          <div className="department-table-filters">
            <input
              type="text"
              placeholder="Search departments..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search departments"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by department status"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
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
                <th>CREATED</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="8" className="no-departments">
                    Loading departments...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="8" className="no-departments" role="alert">
                    {error}{" "}
                    <button
                      type="button"
                      onClick={() => setRefreshKey((key) => key + 1)}
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : filteredDepartments.map((department) => (
                <tr key={department.id}>
                  <td className="department-name-cell">
                    {department.name}
                  </td>

                  <td>
                    <span className="department-short-badge">
                      {department.shortName}
                    </span>
                  </td>

                  <td>{department.head || "Not available"}</td>

                  <td className="department-student-count">
                    Not available
                  </td>

                  <td>Not available</td>

                  <td className="department-year">
                    {formatCreatedAt(department.created_at)}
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
                        type="button"
                        title="Details"
                        aria-label={`Details for ${department.name}`}
                        onClick={() => openDepartmentDetails(department.id)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        title="Edit"
                        onClick={() => openEditModal(department)}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 20H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" />
                          <path d="m15 5 4 4M10 14l9-9 3 3-9 9-4 1z" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        title="Delete"
                        onClick={() => deleteDepartment(department.id)}
                        disabled={deletingDepartmentId !== null}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {!isLoading && !error && filteredDepartments.length === 0 && (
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
                  maxLength="100"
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
                  maxLength="20"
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
                  maxLength="100"
                  value={form.head}
                  onChange={(e) =>
                    setForm({ ...form, head: e.target.value })
                  }
                  placeholder="Enter department head"
                />
              </label>

              <label>
                Description
                <textarea
                  rows="3"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Enter department description"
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
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              {submitError && (
                <p className="department-form-error" role="alert">
                  {submitError}
                </p>
              )}

              <div className="department-modal-actions">
                <button
                  type="button"
                  className="department-cancel-btn"
                  onClick={() => setShowModal(false)}
                  disabled={isSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="department-save-btn"
                  disabled={isSaving}
                >
                  {isSaving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Add Department"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedDepartmentId !== null && (
        <div
          className="department-modal-overlay"
          onClick={closeDepartmentDetails}
        >
          <div
            className="department-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="department-modal-heading">
              <h2>Department Details</h2>
              <button type="button" onClick={closeDepartmentDetails}>
                ×
              </button>
            </div>

            {isLoadingDetails ? (
              <p role="status">Loading department details...</p>
            ) : detailsError ? (
              <p role="alert" className="department-form-error">
                {detailsError}
              </p>
            ) : departmentDetails ? (
              <div className="department-details-grid">
                {[
                  ["Name", departmentDetails.name],
                  ["Code", departmentDetails.code],
                  ["Description", departmentDetails.description],
                  ["Department Head", departmentDetails.head_of_department],
                  [
                    "Status",
                    departmentDetails.status
                      ? departmentDetails.status.charAt(0).toUpperCase() +
                        departmentDetails.status.slice(1)
                      : "",
                  ],
                  ["Created", formatCreatedAt(departmentDetails.created_at)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <strong>{label}</strong>
                    <span>
                      {value === null || value === undefined || value === ""
                        ? "Not available"
                        : value}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="department-modal-actions">
              <button
                type="button"
                className="department-cancel-btn"
                onClick={closeDepartmentDetails}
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

export default Departments;
