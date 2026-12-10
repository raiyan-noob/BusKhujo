"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import { apiClient } from "@/lib/apiClient";
import { authClient } from "@/lib/authClient";

const AuthContext = createContext(null);

function navigateHomeOnSignOut() {
  if (typeof window !== "undefined" && !/jsdom/i.test(window.navigator?.userAgent || "")) {
    window.location.assign("/");
  }
}

export function AuthProvider({ children, onSignOutRedirect }) {
  const [user, setUser] = useState(null);
  const [operatorProfile, setOperatorProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const session = await authClient.getSession();
      const sessionUser = session?.user || null;
      setUser(sessionUser);

      if (sessionUser && (sessionUser.role === "OPERATOR" || sessionUser.role === "PASSENGER")) {
        try {
          const opRes = await apiClient.get("/api/v1/operators/me");
          setOperatorProfile(opRes?.operator || null);
        } catch {
          setOperatorProfile(null);
        }
      } else {
        setOperatorProfile(null);
      }

      return sessionUser;
    } catch {
      setUser(null);
      setOperatorProfile(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const signOut = useCallback(async () => {
    try {
      await authClient.signOut();
    } finally {
      setUser(null);
      setOperatorProfile(null);
      if (typeof onSignOutRedirect === "function") {
        onSignOutRedirect("/");
      } else {
        navigateHomeOnSignOut();
      }
    }
  }, [onSignOutRedirect]);

  const value = useMemo(
    () => ({ user, operatorProfile, isLoading, refreshSession, signOut }),
    [user, operatorProfile, isLoading, refreshSession, signOut]
  );

  return (
    <MotionConfig reducedMotion="user">
      <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    </MotionConfig>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
