import { ensureCsrfToken } from "../utils/csrf.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function getResponseExcerpt(responseText, contentType) {
  if (!responseText.trim()) {
    return "";
  }

  if (
    contentType.toLowerCase().includes("html") ||
    /^\s*</.test(responseText)
  ) {
    if (typeof DOMParser !== "undefined") {
      return new DOMParser()
        .parseFromString(responseText, "text/html")
        .body.textContent.replace(/\s+/g, " ").trim().slice(0, 240);
    }

    return responseText
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 240);
  }

  return responseText.replace(/\s+/g, " ").trim().slice(0, 240);
}

export async function fetchTeacherApi(
  url,
  options = {},
  fallbackMessage = "Teacher API request failed"
) {
  const method = (options.method || "GET").toUpperCase();
  const responseType = options.responseType;
  const fetchOptions = { ...options };
  delete fetchOptions.responseType;
  const headers = { ...(options.headers || {}) };

  if (!SAFE_METHODS.has(method)) {
    headers["X-CSRFToken"] = await ensureCsrfToken();
  }

  const response = await fetch(url, {
    ...fetchOptions,
    credentials: "include",
    headers,
  });

  if (responseType === "blob") {
    if (!response.ok) {
      const responseText = await response.text();
      let data = {};
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        // Keep the caller's fallback when the server returns a non-JSON error.
      }
      const status = `HTTP ${response.status}${
        response.statusText ? ` ${response.statusText}` : ""
      }`;
      const backendError =
        data && typeof data === "object" ? data.error || data.message : null;
      throw new Error(`${backendError || fallbackMessage} (${status})`);
    }

    const disposition = response.headers.get("content-disposition") || "";
    const filenameMatch = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i);
    return {
      blob: await response.blob(),
      filename: filenameMatch?.[1] || "assignment-submission",
    };
  }

  const responseText = await response.text();
  const status = `HTTP ${response.status}${
    response.statusText ? ` ${response.statusText}` : ""
  }`;

  let data = {};
  if (responseText.trim()) {
    try {
      data = JSON.parse(responseText);
    } catch {
      const contentType = response.headers.get("content-type") || "";
      const excerpt = getResponseExcerpt(responseText, contentType);
      throw new Error(
        `Expected a JSON response but received ${
          contentType || "non-JSON content"
        } (${status})${excerpt ? `: ${excerpt}` : ""}`
      );
    }
  }

  const backendError =
    data && typeof data === "object" ? data.error : null;
  if (!response.ok || backendError) {
    const message =
      backendError ||
      (data && typeof data === "object" && data.message) ||
      fallbackMessage;
    throw new Error(`${message} (${status})`);
  }

  return data;
}
