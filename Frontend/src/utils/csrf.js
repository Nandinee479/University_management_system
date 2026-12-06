const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function getCookie(name) {
  const cookie = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  if (!cookie) return "";
  const value = cookie.slice(name.length + 1);
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function getCsrfToken() {
  return getCookie("csrftoken");
}

export async function ensureCsrfToken() {
  let token = getCsrfToken();
  if (token) return token;
  // Prime CSRF cookie using an endpoint decorated with ensure_csrf_cookie.
  // GET is safe; endpoints may return 405 but the cookie is still set.
  await fetch("/login/", { method: "GET", credentials: "include" }).catch(() => {});
  token = getCsrfToken();
  return token;
}

export async function csrfFetch(url, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const headers = { ...(options.headers || {}) };
  if (!SAFE_METHODS.has(method)) {
    const token = (await ensureCsrfToken()) || getCsrfToken();
    if (!token) {
      throw new Error("Security token unavailable. Refresh the page and try again.");
    }
    headers["X-CSRFToken"] = token;
  }
  return fetch(url, {
    ...options,
    credentials: options.credentials ?? "include",
    headers,
  });
}
