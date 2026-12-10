"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { COACH_TYPES } from "@/lib/constants";
import { useLocale } from "@/i18n/LocaleProvider";
import { LayoutPreviewGrid } from "@/components/operator/LayoutPreviewGrid";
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
 * Operator Fleet & Seat Layout Builder (/operator/fleet).
 */
export function OperatorFleetView({ initialLayouts = null, initialBuses = null }) {
  const { locale, t } = useLocale();
  const [tab, setTab] = useState("layouts");
  const [layouts, setLayouts] = useState(initialLayouts || []);
  const [buses, setBuses] = useState(initialBuses || []);
  const [loading, setLoading] = useState(initialLayouts === null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [layoutForm, setLayoutForm] = useState({
    nameEn: "",
    nameBn: "",
    layoutType: "2x2",
    rows: 9,
    deckCount: 1,
  });

  const [busForm, setBusForm] = useState({
    seatLayoutId: initialLayouts?.[0]?.id || "",
    coachNumber: "",
    titleEn: "",
    titleBn: "",
    coachType: "AC",
  });

  const loadFleet = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [lRes, bRes] = await Promise.all([
        apiClient.get("/api/v1/operator/seat-layouts"),
        apiClient.get("/api/v1/operator/buses"),
      ]);
      const loadedLayouts = lRes.layouts || [];
      setLayouts(loadedLayouts);
      setBuses(bRes.buses || []);
      setBusForm((prev) => ({
        ...prev,
        seatLayoutId: prev.seatLayoutId || loadedLayouts[0]?.id || "",
      }));
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (initialLayouts === null && initialBuses === null) {
      loadFleet();
    }
  }, [initialBuses, initialLayouts, loadFleet]);

  async function handleCreateLayout(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await apiClient.post("/api/v1/operator/seat-layouts", {
        nameEn: layoutForm.nameEn.trim(),
        ...(layoutForm.nameBn.trim() ? { nameBn: layoutForm.nameBn.trim() } : {}),
        layoutType: layoutForm.layoutType,
        rows: Number(layoutForm.rows),
        deckCount: layoutForm.layoutType === "SLEEPER_2x1" ? Number(layoutForm.deckCount) : 1,
      });
      setLayoutForm({ nameEn: "", nameBn: "", layoutType: "2x2", rows: 9, deckCount: 1 });
      await loadFleet();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateBus(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await apiClient.post("/api/v1/operator/buses", {
        seatLayoutId: busForm.seatLayoutId,
        coachNumber: busForm.coachNumber.trim(),
        titleEn: busForm.titleEn.trim(),
        ...(busForm.titleBn.trim() ? { titleBn: busForm.titleBn.trim() } : {}),
        coachType: busForm.coachType,
      });
      setBusForm((f) => ({ ...f, coachNumber: "", titleEn: "", titleBn: "" }));
      await loadFleet();
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{t("fleet.title")}</h2>
        <Tabs
          value={tab}
          onValueChange={setTab}
          items={[
            { value: "layouts", label: `${t("fleet.tabLayouts")} (${layouts.length})` },
            { value: "buses", label: `${t("fleet.tabBuses")} (${buses.length})` },
          ]}
        />
      </div>

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {tab === "layouts" ? (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("fleet.createLayoutTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateLayout} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="layout-name-en">{t("fleet.layoutNameEn")}</Label>
                    <Input
                      id="layout-name-en"
                      required
                      minLength={2}
                      value={layoutForm.nameEn}
                      onChange={(e) => setLayoutForm((f) => ({ ...f, nameEn: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="layout-name-bn">{t("fleet.layoutNameBn")}</Label>
                    <Input
                      id="layout-name-bn"
                      value={layoutForm.nameBn}
                      onChange={(e) => setLayoutForm((f) => ({ ...f, nameBn: e.target.value }))}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="layout-type">{t("fleet.layoutType")}</Label>
                      <Select
                        id="layout-type"
                        value={layoutForm.layoutType}
                        onChange={(e) => {
                          const nextType = e.target.value;
                          setLayoutForm((f) => ({
                            ...f,
                            layoutType: nextType,
                            deckCount: nextType === "SLEEPER_2x1" ? 2 : 1,
                            rows: nextType === "SLEEPER_2x1" ? 5 : 9,
                          }));
                        }}
                      >
                        <option value="2x2">2x2</option>
                        <option value="2x1">2x1</option>
                        <option value="SLEEPER_2x1">SLEEPER_2x1</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="layout-rows">{t("fleet.rows")}</Label>
                      <Input
                        id="layout-rows"
                        type="number"
                        min={3}
                        max={20}
                        value={layoutForm.rows}
                        onChange={(e) => setLayoutForm((f) => ({ ...f, rows: e.target.value }))}
                      />
                    </div>
                    {layoutForm.layoutType === "SLEEPER_2x1" ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="layout-decks">{t("fleet.deckCount")}</Label>
                        <Select
                          id="layout-decks"
                          value={layoutForm.deckCount}
                          onChange={(e) =>
                            setLayoutForm((f) => ({ ...f, deckCount: Number(e.target.value) }))
                          }
                        >
                          <option value={1}>1</option>
                          <option value={2}>2</option>
                        </Select>
                      </div>
                    ) : null}
                  </div>
                  <Button type="submit" disabled={saving} className="w-full">
                    {t("fleet.saveLayout")}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <LayoutPreviewGrid
              layoutType={layoutForm.layoutType}
              rows={layoutForm.rows}
              deckCount={layoutForm.deckCount}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {loading ? (
              <div className="col-span-full">
                <PortalContentSkeleton variant="cards" count={3} label={t("common.loading")} />
              </div>
            ) : layouts.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">{t("fleet.noLayouts")}</p>
            ) : (
              layouts.map((l) => (
                <Card key={l.id}>
                  <CardContent className="space-y-1 pt-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {locale === "bn" && l.nameBn ? l.nameBn : l.nameEn}
                      </span>
                      <Badge>{l.layoutType}</Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {l.totalSeats} seats • {l.deckCount} deck(s)
                    </p>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("fleet.addBusTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateBus} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="bus-coach-no">{t("fleet.coachNumber")}</Label>
                  <Input
                    id="bus-coach-no"
                    required
                    value={busForm.coachNumber}
                    onChange={(e) => setBusForm((f) => ({ ...f, coachNumber: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bus-title-en">{t("fleet.busTitleEn")}</Label>
                  <Input
                    id="bus-title-en"
                    required
                    value={busForm.titleEn}
                    onChange={(e) => setBusForm((f) => ({ ...f, titleEn: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bus-title-bn">{t("fleet.busTitleBn")}</Label>
                  <Input
                    id="bus-title-bn"
                    value={busForm.titleBn}
                    onChange={(e) => setBusForm((f) => ({ ...f, titleBn: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bus-type">{t("fleet.coachType")}</Label>
                  <Select
                    id="bus-type"
                    value={busForm.coachType}
                    onChange={(e) => setBusForm((f) => ({ ...f, coachType: e.target.value }))}
                  >
                    {COACH_TYPES.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bus-layout">{t("fleet.selectLayout")}</Label>
                  <Select
                    id="bus-layout"
                    required
                    value={busForm.seatLayoutId}
                    onChange={(e) => setBusForm((f) => ({ ...f, seatLayoutId: e.target.value }))}
                  >
                    {layouts.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nameEn} ({l.totalSeats})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={saving || layouts.length === 0} className="w-full">
                    {t("fleet.saveBus")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {loading ? (
              <div className="col-span-full">
                <PortalContentSkeleton variant="cards" count={3} label={t("common.loading")} />
              </div>
            ) : buses.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">{t("fleet.noBuses")}</p>
            ) : (
              buses.map((b) => (
                <Card key={b.id}>
                  <CardContent className="space-y-1 pt-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {locale === "bn" && b.titleBn ? b.titleBn : b.titleEn}
                      </span>
                      <Badge>{b.coachType}</Badge>
                    </div>
                    <p className="text-xs font-mono text-[var(--text-secondary)]">{b.coachNumber}</p>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
