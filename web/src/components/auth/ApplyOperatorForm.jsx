"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/LocaleProvider";
import { apiClient } from "@/lib/apiClient";
import { authClient } from "@/lib/authClient";
import { normalizeBdPhone } from "@/lib/validators";
import { BdPhoneInput } from "@/components/domain/BdPhoneInput";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BusLoadingIndicator } from "@/components/ui/loading";

/**
 * Operator onboarding application form (requires signed-in user; submits to POST /api/v1/operators/apply).
 */
export function ApplyOperatorForm({ user, isLoading = false, initialOperator = undefined }) {
  const { t } = useLocale();
  const [existingOperator, setExistingOperator] = useState(
    initialOperator === undefined ? null : initialOperator
  );
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [phoneRaw, setPhoneRaw] = useState(user?.phone || "");
  const [tradeLicenseNo, setTradeLicenseNo] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user?.phone && !phoneRaw) {
      setPhoneRaw(user.phone);
    }
  }, [user?.phone, phoneRaw]);

  useEffect(() => {
    if (initialOperator !== undefined || !user) return;
    let active = true;
    apiClient
      .get("/api/v1/operators/me")
      .then((res) => {
        if (active && res?.operator) {
          setExistingOperator(res.operator);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialOperator, user]);

  if (isLoading) {
    return (
      <Card className="mx-auto w-full max-w-lg">
        <CardContent className="py-6">
          <BusLoadingIndicator label={t("common.loading")} compact />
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
        <CardContent className="space-y-3">
          <Link href="/auth/login?redirect=%2Fauth%2Fapply-operator" className="block">
            <Button className="w-full">{t("operatorApply.signInToApply")}</Button>
          </Link>
          <Link href="/auth/register?type=operator" className="block">
            <Button variant="outline" className="w-full">
              {t("operatorApply.registerAsOperator")}
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (existingOperator) {
    return (
      <Card className="mx-auto w-full max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span>{t("operatorApply.existingTitle")}</span>
            <Badge
              variant={
                existingOperator.approvalStatus === "APPROVED"
                  ? "success"
                  : existingOperator.approvalStatus === "SUSPENDED"
                    ? "danger"
                    : "warning"
              }
            >
              {t(`status.${existingOperator.approvalStatus}`)}
            </Badge>
          </CardTitle>
          <CardDescription>{t("operatorApply.existingBody")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="font-semibold text-[var(--text-primary)]">{existingOperator.nameEn}</p>
          <Link href="/operator" className="block">
            <Button className="w-full">{t("operatorApply.goToOperatorPortal")}</Button>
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
              label={t("operatorApply.contactPhone")}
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
