import { AppError } from "./errorHandler.js";
import { tryNormalizeBdPhone } from "../utils/phone.js";
import { assertValidDateString } from "../utils/dhakaTime.js";
import { isValidObjectIdHex } from "../utils/regex.js";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively scans user-supplied JSON/query data for MongoDB `$` operators or prototype-pollution keys.
 *
 * @param {unknown} value
 * @param {string} [path]
 */
export function assertNoDangerousOperators(value, path = "input") {
  if (value === null || value === undefined || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoDangerousOperators(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (!isPlainObject(value)) {
    return;
  }

  for (const key of Object.keys(value)) {
    if (key.startsWith("$") || key.includes("[$") || FORBIDDEN_KEYS.has(key)) {
      throw new AppError(`Forbidden operator or key detected at ${path}.${key}`, {
        statusCode: 400,
        code: "INVALID_INPUT_OPERATOR",
        details: [{ path: `${path}.${key}`, message: "Forbidden key or operator" }],
      });
    }
    assertNoDangerousOperators(value[key], `${path}.${key}`);
  }
}

function makeFieldError(path, message) {
  return { path, message };
}

function handleOptional(value, { required = true, nullable = false, defaultValue = undefined }, path, errors) {
  if (value === undefined) {
    if (defaultValue !== undefined) return { done: true, value: defaultValue };
    if (required) {
      errors.push(makeFieldError(path, "Field is required"));
    }
    return { done: true, value: undefined };
  }
  if (value === null) {
    if (nullable) return { done: true, value: null };
    errors.push(makeFieldError(path, "Field cannot be null"));
    return { done: true, value: null };
  }
  return { done: false, value };
}

/**
 * Zero-dependency strict plain-JS field validator builders (`v`).
 */
export const v = {
  string({ required = true, nullable = false, defaultValue, trim = true, min = 0, max = 500, pattern, message } = {}) {
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable, defaultValue }, path, errors);
      if (opt.done) return opt.value;

      if (typeof raw !== "string") {
        errors.push(makeFieldError(path, "Expected a string"));
        return undefined;
      }
      const val = trim ? raw.trim() : raw;
      if (val.length < min) {
        errors.push(makeFieldError(path, message || `Must be at least ${min} characters`));
        return undefined;
      }
      if (val.length > max) {
        errors.push(makeFieldError(path, message || `Must not exceed ${max} characters`));
        return undefined;
      }
      if (pattern && !pattern.test(val)) {
        errors.push(makeFieldError(path, message || "Invalid format"));
        return undefined;
      }
      return val;
    };
  },

  email({ required = true, nullable = false, max = 255 } = {}) {
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable }, path, errors);
      if (opt.done) return opt.value;

      if (typeof raw !== "string") {
        errors.push(makeFieldError(path, "Expected an email string"));
        return undefined;
      }
      const val = raw.trim().toLowerCase();
      if (!val || val.length > max || !EMAIL_REGEX.test(val)) {
        errors.push(makeFieldError(path, "Invalid email address"));
        return undefined;
      }
      return val;
    };
  },

  bdPhone({ required = true, nullable = false } = {}) {
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable }, path, errors);
      if (opt.done) return opt.value;

      const normalized = tryNormalizeBdPhone(raw);
      if (!normalized) {
        errors.push(makeFieldError(path, "Invalid Bangladeshi mobile number (+8801[3-9]XXXXXXXX)"));
        return undefined;
      }
      return normalized;
    };
  },

  int({ required = true, nullable = false, defaultValue, min, max, coerce = false } = {}) {
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable, defaultValue }, path, errors);
      if (opt.done) return opt.value;

      let num = raw;
      if (coerce && typeof raw === "string" && raw.trim() !== "") {
        num = Number(raw.trim());
      }
      if (typeof num !== "number" || !Number.isInteger(num)) {
        errors.push(makeFieldError(path, "Expected an integer"));
        return undefined;
      }
      if (min !== undefined && num < min) {
        errors.push(makeFieldError(path, `Must be >= ${min}`));
        return undefined;
      }
      if (max !== undefined && num > max) {
        errors.push(makeFieldError(path, `Must be <= ${max}`));
        return undefined;
      }
      return num;
    };
  },

  boolean({ required = true, nullable = false, defaultValue, coerce = false } = {}) {
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable, defaultValue }, path, errors);
      if (opt.done) return opt.value;

      if (typeof raw === "boolean") return raw;
      if (coerce && (raw === "true" || raw === "false")) {
        return raw === "true";
      }
      errors.push(makeFieldError(path, "Expected a boolean"));
      return undefined;
    };
  },

  enum(allowedValues, { required = true, nullable = false, defaultValue } = {}) {
    const allowedSet = new Set(allowedValues);
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable, defaultValue }, path, errors);
      if (opt.done) return opt.value;

      if (typeof raw !== "string" || !allowedSet.has(raw)) {
        errors.push(
          makeFieldError(path, `Must be one of: ${Array.from(allowedSet).join(", ")}`)
        );
        return undefined;
      }
      return raw;
    };
  },

  objectId({ required = true, nullable = false } = {}) {
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable }, path, errors);
      if (opt.done) return opt.value;

      if (!isValidObjectIdHex(raw)) {
        errors.push(makeFieldError(path, "Must be a valid 24-character hex ObjectId"));
        return undefined;
      }
      return raw.trim();
    };
  },

  isoDate({ required = true, nullable = false } = {}) {
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable }, path, errors);
      if (opt.done) return opt.value;

      try {
        return assertValidDateString(raw);
      } catch (err) {
        errors.push(makeFieldError(path, err.message));
        return undefined;
      }
    };
  },

  array(itemValidator, { required = true, nullable = false, min = 0, max = 100, unique = false } = {}) {
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable }, path, errors);
      if (opt.done) return opt.value;

      if (!Array.isArray(raw)) {
        errors.push(makeFieldError(path, "Expected an array"));
        return undefined;
      }
      if (raw.length < min) {
        errors.push(makeFieldError(path, `Must contain at least ${min} item(s)`));
        return undefined;
      }
      if (raw.length > max) {
        errors.push(makeFieldError(path, `Must contain at most ${max} item(s)`));
        return undefined;
      }

      const out = [];
      for (let i = 0; i < raw.length; i += 1) {
        out.push(itemValidator(raw[i], `${path}[${i}]`, errors));
      }
      if (unique && new Set(out).size !== out.length) {
        errors.push(makeFieldError(path, "Array items must be unique"));
      }
      return out;
    };
  },

  /**
   * Strict object validator: only allowlisted fields are permitted; unknown keys fail validation.
   */
  object(shape, { required = true, nullable = false, allowUnknown = false } = {}) {
    const allowedKeys = new Set(Object.keys(shape));
    return (raw, path, errors) => {
      const opt = handleOptional(raw, { required, nullable }, path, errors);
      if (opt.done) return opt.value;

      if (!isPlainObject(raw)) {
        errors.push(makeFieldError(path, "Expected a JSON object"));
        return undefined;
      }

      if (!allowUnknown) {
        for (const key of Object.keys(raw)) {
          if (!allowedKeys.has(key)) {
            errors.push(makeFieldError(`${path}.${key}`, "Unknown or disallowed field"));
          }
        }
      }

      const out = {};
      for (const [key, fieldValidator] of Object.entries(shape)) {
        const parsed = fieldValidator(raw[key], `${path}.${key}`, errors);
        if (parsed !== undefined) {
          out[key] = parsed;
        }
      }
      return out;
    };
  },
};

/**
 * Validates raw data against a validator node and throws 400 AppError on any failure.
 *
 * @param {Function} validator
 * @param {unknown} rawData
 * @param {string} [rootName]
 */
export function validateWithSchema(validator, rawData, rootName = "body") {
  assertNoDangerousOperators(rawData, rootName);
  const errors = [];
  const parsed = validator(rawData, rootName, errors);
  if (errors.length > 0) {
    throw new AppError("Request validation failed", {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      details: errors,
    });
  }
  return parsed;
}

/**
 * Express middleware validating `params`, `query`, and `body` strictly into `req.validated`.
 * Keeps Express 5 `req.query` getter untouched.
 *
 * @param {{ params?: Function, query?: Function, body?: Function }} schemas
 */
export function validateRequest(schemas) {
  return function validationMiddleware(req, _res, next) {
    try {
      req.validated = req.validated || {};
      if (schemas.params) {
        req.validated.params = validateWithSchema(schemas.params, req.params, "params");
      }
      if (schemas.query) {
        req.validated.query = validateWithSchema(schemas.query, req.query, "query");
      }
      if (schemas.body) {
        req.validated.body = validateWithSchema(schemas.body, req.body ?? {}, "body");
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
