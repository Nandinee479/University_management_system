
import { useState } from "react";
import "./Notices.css";

const initialNotices = [
  {
    id: 1,
    category: "Exam",
    audience: "Students",
    title: "Mid-Semester Examinations Schedule Released",
    description:
      "The mid-semester examination schedule for all departments has been published. Students are advised to check their timetables and prepare accordingly. Examinations begin on September 18, 2024.",
    postedBy: "Registrar's Office",
    date: "2024-09-14",
  },
  {
    id: 2,
    category: "Academic",
    audience: "Faculty",
    title: "Faculty Development Workshop – September 20",
    description:
      "All teaching staff are required to attend the Faculty Development Workshop scheduled for September 20, 2024, in the Main Conference Hall from 10:00 AM to 4:00 PM. Topics include curriculum design and e-learning.",
    postedBy: "Academic Affairs",
    date: "2024-09-13",
  },
  {
    id: 3,
    category: "Holiday",
    audience: "",
    title: "University Closed on September 17 – National Holiday",
    description:
      "The university will remain closed on September 17, 2024, on account of the national holiday. All classes and administrative services will resume on September 18, 2024.",
    postedBy: "Administration",
    date: "2024-09-12",
  },
  {
    id: 4,
    category: "Event",
    audience: "Students",
    title: "Annual University Sports Festival – Registration Open",
    description:
      "Registration for the Annual University Sports Festival is now open. Students can register for football, cricket, badminton, swimming, and athletics. Last date to register: September 25, 2024.",
    postedBy: "Sports Committee",
    date: "2024-09-11",
  },
  {
    id: 5,
    category: "Academic",
    audience: "Students",
    title: "Course Enrollment for Spring 2025 Begins October 1",
    description:
      "Students are reminded that course enrollment for the Spring 2025 semester will open on October 1, 2024, via the Student Portal. Please consult your academic advisor before enrolling.",
    postedBy: "Registrar's Office",
    date: "2024-09-10",
  },
  {
    id: 6,
    category: "Urgent",
    audience: "Urgent",
    title: "Urgent: Library System Maintenance on September 16",
    description:
      "The university library's digital system will undergo scheduled maintenance on September 16, 2024, from 12:00 AM to 6:00 AM. Online access to resources will be temporarily unavailable during this window.",
    postedBy: "IT Department",
    date: "2024-09-09",
  },
];

const categories = [
  "All",
  "General",
  "Academic",
  "Exam",
  "Event",
  "Holiday",
  "Urgent",
];

const emptyForm = {
  category: "General",
  audience: "Students",
  title: "",
  description: "",
  postedBy: "Administration",
  date: new Date().toISOString().slice(0, 10),
};

function NoticeIcon({ type }) {
  if (type === "view") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }

  if (type === "edit") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" />
        <path d="m15 5 4 4M10 14l9-9 3 3-9 9-4 1z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7" />
    </svg>
  );
}

function Notices() {
  const [notices, setNotices] = useState(initialNotices);
  const [activeCategory, setActiveCategory] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [viewNotice, setViewNotice] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const filteredNotices =
    activeCategory === "All"
      ? notices
      : notices.filter(
          (notice) => notice.category === activeCategory
        );

  function openAddModal() {
    setEditingId(null);
    setForm({
      ...emptyForm,
      date: new Date().toISOString().slice(0, 10),
    });
    setShowModal(true);
  }

  function openEditModal(notice) {
    setEditingId(notice.id);
    setForm({
      category: notice.category,
      audience: notice.audience,
      title: notice.title,
      description: notice.description,
      postedBy: notice.postedBy,
      date: notice.date,
    });
    setShowModal(true);
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (editingId) {
      setNotices((previous) =>
        previous.map((notice) =>
          notice.id === editingId
            ? { ...notice, ...form }
            : notice
        )
      );
    } else {
      setNotices((previous) => [
        { ...form, id: Date.now() },
        ...previous,
      ]);
    }

    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  function deleteNotice(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this notice?"
    );

    if (confirmed) {
      setNotices((previous) =>
        previous.filter((notice) => notice.id !== id)
      );
    }
  }

  return (
    <div className="notices-page">
      <div className="notices-heading">
        <div>
          <h1>Notice Board</h1>
          <p>{notices.length} notices published</p>
        </div>

        <button className="post-notice-btn" onClick={openAddModal}>
          <span>＋</span> Post Notice
        </button>
      </div>

      <div className="notice-filter-card">
        <div className="notice-filter-label">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 4h18l-7 8v6l-4 2v-8L3 4Z" />
          </svg>
          <span>Filter:</span>
        </div>

        <div className="notice-filter-options">
          {categories.map((category) => (
            <button
              key={category}
              className={
                activeCategory === category ? "selected" : ""
              }
              onClick={() => setActiveCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      <div className="notice-list">
        {filteredNotices.map((notice) => (
          <div className="notice-card" key={notice.id}>
            <div className="notice-card-top">
              <div className="notice-tags">
                <span
                  className={`notice-category-tag ${notice.category.toLowerCase()}`}
                >
                  {notice.category}
                </span>

                {notice.audience && (
                  <span className="notice-audience-tag">
                    {notice.audience}
                  </span>
                )}
              </div>

              <div className="notice-actions">
                <button
                  title="View Notice"
                  onClick={() => setViewNotice(notice)}
                >
                  <NoticeIcon type="view" />
                </button>

                <button
                  title="Edit Notice"
                  onClick={() => openEditModal(notice)}
                >
                  <NoticeIcon type="edit" />
                </button>

                <button
                  title="Delete Notice"
                  onClick={() => deleteNotice(notice.id)}
                >
                  <NoticeIcon type="delete" />
                </button>
              </div>
            </div>

            <h3>{notice.title}</h3>

            <p className="notice-description">
              {notice.description}
            </p>

            <div className="notice-meta">
              <span>
                Posted by: <strong>{notice.postedBy}</strong>
              </span>
              <time>{notice.date}</time>
            </div>
          </div>
        ))}

        {filteredNotices.length === 0 && (
          <div className="notice-empty">
            No notices found in this category.
          </div>
        )}
      </div>

      {showModal && (
        <div
          className="notice-modal-overlay"
          onClick={() => setShowModal(false)}
        >
          <div
            className="notice-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="notice-modal-heading">
              <h2>{editingId ? "Edit Notice" : "Post Notice"}</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Notice Category
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                >
                  {categories
                    .filter((category) => category !== "All")
                    .map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Audience
                <select
                  value={form.audience}
                  onChange={(e) =>
                    setForm({ ...form, audience: e.target.value })
                  }
                >
                  <option value="Students">Students</option>
                  <option value="Faculty">Faculty</option>
                  <option value="All">Everyone</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </label>

              <label className="notice-full-field">
                Notice Title
                <input
                  required
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder="Enter notice title"
                />
              </label>

              <label className="notice-full-field">
                Description
                <textarea
                  required
                  rows="5"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Write notice details..."
                />
              </label>

              <label>
                Posted By
                <input
                  required
                  value={form.postedBy}
                  onChange={(e) =>
                    setForm({ ...form, postedBy: e.target.value })
                  }
                />
              </label>

              <label>
                Publish Date
                <input
                  required
                  type="date"
                  value={form.date}
                  onChange={(e) =>
                    setForm({ ...form, date: e.target.value })
                  }
                />
              </label>

              <div className="notice-modal-actions">
                <button
                  type="button"
                  className="notice-cancel-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="notice-save-btn">
                  {editingId ? "Save Changes" : "Publish Notice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewNotice && (
        <div
          className="notice-modal-overlay"
          onClick={() => setViewNotice(null)}
        >
          <div
            className="notice-view-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="notice-modal-heading">
              <h2>Notice Details</h2>
              <button
                type="button"
                onClick={() => setViewNotice(null)}
              >
                ×
              </button>
            </div>

            <div className="notice-tags notice-view-tags">
              <span
                className={`notice-category-tag ${viewNotice.category.toLowerCase()}`}
              >
                {viewNotice.category}
              </span>
              {viewNotice.audience && (
                <span className="notice-audience-tag">
                  {viewNotice.audience}
                </span>
              )}
            </div>

            <h3>{viewNotice.title}</h3>
            <p>{viewNotice.description}</p>

            <div className="notice-view-meta">
              <span>Posted by: <strong>{viewNotice.postedBy}</strong></span>
              <time>{viewNotice.date}</time>
            </div>

            <button
              className="notice-view-close"
              onClick={() => setViewNotice(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Notices;
