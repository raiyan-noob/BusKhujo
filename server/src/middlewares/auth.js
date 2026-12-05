import { ObjectId } from "mongodb";
import { fromNodeHeaders } from "better-auth/node";
import { AppError } from "./errorHandler.js";
import { ROLES } from "../config/constants.js";

function buildOwnerIdCandidates(userId) {
  const candidates = [String(userId)];
  if (typeof userId === "string" && /^[a-fA-F0-9]{24}$/.test(userId)) {
    candidates.push(new ObjectId(userId));
  }
  return candidates;
}

/**
 * Builds Express authentication and RBAC middlewares backed by BetterAuth & MongoDB.
 *
 * @param {{ auth: ReturnType<import("../auth/betterAuth.js").createAuth>, db: import("mongodb").Db }} deps
 */
export function createAuthMiddlewares({ auth, db }) {
  async function requireAuth(req, _res, next) {
    try {
      const sessionResult = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (!sessionResult?.user) {
        throw new AppError("Authentication required", {
          statusCode: 401,
          code: "UNAUTHORIZED",
        });
      }

      if (sessionResult.user.status === "SUSPENDED") {
        throw new AppError("Your account has been suspended", {
          statusCode: 403,
          code: "ACCOUNT_SUSPENDED",
        });
      }

      req.authSession = sessionResult.session;
      req.user = sessionResult.user;
      next();
    } catch (err) {
      next(err);
    }
  }

  function requireRole(...allowedRoles) {
    const allowedSet = new Set(allowedRoles);
    return function roleGuard(req, _res, next) {
      if (!req.user) {
        return next(
          new AppError("Authentication required", {
            statusCode: 401,
            code: "UNAUTHORIZED",
          })
        );
      }
      if (!allowedSet.has(req.user.role)) {
        return next(
          new AppError("You do not have permission to access this resource", {
            statusCode: 403,
            code: "FORBIDDEN",
          })
        );
      }
      return next();
    };
  }

  async function requireApprovedOperator(req, _res, next) {
    try {
      if (!req.user) {
        throw new AppError("Authentication required", {
          statusCode: 401,
          code: "UNAUTHORIZED",
        });
      }

      if (req.user.role !== ROLES.OPERATOR) {
        throw new AppError("Approved operator role required", {
          statusCode: 403,
          code: "FORBIDDEN",
        });
      }

      const ownerCandidates = buildOwnerIdCandidates(req.user.id);
      const operator = await db.collection("operators").findOne({
        ownerUserId: { $in: ownerCandidates },
      });

      if (!operator || operator.approvalStatus !== "APPROVED") {
        throw new AppError("Your operator account is not approved for this action", {
          statusCode: 403,
          code: "OPERATOR_NOT_APPROVED",
        });
      }

      req.operator = operator;
      next();
    } catch (err) {
      next(err);
    }
  }

  return {
    requireAuth,
    requireRole,
    requireApprovedOperator,
  };
}
