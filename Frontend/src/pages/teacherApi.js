const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("csrftoken="));

  if (!csrfCookie) {
    throw new Error("Security token unavailable. Refresh the page and try again.");
  }

  try {
    return decodeURIComponent(csrfCookie.slice("csrftoken=".length));
  } catch {
    throw new Error("Security token is invalid. Refresh the page and try again.");
  }
}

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
  const headers = { ...(options.headers || {}) };

  if (!SAFE_METHODS.has(method)) {
    headers["X-CSRFToken"] = getCsrfToken();
  }

  const response = await fetch(url, {
    ...options,
    credentials: "include",
    headers,
  });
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
