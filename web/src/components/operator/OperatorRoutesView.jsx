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
import { Select } from "@/components/ui/select";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Operator Routes & Ordered Boarding/Dropping Stops Manager (/operator/routes).
 */
export function OperatorRoutesView() {
  const { locale, t } = useLocale();
  const [locations, setLocations] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [routeForm, setRouteForm] = useState({
    originLocationId: "",
    destinationLocationId: "",
    routeCode: "",
    distanceKm: "",
    estimatedDurationMins: "",
  });

  const [stopDrafts, setStopDrafts] = useState({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [locRes, routeRes] = await Promise.all([
        apiClient.get("/api/v1/locations"),
        apiClient.get("/api/v1/operator/routes"),
      ]);
      const locs = locRes.locations || [];
      setLocations(locs);
      setRoutes(routeRes.routes || []);
      setRouteForm((prev) => ({
        ...prev,
        originLocationId: prev.originLocationId || locs[0]?.id || "",
        destinationLocationId: prev.destinationLocationId || locs[1]?.id || locs[0]?.id || "",
      }));
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateRoute(event) {
    event.preventDefault();
    setError("");
    if (routeForm.originLocationId === routeForm.destinationLocationId) {
      setError(t("routes.sameEndpointError"));
      return;
    }

    setSaving(true);
    try {
      await apiClient.post("/api/v1/operator/routes", {
        originLocationId: routeForm.originLocationId,
        destinationLocationId: routeForm.destinationLocationId,
        routeCode: routeForm.routeCode.trim(),
        ...(routeForm.distanceKm ? { distanceKm: Number(routeForm.distanceKm) } : {}),
        ...(routeForm.estimatedDurationMins
          ? { estimatedDurationMins: Number(routeForm.estimatedDurationMins) }
          : {}),
      });
      setRouteForm((f) => ({ ...f, routeCode: "", distanceKm: "", estimatedDurationMins: "" }));
      await loadData();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSaving(false);
    }
  }

  async function handleAddStop(routeId, event) {
    event.preventDefault();
    setError("");
    const draft = stopDrafts[routeId] || {
      nameEn: "",
      nameBn: "",
      stopType: "BOARDING",
      stopOrder: 1,
      offsetMinutes: 0,
    };

    try {
      await apiClient.post(`/api/v1/operator/routes/${routeId}/stops`, {
        nameEn: draft.nameEn.trim(),
        ...(draft.nameBn?.trim() ? { nameBn: draft.nameBn.trim() } : {}),
        stopType: draft.stopType,
        stopOrder: Number(draft.stopOrder),
        offsetMinutes: Number(draft.offsetMinutes || 0),
      });
      setStopDrafts((prev) => ({ ...prev, [routeId]: undefined }));
      await loadData();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    }
  }

  async function handleDeleteStop(routeId, stopId) {
    setError("");
    try {
      await apiClient.delete(`/api/v1/operator/routes/${routeId}/stops/${stopId}`);
      await loadData();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    }
  }

  const locMap = new Map(locations.map((l) => [l.id, l]));

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold">{t("routes.title")}</h2>

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("routes.createTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateRoute} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="route-origin">{t("routes.origin")}</Label>
              <Select
                id="route-origin"
                value={routeForm.originLocationId}
                onChange={(e) => setRouteForm((f) => ({ ...f, originLocationId: e.target.value }))}
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {locale === "bn" ? l.nameBn : l.nameEn}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="route-dest">{t("routes.destination")}</Label>
              <Select
                id="route-dest"
                value={routeForm.destinationLocationId}
                onChange={(e) =>
                  setRouteForm((f) => ({ ...f, destinationLocationId: e.target.value }))
                }
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {locale === "bn" ? l.nameBn : l.nameEn}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="route-code">{t("routes.routeCode")}</Label>
              <Input
                id="route-code"
                required
                value={routeForm.routeCode}
                onChange={(e) => setRouteForm((f) => ({ ...f, routeCode: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="route-dist">{t("routes.distanceKm")}</Label>
              <Input
                id="route-dist"
                type="number"
                min={1}
                value={routeForm.distanceKm}
                onChange={(e) => setRouteForm((f) => ({ ...f, distanceKm: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="route-dur">{t("routes.durationMins")}</Label>
              <Input
                id="route-dur"
                type="number"
                min={10}
                value={routeForm.estimatedDurationMins}
                onChange={(e) =>
                  setRouteForm((f) => ({ ...f, estimatedDurationMins: e.target.value }))
                }
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={saving} className="w-full">
                {t("routes.saveRoute")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <PortalContentSkeleton variant="cards" count={3} label={t("common.loading")} />
      ) : routes.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{t("routes.noRoutes")}</p>
      ) : (
        <div className="space-y-4">
          {routes.map((route) => {
            const origin = locMap.get(route.originLocationId);
            const dest = locMap.get(route.destinationLocationId);
            const nextOrder = (route.stops?.at(-1)?.stopOrder || 0) + 1;
            const draft = stopDrafts[route.id] || {
              nameEn: "",
              nameBn: "",
              stopType: "BOARDING",
              stopOrder: nextOrder,
              offsetMinutes: 0,
            };

            return (
              <Card key={route.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>
                      {origin ? (locale === "bn" ? origin.nameBn : origin.nameEn) : ""} →{" "}
                      {dest ? (locale === "bn" ? dest.nameBn : dest.nameEn) : ""}
                    </CardTitle>
                    <Badge className="font-mono">{route.routeCode}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                      {t("routes.stopsTitle")}
                    </p>
                    {(route.stops || []).map((stop) => (
                      <div
                        key={stop.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold">#{stop.stopOrder}</span>
                          <Badge variant="secondary">{stop.stopType}</Badge>
                          <span className="font-medium">
                            {locale === "bn" && stop.nameBn ? stop.nameBn : stop.nameEn}
                          </span>
                          <span className="text-xs text-[var(--text-secondary)]">
                            +{stop.offsetMinutes}m
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteStop(route.id, stop.id)}
                        >
                          {t("routes.deleteStop")}
                        </Button>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => handleAddStop(route.id, e)}
                    className="grid gap-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-900/60 sm:grid-cols-6"
                  >
                    <Input
                      required
                      placeholder={t("routes.stopNameEn")}
                      value={draft.nameEn}
                      onChange={(e) =>
                        setStopDrafts((p) => ({
                          ...p,
                          [route.id]: { ...draft, nameEn: e.target.value },
                        }))
                      }
                      className="sm:col-span-2"
                    />
                    <Input
                      placeholder={t("routes.stopNameBn")}
                      value={draft.nameBn}
                      onChange={(e) =>
                        setStopDrafts((p) => ({
                          ...p,
                          [route.id]: { ...draft, nameBn: e.target.value },
                        }))
                      }
                    />
                    <Select
                      value={draft.stopType}
                      onChange={(e) =>
                        setStopDrafts((p) => ({
                          ...p,
                          [route.id]: { ...draft, stopType: e.target.value },
                        }))
                      }
                    >
                      <option value="BOARDING">BOARDING</option>
                      <option value="DROPPING">DROPPING</option>
                      <option value="BOTH">BOTH</option>
                    </Select>
                    <Input
                      type="number"
                      min={1}
                      placeholder={t("routes.stopOrder")}
                      value={draft.stopOrder}
                      onChange={(e) =>
                        setStopDrafts((p) => ({
                          ...p,
                          [route.id]: { ...draft, stopOrder: e.target.value },
                        }))
                      }
                    />
                    <Button type="submit" size="sm" className="h-11">
                      {t("routes.addStop")}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
