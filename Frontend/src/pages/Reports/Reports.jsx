
import { useMemo, useState } from "react";
import "./Reports.css";

const departments = [
  {
    code: "CSE",
    name: "Computer Science & Engineering",
    students: 4,
    faculty: 2,
    courses: 4,
    attendance: 67,
    score: 79,
    status: "Monitor",
  },
  {
    code: "EEE",
    name: "Electrical & Electronic Engineering",
    students: 1,
    faculty: 1,
    courses: 2,
    attendance: 100,
    score: 77,
    status: "Strong",
  },
  {
    code: "BBA",
    name: "Business Administration",
    students: 1,
    faculty: 1,
    courses: 1,
    attendance: 0,
    score: null,
    status: "Pending",
  },
  {
    code: "MAT",
    name: "Mathematics & Physics",
    students: 1,
    faculty: 1,
    courses: 2,
    attendance: 50,
    score: 82,
    status: "Monitor",
  },
  {
    code: "ENG",
    name: "English & Linguistics",
    students: 0,
    faculty: 1,
    courses: 0,
    attendance: 0,
    score: null,
    status: "Pending",
  },
  {
    code: "BIO",
    name: "Biological Sciences",
    students: 1,
    faculty: 1,
    courses: 1,
    attendance: 0,
    score: 83,
    status: "Monitor",
  },
];

const performanceData = [
  { month: "Jan", score: 71 },
  { month: "Feb", score: 73 },
  { month: "Mar", score: 76 },
  { month: "Apr", score: 75 },
  { month: "May", score: 79 },
  { month: "Jun", score: 82 },
];

const attendanceData = [
  { label: "Present", value: 13, color: "#00bd83" },
  { label: "Absent", value: 4, color: "#ff6080" },
  { label: "Late", value: 2, color: "#ffb400" },
];

function ReportCard({ icon, value, label, note, change, iconClass }) {
  return (
    <div className="report-stat-card">
      <div className={`report-stat-icon ${iconClass}`}>{icon}</div>
      <span className="report-change">{change}</span>
      <h2>{value}</h2>
      <p>{label}</p>
      <small>{note}</small>
    </div>
  );
}

function PerformanceChart() {
  const points = performanceData
    .map((item, index) => {
      const x = 45 + index * 190;
      const y = 270 - (item.score - 50) * 5.4;
      return `${x},${y}`;
    })
    .join(" ");

  const areaPoints = `45,270 ${points} 995,270`;

  return (
    <section className="report-panel performance-panel">
      <div className="report-panel-heading">
        <div>
          <h3>Performance trend</h3>
          <p>Average assessment score compared with the 75% target</p>
        </div>
        <span className="purple-pill">6 months</span>
      </div>

      <div className="performance-chart">
        <div className="performance-y-labels">
          <span>100%</span>
          <span>95%</span>
          <span>80%</span>
          <span>65%</span>
          <span>50%</span>
        </div>

        <svg
          viewBox="0 0 1040 300"
          preserveAspectRatio="none"
          className="performance-svg"
        >
          <defs>
            <linearGradient id="performanceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2160ff" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#2160ff" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[30, 85, 140, 195, 250].map((y) => (
            <line
              key={y}
              x1="45"
              y1={y}
              x2="995"
              y2={y}
              className="chart-grid-line"
            />
          ))}

          <line
            x1="45"
            y1="165"
            x2="995"
            y2="165"
            className="target-line"
          />

          <polygon points={areaPoints} fill="url(#performanceFill)" />

          <polyline
            points={points}
            fill="none"
            stroke="#2160ff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {performanceData.map((item, index) => {
            const x = 45 + index * 190;
            const y = 270 - (item.score - 50) * 5.4;

            return (
              <circle
                key={item.month}
                cx={x}
                cy={y}
                r="5"
                fill="#2160ff"
                stroke="#2160ff"
                strokeWidth="2"
              />
            );
          })}
        </svg>

        <div className="performance-x-labels">
          {performanceData.map((item) => (
            <span key={item.month}>{item.month}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

function AttendanceChart() {
  const total = attendanceData.reduce((sum, item) => sum + item.value, 0);
  const presentPercentage = Math.round((13 / 19) * 100);

  return (
    <section className="report-panel attendance-panel">
      <div className="report-panel-heading">
        <div>
          <h3>Attendance status</h3>
          <p>Distribution across recorded classes</p>
        </div>
      </div>

      <div className="attendance-donut-area">
        <div
          className="attendance-donut"
          style={{
            background: `conic-gradient(
              #00bd83 0% 68.42%,
              white 68.42% 69.5%,
              #ffb400 69.5% 79.5%,
              white 79.5% 80.5%,
              #ff6080 80.5% 99%,
              white 99% 100%
            )`,
          }}
        >
          <div className="donut-center">
            <strong>{presentPercentage}%</strong>
            <span>present</span>
          </div>
        </div>
      </div>

      <div className="attendance-legend">
        {attendanceData.map((item) => (
          <div className="attendance-legend-item" key={item.label}>
            <span>
              <i style={{ background: item.color }} />
              {item.label}
            </span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function DepartmentChart({ data }) {
  const maxValue = 4;

  return (
    <section className="report-panel department-chart-panel">
      <div className="report-panel-heading">
        <div>
          <h3>Department comparison</h3>
          <p>Student enrollment and active course load</p>
        </div>
      </div>

      <div className="department-chart">
        <div className="department-chart-y">
          {[4, 3, 2, 1, 0].map((number) => (
            <span key={number}>{number}</span>
          ))}
        </div>

        <div className="department-chart-content">
          <div className="department-chart-grid">
            {[0, 1, 2, 3, 4].map((number) => (
              <div key={number} />
            ))}
          </div>

          <div className="department-bars">
            {data.map((department) => (
              <div className="department-bar-group" key={department.code}>
                <div className="department-bar-pair">
                  <div
                    className="department-bar students-bar"
                    style={{
                      height: `${(department.students / maxValue) * 100}%`,
                    }}
                  />
                  <div
                    className="department-bar courses-bar"
                    style={{
                      height: `${(department.courses / maxValue) * 100}%`,
                    }}
                  />
                </div>
                <span>{department.code}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="department-chart-legend">
        <span><i className="students-key" /> Students</span>
        <span><i className="courses-key" /> Courses</span>
      </div>
    </section>
  );
}

function ReportHighlights({ data }) {
  const topDepartment = [...data]
    .filter((item) => item.score !== null)
    .sort((a, b) => b.score - a.score)[0];

  return (
    <section className="report-panel highlights-panel">
      <div className="report-panel-heading">
        <div>
          <h3>Report highlights</h3>
          <p>Key findings for the selected scope</p>
        </div>
      </div>

      <div className="highlight-item">
        <div className="highlight-icon green-highlight">▥</div>
        <div>
          <h4>Top academic performance</h4>
          <p>
            {topDepartment
              ? `${topDepartment.code} leads with a ${topDepartment.score}% average score.`
              : "No academic performance data available."}
          </p>
        </div>
      </div>

      <div className="highlight-item">
        <div className="highlight-icon blue-highlight">☑</div>
        <div>
          <h4>Attendance health</h4>
          <p>
            The current attendance rate is 68%, based on 19 recorded sessions.
          </p>
        </div>
      </div>

      <div className="highlight-item">
        <div className="highlight-icon orange-highlight">⚠</div>
        <div>
          <h4>Students requiring support</h4>
          <p>1 student currently average below the 60% support threshold.</p>
        </div>
      </div>
    </section>
  );
}

function AcademicSummary({ data }) {
  return (
    <section className="report-panel academic-summary-panel">
      <div className="report-panel-heading academic-summary-heading">
        <div>
          <h3>Academic summary by department</h3>
          <p>Consolidated enrollment, staffing, and performance indicators</p>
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
              <th>Attendance</th>
              <th>Average score</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            {data.map((department) => (
              <tr key={department.code}>
                <td>
                  <strong>{department.code}</strong>
                  <span>{department.name}</span>
                </td>
                <td>{department.students}</td>
                <td>{department.faculty}</td>
                <td>{department.courses}</td>
                <td>
                  <div className="attendance-cell">
                    <span>{department.attendance}%</span>
                    <div className="attendance-progress">
                      <div
                        style={{
                          width: `${department.attendance}%`,
                          background:
                            department.attendance >= 80
                              ? "#00bd83"
                              : department.attendance >= 60
                                ? "#ffb400"
                                : "#ff6080",
                        }}
                      />
                    </div>
                  </div>
                </td>
                <td>
                  {department.score === null
                    ? <span className="no-data">No data</span>
                    : `${department.score}%`}
                </td>
                <td>
                  <span className={`status-pill ${department.status.toLowerCase()}`}>
                    {department.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Reports() {
  const [selectedDepartment, setSelectedDepartment] = useState("All departments");
  const [selectedSemester, setSelectedSemester] = useState("Current semester");

  const filteredDepartments = useMemo(() => {
    if (selectedDepartment === "All departments") {
      return departments;
    }

    return departments.filter((item) => item.code === selectedDepartment);
  }, [selectedDepartment]);

  const totalStudents = filteredDepartments.reduce(
    (sum, item) => sum + item.students,
    0
  );

  const exportCSV = () => {
    const headers = [
      "Department",
      "Students",
      "Faculty",
      "Courses",
      "Attendance",
      "Average Score",
      "Status",
    ];

    const rows = filteredDepartments.map((item) => [
      item.name,
      item.students,
      item.faculty,
      item.courses,
      `${item.attendance}%`,
      item.score === null ? "No data" : `${item.score}%`,
      item.status,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((value) => `"${value}"`).join(","))
      .join("\n");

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
      <div className="reports-topline">
        <div>
          <span className="academic-year-pill">
            Academic Year 2024–2025
          </span>
          <span className="updated-text">Updated today</span>
        </div>
      </div>

      <div className="reports-heading">
        <div className="reports-title-area">
          <h1>Reports &amp; Analytics</h1>
          <p>
            Monitor academic performance and operational
            <br className="desktop-break" /> health across the university.
          </p>
        </div>

        <div className="reports-controls">
          <select
            value={selectedDepartment}
            onChange={(event) => setSelectedDepartment(event.target.value)}
          >
            <option>All departments</option>
            {departments.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>

          <select
            value={selectedSemester}
            onChange={(event) => setSelectedSemester(event.target.value)}
          >
            <option>Current semester</option>
            <option>Semester 1</option>
            <option>Semester 2</option>
            <option>Semester 3</option>
            <option>Semester 4</option>
          </select>

          <button className="export-report-btn" onClick={exportCSV}>
            <span>▥</span>
            Export CSV
          </button>
        </div>
      </div>

      <div className="report-stats-grid">
        <ReportCard
          icon="♙"
          iconClass="stat-blue"
          value={totalStudents === 7 ? "7" : totalStudents}
          label="Active Students"
          note={`${totalStudents === 7 ? 8 : totalStudents} total enrolled`}
          change="+4.8%"
        />

        <ReportCard
          icon="☑"
          iconClass="stat-green"
          value="68%"
          label="Attendance Rate"
          note="19 attendance records"
          change="+2.3%"
        />

        <ReportCard
          icon="♧"
          iconClass="stat-purple"
          value="79%"
          label="Average Score"
          note="12 assessments recorded"
          change="+3.1%"
        />

        <ReportCard
          icon="▣"
          iconClass="stat-orange"
          value="92%"
          label="Pass Rate"
          note="1 student need attention"
          change="On track"
        />
      </div>

      <PerformanceChart />

      <AttendanceChart />

      <DepartmentChart data={filteredDepartments} />

      <ReportHighlights data={filteredDepartments} />

      <AcademicSummary data={filteredDepartments} />
    </div>
  );
}

export default Reports;
