/**
 * Structured operational errors and sanitized Express error-handling middleware.
 */

export class AppError extends Error {
  /**
   * @param {string} message
   * @param {{ statusCode?: number, code?: string, details?: unknown }} [options]
   */
  constructor(message, { statusCode = 500, code = "INTERNAL_ERROR", details = undefined } = {}) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    ok: false,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `Route ${req.method} ${req.originalUrl} not found`,
      requestId: req.requestId || null,
    },
  });
}

function redactLogMessage(message) {
  if (typeof message !== "string") return "Unexpected error";
  return message.replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, "$1***@");
}

/**
 * Creates a centralized error handler that strips internal DB/stack details outside development.
 *
 * @param {{ nodeEnv: string }} env
 */
export function createErrorHandler(env) {
  return function errorHandler(err, req, res, _next) {
    const isOperational = Boolean(err?.isOperational);
    const statusCode = isOperational && Number.isInteger(err.statusCode) ? err.statusCode : 500;
    const code = isOperational && err.code ? err.code : "INTERNAL_SERVER_ERROR";

    const isDev = env?.nodeEnv === "development";
    const safeMessage = isOperational
      ? err.message
      : isDev
        ? err?.message || "Unexpected server error"
        : "An unexpected internal error occurred";

    // Log operational or internal summary while redacting embedded connection credentials
    if (statusCode >= 500 && env?.nodeEnv !== "test") {
      console.error(
        `[${req.requestId || "no-req-id"}] ${code}:`,
        redactLogMessage(err?.message || String(err))
      );
    }

    const payload = {
      ok: false,
      error: {
        code,
        message: safeMessage,
        requestId: req.requestId || null,
      },
    };

    if (isOperational && err.details !== undefined) {
      payload.error.details = err.details;
    } else if (isDev && !isOperational && err?.stack) {
      payload.error.stack = err.stack;
    }

    res.status(statusCode).json(payload);
  };
}
