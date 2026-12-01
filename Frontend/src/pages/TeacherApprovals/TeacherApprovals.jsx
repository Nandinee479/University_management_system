import { useState } from "react";
import "./TeacherApprovals.css";

const initialApplications = [
  {
    id: 1,
    name: "Dr. Maya Anderson",
    email: "maya.anderson@university.edu",
    department: "CSE",
    designation: "Assistant Professor",
    experience: "6 years experience",
    submitted: "Sep 16, 2024",
    status: "Pending",
    initials: "MA",
    color: "orange",
  },
  {
    id: 2,
    name: "Mr. Samuel Wright",
    email: "samuel.wright@university.edu",
    department: "EEE",
    designation: "Lecturer",
    experience: "4 years experience",
    submitted: "Sep 15, 2024",
    status: "Pending",
    initials: "SW",
    color: "green",
  },
  {
    id: 3,
    name: "Dr. Elena Rodriguez",
    email: "elena.rodriguez@university.edu",
    department: "BIO",
    designation: "Associate Professor",
    experience: "9 years experience",
    submitted: "Sep 14, 2024",
    status: "Pending",
    initials: "ER",
    color: "purple",
  },
  {
    id: 4,
    name: "Ms. Priya Sharma",
    email: "priya.sharma@university.edu",
    department: "BBA",
    designation: "Lecturer",
    experience: "3 years experience",
    submitted: "Sep 13, 2024",
    status: "Approved",
    initials: "PS",
    color: "blue",
  },
  {
    id: 5,
    name: "Mr. James Okafor",
    email: "james.okafor@university.edu",
    department: "EEE",
    designation: "Assistant Professor",
    experience: "5 years experience",
    submitted: "Sep 12, 2024",
    status: "Rejected",
    initials: "JO",
    color: "pink",
  },
];

function TeacherApprovals() {
  const [applications, setApplications] = useState(initialApplications);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All departments");
  const [statusFilter, setStatusFilter] = useState("Pending review");
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [showReview, setShowReview] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const pendingCount = applications.filter(
    (teacher) => teacher.status === "Pending"
  ).length;

  const approvedCount = applications.filter(
    (teacher) => teacher.status === "Approved"
  ).length;

  const rejectedCount = applications.filter(
    (teacher) => teacher.status === "Rejected"
  ).length;

  const filteredApplications = applications.filter((teacher) => {
    const matchesSearch =
      teacher.name.toLowerCase().includes(search.toLowerCase()) ||
      teacher.email.toLowerCase().includes(search.toLowerCase()) ||
      teacher.department.toLowerCase().includes(search.toLowerCase());

    const matchesDepartment =
      department === "All departments" ||
      teacher.department === department;

    const matchesStatus =
      statusFilter === "All applications" ||
      (statusFilter === "Pending review" &&
        teacher.status === "Pending") ||
      (statusFilter === "Approved" &&
        teacher.status === "Approved") ||
      (statusFilter === "Rejected" &&
        teacher.status === "Rejected");

    return matchesSearch && matchesDepartment && matchesStatus;
  });

  const approveTeacher = (id) => {
    setApplications((prev) =>
      prev.map((teacher) =>
        teacher.id === id
          ? { ...teacher, status: "Approved" }
          : teacher
      )
    );

    setShowReview(false);
    setSelectedTeacher(null);
  };

  const rejectTeacher = () => {
    if (!selectedTeacher) return;

    setApplications((prev) =>
      prev.map((teacher) =>
        teacher.id === selectedTeacher.id
          ? { ...teacher, status: "Rejected" }
          : teacher
      )
    );

    setShowReject(false);
    setShowReview(false);
    setSelectedTeacher(null);
    setRejectReason("");
  };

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
              {pendingCount} awaiting review
            </span>
          </div>

          <h1>Teacher Approvals</h1>

          <p>
            Review faculty registration requests and verify academic credentials.
          </p>
        </div>

        <button
          className="review-pending-button"
          onClick={() => setStatusFilter("Pending review")}
        >
          <span>▽</span>
          Review pending
        </button>
      </div>

      {/* SUMMARY CARDS */}

      <div className="approval-stats">

        <div className="approval-stat-card">
          <div className="approval-stat-icon pending-icon">
            <span>⚠</span>
          </div>

          <div className="approval-stat-content">
            <h2>{pendingCount}</h2>
            <p>Pending Review</p>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon approved-icon">
            <span>✓</span>
          </div>

          <div className="approval-stat-content">
            <h2>{approvedCount}</h2>
            <p>Approved</p>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon rejected-icon">
            <span>×</span>
          </div>

          <div className="approval-stat-content">
            <h2>{rejectedCount}</h2>
            <p>Rejected</p>
          </div>
        </div>

        <div className="approval-stat-card">
          <div className="approval-stat-icon total-icon">
            <span>♙</span>
          </div>

          <div className="approval-stat-content">
            <h2>{applications.length}</h2>
            <p>Total Requests</p>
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
        >
          <option>Pending review</option>
          <option>All applications</option>
          <option>Approved</option>
          <option>Rejected</option>
        </select>

        <select
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option>All departments</option>
          <option>CSE</option>
          <option>EEE</option>
          <option>BIO</option>
          <option>BBA</option>
        </select>

      </div>

      {/* APPLICATION TABLE */}

      <div className="approval-table-card">

        <div className="approval-table-heading">
          <div>
            <h2>Faculty applications</h2>

            <p>
              Showing {filteredApplications.length} of {applications.length} requests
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

            <thead>
              <tr>
                <th>APPLICANT</th>
                <th>DEPARTMENT</th>
                <th>DESIGNATION</th>
                <th>SUBMITTED</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {filteredApplications.map((teacher) => (
                <tr key={teacher.id}>

                  <td>
                    <div className="approval-applicant">
                      <div
                        className={`approval-avatar ${teacher.color}`}
                      >
                        {teacher.initials}
                      </div>

                      <div className="approval-applicant-info">
                        <strong>{teacher.name}</strong>
                        <span>{teacher.email}</span>
                      </div>
                    </div>
                  </td>

                  <td>
                    <span className="approval-department">
                      {teacher.department}
                    </span>
                  </td>

                  <td>
                    <div className="approval-designation">
                      {teacher.designation}
                      <span>{teacher.experience}</span>
                    </div>
                  </td>

                  <td className="approval-date">
                    {teacher.submitted}
                  </td>

                  <td>
                    <span
                      className={`approval-status ${teacher.status.toLowerCase()}`}
                    >
                      {teacher.status}
                    </span>
                  </td>

                  <td>
                    <div className="approval-actions">

                      <button
                        className="review-btn"
                        onClick={() => {
                          setSelectedTeacher(teacher);
                          setShowReview(true);
                        }}
                      >
                        Review
                      </button>

                      {teacher.status === "Pending" && (
                        <>
                          <button
                            className="approve-btn"
                            onClick={() => approveTeacher(teacher.id)}
                          >
                            Approve
                          </button>

                          <button
                            className="reject-btn"
                            onClick={() => {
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
              ))}

              {filteredApplications.length === 0 && (
                <tr>
                  <td colSpan="6" className="approval-empty">
                    No applications found.
                  </td>
                </tr>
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
                className="approval-close"
                onClick={() => setShowReview(false)}
              >
                ×
              </button>
            </div>

            <div className="review-profile">
              <div
                className={`approval-avatar large ${selectedTeacher.color}`}
              >
                {selectedTeacher.initials}
              </div>

              <div>
                <h3>{selectedTeacher.name}</h3>
                <p>{selectedTeacher.email}</p>
              </div>
            </div>

            <div className="review-details">

              <div>
                <span>Department</span>
                <strong>{selectedTeacher.department}</strong>
              </div>

              <div>
                <span>Designation</span>
                <strong>{selectedTeacher.designation}</strong>
              </div>

              <div>
                <span>Experience</span>
                <strong>{selectedTeacher.experience}</strong>
              </div>

              <div>
                <span>Submitted Date</span>
                <strong>{selectedTeacher.submitted}</strong>
              </div>

              <div>
                <span>Status</span>
                <strong>{selectedTeacher.status}</strong>
              </div>

            </div>

            <div className="approval-modal-footer">

              <button
                className="review-btn"
                onClick={() => setShowReview(false)}
              >
                Close
              </button>

              {selectedTeacher.status === "Pending" && (
                <>
                  <button
                    className="reject-btn"
                    onClick={() => {
                      setShowReview(false);
                      setShowReject(true);
                    }}
                  >
                    Reject
                  </button>

                  <button
                    className="approve-btn"
                    onClick={() => approveTeacher(selectedTeacher.id)}
                  >
                    Approve Application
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
                <p>{selectedTeacher.name}</p>
              </div>

              <button
                className="approval-close"
                onClick={() => setShowReject(false)}
              >
                ×
              </button>
            </div>

            <label className="reject-reason-label">
              Reason for rejection
            </label>

            <textarea
              rows="4"
              placeholder="Write rejection reason..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />

            <div className="approval-modal-footer">

              <button
                className="review-btn"
                onClick={() => setShowReject(false)}
              >
                Cancel
              </button>

              <button
                className="reject-confirm-btn"
                onClick={rejectTeacher}
              >
                Reject Application
              </button>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default TeacherApprovals;