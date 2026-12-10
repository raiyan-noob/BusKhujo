"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Admin Bookings Search & `EXPIRED_PAYMENT_CONFLICT` Manual Refunds Queue (`TASK-021` / `TC-042`).
 */
export function AdminBookingsView({ initialBookings = null, initialConflicts = null }) {
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState("CONFLICTS");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [bookings, setBookings] = useState(initialBookings || []);
  const [conflicts, setConflicts] = useState(initialConflicts || []);
  const [loading, setLoading] = useState(!initialBookings && !initialConflicts);
  const [error, setError] = useState("");

  const [resolvingRefund, setResolvingRefund] = useState(null);
  const [resolutionRef, setResolutionRef] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [resolutionStatus, setResolutionStatus] = useState("COMPLETED");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (statusFilter) params.set("status", statusFilter);
    const qs = params.toString();

    try {
      const [bRes, cRes] = await Promise.all([
        apiClient.get(`/api/v1/admin/bookings${qs ? `?${qs}` : ""}`),
        apiClient.get("/api/v1/admin/conflicts"),
      ]);
      setBookings(bRes.bookings || []);
      setConflicts(cRes.conflicts || []);
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, t]);

  useEffect(() => {
    if (initialBookings !== null || initialConflicts !== null) return;
    loadData();
  }, [initialBookings, initialConflicts, loadData]);

  async function handleSearchSubmit(event) {
    event.preventDefault();
    await loadData();
  }

  async function handleResolveSubmit(event) {
    event.preventDefault();
    if (!resolvingRefund) return;
    setSubmitting(true);
    setError("");
    try {
      await apiClient.patch(`/api/v1/admin/refunds/${resolvingRefund.id}/resolve`, {
        status: resolutionStatus,
        resolutionRef: resolutionRef.trim(),
        resolutionNotes: resolutionNotes.trim() || null,
      });
      setResolvingRefund(null);
      setResolutionRef("");
      setResolutionNotes("");
      await loadData();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold">{t("adminOversight.bookingsTitle")}</h2>

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        items={[
          {
            value: "CONFLICTS",
            label: `${t("adminOversight.tabConflicts")} (${conflicts.length})`,
          },
          {
            value: "BOOKINGS",
            label: `${t("adminOversight.tabBookings")} (${bookings.length})`,
          },
        ]}
      />

      {activeTab === "CONFLICTS" ? (
        <div className="space-y-3">
          {loading ? (
            <PortalContentSkeleton variant="table" count={4} label={t("common.loading")} />
          ) : conflicts.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-[var(--text-secondary)]">
                {t("adminOversight.noConflicts")}
              </CardContent>
            </Card>
          ) : (
            conflicts.map((item) => (
              <Card key={item.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={item.status === "COMPLETED" ? "success" : "warning"}>
                        {item.status}
                      </Badge>
                      <Badge variant="outline">{item.reason}</Badge>
                      <span className="font-mono text-xs text-[var(--text-secondary)]">
                        {item.payment?.transactionRef || item.bookingId}
                      </span>
                    </div>
                    <p className="text-sm font-semibold">
                      {item.booking?.contactName || ""} •{" "}
                      <span className="font-mono">{item.booking?.contactPhone || ""}</span>
                    </p>
                    {item.resolutionRef ? (
                      <p className="text-xs text-[var(--status-success)]">
                        Ref: {item.resolutionRef}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-3">
                    <BdtPrice
                      amount={item.amountBdt}
                      className="text-lg font-bold text-[var(--brand-primary)]"
                    />
                    {item.status === "PENDING" || item.status === "PROCESSING" ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          setResolvingRefund(item);
                          setResolutionRef("");
                          setResolutionNotes("");
                          setResolutionStatus("COMPLETED");
                        }}
                      >
                        {t("adminOversight.resolveCta")}
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <form onSubmit={handleSearchSubmit} className="grid gap-3 sm:grid-cols-[1fr_200px_auto]">
            <Input
              placeholder={t("adminOversight.searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="CONFIRMED">CONFIRMED</option>
              <option value="PENDING_PAYMENT">PENDING_PAYMENT</option>
              <option value="EXPIRED_PAYMENT_CONFLICT">EXPIRED_PAYMENT_CONFLICT</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="FAILED">FAILED</option>
            </Select>
            <Button type="submit">{t("adminOversight.searchCta")}</Button>
          </form>

          {loading ? (
            <PortalContentSkeleton variant="table" count={4} label={t("common.loading")} />
          ) : bookings.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              {t("adminOversight.noBookings")}
            </p>
          ) : (
            <div className="space-y-3">
              {bookings.map((b) => (
                <Card key={b.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[var(--brand-primary)]">
                          {b.pnrCode || b.id.slice(-8)}
                        </span>
                        <Badge
                          variant={
                            b.status === "CONFIRMED"
                              ? "success"
                              : b.status === "EXPIRED_PAYMENT_CONFLICT"
                                ? "danger"
                                : "outline"
                          }
                        >
                          {b.status}
                        </Badge>
                      </div>
                      <p className="text-sm">
                        {b.contactName} ({b.contactPhone}) • {(b.tripSnapshot?.seatCodes || []).join(", ")}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        <DhakaDateTime value={b.createdAt} />
                      </p>
                    </div>
                    <BdtPrice amount={b.totalAmountBdt} className="text-base font-bold" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <Dialog
        open={Boolean(resolvingRefund)}
        onOpenChange={(open) => !open && setResolvingRefund(null)}
        title={t("adminOversight.resolveCta")}
        closeLabel={t("nav.close")}
      >
        <form onSubmit={handleResolveSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="refund-status">Resolution Status</Label>
            <Select
              id="refund-status"
              value={resolutionStatus}
              onChange={(e) => setResolutionStatus(e.target.value)}
            >
              <option value="COMPLETED">{t("adminOversight.markCompleted")}</option>
              <option value="REJECTED">{t("adminOversight.markRejected")}</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="refund-ref">{t("adminOversight.resolutionRef")}</Label>
            <Input
              id="refund-ref"
              required
              minLength={2}
              value={resolutionRef}
              onChange={(e) => setResolutionRef(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="refund-notes">{t("adminOversight.resolutionNotes")}</Label>
            <Input
              id="refund-notes"
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setResolvingRefund(null)}>
              {t("nav.close")}
            </Button>
            <Button type="submit" disabled={submitting}>
              {t("adminOversight.resolveCta")}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
