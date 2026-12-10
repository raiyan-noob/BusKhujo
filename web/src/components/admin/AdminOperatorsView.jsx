"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { normalizeBdPhone } from "@/lib/validators";
import { useLocale } from "@/i18n/LocaleProvider";
import { BdPhoneInput } from "@/components/domain/BdPhoneInput";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs } from "@/components/ui/tabs";
import { PortalContentSkeleton } from "@/components/ui/loading";

const STATUS_BADGE = {
  PENDING: "warning",
  APPROVED: "success",
  SUSPENDED: "danger",
};

/**
 * Admin Operator Verification & Direct Provisioning view (/admin/operators).
 */
export function AdminOperatorsView({ initialOperators = null }) {
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState("PENDING");
  const [operators, setOperators] = useState(initialOperators || []);
  const [loading, setLoading] = useState(initialOperators === null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [form, setForm] = useState({
    ownerName: "",
    ownerEmail: "",
    ownerPassword: "",
    nameEn: "",
    nameBn: "",
    contactPhone: "",
    tradeLicenseNo: "",
  });

  const loadOperators = useCallback(async (status) => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.get(`/api/v1/admin/operators?status=${encodeURIComponent(status)}`);
      setOperators(res.operators || []);
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (initialOperators === null) {
      loadOperators(activeTab);
    }
  }, [activeTab, initialOperators, loadOperators]);

  async function handleStatusAction(operatorId, action) {
    setBusyId(operatorId);
    setError("");
    try {
      await apiClient.patch(`/api/v1/admin/operators/${operatorId}/${action}`, {});
      await loadOperators(activeTab);
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    setCreateError("");
    const normalizedPhone = normalizeBdPhone(form.contactPhone);
    if (!normalizedPhone) {
      setCreateError(t("auth.invalidPhone"));
      return;
    }

    setCreating(true);
    try {
      await apiClient.post("/api/v1/admin/operators", {
        ownerName: form.ownerName.trim(),
        ownerEmail: form.ownerEmail.trim(),
        ownerPassword: form.ownerPassword,
        nameEn: form.nameEn.trim(),
        ...(form.nameBn.trim() ? { nameBn: form.nameBn.trim() } : {}),
        contactPhone: normalizedPhone,
        ...(form.tradeLicenseNo.trim() ? { tradeLicenseNo: form.tradeLicenseNo.trim() } : {}),
      });
      setCreateOpen(false);
      setForm({
        ownerName: "",
        ownerEmail: "",
        ownerPassword: "",
        nameEn: "",
        nameBn: "",
        contactPhone: "",
        tradeLicenseNo: "",
      });
      setActiveTab("APPROVED");
      await loadOperators("APPROVED");
    } catch (err) {
      setCreateError(err?.message || t("auth.genericError"));
    } finally {
      setCreating(false);
    }
  }

  const tabs = [
    { value: "PENDING", label: t("admin.tabPending") },
    { value: "APPROVED", label: t("admin.tabApproved") },
    { value: "SUSPENDED", label: t("admin.tabSuspended") },
  ];

  const visibleOperators = operators.filter((op) => op.approvalStatus === activeTab);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{t("admin.operatorsTitle")}</h2>
        <Button onClick={() => setCreateOpen(true)}>{t("admin.createOperator")}</Button>
      </div>

      <Tabs items={tabs} value={activeTab} onValueChange={setActiveTab} />

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <PortalContentSkeleton variant="cards" count={3} label={t("common.loading")} />
      ) : visibleOperators.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-[var(--text-secondary)]">
            {t("admin.noOperators")}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleOperators.map((op) => (
            <Card key={op.id}>
              <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{op.nameEn}</span>
                    {op.nameBn ? (
                      <span className="text-sm text-[var(--text-secondary)]">({op.nameBn})</span>
                    ) : null}
                    <Badge variant={STATUS_BADGE[op.approvalStatus] || "secondary"}>
                      {t(`status.${op.approvalStatus}`)}
                    </Badge>
                  </div>
                  <p className="text-xs font-mono text-[var(--text-secondary)]">
                    {op.contactPhone}
                    {op.tradeLicenseNo ? ` • ${op.tradeLicenseNo}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {op.approvalStatus !== "APPROVED" ? (
                    <Button
                      size="sm"
                      disabled={busyId === op.id}
                      onClick={() => handleStatusAction(op.id, "approve")}
                    >
                      {t("admin.approve")}
                    </Button>
                  ) : null}
                  {op.approvalStatus !== "SUSPENDED" ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busyId === op.id}
                      onClick={() => handleStatusAction(op.id, "suspend")}
                    >
                      {t("admin.suspend")}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={t("admin.createOperator")}
        closeLabel={t("nav.close")}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {createError ? (
            <Alert variant="danger">
              <AlertDescription>{createError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="adm-owner-name">{t("admin.ownerName")}</Label>
            <Input
              id="adm-owner-name"
              required
              minLength={2}
              value={form.ownerName}
              onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-owner-email">{t("admin.ownerEmail")}</Label>
            <Input
              id="adm-owner-email"
              type="email"
              required
              value={form.ownerEmail}
              onChange={(e) => setForm((f) => ({ ...f, ownerEmail: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-owner-pass">{t("admin.ownerPassword")}</Label>
            <Input
              id="adm-owner-pass"
              type="password"
              required
              minLength={8}
              value={form.ownerPassword}
              onChange={(e) => setForm((f) => ({ ...f, ownerPassword: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-op-en">{t("operatorApply.companyNameEn")}</Label>
            <Input
              id="adm-op-en"
              required
              minLength={2}
              value={form.nameEn}
              onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adm-op-bn">{t("operatorApply.companyNameBn")}</Label>
            <Input
              id="adm-op-bn"
              value={form.nameBn}
              onChange={(e) => setForm((f) => ({ ...f, nameBn: e.target.value }))}
            />
          </div>

          <BdPhoneInput
            id="adm-op-phone"
            required
            value={form.contactPhone}
            onValueChange={({ raw }) => setForm((f) => ({ ...f, contactPhone: raw }))}
          />

          <div className="space-y-1.5">
            <Label htmlFor="adm-op-license">{t("operatorApply.tradeLicenseNo")}</Label>
            <Input
              id="adm-op-license"
              value={form.tradeLicenseNo}
              onChange={(e) => setForm((f) => ({ ...f, tradeLicenseNo: e.target.value }))}
            />
          </div>

          <Button type="submit" disabled={creating} className="w-full">
            {creating ? t("operatorApply.submitting") : t("admin.createOperator")}
          </Button>
        </form>
      </Dialog>
    </div>
  );
}
