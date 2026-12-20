import { useEffect, useRef, useState } from "react";
import "./Notices.css";

const emptyForm = {
  title: "",
  message: "",
};

async function readApiResponse(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(`Request failed (HTTP ${response.status}).`);
    }
    throw new Error("The server returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      data?.error ||
        data?.message ||
        `Request failed (HTTP ${response.status}).`
    );
  }

  return data;
}

function mapNotice(notice) {
  if (
    !notice ||
    !Number.isInteger(notice.id) ||
    notice.id <= 0 ||
    typeof notice.title !== "string" ||
    typeof notice.message !== "string" ||
    typeof notice.created_by !== "string" ||
    typeof notice.created_at !== "string" ||
    Number.isNaN(Date.parse(notice.created_at)) ||
    typeof notice.updated_at !== "string" ||
    Number.isNaN(Date.parse(notice.updated_at))
  ) {
    throw new Error("The server returned an invalid notice.");
  }

  return {
    id: notice.id,
    title: notice.title,
    message: notice.message,
    postedBy: notice.created_by,
    createdAt: notice.created_at,
    updatedAt: notice.updated_at,
  };
}

function formatDateTime(value) {
  return new Date(value).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("csrftoken="));

  return csrfCookie
    ? decodeURIComponent(csrfCookie.slice("csrftoken=".length))
    : "";
}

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
  const [notices, setNotices] = useState([]);
  const [totalNotices, setTotalNotices] = useState(0);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [viewNoticeId, setViewNoticeId] = useState(null);
  const [noticeDetails, setNoticeDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [detailsRetry, setDetailsRetry] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const activeRequestId = ++requestId.current;
    const query = search.trim();
    const endpoint = query
      ? `/admin/notices/search/?${new URLSearchParams({ search: query })}`
      : "/admin/notices/";

    setIsLoading(true);
    setLoadError("");

    async function loadNotices() {
      try {
        const response = await fetch(endpoint, {
          credentials: "include",
          signal: controller.signal,
        });
        const data = await readApiResponse(response);
        if (
          !data ||
          data.success !== true ||
          !Array.isArray(data.notices) ||
          !Number.isInteger(data.total_notices) ||
          data.total_notices < 0
        ) {
          throw new Error("The server returned an invalid notice list.");
        }

        const mappedNotices = data.notices.map(mapNotice);
        if (activeRequestId === requestId.current) {
          setNotices(mappedNotices);
          setTotalNotices(data.total_notices);
        }
      } catch (error) {
        if (
          error.name !== "AbortError" &&
          activeRequestId === requestId.current
        ) {
          setLoadError(error.message || "Unable to load notices.");
        }
      } finally {
        if (activeRequestId === requestId.current) {
          setIsLoading(false);
        }
      }
    }

    const timeout = window.setTimeout(loadNotices, query ? 300 : 0);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
      if (activeRequestId === requestId.current) {
        requestId.current += 1;
      }
    };
  }, [search, refreshKey]);

  useEffect(() => {
    if (viewNoticeId === null) {
      return undefined;
    }

    const controller = new AbortController();
    setDetailsLoading(true);
    setDetailsError("");
    setNoticeDetails(null);

    async function loadNoticeDetails() {
      try {
        const response = await fetch(
          `/admin/notices/${viewNoticeId}/`,
          {
            credentials: "include",
            signal: controller.signal,
          }
        );
        const data = await readApiResponse(response);
        if (!data || data.success !== true) {
          throw new Error("The server returned invalid notice details.");
        }

        const notice = mapNotice(data.notice);
        if (!controller.signal.aborted) {
          setNoticeDetails(notice);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setDetailsError(error.message || "Unable to load notice details.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setDetailsLoading(false);
        }
      }
    }

    loadNoticeDetails();
    return () => controller.abort();
  }, [viewNoticeId, detailsRetry]);

  function openAddModal() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setFormError("");
    setShowModal(true);
  }

  function openEditModal(notice) {
    setEditingId(notice.id);
    setForm({
      title: notice.title,
      message: notice.message,
    });
    setFormError("");
    setShowModal(true);
  }

  function closeFormModal() {
    if (!isSaving) {
      setShowModal(false);
      setEditingId(null);
      setFormError("");
    }
  }

  function updateForm(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    const title = form.title.trim();
    const message = form.message.trim();
    if (!title || !message) {
      setFormError("Title and message are required.");
      return;
    }
    if (title.length > 200) {
      setFormError("Title must be 200 characters or fewer.");
      return;
    }

    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setFormError("Security token unavailable. Refresh the page and try again.");
      return;
    }

    setFormError("");
    setIsSaving(true);
    try {
      const response = await fetch(
        editingId
          ? `/admin/notices/${editingId}/update/`
          : "/admin/notices/create/",
        {
          method: editingId ? "PUT" : "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken,
          },
          body: JSON.stringify({ title, message }),
        }
      );
      const data = await readApiResponse(response);
      if (data?.success !== true || !data.notice) {
        throw new Error(data?.error || "Unable to save notice.");
      }

      setShowModal(false);
      setEditingId(null);
      setRefreshKey((previous) => previous + 1);
    } catch (error) {
      setFormError(error.message || "Unable to save notice.");
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteNotice(notice) {
    if (deletingId !== null) {
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this notice?"
    );
    if (!confirmed) {
      return;
    }

    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setActionError(
        "Security token unavailable. Refresh the page and try again."
      );
      return;
    }

    setDeletingId(notice.id);
    setActionError("");
    try {
      const response = await fetch(
        `/admin/notices/${notice.id}/delete/`,
        {
          method: "DELETE",
          credentials: "include",
          headers: { "X-CSRFToken": csrfToken },
        }
      );
      const data = await readApiResponse(response);
      if (data?.success !== true) {
        throw new Error(data?.error || "Unable to delete notice.");
      }

      setRefreshKey((previous) => previous + 1);
    } catch (error) {
      setActionError(error.message || "Unable to delete notice.");
    } finally {
      setDeletingId(null);
    }
  }

  function closeDetails() {
    setViewNoticeId(null);
    setNoticeDetails(null);
    setDetailsError("");
  }

  return (
    <div className="notices-page">
      <div className="notices-heading">
        <div>
          <h1>Notice Board</h1>
          <p>{totalNotices} notices</p>
        </div>

        <button className="post-notice-btn" onClick={openAddModal}>
          <span>＋</span> Post Notice
        </button>
      </div>

      <div className="notice-filter-card">
        <div className="notice-filter-label">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>
          <label htmlFor="notice-search">Search notices:</label>
        </div>

        <input
          id="notice-search"
          className="notice-search-input"
          type="search"
          placeholder="Search by title or message..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {actionError && (
        <div className="notice-error" role="alert">
          {actionError}
        </div>
      )}

      <div className="notice-list" aria-live="polite">
        {isLoading ? (
          <div className="notice-empty">Loading notices...</div>
        ) : loadError ? (
          <div className="notice-empty notice-error-state" role="alert">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => setRefreshKey((previous) => previous + 1)}
            >
              Retry
            </button>
          </div>
        ) : notices.length === 0 ? (
          <div className="notice-empty">
            {search.trim()
              ? "No notices match your search."
              : "No notices have been published."}
          </div>
        ) : (
          notices.map((notice) => (
            <div className="notice-card" key={notice.id}>
              <div className="notice-card-top">
                <div className="notice-actions">
                  <button
                    type="button"
                    title="View Notice"
                    aria-label={`View ${notice.title}`}
                    onClick={() => {
                      setDetailsError("");
                      setNoticeDetails(null);
                      setViewNoticeId(notice.id);
                    }}
                    disabled={deletingId === notice.id}
                  >
                    <NoticeIcon type="view" />
                  </button>

                  <button
                    type="button"
                    title="Edit Notice"
                    aria-label={`Edit ${notice.title}`}
                    onClick={() => openEditModal(notice)}
                    disabled={deletingId === notice.id}
                  >
                    <NoticeIcon type="edit" />
                  </button>

                  <button
                    type="button"
                    title={deletingId === notice.id ? "Deleting" : "Delete Notice"}
                    aria-label={`Delete ${notice.title}`}
                    onClick={() => deleteNotice(notice)}
                    disabled={deletingId !== null}
                  >
                    <NoticeIcon type="delete" />
                  </button>
                </div>
              </div>

              <h3>{notice.title}</h3>

              <p className="notice-description">{notice.message}</p>

              <div className="notice-meta">
                <span>
                  Posted by: <strong>{notice.postedBy}</strong>
                </span>
                <time dateTime={notice.createdAt}>
                  {formatDateTime(notice.createdAt)}
                </time>
              </div>
            </div>
          ))
        )}
      </div>

      {showModal && (
        <div className="notice-modal-overlay" onClick={closeFormModal}>
          <div
            className="notice-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notice-form-title"
          >
            <div className="notice-modal-heading">
              <h2 id="notice-form-title">
                {editingId ? "Edit Notice" : "Post Notice"}
              </h2>
              <button
                type="button"
                onClick={closeFormModal}
                disabled={isSaving}
                aria-label="Close notice form"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label className="notice-full-field">
                Notice Title
                <input
                  required
                  maxLength="200"
                  value={form.title}
                  onChange={(event) => updateForm("title", event.target.value)}
                  placeholder="Enter notice title"
                  disabled={isSaving}
                />
              </label>

              <label className="notice-full-field">
                Message
                <textarea
                  required
                  rows="5"
                  value={form.message}
                  onChange={(event) =>
                    updateForm("message", event.target.value)
                  }
                  placeholder="Write notice details..."
                  disabled={isSaving}
                />
              </label>

              {formError && (
                <div className="notice-modal-error" role="alert">
                  {formError}
                </div>
              )}

              <div className="notice-modal-actions">
                <button
                  type="button"
                  className="notice-cancel-btn"
                  onClick={closeFormModal}
                  disabled={isSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="notice-save-btn"
                  disabled={isSaving}
                >
                  {isSaving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Publish Notice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewNoticeId !== null && (
        <div className="notice-modal-overlay" onClick={closeDetails}>
          <div
            className="notice-view-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notice-details-title"
          >
            <div className="notice-modal-heading">
              <h2 id="notice-details-title">Notice Details</h2>
              <button
                type="button"
                onClick={closeDetails}
                aria-label="Close notice details"
              >
                ×
              </button>
            </div>

            {detailsLoading ? (
              <p className="notice-detail-status" aria-live="polite">
                Loading notice details...
              </p>
            ) : detailsError ? (
              <div className="notice-modal-error" role="alert">
                <span>{detailsError}</span>
                <button
                  type="button"
                  onClick={() => setDetailsRetry((previous) => previous + 1)}
                >
                  Retry
                </button>
              </div>
            ) : (
              noticeDetails && (
                <>
                  <h3>{noticeDetails.title}</h3>
                  <p className="notice-details-message">
                    {noticeDetails.message}
                  </p>

                  <div className="notice-view-meta">
                    <span>
                      Posted by: <strong>{noticeDetails.postedBy}</strong>
                    </span>
                    <span>
                      Created:{" "}
                      <time dateTime={noticeDetails.createdAt}>
                        {formatDateTime(noticeDetails.createdAt)}
                      </time>
                    </span>
                    <span>
                      Updated:{" "}
                      <time dateTime={noticeDetails.updatedAt}>
                        {formatDateTime(noticeDetails.updatedAt)}
                      </time>
                    </span>
                  </div>
                </>
              )
            )}

            <button
              type="button"
              className="notice-view-close"
              onClick={closeDetails}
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
