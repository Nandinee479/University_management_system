import { useEffect, useMemo, useState } from "react";
import { csrfFetch } from "../../utils/csrf.js";
import "../Students/Students.css";
import "./StudentApprovals.css";

function getInitials(name) {
  if (!name || !name.trim()) {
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

function StudentApprovals() {
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [actingUsername, setActingUsername] = useState(null);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [studentToReject, setStudentToReject] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPendingStudents() {
      setIsLoading(true);
      setLoadError("");

      try {
        const response = await csrfFetch("/admin/pending-students/", {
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
            (data && data.error) || "Unable to load pending students."
          );
        }
        if (!data || !Array.isArray(data.students)) {
          throw new Error("The server returned an invalid student list.");
        }

        setStudents(data.students);
      } catch (error) {
        if (error.name !== "AbortError") {
          setStudents([]);
          setLoadError(error.message || "Unable to load pending students.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadPendingStudents();
    return () => controller.abort();
  }, [refreshKey]);

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return students;
    }

    return students.filter((student) =>
      [
        student.name,
        student.student_id,
        student.email,
        student.phone,
        student.department,
      ]
        .filter((value) => typeof value === "string")
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [search, students]);

  async function submitDecision(student, decision) {
    setActingUsername(student.username);
    setActionError("");
    setActionMessage("");

    try {
      const endpoint =
        decision === "approve" ? "approve-student" : "reject-student";
      const response = await csrfFetch(
        `/admin/${endpoint}/${encodeURIComponent(student.username)}/`,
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
          (data && data.error) || `Unable to ${decision} this student.`
        );
      }
      if (!data || data.success !== true) {
        throw new Error(
          (data && data.error) || `Unable to ${decision} this student.`
        );
      }

      setActionMessage(
        data.message ||
          `Student ${decision === "approve" ? "approved" : "rejected"} successfully.`
      );
      setStudentToReject(null);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setActionError(error.message || `Unable to ${decision} this student.`);
    } finally {
      setActingUsername(null);
    }
  }

  return (
    <div className="student-approvals-page">
      <div className="student-approvals-heading">
        <div>
          <h1>Student Approvals</h1>
          <p>Review and manage student account requests</p>
        </div>
      </div>

      {actionMessage && (
        <p className="student-approvals-message success" role="status">
          {actionMessage}
        </p>
      )}
      {actionError && (
        <p className="student-approvals-message error" role="alert">
          {actionError}
        </p>
      )}

      <section className="student-approvals-card">
        <div className="student-approvals-card-heading">
          <div>
            <h2>Pending student registrations</h2>
            <p>Review submitted student information before making a decision.</p>
          </div>
          <span className="student-approvals-count">
            {isLoading ? "Loading..." : `${students.length} pending`}
          </span>
        </div>

        <div className="student-approvals-filters">
          <label className="student-approvals-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              aria-label="Search pending students"
              placeholder="Search by name, ID, email, or department..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="student-approvals-table-scroll">
          <table className="student-approvals-table">
            <thead>
              <tr>
                <th>FULL NAME</th>
                <th>STUDENT ID</th>
                <th>EMAIL</th>
                <th>PHONE</th>
                <th>DEPARTMENT</th>
                <th>SEMESTER</th>
                <th>ACADEMIC YEAR</th>
                <th>REGISTRATION STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="9" className="student-approvals-state">
                    Loading pending students...
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan="9" className="student-approvals-state" role="alert">
                    {loadError}{" "}
                    <button
                      type="button"
                      className="student-approvals-retry"
                      onClick={() => setRefreshKey((key) => key + 1)}
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan="9" className="student-approvals-state">
                    {students.length === 0
                      ? "There are no pending student registrations."
                      : "No pending students match your search."}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => (
                  <tr key={student.username}>
                    <td>
                      <div className="student-approvals-profile">
                        <div className="student-approvals-avatar">
                          {getInitials(student.name)}
                        </div>
                        <strong>{student.name || "Not available"}</strong>
                      </div>
                    </td>
                    <td>{student.student_id || "Not available"}</td>
                    <td>{student.email || "Not available"}</td>
                    <td>{student.phone || "Not provided"}</td>
                    <td>{student.department || "Not available"}</td>
                    <td>
                      {student.semester
                        ? `Semester ${student.semester}`
                        : "Not provided"}
                    </td>
                    <td>{student.academic_year || "Not provided"}</td>
                    <td>
                      <span className="student-approvals-status">
                        {student.status || "Not available"}
                      </span>
                    </td>
                    <td>
                      <div className="student-approvals-actions">
                        <button
                          type="button"
                          className="student-approvals-approve"
                          disabled={actingUsername !== null}
                          onClick={() => submitDecision(student, "approve")}
                        >
                          {actingUsername === student.username
                            ? "Working..."
                            : "Approve"}
                        </button>
                        <button
                          type="button"
                          className="student-approvals-reject"
                          disabled={actingUsername !== null}
                          onClick={() => {
                            setActionError("");
                            setStudentToReject(student);
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {studentToReject && (
        <div className="student-modal-overlay">
          <section
            className="student-modal student-approval-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-reject-title"
          >
            <div className="student-modal-heading">
              <div>
                <h2 id="student-reject-title">Reject student registration?</h2>
                <p>
                  This will reject the pending account for{" "}
                  <strong>{studentToReject.name || studentToReject.email}</strong>.
                </p>
              </div>
            </div>
            {actionError && (
              <p className="student-approvals-message error" role="alert">
                {actionError}
              </p>
            )}
            <div className="student-modal-actions">
              <button
                type="button"
                className="cancel-student-btn"
                disabled={actingUsername !== null}
                onClick={() => setStudentToReject(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="student-approval-reject-confirm"
                disabled={actingUsername !== null}
                onClick={() => submitDecision(studentToReject, "reject")}
              >
                {actingUsername === studentToReject.username
                  ? "Rejecting..."
                  : "Confirm rejection"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default StudentApprovals;
