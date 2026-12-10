"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAuth } from "@/components/domain/AuthProvider";
import { apiClient } from "@/lib/apiClient";
import { AppShell } from "@/components/domain/AppShell";
import { BdtPrice } from "@/components/domain/BdtPrice";
import { BdPhoneInput } from "@/components/domain/BdPhoneInput";
import { DhakaDateTime } from "@/components/domain/DhakaDateTime";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Passenger `My Bookings` & Profile Dashboard (`TASK-018`, zero self-cancellation per `BR-006`).
 */
export function PassengerDashboardView({ initialBookings = null }) {
  const { locale, setLocale, t } = useLocale();
  const { user, operatorProfile, isLoading: authLoading, refreshSession } = useAuth();
  const router = useRouter();

  const [bookings, setBookings] = useState(Array.isArray(initialBookings) ? initialBookings : []);
  const [loading, setLoading] = useState(!Array.isArray(initialBookings));
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("CONFIRMED");

  const [profileName, setProfileName] = useState(user?.name || "");
  const [profilePhoneRaw, setProfilePhoneRaw] = useState(user?.phone || "");
  const [profilePhoneNormalized, setProfilePhoneNormalized] = useState(user?.phone || null);
  const [profileLocale, setProfileLocale] = useState(user?.preferredLocale || locale);
  const [profileMsg, setProfileMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (user) {
      setProfileName(user.name || "");
      setProfilePhoneRaw(user.phone || "");
      setProfilePhoneNormalized(user.phone || null);
      setProfileLocale(user.preferredLocale || locale);
    }
  }, [user, locale]);

  useEffect(() => {
    if (Array.isArray(initialBookings)) return;
    if (authLoading) return;
    if (!user) {
      router.replace("/auth/login?redirect=/dashboard");
      return;
    }
    if (user.role === "ADMIN") {
      router.replace("/admin");
      return;
    }
    if (user.role === "OPERATOR" || Boolean(operatorProfile)) {
      router.replace("/operator");
      return;
    }

    let active = true;
    setLoading(true);
    apiClient
      .get("/api/v1/bookings/my")
      .then((res) => {
        if (active) setBookings(Array.isArray(res?.bookings) ? res.bookings : []);
      })
      .catch((err) => {
        if (active) setError(err?.message || t("auth.genericError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialBookings, authLoading, user, operatorProfile, router, t]);

  async function handleSaveProfile(event) {
    event.preventDefault();
    setProfileMsg("");
    setError("");
    setSavingProfile(true);
    try {
      const payload = {
        name: profileName.trim(),
        preferredLocale: profileLocale,
      };
      if (profilePhoneNormalized) {
        payload.phone = profilePhoneNormalized;
      }
      await apiClient.patch("/api/v1/users/me", payload);
      setLocale(profileLocale);
      await refreshSession();
      setProfileMsg(t("dashboard.profileSaved"));
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSavingProfile(false);
    }
  }

  const confirmedList = bookings.filter((b) => b.status === "CONFIRMED");
  const pendingList = bookings.filter((b) => b.status === "PENDING_PAYMENT");
  const pastList = bookings.filter(
    (b) => b.status !== "CONFIRMED" && b.status !== "PENDING_PAYMENT"
  );

  const visibleList =
    activeTab === "CONFIRMED"
      ? confirmedList
      : activeTab === "PENDING"
        ? pendingList
        : pastList;

  function localizedRoute(snap) {
    const o = locale === "bn" ? snap?.originNameBn || snap?.originNameEn : snap?.originNameEn;
    const d =
      locale === "bn" ? snap?.destinationNameBn || snap?.destinationNameEn : snap?.destinationNameEn;
    return `${o || ""} → ${d || ""}`;
  }

  return (
    <AppShell>
      <section className="mx-auto max-w-[1000px] space-y-6 px-4 py-6 sm:py-8">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">{t("dashboard.title")}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{t("dashboard.subtitle")}</p>
        </div>

        {error ? (
          <Alert variant="danger">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          items={[
            { value: "CONFIRMED", label: `${t("dashboard.tabUpcoming")} (${confirmedList.length})` },
            { value: "PENDING", label: `${t("dashboard.tabPending")} (${pendingList.length})` },
            { value: "PAST", label: `${t("dashboard.tabPast")} (${pastList.length})` },
          ]}
        />

        {loading ? (
          <PortalContentSkeleton variant="cards" count={3} label={t("common.loading")} />
        ) : visibleList.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[var(--text-secondary)]">
              {t("dashboard.noBookings")}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {visibleList.map((booking) => (
              <Card key={booking.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {localizedRoute(booking.tripSnapshot)}
                      </span>
                      <Badge
                        variant={
                          booking.status === "CONFIRMED"
                            ? "success"
                            : booking.status === "PENDING_PAYMENT"
                              ? "warning"
                              : "outline"
                        }
                      >
                        {booking.status}
                      </Badge>
                      {booking.pnrCode ? (
                        <span className="font-mono text-xs font-bold text-[var(--brand-primary)]">
                          {booking.pnrCode}
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs text-[var(--text-secondary)]">
                      <DhakaDateTime value={booking.tripSnapshot?.departureAt} /> •{" "}
                      {t("bookingFlow.seatsLabel")}:{" "}
                      <span className="font-mono font-semibold">
                        {(booking.tripSnapshot?.seatCodes || []).join(", ")}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <BdtPrice
                      amount={booking.totalAmountBdt}
                      className="text-base font-bold text-[var(--brand-primary)]"
                    />
                    {booking.status === "CONFIRMED" ? (
                      <Link href={`/tickets/${booking.id}`}>
                        <Button size="sm">{t("dashboard.viewTicket")}</Button>
                      </Link>
                    ) : booking.status === "PENDING_PAYMENT" ? (
                      <Link href={`/checkout/${booking.id}`}>
                        <Button size="sm" variant="outline">
                          {t("dashboard.resumeCheckout")}
                        </Button>
                      </Link>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.profileTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="grid gap-4 sm:grid-cols-3 sm:items-end">
              {profileMsg ? (
                <Alert variant="info" className="sm:col-span-3">
                  <AlertDescription>{profileMsg}</AlertDescription>
                </Alert>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="prof-name">{t("tripDetail.contactName")}</Label>
                <Input
                  id="prof-name"
                  required
                  minLength={2}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <BdPhoneInput
                  id="prof-phone"
                  value={profilePhoneRaw}
                  onValueChange={({ raw, normalized }) => {
                    setProfilePhoneRaw(raw);
                    setProfilePhoneNormalized(normalized);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-locale">{t("nav.switchLanguage")}</Label>
                <div className="flex gap-2">
                  <Select
                    id="prof-locale"
                    value={profileLocale}
                    onChange={(e) => setProfileLocale(e.target.value)}
                  >
                    <option value="en">English (EN)</option>
                    <option value="bn">বাংলা (BN)</option>
                  </Select>
                  <Button type="submit" disabled={savingProfile}>
                    {t("dashboard.saveProfile")}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      </section>
    </AppShell>
  );
}
