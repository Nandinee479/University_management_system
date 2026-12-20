import { useEffect, useMemo, useState } from "react";
import "./Reports.css";

const REPORT_ENDPOINTS = {
  overview: "/admin/reports/overview/",
  summary: "/admin/reports/department-summary/",
  comparison: "/admin/reports/department-comparison/",
  performance: "/admin/reports/performance-trend/",
  attendance: "/admin/reports/attendance-status/",
};

function requireObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} response has an invalid format.`);
  }
  return value;
}

function requireCount(value, field) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`Reports response has an invalid "${field}" value.`);
  }
  return value;
}

function requireDepartmentRows(value, label, includeName) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} response is missing department data.`);
  }

  return value.map((item, index) => {
    const row = requireObject(item, `${label} department ${index + 1}`);
    if (
      typeof row.department !== "string" ||
      !row.department.trim() ||
      (includeName &&
        (typeof row.department_name !== "string" ||
          !row.department_name.trim()))
    ) {
      throw new Error(`${label} response contains an invalid department.`);
    }

    return {
      code: row.department,
      ...(includeName ? { name: row.department_name } : {}),
      students: requireCount(row.students, "students"),
      faculty: requireCount(row.faculty, "faculty"),
      courses: requireCount(row.courses, "courses"),
    };
  });
}

function requireAvailability(payload, key, label) {
  const response = requireObject(payload, label);
  const availability = requireObject(response[key], label);
  if (
    response.success !== true ||
    typeof availability.available !== "boolean" ||
    typeof availability.message !== "string" ||
    !availability.message.trim()
  ) {
    throw new Error(`${label} response is missing availability information.`);
  }

  return {
    available: availability.available,
    message: availability.message,
  };
}

async function fetchReportJson(endpoint, signal) {
  const response = await fetch(endpoint, {
    method: "GET",
    credentials: "include",
    signal,
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`The report service returned invalid data (${response.status}).`);
  }

  if (!response.ok) {
    const body = payload && typeof payload === "object" ? payload : {};
    throw new Error(
      typeof body.error === "string"
        ? body.error
        : `Unable to load reports (${response.status}).`
    );
  }

  return requireObject(payload, "Report");
}

function validateReports(payloads) {
  const overviewResponse = requireObject(payloads.overview, "Overview");
  const reports = requireObject(overviewResponse.reports, "Overview");
  const overview = requireObject(reports.overview, "Overview");
  if (overviewResponse.success !== true) {
    throw new Error("The overview report could not be loaded.");
  }

  const summaryResponse = requireObject(payloads.summary, "Department summary");
  const comparisonResponse = requireObject(
    payloads.comparison,
    "Department comparison"
  );
  if (summaryResponse.success !== true || comparisonResponse.success !== true) {
    throw new Error("Department reports could not be loaded.");
  }
  requireCount(summaryResponse.total_departments, "total_departments");

  return {
    overview: {
      total_students: requireCount(overview.total_students, "total_students"),
      active_students: requireCount(overview.active_students, "active_students"),
      total_teachers: requireCount(overview.total_teachers, "total_teachers"),
      total_departments: requireCount(
        overview.total_departments,
        "total_departments"
      ),
      total_courses: requireCount(overview.total_courses, "total_courses"),
    },
    departments: requireDepartmentRows(
      summaryResponse.summary,
      "Department summary",
      true
    ),
    comparison: requireDepartmentRows(
      comparisonResponse.comparison,
      "Department comparison",
      false
    ),
    performance: requireAvailability(
      payloads.performance,
      "performance_trend",
      "Performance trend"
    ),
    attendance: requireAvailability(
      payloads.attendance,
      "attendance_status",
      "Attendance status"
    ),
  };
}

function ReportCard({ icon, value, label, note, iconClass }) {
  return (
    <div className="report-stat-card">
      <div className={`report-stat-icon ${iconClass}`}>{icon}</div>
      <h2>{value.toLocaleString()}</h2>
      <p>{label}</p>
      <small>{note}</small>
    </div>
  );
}

function UnavailableMetric({ label, message, available }) {
  return (
    <div className="unavailable-metric">
      <strong>{label}</strong>
      <span>
        {available
          ? "Data is available but not displayed in this report."
          : "Data not available yet"}
      </span>
      <small>{message}</small>
    </div>
  );
}

function AvailabilityPanel({
  title,
  description,
  available,
  className = "",
}) {
  return (
    <section className={`report-panel unavailable-panel ${className}`}>
      <div className="report-panel-heading">
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
      </div>
      <div className="unavailable-state" role="status">
        <strong>
          {available
            ? "Data is available but not displayed in this report."
            : "Data not available yet"}
        </strong>
        <span>{description}</span>
      </div>
    </section>
  );
}

function DepartmentChart({ data }) {
  const maximumCount = Math.max(
    0,
    ...data.flatMap((department) => [
      department.students,
      department.faculty,
      department.courses,
    ])
  );
  const maxValue = Math.max(4, Math.ceil(maximumCount / 4) * 4);
  const ticks = [4, 3, 2, 1, 0].map((tick) => (maxValue * tick) / 4);

  return (
    <section className="report-panel department-chart-panel">
      <div className="report-panel-heading">
        <div>
          <h3>Department comparison</h3>
          <p>Students, active faculty, and courses by department</p>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="empty-chart">No department comparison data available.</div>
      ) : (
        <>
          <div className="department-chart">
            <div className="department-chart-y">
              {ticks.map((number, index) => (
                <span key={index}>{number.toLocaleString()}</span>
              ))}
            </div>

            <div className="department-chart-content">
              <div className="department-chart-grid">
                {[0, 1, 2, 3, 4].map((number) => (
                  <div key={number} />
                ))}
              </div>

              <div
                className="department-bars"
                style={{
                  gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
                }}
              >
                {data.map((department) => (
                  <div className="department-bar-group" key={department.code}>
                    <div className="department-bar-pair">
                      <div
                        className="department-bar students-bar"
                        style={{
                          height: `${(department.students / maxValue) * 100}%`,
                        }}
                        title={`Students: ${department.students}`}
                      />
                      <div
                        className="department-bar faculty-bar"
                        style={{
                          height: `${(department.faculty / maxValue) * 100}%`,
                        }}
                        title={`Faculty: ${department.faculty}`}
                      />
                      <div
                        className="department-bar courses-bar"
                        style={{
                          height: `${(department.courses / maxValue) * 100}%`,
                        }}
                        title={`Courses: ${department.courses}`}
                      />
                    </div>
                    <span title={department.name || department.code}>
                      {department.code}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="department-chart-legend">
            <span><i className="students-key" /> Students</span>
            <span><i className="faculty-key" /> Faculty</span>
            <span><i className="courses-key" /> Courses</span>
          </div>
        </>
      )}
    </section>
  );
}

function AcademicSummary({ data }) {
  return (
    <section className="report-panel academic-summary-panel">
      <div className="report-panel-heading academic-summary-heading">
        <div>
          <h3>Academic summary by department</h3>
          <p>Recorded enrollment, staffing, and courses</p>
        </div>
        <span className="department-count">{data.length} departments</span>
      </div>

      <div className="academic-table-wrapper">
        <table className="academic-table">
          <thead>
            <tr>
              <th>Department</th>
              <th>Students</th>
              <th>Faculty</th>
              <th>Courses</th>
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td className="report-empty-row" colSpan="4">
                  No department summary data available.
                </td>
              </tr>
            ) : (
              data.map((department) => (
                <tr key={department.code}>
                  <td>
                    <strong>{department.code}</strong>
                    <span>{department.name}</span>
                  </td>
                  <td>{department.students.toLocaleString()}</td>
                  <td>{department.faculty.toLocaleString()}</td>
                  <td>{department.courses.toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function quoteCsv(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function Reports() {
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [retryCount, setRetryCount] = useState(0);
  const [reportData, setReportData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError("");

    async function loadReports() {
      try {
        const [overview, summary, comparison, performance, attendance] =
          await Promise.all(
            Object.values(REPORT_ENDPOINTS).map((endpoint) =>
              fetchReportJson(endpoint, controller.signal)
            )
          );
        const validated = validateReports({
          overview,
          summary,
          comparison,
          performance,
          attendance,
        });

        if (!controller.signal.aborted) {
          setReportData(validated);
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load reports. Please try again."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadReports();
    return () => controller.abort();
  }, [retryCount]);

  const filteredDepartments = useMemo(() => {
    if (!reportData || selectedDepartment === "all") {
      return reportData ? reportData.departments : [];
    }
    return reportData.departments.filter(
      (department) => department.code === selectedDepartment
    );
  }, [reportData, selectedDepartment]);

  const filteredComparison = useMemo(() => {
    if (!reportData || selectedDepartment === "all") {
      return reportData ? reportData.comparison : [];
    }
    return reportData.comparison.filter(
      (department) => department.code === selectedDepartment
    );
  }, [reportData, selectedDepartment]);

  const exportCSV = () => {
    const headers = ["Department Code", "Department", "Students", "Faculty", "Courses"];
    const rows = filteredDepartments.map((department) => [
      department.code,
      department.name,
      department.students,
      department.faculty,
      department.courses,
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(quoteCsv).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "unimanage-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="reports-page">
      <div className="reports-heading">
        <div className="reports-title-area">
          <h1>Reports &amp; Analytics</h1>
          <p>
            Monitor recorded enrollment and operational
            <br className="desktop-break" /> data across the university.
          </p>
        </div>

        <div className="reports-controls">
          <select
            aria-label="Filter reports by department"
            value={selectedDepartment}
            onChange={(event) => setSelectedDepartment(event.target.value)}
            disabled={isLoading || !reportData}
          >
            <option value="all">All departments</option>
            {(reportData?.departments || []).map((department) => (
              <option key={department.code} value={department.code}>
                {department.name} ({department.code})
              </option>
            ))}
          </select>

          <button
            className="export-report-btn"
            onClick={exportCSV}
            disabled={isLoading || !reportData || filteredDepartments.length === 0}
          >
            <span>▥</span>
            Export CSV
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="report-page-state" role="status">
          Loading reports…
        </div>
      ) : error ? (
        <div className="report-page-state report-error-state" role="alert">
          <p>{error}</p>
          <button
            className="report-retry-btn"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </button>
        </div>
      ) : reportData ? (
        <>
          <div className="report-stats-grid">
            <ReportCard
              icon="♙"
              iconClass="stat-blue"
              value={reportData.overview.total_students}
              label="Total Students"
              note="Current recorded total"
            />
            <ReportCard
              icon="☑"
              iconClass="stat-green"
              value={reportData.overview.active_students}
              label="Active Students"
              note="Current active records"
            />
            <ReportCard
              icon="♧"
              iconClass="stat-purple"
              value={reportData.overview.total_teachers}
              label="Total Teachers"
              note="Approved teacher accounts"
            />
            <ReportCard
              icon="▣"
              iconClass="stat-orange"
              value={reportData.overview.total_departments}
              label="Total Departments"
              note="Current recorded total"
            />
            <ReportCard
              icon="▤"
              iconClass="stat-blue"
              value={reportData.overview.total_courses}
              label="Total Courses"
              note="Current recorded total"
            />
          </div>

          <section className="report-panel unavailable-metrics-panel">
            <div className="report-panel-heading">
              <div>
                <h3>Academic metrics</h3>
                <p>Attendance and result metrics are not currently provided.</p>
              </div>
            </div>
            <div className="unavailable-metrics-grid">
              <UnavailableMetric
                label="Attendance rate"
                message={reportData.attendance.message}
                available={reportData.attendance.available}
              />
              <UnavailableMetric
                label="Average score"
                message={reportData.performance.message}
                available={reportData.performance.available}
              />
              <UnavailableMetric
                label="Pass rate"
                message={reportData.performance.message}
                available={reportData.performance.available}
              />
            </div>
          </section>

          <AvailabilityPanel
            title="Performance trend"
            description={reportData.performance.message}
            available={reportData.performance.available}
            className="performance-panel"
          />

          <AvailabilityPanel
            title="Attendance status"
            description={reportData.attendance.message}
            available={reportData.attendance.available}
            className="attendance-panel"
          />

          <DepartmentChart data={filteredComparison} />

          <AcademicSummary data={filteredDepartments} />
        </>
      ) : (
        <div className="report-page-state">
          No report data is available.
          <button
            className="report-retry-btn"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

export default Reports;
