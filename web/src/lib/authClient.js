import { apiClient, apiRequest } from "./apiClient.js";

/**
 * BetterAuth & Operator Onboarding client calling same-origin `/api/auth/*` and `/api/v1/*`.
 */
export const authClient = {
  async signInWithEmail({ email, password }) {
    return apiRequest("/api/auth/sign-in/email", {
      method: "POST",
      body: { email, password },
    });
  },

  async signUpWithEmail({ name, email, password, phone, preferredLocale = "en" }) {
    return apiRequest("/api/auth/sign-up/email", {
      method: "POST",
      body: { name, email, password, phone, preferredLocale },
    });
  },

  async signOut() {
    return apiRequest("/api/auth/sign-out", {
      method: "POST",
      body: {},
    });
  },

  async getSession() {
    try {
      return await apiRequest("/api/auth/get-session", { method: "GET" });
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
