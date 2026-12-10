"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/LocaleProvider";
import { authClient } from "@/lib/authClient";
import { sanitizeRedirectPath } from "@/lib/validators";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FadeInUp } from "@/components/ui/motion";
import { GoogleSignInSection } from "@/components/auth/GoogleSignInButton";

/**
 * Reusable sign-in form with open-redirect protection (THREAT-01 / TC-045).
 */
export function LoginForm({ rawRedirect = "/", onSuccessRedirect, onAfterLogin }) {
  const { t } = useLocale();
  const safeRedirect = sanitizeRedirectPath(rawRedirect, "/");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const signInRes = await authClient.signInWithEmail({ email: email.trim(), password });
      let resolvedUser = signInRes?.user || null;
      if (typeof onAfterLogin === "function") {
        const refreshed = await onAfterLogin();
        if (refreshed) resolvedUser = refreshed;
      }
      if (typeof onSuccessRedirect === "function") {
        let target = safeRedirect;
        if (safeRedirect === "/" && resolvedUser?.role === "ADMIN") {
          target = "/admin";
        } else if (safeRedirect === "/" && resolvedUser?.role === "OPERATOR") {
          target = "/operator";
        }
        onSuccessRedirect(target);
      }
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSubmitting(false);
    }
  }

  const registerHref =
    safeRedirect !== "/"
      ? `/auth/register?redirect=${encodeURIComponent(safeRedirect)}`
      : "/auth/register";

  return (
    <FadeInUp>
      <Card className="mx-auto w-full max-w-md shadow-sm">
        <CardHeader>
        <CardTitle>{t("auth.loginTitle")}</CardTitle>
        <CardDescription>{t("auth.loginSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <Alert variant="danger">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <GoogleSignInSection
          callbackURL={safeRedirect}
          errorCallbackURL="/auth/login"
          disabled={submitting}
          onError={setError}
        />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="login-email">{t("auth.email")}</Label>
            <Input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password">{t("auth.password")}</Label>
            <Input
              id="login-password"
              type="password"
              required
              minLength={8}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? t("auth.signingIn") : t("auth.signInCta")}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
          {t("auth.noAccount")}{" "}
          <Link href={registerHref} className="font-semibold text-[var(--brand-primary)] hover:underline">
            {t("auth.createOne")}
          </Link>
        </p>
      </CardContent>
      </Card>
    </FadeInUp>
  );
}
