import { useEffect, useMemo, useState } from "react";
import { csrfFetch } from "../../utils/csrf.js";
import "./TeacherApprovals.css";

function getInitials(name) {
  if (typeof name !== "string" || !name.trim()) {
    return "?";
  }

  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function displayValue(value) {
  return value === null || value === undefined || value === ""
    ? "Not provided"
    : value;
}

function TeacherApprovals() {
  const [applications, setApplications] = useState([]);
  const [totalPending, setTotalPending] = useState(null);
  const [approvalCounts, setApprovalCounts] = useState(null);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All departments");
  const [statusFilter, setStatusFilter] = useState("Pending review");
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [showReview, setShowReview] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actingUsername, setActingUsername] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPendingTeachers() {
      setIsLoading(true);
      setLoadError("");

      try {
        const response = await csrfFetch("/admin/pending-teachers/", {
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
          throw new Error(
            (data && data.error) || "Unable to load pending teachers."
          );
        }
        if (!data || !Array.isArray(data.teachers)) {
          throw new Error("The server returned an invalid teacher list.");
        }

        setApplications(data.teachers);
        setTotalPending(
          Number.isInteger(data.total_pending)
            ? data.total_pending
            : data.teachers.length
        );
        setApprovalCounts({
          approved: Number.isInteger(data.total_approved) ? data.total_approved : null,
          rejected: Number.isInteger(data.total_rejected) ? data.total_rejected : null,
          total: Number.isInteger(data.total_requests) ? data.total_requests : null,
        });
      } catch (error) {
        if (error.name !== "AbortError") {
          setApplications([]);
          setTotalPending(null);
          setApprovalCounts(null);
          setLoadError(error.message || "Unable to load pending teachers.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadPendingTeachers();
    return () => controller.abort();
  }, [refreshKey]);

  const departments = useMemo(
    () =>
      [...new Set(
        applications
          .map((teacher) => teacher.department)
          .filter((value) => typeof value === "string" && value.trim())
      )].sort(),
    [applications]
  );

  const filteredApplications = useMemo(() => {
    const query = search.trim().toLowerCase();

    return applications.filter((teacher) => {
      const searchableFields = [
        teacher.full_name,
        teacher.email,
        teacher.phone,
        teacher.employee_id,
        teacher.department,
        teacher.designation,
        teacher.qualification,
      ];
      const matchesSearch =
        !query ||
        searchableFields
          .filter((value) => typeof value === "string")
          .join(" ")
          .toLowerCase()
          .includes(query);
      const matchesDepartment =
        department === "All departments" ||
        teacher.department === department;
      const matchesStatus =
        statusFilter === "All applications" ||
        String(teacher.status).toLowerCase() === "pending";

      return matchesSearch && matchesDepartment && matchesStatus;
    });
  }, [applications, department, search, statusFilter]);

  async function submitDecision(teacher, decision) {
    setActingUsername(teacher.username);
    setActionError("");
    setActionMessage("");

    try {
      const response = await csrfFetch(
        `/admin/${decision}-teacher/${encodeURIComponent(teacher.username)}/`,
        {
          method: "POST",
          credentials: "include",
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
          (data && data.error) || `Unable to ${decision} this teacher.`
        );
      }
      if (!data || data.success !== true) {
        throw new Error(
          (data && data.error) || `Unable to ${decision} this teacher.`
        );
      }

      setActionMessage(
        data.message ||
          `Teacher ${decision === "approve" ? "approved" : "rejected"} successfully.`
      );
      setShowReview(false);
      setShowReject(false);
      setSelectedTeacher(null);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setActionError(error.message || `Unable to ${decision} this teacher.`);
    } finally {
      setActingUsername(null);
    }
  }

  const pendingCount = totalPending ?? applications.length;
  const statValue = (value) => isLoading || loadError || value === null ? "—" : value;

  return (
    <div className="teacher-approvals-page">

      {/* PAGE INTRO */}

      <div className="approval-page-intro">
        <div className="approval-intro-content">
          <div className="approval-intro-label">
            <span className="faculty-label">
              Faculty Administration
            </span>

            <span className="awaiting-text">
              {isLoading
                ? "Loading..."
                : loadError
                  ? "Unable to load registrations"
                  : `${pendingCount} awaiting review`}
            </span>
          </div>

          <h1>Teacher Approvals</h1>

          <p>
            Review faculty registration requests and verify academic credentials.
          </p>
        </div>

        <button
          type="button"
          className="review-pending-button"
          onClick={() => {
            setStatusFilter("Pending review");
            setRefreshKey((key) => key + 1);
          }}
          disabled={isLoading}
        >
          <span>▽</span>
          Review pending
        </button>
      </div>

      {actionMessage && (
        <p className="approval-feedback success" role="status">
          {actionMessage}
        </p>
      )}
      {actionError && (
        <p className="approval-feedback error" role="alert">
          {actionError}
        </p>
      )}

      {/* SUMMARY CARDS */}

      <div className="approval-stats">

        <div className="approval-stat-card">
          <div className="approval-stat-icon pending-icon">
            <span>⚠</span>
          </div>

          <div className="approval-stat-content">
            <h2>{statValue(totalPending ?? (isLoading ? null : applications.length))}</h2>
            <p>Pending</p>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon approved-icon">
            <span>✓</span>
          </div>

          <div className="approval-stat-content">
            <h2>{statValue(approvalCounts?.approved ?? null)}</h2>
            <p>Approved</p>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon rejected-icon">
            <span>×</span>
          </div>

          <div className="approval-stat-content">
            <h2>{statValue(approvalCounts?.rejected ?? null)}</h2>
            <p>Rejected</p>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon total-icon">
            <span>♙</span>
          </div>

          <div className="approval-stat-content">
            <h2>{statValue(approvalCounts?.total ?? null)}</h2>
            <p>Total requests</p>
          </div>
        </div>

      </div>

      {/* FILTERS */}

      <div className="approval-filter-card">

        <div className="approval-search">
          <span>⌕</span>

          <input
            type="text"
            placeholder="Search name, email or employee ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter teacher registration status"
        >
          <option>Pending review</option>
          <option>All applications</option>
        </select>

        <select
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          aria-label="Filter by department"
        >
          <option>All departments</option>
          {departments.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>

      </div>

      {/* APPLICATION TABLE */}

      <div className="approval-table-card">

        <div className="approval-table-heading">
          <div>
            <h2>Faculty applications</h2>

            <p>
              {isLoading
                ? "Loading teacher applications..."
                : loadError
                  ? "Unable to load teacher applications."
                  : `Showing ${filteredApplications.length} of ${applications.length} requests`}
            </p>
          </div>

          <span className="pending-count">
            {statusFilter === "Pending review"
              ? "Pending"
              : statusFilter}
          </span>
        </div>

        <div className="approval-table-wrapper">
          <table className="approval-table">
            <colgroup>
              <col className="approval-col-applicant" />
              <col className="approval-col-department" />
              <col className="approval-col-credentials" />
              <col className="approval-col-date" />
              <col className="approval-col-status" />
              <col className="approval-col-actions" />
            </colgroup>

            <thead>
              <tr>
                <th>APPLICANT</th>
                <th>DEPARTMENT / EMPLOYEE ID</th>
                <th>DESIGNATION / QUALIFICATION</th>
                <th>JOIN DATE</th>
                <th>REGISTRATION STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="6" className="approval-empty">
                    Loading pending teacher registrations...
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan="6" className="approval-empty" role="alert">
                    {loadError}{" "}
                    <button
                      type="button"
                      className="review-btn"
                      onClick={() => setRefreshKey((key) => key + 1)}
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : filteredApplications.length === 0 ? (
                <tr>
                  <td colSpan="6" className="approval-empty">
                    {applications.length === 0
                      ? "There are no pending teacher registrations."
                      : "No teacher registrations match your filters."}
                  </td>
                </tr>
              ) : (
                filteredApplications.map((teacher) => (
                  <tr key={teacher.username}>
                    <td>
                      <div className="approval-applicant">
                        <div className="approval-avatar blue">
                          {getInitials(teacher.full_name)}
                        </div>
                        <div className="approval-applicant-info">
                          <strong>{displayValue(teacher.full_name)}</strong>
                          <span>{displayValue(teacher.email)}</span>
                          <span>{displayValue(teacher.phone)}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="approval-designation">
                        {displayValue(teacher.department)}
                        <span>
                          Employee ID: {displayValue(teacher.employee_id)}
                        </span>
                      </div>
                    </td>

                    <td>
                      <div className="approval-designation">
                        {displayValue(teacher.designation)}
                        <span>
                          Qualification: {displayValue(teacher.qualification)}
                        </span>
                        <span>
                          {Number.isInteger(teacher.experience)
                            ? `${teacher.experience} years experience`
                            : "Experience not provided"}
                        </span>
                      </div>
                    </td>

                    <td className="approval-date">
                      {displayValue(teacher.join_date)}
                    </td>

                    <td>
                      <span className="approval-status pending">
                        {displayValue(teacher.status)}
                      </span>
                    </td>

                    <td>
                      <div className="approval-actions">
                        <button
                          type="button"
                          className="review-btn"
                          disabled={actingUsername !== null}
                          onClick={() => {
                            setSelectedTeacher(teacher);
                            setShowReview(true);
                          }}
                        >
                          Review
                        </button>
                        {String(teacher.status).toLowerCase() === "pending" && (
                          <>
                            <button
                              type="button"
                              className="approve-btn"
                              disabled={actingUsername !== null}
                              onClick={() => submitDecision(teacher, "approve")}
                            >
                              {actingUsername === teacher.username
                                ? "Working..."
                                : "Approve"}
                            </button>
                            <button
                              type="button"
                              className="reject-btn"
                              disabled={actingUsername !== null}
                              onClick={() => {
                                setActionError("");
                                setSelectedTeacher(teacher);
                                setShowReject(true);
                              }}
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}

            </tbody>
          </table>
        </div>
      </div>

      {/* REVIEW MODAL */}

      {showReview && selectedTeacher && (
        <div
          className="approval-modal-overlay"
          onClick={() => setShowReview(false)}
        >
          <div
            className="approval-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="approval-modal-header">
              <div>
                <h2>Application Review</h2>
                <p>Review faculty application details</p>
              </div>

              <button
                type="button"
                className="approval-close"
                onClick={() => setShowReview(false)}
                aria-label="Close application review"
              >
                ×
              </button>
            </div>

            <div className="review-profile">
              <div className="approval-avatar large blue">
                {getInitials(selectedTeacher.full_name)}
              </div>

              <div>
                <h3>{displayValue(selectedTeacher.full_name)}</h3>
                <p>{displayValue(selectedTeacher.email)}</p>
              </div>
            </div>

            <div className="review-details">
              <div>
                <span>Department</span>
                <strong>{displayValue(selectedTeacher.department)}</strong>
              </div>

              <div>
                <span>Phone</span>
                <strong>{displayValue(selectedTeacher.phone)}</strong>
              </div>

              <div>
                <span>Employee ID</span>
                <strong>{displayValue(selectedTeacher.employee_id)}</strong>
              </div>

              <div>
                <span>Designation</span>
                <strong>{displayValue(selectedTeacher.designation)}</strong>
              </div>

              <div>
                <span>Qualification</span>
                <strong>{displayValue(selectedTeacher.qualification)}</strong>
              </div>

              <div>
                <span>Experience</span>
                <strong>
                  {Number.isInteger(selectedTeacher.experience)
                    ? `${selectedTeacher.experience} years`
                    : "Not provided"}
                </strong>
              </div>

              <div>
                <span>Join Date</span>
                <strong>{displayValue(selectedTeacher.join_date)}</strong>
              </div>

              <div>
                <span>Registration Status</span>
                <strong>{displayValue(selectedTeacher.status)}</strong>
              </div>
            </div>

            <div className="approval-modal-footer">

              <button
                type="button"
                className="review-btn"
                onClick={() => setShowReview(false)}
                disabled={actingUsername !== null}
              >
                Close
              </button>

              {String(selectedTeacher.status).toLowerCase() === "pending" && (
                <>
                  <button
                    type="button"
                    className="reject-btn"
                    disabled={actingUsername !== null}
                    onClick={() => {
                      setActionError("");
                      setShowReview(false);
                      setShowReject(true);
                    }}
                  >
                    Reject
                  </button>

                  <button
                    type="button"
                    className="approve-btn"
                    disabled={actingUsername !== null}
                    onClick={() => submitDecision(selectedTeacher, "approve")}
                  >
                    {actingUsername === selectedTeacher.username
                      ? "Approving..."
                      : "Approve Application"}
                  </button>
                </>
              )}

            </div>

          </div>
        </div>
      )}

      {/* REJECT MODAL */}

      {showReject && selectedTeacher && (
        <div
          className="approval-modal-overlay"
          onClick={() => setShowReject(false)}
        >
          <div
            className="approval-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="approval-modal-header">
              <div>
                <h2>Reject Application</h2>
                <p>{displayValue(selectedTeacher.full_name)}</p>
              </div>

              <button
                type="button"
                className="approval-close"
                onClick={() => setShowReject(false)}
                aria-label="Close rejection confirmation"
              >
                ×
              </button>
            </div>

            <p className="reject-confirmation-text">
              Reject the pending registration for{" "}
              <strong>{displayValue(selectedTeacher.full_name)}</strong>? This
              will update the account status to rejected.
            </p>

            <div className="approval-modal-footer">

              <button
                type="button"
                className="review-btn"
                onClick={() => setShowReject(false)}
                disabled={actingUsername !== null}
              >
                Cancel
              </button>

              <button
                type="button"
                className="reject-confirm-btn"
                disabled={actingUsername !== null}
                onClick={() => submitDecision(selectedTeacher, "reject")}
              >
                {actingUsername === selectedTeacher.username
                  ? "Rejecting..."
                  : "Confirm rejection"}
              </button>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default TeacherApprovals;
