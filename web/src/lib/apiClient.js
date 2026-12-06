/**
 * Structured API error thrown by apiClient on non-2xx responses.
 */
export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {{ status: number, code?: string, details?: unknown, requestId?: string | null }} options
   */
  constructor(message, { status, code = "API_ERROR", details = undefined, requestId = null }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

/**
 * Performs a same-origin JSON request through Next.js rewrites (`credentials: "include"`).
 *
 * @param {string} path
 * @param {{ method?: string, body?: unknown, headers?: Record<string, string>, signal?: AbortSignal }} [options]
 */
export async function apiRequest(path, { method = "GET", body, headers = {}, signal } = {}) {
  const init = {
    method,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...headers,
    },
    signal,
  };

  if (body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  const res = await fetch(path, init);
  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const errObj = payload?.error || payload || {};
    throw new ApiError(errObj.message || `Request failed (${res.status})`, {
      status: res.status,
      code: errObj.code || "API_ERROR",
      details: errObj.details,
      requestId: errObj.requestId || null,
    });
  }

  return payload;
}

export const apiClient = {
  get: (path, options) => apiRequest(path, { ...options, method: "GET" }),
  post: (path, body, options) => apiRequest(path, { ...options, method: "POST", body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: "PATCH", body }),
  delete: (path, options) => apiRequest(path, { ...options, method: "DELETE" }),
};
