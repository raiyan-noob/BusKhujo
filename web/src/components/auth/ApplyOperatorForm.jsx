"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/LocaleProvider";
import { authClient } from "@/lib/authClient";
import { normalizeBdPhone } from "@/lib/validators";
import { BdPhoneInput } from "@/components/domain/BdPhoneInput";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Operator onboarding application form (requires signed-in user; submits to POST /api/v1/operators/apply).
 */
export function ApplyOperatorForm({ user, isLoading = false }) {
  const { t } = useLocale();
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [phoneRaw, setPhoneRaw] = useState(user?.phone || "");
  const [tradeLicenseNo, setTradeLicenseNo] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (isLoading) {
    return (
      <Card className="mx-auto w-full max-w-lg">
        <CardContent className="py-10 text-center text-sm text-[var(--text-secondary)]">
          {t("common.loading")}
        </CardContent>
      </Card>
    );
  }

  if (!user) {
    return (
      <Card className="mx-auto w-full max-w-lg">
        <CardHeader>
          <CardTitle>{t("operatorApply.title")}</CardTitle>
          <CardDescription>{t("operatorApply.signInRequired")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/auth/login?redirect=%2Fauth%2Fapply-operator">
            <Button className="w-full">{t("operatorApply.signInToApply")}</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const normalizedPhone = normalizeBdPhone(phoneRaw);
    if (!normalizedPhone) {
      setError(t("auth.invalidPhone"));
      return;
    }

    setSubmitting(true);
    try {
      await authClient.applyAsOperator({
        nameEn: nameEn.trim(),
        nameBn: nameBn.trim() || undefined,
        contactPhone: normalizedPhone,
        tradeLicenseNo: tradeLicenseNo.trim() || undefined,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-lg">
      <CardHeader>
        <CardTitle>{t("operatorApply.title")}</CardTitle>
        <CardDescription>{t("operatorApply.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        {submitted ? (
          <Alert variant="success">
            <AlertTitle>{t("operatorApply.successTitle")}</AlertTitle>
            <AlertDescription>{t("operatorApply.successBody")}</AlertDescription>
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <Alert variant="danger">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="op-name-en">{t("operatorApply.companyNameEn")}</Label>
              <Input
                id="op-name-en"
                required
                minLength={2}
                placeholder={t("operatorApply.companyNameEnPlaceholder")}
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="op-name-bn">{t("operatorApply.companyNameBn")}</Label>
              <Input
                id="op-name-bn"
                placeholder={t("operatorApply.companyNameBnPlaceholder")}
                value={nameBn}
                onChange={(e) => setNameBn(e.target.value)}
              />
            </div>

            <BdPhoneInput
              id="op-phone"
              required
              value={phoneRaw}
              onValueChange={({ raw }) => setPhoneRaw(raw)}
            />

            <div className="space-y-1.5">
              <Label htmlFor="op-license">{t("operatorApply.tradeLicenseNo")}</Label>
              <Input
                id="op-license"
                placeholder={t("operatorApply.tradeLicensePlaceholder")}
                value={tradeLicenseNo}
                onChange={(e) => setTradeLicenseNo(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? t("operatorApply.submitting") : t("operatorApply.submit")}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
