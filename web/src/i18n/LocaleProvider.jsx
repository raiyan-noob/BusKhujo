"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import en from "./en.json";
import bn from "./bn.json";
import { LOCALES } from "../lib/constants.js";

const DICTIONARIES = { en, bn };
const STORAGE_KEY = "buskhujo_locale";

const LocaleContext = createContext(null);

function resolveKey(dict, path) {
  const parts = String(path || "").split(".");
  let current = dict;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = current[part];
    } else {
      return undefined;
    }
  }
  return typeof current === "string" ? current : undefined;
}

/**
 * Provides active locale (`en` | `bn`), persistent storage, and `t(key)` lookup.
 */
export function LocaleProvider({ children, initialLocale = LOCALES.EN }) {
  const safeInitial = initialLocale === LOCALES.BN ? LOCALES.BN : LOCALES.EN;
  const [locale, setLocaleState] = useState(safeInitial);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === LOCALES.EN || saved === LOCALES.BN) {
        setLocaleState(saved);
        document.documentElement.lang = saved;
      } else {
        document.documentElement.lang = safeInitial;
      }
    } catch {
      // Ignore storage access errors in restricted browser contexts
    }
  }, [safeInitial]);

  const setLocale = useCallback((nextLocale) => {
    const normalized = nextLocale === LOCALES.BN ? LOCALES.BN : LOCALES.EN;
    setLocaleState(normalized);
    try {
      window.localStorage.setItem(STORAGE_KEY, normalized);
      document.documentElement.lang = normalized;
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === LOCALES.EN ? LOCALES.BN : LOCALES.EN);
  }, [locale, setLocale]);

  const t = useCallback(
    (key) => {
      const activeDict = DICTIONARIES[locale] || en;
      return resolveKey(activeDict, key) ?? resolveKey(en, key) ?? key;
    },
    [locale]
  );

  const value = useMemo(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, setLocale, toggleLocale, t]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used inside a LocaleProvider");
  }
  return ctx;
}
