"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Bus, User } from "lucide-react";
import { useLocale } from "@/i18n/LocaleProvider";
import { authClient } from "@/lib/authClient";
import { normalizeBdPhone, sanitizeRedirectPath } from "@/lib/validators";
import { BdPhoneInput } from "@/components/domain/BdPhoneInput";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FadeInUp } from "@/components/ui/motion";
import { GoogleSignInSection } from "@/components/auth/GoogleSignInButton";

/**
 * Unified Registration Form allowing sign-up as Customer (Passenger) or Bus Operator.
 * Server BetterAuth creates accounts safely as PASSENGER; Bus Operator applications
 * immediately submit a PENDING company profile via POST /api/v1/operators/apply.
 */
export function RegisterForm({
  rawRedirect = "/",
  initialAccountType = "PASSENGER",
  onSuccessRedirect,
  onAfterRegister,
}) {
  const { locale, t } = useLocale();
  const safeRedirect = sanitizeRedirectPath(rawRedirect, "/");

  const [accountType, setAccountType] = useState(
    initialAccountType === "OPERATOR" ? "OPERATOR" : "PASSENGER"
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneRaw, setPhoneRaw] = useState("");
  const [password, setPassword] = useState("");

  // Bus Operator company fields
  const [companyNameEn, setCompanyNameEn] = useState("");
  const [companyNameBn, setCompanyNameBn] = useState("");
  const [operatorPhoneRaw, setOperatorPhoneRaw] = useState("");
  const [tradeLicenseNo, setTradeLicenseNo] = useState("");

  const [accountCreated, setAccountCreated] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isOperatorSignup = accountType === "OPERATOR";

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const normalizedPhone = normalizeBdPhone(phoneRaw);
    if (!normalizedPhone) {
      setError(t("auth.invalidPhone"));
      return;
    }

    if (!accountCreated && password.length < 8) {
      setError(t("auth.passwordTooShort"));
      return;
    }

    let normalizedOperatorPhone = normalizedPhone;
    if (isOperatorSignup) {
      if (companyNameEn.trim().length < 2) {
        setError(t("operatorApply.companyNameEn"));
        return;
      }
      if (operatorPhoneRaw.trim()) {
        const parsedOpPhone = normalizeBdPhone(operatorPhoneRaw);
        if (!parsedOpPhone) {
          setError(t("auth.invalidPhone"));
          return;
        }
        normalizedOperatorPhone = parsedOpPhone;
      }
    }

    setSubmitting(true);
    try {
      if (!accountCreated) {
        await authClient.signUpWithEmail({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: normalizedPhone,
          preferredLocale: locale,
        });
        setAccountCreated(true);
      }

      if (isOperatorSignup) {
        try {
          await authClient.applyAsOperator({
            nameEn: companyNameEn.trim(),
            nameBn: companyNameBn.trim() || undefined,
            contactPhone: normalizedOperatorPhone,
            tradeLicenseNo: tradeLicenseNo.trim() || undefined,
          });
        } catch (applyErr) {
          setError(applyErr?.message || t("auth.operatorApplyRetry"));
          return;
        }
      }

      if (typeof onAfterRegister === "function") {
        await onAfterRegister();
      }
      if (typeof onSuccessRedirect === "function") {
        const target =
          isOperatorSignup && safeRedirect === "/" ? "/operator" : safeRedirect;
        onSuccessRedirect(target);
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
    <FadeInUp>
      <Card className="mx-auto w-full max-w-lg shadow-sm">
        <CardHeader className="pb-4">
        <CardTitle>{t("auth.registerTitle")}</CardTitle>
        <CardDescription>{t("auth.registerSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2.5">
          <Label className="block text-sm font-semibold text-[var(--text-primary)]">
            {t("auth.accountTypeLabel")}
          </Label>
          <div
            role="tablist"
            aria-label={t("auth.accountTypeLabel")}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {[
              {
                value: "PASSENGER",
                label: t("auth.accountPassenger"),
                description: t("auth.accountPassengerDesc"),
                Icon: User,
              },
              {
                value: "OPERATOR",
                label: t("auth.accountOperator"),
                description: t("auth.accountOperatorDesc"),
                Icon: Bus,
              },
            ].map(({ value, label, description, Icon }) => {
              const selected = accountType === value;
              return (
                <motion.button
                  key={value}
                  type="button"
                  role="tab"
                  aria-label={label}
                  aria-selected={selected}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => {
                    setAccountType(value);
                    setError("");
                  }}
                  className={`flex cursor-pointer flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] ${
                    selected
                      ? "border-[var(--brand-primary)] bg-emerald-500/10 ring-2 ring-[var(--brand-primary)]/20 shadow-sm"
                      : "border-[var(--border-default)] bg-[var(--surface-muted)]/60 hover:border-[var(--brand-primary)]/50 hover:bg-[var(--surface-card)]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                        selected
                          ? "bg-[var(--brand-primary)] text-white"
                          : "bg-[var(--surface-card)] text-[var(--text-secondary)] border border-[var(--border-default)]"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{label}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {description}
                  </p>
                </motion.button>
              );
            })}
          </div>
        </div>

        <GoogleSignInSection
          callbackURL={isOperatorSignup ? "/auth/apply-operator" : safeRedirect}
          errorCallbackURL="/auth/register"
          disabled={submitting || accountCreated}
          onError={setError}
        />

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
              disabled={accountCreated}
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
              disabled={accountCreated}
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
              disabled={accountCreated}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs text-[var(--text-secondary)]">{t("auth.passwordHint")}</p>
          </div>

          <AnimatePresence initial={false}>
            {isOperatorSignup ? (
              <motion.div
                key="operator-fields"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5"
              >
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {t("auth.operatorSignupNote")}
                </p>

                <div className="space-y-1.5">
                  <Label htmlFor="register-op-name-en">{t("operatorApply.companyNameEn")}</Label>
                  <Input
                    id="register-op-name-en"
                    required
                    minLength={2}
                    placeholder={t("operatorApply.companyNameEnPlaceholder")}
                    value={companyNameEn}
                    onChange={(e) => setCompanyNameEn(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="register-op-name-bn">{t("operatorApply.companyNameBn")}</Label>
                  <Input
                    id="register-op-name-bn"
                    placeholder={t("operatorApply.companyNameBnPlaceholder")}
                    value={companyNameBn}
                    onChange={(e) => setCompanyNameBn(e.target.value)}
                  />
                </div>

                <BdPhoneInput
                  id="register-op-phone"
                  label={t("operatorApply.contactPhone")}
                  value={operatorPhoneRaw}
                  onValueChange={({ raw }) => setOperatorPhoneRaw(raw)}
                />

                <div className="space-y-1.5">
                  <Label htmlFor="register-op-license">{t("operatorApply.tradeLicenseNo")}</Label>
                  <Input
                    id="register-op-license"
                    placeholder={t("operatorApply.tradeLicensePlaceholder")}
                    value={tradeLicenseNo}
                    onChange={(e) => setTradeLicenseNo(e.target.value)}
                  />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting
              ? isOperatorSignup
                ? t("auth.operatorRegistering")
                : t("auth.registering")
              : isOperatorSignup
                ? t("auth.operatorRegisterButton")
                : t("auth.registerCta")}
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
    </FadeInUp>
  );
}
