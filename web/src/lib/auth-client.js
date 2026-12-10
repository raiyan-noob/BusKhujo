import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";

function resolveBaseUrl() {
  if (typeof window !== "undefined" && window.location?.origin?.startsWith("http")) {
    return window.location.origin;
  }
  return "http://localhost:3000";
}

/**
 * Official BetterAuth React client (`auth-client.js`) targeting same-origin Next.js proxy (`/api/auth/*`).
 */
export const auth = createAuthClient({
  baseURL: resolveBaseUrl(),
  fetchOptions: {
    credentials: "include",
  },
  plugins: [
    inferAdditionalFields({
      user: {
        phone: { type: "string", required: false },
        role: { type: "string", required: false },
        preferredLocale: { type: "string", required: false },
        status: { type: "string", required: false },
      },
    }),
  ],
});

export const { signIn, signUp, signOut, getSession, useSession } = auth;
