"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/LocaleProvider";
import { authClient } from "@/lib/authClient";
import { normalizeBdPhone, sanitizeRedirectPath } from "@/lib/validators";
import { BdPhoneInput } from "@/components/domain/BdPhoneInput";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Passenger registration form enforcing mandatory Bangladeshi mobile normalization.
 */
export function RegisterForm({ rawRedirect = "/", onSuccessRedirect, onAfterRegister }) {
  const { locale, t } = useLocale();
  const safeRedirect = sanitizeRedirectPath(rawRedirect, "/");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneRaw, setPhoneRaw] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const normalizedPhone = normalizeBdPhone(phoneRaw);
    if (!normalizedPhone) {
      setError(t("auth.invalidPhone"));
      return;
    }

    if (password.length < 8) {
      setError(t("auth.passwordTooShort"));
      return;
    }

    setSubmitting(true);
    try {
      await authClient.signUpWithEmail({
        name: name.trim(),
        email: email.trim(),
        password,
        phone: normalizedPhone,
        preferredLocale: locale,
      });
      if (typeof onAfterRegister === "function") {
        await onAfterRegister();
      }
      if (typeof onSuccessRedirect === "function") {
        onSuccessRedirect(safeRedirect);
      }
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSubmitting(false);
    }
  }

  const loginHref =
    safeRedirect !== "/"
      ? `/auth/login?redirect=${encodeURIComponent(safeRedirect)}`
      : "/auth/login";

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>{t("auth.registerTitle")}</CardTitle>
        <CardDescription>{t("auth.registerSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <Alert variant="danger">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="register-name">{t("auth.fullName")}</Label>
            <Input
              id="register-name"
              required
              minLength={2}
              autoComplete="name"
              placeholder={t("auth.fullNamePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="register-email">{t("auth.email")}</Label>
            <Input
              id="register-email"
              type="email"
              required
              autoComplete="email"
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <BdPhoneInput
            id="register-phone"
            required
            value={phoneRaw}
            onValueChange={({ raw }) => setPhoneRaw(raw)}
          />

          <div className="space-y-1.5">
            <Label htmlFor="register-password">{t("auth.password")}</Label>
            <Input
              id="register-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs text-[var(--text-secondary)]">{t("auth.passwordHint")}</p>
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? t("auth.registering") : t("auth.registerCta")}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
          {t("auth.alreadyHaveAccount")}{" "}
          <Link href={loginHref} className="font-semibold text-[var(--brand-primary)] hover:underline">
            {t("auth.signInHere")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
