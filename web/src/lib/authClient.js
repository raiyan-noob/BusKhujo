import { apiClient, ApiError } from "./apiClient.js";
import { auth as betterAuthClient } from "./auth-client.js";

function unwrapBetterAuthResult(result, fallbackMessage) {
  if (result?.error) {
    throw new ApiError(result.error.message || fallbackMessage, {
      status: result.error.status || 400,
      code: result.error.code || "AUTH_ERROR",
      details: result.error,
    });
  }
  return result?.data ?? result;
}

/**
 * Application auth wrapper powered by `better-auth/react` (`auth-client.js`)
 * plus custom `/api/v1/operators/apply` onboarding helpers.
 */
export const authClient = {
  async signInWithEmail({ email, password }) {
    const res = await betterAuthClient.signIn.email({ email, password });
    return unwrapBetterAuthResult(res, "Sign in failed");
  },

  async signInWithGoogle({ callbackURL = "/", errorCallbackURL = "/auth/login" } = {}) {
    const res = await betterAuthClient.signIn.social({
      provider: "google",
      callbackURL,
      errorCallbackURL,
    });
    if (res?.error) {
      const status = res.error.status || 400;
      const code = res.error.code || "AUTH_ERROR";
      const message =
        status === 404 || /provider not found/i.test(res.error.message || "")
          ? "Google sign-in is not configured on this server yet (set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in server/.env)."
          : res.error.message || "Google sign in failed";
      throw new ApiError(message, {
        status,
        code,
        details: res.error,
      });
    }
    return res?.data ?? res;
  },

  async signUpWithEmail({ name, email, password, phone, preferredLocale = "en" }) {
    const res = await betterAuthClient.signUp.email({
      name,
      email,
      password,
      phone,
      preferredLocale,
    });
    return unwrapBetterAuthResult(res, "Registration failed");
  },

  async signOut() {
    const res = await betterAuthClient.signOut();
    return unwrapBetterAuthResult(res, "Sign out failed");
  },

  async getSession() {
    try {
      const res = await betterAuthClient.getSession();
      if (res?.error) {
        if (res.error.status === 401) return null;
        throw new ApiError(res.error.message || "Failed to fetch session", {
          status: res.error.status || 500,
          code: res.error.code || "SESSION_ERROR",
        });
      }
      return res?.data ?? null;
    } catch (err) {
      if (err?.status === 401) return null;
      throw err;
    }
  },

  async applyAsOperator({ nameEn, nameBn, contactPhone, tradeLicenseNo }) {
    return apiClient.post("/api/v1/operators/apply", {
      nameEn,
      ...(nameBn ? { nameBn } : {}),
      contactPhone,
      ...(tradeLicenseNo ? { tradeLicenseNo } : {}),
    });
  },
};
