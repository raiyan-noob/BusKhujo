import { APIError, betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { ROLES } from "./config/constants.js";
import { loadEnv } from "./config/env.js";
import { connectToDatabase } from "./db/client.js";
import { tryNormalizeBdPhone } from "./utils/phone.js";

/**
 * Creates a BetterAuth instance configured with the official MongoDB adapter.
 * Passes `{ client }` when available to enable MongoDB Replica Set transactions.
 *
 * @param {{
 *   db: import("mongodb").Db,
 *   client?: import("mongodb").MongoClient,
 *   env: ReturnType<import("./config/env.js").loadEnv>,
 * }} options
 */
export function createAuth({ db, client = undefined, env }) {
  const trustedOrigins = Array.from(
    new Set([...(env.corsOrigins || []), env.betterAuthUrl].filter(Boolean))
  );

  return betterAuth({
    database: client ? mongodbAdapter(db, { client }) : mongodbAdapter(db),
    secret: env.betterAuthSecret,
    baseURL: env.betterAuthUrl,
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    ...(env.googleClientId && env.googleClientSecret
      ? {
          socialProviders: {
            google: {
              clientId: env.googleClientId,
              clientSecret: env.googleClientSecret,
            },
          },
        }
      : {}),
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
          before: async (user, context) => {
            const hasRawPhone =
              typeof user.phone === "string" ? user.phone.trim().length > 0 : Boolean(user.phone);
            const isOAuthCallback =
              typeof context?.path === "string" &&
              (context.path.startsWith("/callback/") ||
                context.path.startsWith("/oauth2/callback/"));

            let normalizedPhone = null;
            if (hasRawPhone) {
              normalizedPhone = tryNormalizeBdPhone(user.phone);
              if (!normalizedPhone) {
                throw new APIError("BAD_REQUEST", {
                  message: "Valid Bangladeshi mobile number (+8801[3-9]XXXXXXXX) is required",
                });
              }
            } else if (!isOAuthCallback) {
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

let cachedAuthPromise = null;

/**
 * Lazy singleton `auth` helper backed by env configuration & MongoDB client.
 */
export async function getAuth() {
  if (!cachedAuthPromise) {
    cachedAuthPromise = (async () => {
      const env = loadEnv();
      const { client, db } = await connectToDatabase(env.mongodbUri);
      return createAuth({ db, client, env });
    })();
  }
  return cachedAuthPromise;
}
