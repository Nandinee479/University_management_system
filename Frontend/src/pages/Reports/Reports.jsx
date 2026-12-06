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

function requirePercentage(value, field) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 100
  ) {
    throw new Error(`Reports response has an invalid "${field}" value.`);
  }
  return value;
}

function optionalText(value) {
  return typeof value === "string" && value.trim() ? value : null;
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

    const hasAttendance = Object.prototype.hasOwnProperty.call(row, "attendance");
    const hasAverage = Object.prototype.hasOwnProperty.call(row, "average_score");
    const hasPassRate = Object.prototype.hasOwnProperty.call(row, "pass_rate");
    const hasPublished = Object.prototype.hasOwnProperty.call(
      row,
      "total_published_results"
    );

    return {
      code: row.department,
      ...(includeName ? { name: row.department_name } : {}),
      students: requireCount(row.students, "students"),
      faculty: requireCount(row.faculty, "faculty"),
      courses: requireCount(row.courses, "courses"),
      attendance: hasAttendance
        ? row.attendance === null
          ? null
          : requirePercentage(row.attendance, "attendance")
        : null,
      average_score: hasAverage
        ? row.average_score === null
          ? null
          : requirePercentage(row.average_score, "average_score")
        : null,
      pass_rate: hasPassRate
        ? row.pass_rate === null
          ? null
          : requirePercentage(row.pass_rate, "pass_rate")
        : null,
      total_published_results: hasPublished
        ? row.total_published_results === null
          ? null
          : requireCount(row.total_published_results, "total_published_results")
        : null,
      status: optionalText(row.status),
    };
  });
}

function validatePerformanceData(value) {
  const data = requireObject(value, "Performance trend data");
  if (!Array.isArray(data.monthly_trend)) {
    throw new Error("Performance trend response is missing monthly data.");
  }

  const monthlyTrend = data.monthly_trend.map((item, index) => {
    const month = requireObject(item, `Performance month ${index + 1}`);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month.month)) {
      throw new Error(`Performance trend contains an invalid month at row ${index + 1}.`);
    }
    return {
      month: month.month,
      total_results: requireCount(month.total_results, "total_results"),
      average_score: requirePercentage(month.average_score, "average_score"),
      pass_rate: requirePercentage(month.pass_rate, "pass_rate"),
    };
  });

  return {
    total_published_results: requireCount(
      data.total_published_results,
      "total_published_results"
    ),
    average_score: requirePercentage(data.average_score, "average_score"),
    pass_rate: requirePercentage(data.pass_rate, "pass_rate"),
    monthly_trend: monthlyTrend,
  };
}

function validateAttendanceData(value) {
  const data = requireObject(value, "Attendance status data");
  const totalRecords = requireCount(data.total_records, "total_records");
  const present = requireCount(data.present, "present");
  const absent = requireCount(data.absent, "absent");
  const late = requireCount(data.late, "late");
  if (present + absent + late !== totalRecords) {
    throw new Error("Attendance status totals do not match the record count.");
  }

  return {
    total_records: totalRecords,
    present,
    absent,
    late,
    attendance_percentage: requirePercentage(
      data.attendance_percentage,
      "attendance_percentage"
    ),
  };
}

function requireAvailability(payload, key, label, validateData) {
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

  const data = availability.available
    ? validateData(availability.data)
    : null;
  return {
    available: availability.available,
    message: availability.message,
    data,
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
      "Performance trend",
      validatePerformanceData
    ),
    attendance: requireAvailability(
      payloads.attendance,
      "attendance_status",
      "Attendance status",
      validateAttendanceData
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

function AnalyticsMetric({ label, value }) {
  return (
    <div className="analytics-metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatPercentage(value) {
  return `${value.toLocaleString(undefined, {
    maximumFractionDigits: 2,
  })}%`;
}

function formatMonth(value) {
  const [year, month] = value.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
}

function PerformanceTrendChart({ monthlyTrend }) {
  const chartBounds = { left: 18, right: 622, top: 12, bottom: 220 };
  const getX = (index) =>
    monthlyTrend.length === 1
      ? (chartBounds.left + chartBounds.right) / 2
      : chartBounds.left +
        (index * (chartBounds.right - chartBounds.left)) /
          (monthlyTrend.length - 1);
  const getY = (value) =>
    chartBounds.bottom -
    (value / 100) * (chartBounds.bottom - chartBounds.top);
  const linePoints = (field) =>
    monthlyTrend
      .map((item, index) => `${getX(index)},${getY(item[field])}`)
      .join(" ");

  return (
    <div className="performance-chart" aria-label="Monthly published result performance">
      <div className="performance-y-labels" aria-hidden="true">
        {[100, 75, 50, 25, 0].map((value) => (
          <span key={value}>{value}%</span>
        ))}
      </div>
      <svg
        className="performance-svg"
        viewBox="0 0 640 240"
        role="img"
        aria-label="Average score and pass rate by month"
      >
        {[0, 25, 50, 75, 100].map((value) => (
          <line
            key={value}
            className="chart-grid-line"
            x1={chartBounds.left}
            x2={chartBounds.right}
            y1={getY(value)}
            y2={getY(value)}
          />
        ))}
        <polyline
          className="performance-average-line"
          points={linePoints("average_score")}
        />
        <polyline
          className="performance-pass-line"
          points={linePoints("pass_rate")}
        />
        {monthlyTrend.map((item, index) => (
          <g key={item.month}>
            <circle
              className="performance-average-point"
              cx={getX(index)}
              cy={getY(item.average_score)}
              r="4"
            />
            <circle
              className="performance-pass-point"
              cx={getX(index)}
              cy={getY(item.pass_rate)}
              r="4"
            />
          </g>
        ))}
      </svg>
      <div
        className="performance-x-labels"
        style={{
          gridTemplateColumns: `repeat(${monthlyTrend.length}, minmax(0, 1fr))`,
        }}
      >
        {monthlyTrend.map((item) => (
          <span key={item.month}>{formatMonth(item.month)}</span>
        ))}
      </div>
      <div className="performance-chart-legend">
        <span><i className="average-key" /> Average score</span>
        <span><i className="pass-rate-key" /> Pass rate</span>
      </div>
    </div>
  );
}

function PerformancePanel({ performance }) {
  return (
    <section className="report-panel performance-panel">
      <div className="report-panel-heading">
        <div>
          <h3>Performance trend</h3>
          <p>{performance.message}</p>
        </div>
      </div>
      {!performance.available ? (
        <div className="unavailable-state" role="status">
          <strong>Performance analytics unavailable</strong>
          <span>{performance.message}</span>
        </div>
      ) : (
        <>
          <div className="analytics-metrics-grid">
            <AnalyticsMetric
              label="Average score"
              value={formatPercentage(performance.data.average_score)}
            />
            <AnalyticsMetric
              label="Pass rate"
              value={formatPercentage(performance.data.pass_rate)}
            />
            <AnalyticsMetric
              label="Published results"
              value={performance.data.total_published_results.toLocaleString()}
            />
          </div>
          {performance.data.monthly_trend.length === 0 ? (
            <div className="empty-chart" role="status">
              No published results are available for the monthly trend.
            </div>
          ) : (
            <PerformanceTrendChart
              monthlyTrend={performance.data.monthly_trend}
            />
          )}
        </>
      )}
    </section>
  );
}

function AttendancePanel({ attendance }) {
  const data = attendance.data || {
    total_records: 0,
    present: 0,
    absent: 0,
    late: 0,
    attendance_percentage: 0,
  };
  const presentStop = data.total_records
    ? (data.present / data.total_records) * 100
    : 0;
  const lateStop = data.total_records
    ? presentStop + (data.late / data.total_records) * 100
    : 0;
  const donutStyle = {
    background: data.total_records
      ? `conic-gradient(#00a879 0 ${presentStop}%, #ed9400 ${presentStop}% ${lateStop}%, #e54848 ${lateStop}% 100%)`
      : "#e8edf4",
  };

  return (
    <section className="report-panel attendance-panel">
      <div className="report-panel-heading">
        <div>
          <h3>Attendance status</h3>
          <p>{attendance.message}</p>
        </div>
      </div>
      {!attendance.available ? (
        <div className="unavailable-state" role="status">
          <strong>Attendance analytics unavailable</strong>
          <span>{attendance.message}</span>
        </div>
      ) : (
        <>
          <div className="analytics-metrics-grid attendance-metrics-grid">
            <AnalyticsMetric
              label="Attendance percentage"
              value={formatPercentage(data.attendance_percentage)}
            />
            <AnalyticsMetric
              label="Attendance records"
              value={data.total_records.toLocaleString()}
            />
          </div>
          <div className="attendance-donut-area">
            <div
              className="attendance-donut"
              style={donutStyle}
              role="img"
              aria-label={`Attendance: ${formatPercentage(data.attendance_percentage)}`}
            >
              <div className="donut-center">
                <strong>{formatPercentage(data.attendance_percentage)}</strong>
                <span>Attendance</span>
              </div>
            </div>
          </div>
          <div className="attendance-legend">
            {[
              { label: "Present", value: data.present, color: "present-key" },
              { label: "Absent", value: data.absent, color: "absent-key" },
              { label: "Late", value: data.late, color: "late-key" },
            ].map((item) => (
              <div className="attendance-legend-item" key={item.label}>
                <span><i className={item.color} /> {item.label}</span>
                <strong>{item.value.toLocaleString()}</strong>
              </div>
            ))}
          </div>
          {data.total_records === 0 && (
            <div className="empty-chart" role="status">
              No attendance records are available yet.
            </div>
          )}
        </>
      )}
    </section>
  );
}

function DepartmentChart({ data }) {
  const [metric, setMetric] = useState("students");
  const metricOptions = [
    { key: "students", label: "Students", color: "students-bar", format: (v) => v.toLocaleString() },
    { key: "faculty", label: "Faculty", color: "faculty-bar", format: (v) => v.toLocaleString() },
    { key: "courses", label: "Courses", color: "courses-bar", format: (v) => v.toLocaleString() },
    { key: "attendance", label: "Attendance", color: "attendance-bar", format: formatPercentage },
    { key: "average_score", label: "Avg. score", color: "average-score-bar", format: formatPercentage },
    { key: "pass_rate", label: "Pass rate", color: "pass-rate-bar", format: formatPercentage },
  ];
  const activeMetric =
    metricOptions.find((option) => option.key === metric) || metricOptions[0];
  const isPercent = ["attendance", "average_score", "pass_rate"].includes(
    activeMetric.key
  );
  const maximumCount = Math.max(
    0,
    ...data.map((department) => Number(department[activeMetric.key]) || 0)
  );
  const maxValue = isPercent ? 100 : Math.max(4, Math.ceil(maximumCount / 4) * 4);
  const ticks = [4, 3, 2, 1, 0].map((tick) => (maxValue * tick) / 4);

  return (
    <section className="report-panel department-chart-panel">
      <div className="report-panel-heading department-chart-heading">
        <div>
          <h3>Department comparison</h3>
          <p>Compare departments by a selected academic metric</p>
        </div>
        <label className="department-metric-select">
          <span>Metric</span>
          <select
            value={activeMetric.key}
            onChange={(event) => setMetric(event.target.value)}
            aria-label="Department comparison metric"
          >
            {metricOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {data.length === 0 ? (
        <div className="empty-chart">No department comparison data available.</div>
      ) : (
        <>
          <div className="department-chart">
            <div className="department-chart-y">
              {ticks.map((number, index) => (
                <span key={index}>
                  {isPercent ? `${number}%` : number.toLocaleString()}
                </span>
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
                {data.map((department) => {
                  const rawValue = department[activeMetric.key];
                  const numericValue = Number(rawValue);
                  const hasValue =
                    rawValue !== null &&
                    rawValue !== undefined &&
                    Number.isFinite(numericValue);
                  const displayValue = hasValue
                    ? activeMetric.format(numericValue)
                    : "N/A";
                  return (
                    <div className="department-bar-group" key={department.code}>
                      <div className="department-bar-pair single-metric">
                        <div
                          className={`department-bar ${activeMetric.color}`}
                          style={{
                            height: hasValue
                              ? `${(numericValue / maxValue) * 100}%`
                              : "0%",
                          }}
                          title={`${activeMetric.label}: ${displayValue}`}
                        />
                      </div>
                      <span title={department.name || department.code}>
                        {department.code}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="department-chart-legend">
            <span>
              <i className={`${activeMetric.key}-key`} /> {activeMetric.label}
            </span>
            <span className="department-chart-note">N/A values are shown as 0-height bars.</span>
          </div>
        </>
      )}
    </section>
  );
}

function AcademicSummary({ data }) {
  const formatMetric = (value, formatter) =>
    value === null || value === undefined ? "N/A" : formatter(value);

  return (
    <section className="report-panel academic-summary-panel">
      <div className="report-panel-heading academic-summary-heading">
        <div>
          <h3>Academic summary by department</h3>
          <p>Enrollment, staffing, attendance, and published result performance</p>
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
              <th>Attendance (%)</th>
              <th>Average Score (%)</th>
              <th>Pass Rate (%)</th>
              <th>Published Results</th>
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td className="report-empty-row" colSpan="8">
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
                  <td>{formatMetric(department.attendance, formatPercentage)}</td>
                  <td>{formatMetric(department.average_score, formatPercentage)}</td>
                  <td>{formatMetric(department.pass_rate, formatPercentage)}</td>
                  <td>
                    {formatMetric(department.total_published_results, (value) =>
                      value.toLocaleString()
                    )}
                  </td>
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
    const headers = [
      "Department Code",
      "Department",
      "Students",
      "Faculty",
      "Courses",
      "Attendance (%)",
      "Average Score (%)",
      "Pass Rate (%)",
      "Published Results",
    ];
    const csvValue = (value) => (value === null || value === undefined ? "N/A" : value);
    const rows = filteredDepartments.map((department) => [
      department.code,
      department.name,
      department.students,
      department.faculty,
      department.courses,
      csvValue(department.attendance),
      csvValue(department.average_score),
      csvValue(department.pass_rate),
      csvValue(department.total_published_results),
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

          <PerformancePanel performance={reportData.performance} />

          <AttendancePanel attendance={reportData.attendance} />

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
