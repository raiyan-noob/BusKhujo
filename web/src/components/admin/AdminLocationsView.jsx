"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Admin Standardized Bangladesh Intercity Hub Manager (/admin/locations).
 */
export function AdminLocationsView({ initialLocations = null }) {
  const { t } = useLocale();
  const [locations, setLocations] = useState(initialLocations || []);
  const [loading, setLoading] = useState(initialLocations === null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    slug: "",
    nameEn: "",
    nameBn: "",
    divisionEn: "",
    divisionBn: "",
  });

  const loadLocations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.get("/api/v1/admin/locations");
      setLocations(res.locations || []);
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (initialLocations === null) {
      loadLocations();
    }
  }, [initialLocations, loadLocations]);

  async function handleAddLocation(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await apiClient.post("/api/v1/admin/locations", {
        slug: form.slug.trim().toLowerCase(),
        nameEn: form.nameEn.trim(),
        nameBn: form.nameBn.trim(),
        divisionEn: form.divisionEn.trim(),
        divisionBn: form.divisionBn.trim(),
        isActive: true,
      });
      setForm({ slug: "", nameEn: "", nameBn: "", divisionEn: "", divisionBn: "" });
      await loadLocations();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(loc) {
    setError("");
    try {
      await apiClient.patch(`/api/v1/admin/locations/${loc.id}`, {
        isActive: !loc.isActive,
      });
      await loadLocations();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold">{t("admin.locationsTitle")}</h2>

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.addLocation")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddLocation} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="loc-slug">{t("admin.slug")}</Label>
              <Input
                id="loc-slug"
                required
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="loc-name-en">{t("admin.nameEn")}</Label>
              <Input
                id="loc-name-en"
                required
                value={form.nameEn}
                onChange={(e) => setForm((f) => ({ ...f, nameEn: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="loc-name-bn">{t("admin.nameBn")}</Label>
              <Input
                id="loc-name-bn"
                required
                value={form.nameBn}
                onChange={(e) => setForm((f) => ({ ...f, nameBn: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="loc-div-en">{t("admin.divisionEn")}</Label>
              <Input
                id="loc-div-en"
                required
                value={form.divisionEn}
                onChange={(e) => setForm((f) => ({ ...f, divisionEn: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="loc-div-bn">{t("admin.divisionBn")}</Label>
              <Input
                id="loc-div-bn"
                required
                value={form.divisionBn}
                onChange={(e) => setForm((f) => ({ ...f, divisionBn: e.target.value }))}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={submitting} className="w-full">
                {t("admin.addLocation")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <PortalContentSkeleton variant="table" count={6} label={t("common.loading")} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {locations.map((loc) => (
            <Card key={loc.id}>
              <CardContent className="flex items-center justify-between gap-2 pt-5">
                <div>
                  <p className="font-semibold">
                    {loc.nameEn} / {loc.nameBn}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {loc.divisionEn} • <span className="font-mono">{loc.slug}</span>
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge variant={loc.isActive ? "success" : "secondary"}>
                    {loc.isActive ? t("admin.active") : t("admin.inactive")}
                  </Badge>
                  <Button size="sm" variant="outline" onClick={() => handleToggleActive(loc)}>
                    {loc.isActive ? t("admin.deactivate") : t("admin.activate")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
