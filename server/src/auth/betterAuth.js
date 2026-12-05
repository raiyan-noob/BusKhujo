import { APIError, betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { ROLES } from "../config/constants.js";
import { tryNormalizeBdPhone } from "../utils/phone.js";

/**
 * Creates a BetterAuth instance sharing the application's MongoDB Db pool.
 *
 * @param {{ db: import("mongodb").Db, env: ReturnType<import("../config/env.js").loadEnv> }} options
 */
export function createAuth({ db, env }) {
  return betterAuth({
    database: mongodbAdapter(db),
    secret: env.betterAuthSecret,
    baseURL: env.betterAuthUrl,
    trustedOrigins: env.corsOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    user: {
      modelName: "users",
      additionalFields: {
        phone: {
          type: "string",
          required: false,
          input: true,
        },
        role: {
          type: "string",
          required: false,
          defaultValue: ROLES.PASSENGER,
          input: false, // Server-controlled; never accept role from public signup (THREAT-02)
        },
        preferredLocale: {
          type: "string",
          required: false,
          defaultValue: "en",
          input: true,
        },
        status: {
          type: "string",
          required: false,
          defaultValue: "ACTIVE",
          input: false,
        },
      },
    },
    advanced: {
      useSecureCookies: env.nodeEnv === "production",
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: env.nodeEnv === "production",
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const normalizedPhone = tryNormalizeBdPhone(user.phone);
            if (!normalizedPhone) {
              throw new APIError("BAD_REQUEST", {
                message: "Valid Bangladeshi mobile number (+8801[3-9]XXXXXXXX) is required",
              });
            }

            const preferredLocale = user.preferredLocale === "bn" ? "bn" : "en";

            return {
              data: {
                ...user,
                phone: normalizedPhone,
                role: ROLES.PASSENGER,
                preferredLocale,
                status: "ACTIVE",
              },
            };
          },
        },
      },
    },
  });
}
