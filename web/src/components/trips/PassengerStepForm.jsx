"use client";

import { useMemo, useState } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { formatBdt } from "@/lib/formatters";
import { BdPhoneInput } from "@/components/domain/BdPhoneInput";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

/**
 * Boarding/dropping point selector + contact & passenger details step (`POST /api/v1/bookings/hold`).
 */
export function PassengerStepForm({
  stops = [],
  selectedSeats = [],
  user = null,
  submitting = false,
  error = "",
  onBack,
  onSubmitHold,
}) {
  const { locale, t } = useLocale();

  const boardingStops = useMemo(
    () => stops.filter((s) => s.stopType === "BOARDING" || s.stopType === "BOTH"),
    [stops]
  );
  const droppingStops = useMemo(
    () => stops.filter((s) => s.stopType === "DROPPING" || s.stopType === "BOTH"),
    [stops]
  );

  const [boardingStopId, setBoardingStopId] = useState(boardingStops[0]?.id || "");
  const [droppingStopId, setDroppingStopId] = useState(
    droppingStops[droppingStops.length - 1]?.id || ""
  );
  const [contactName, setContactName] = useState(user?.name || "");
  const [contactPhoneRaw, setContactPhoneRaw] = useState(user?.phone || "");
  const [contactPhoneNormalized, setContactPhoneNormalized] = useState(user?.phone || null);
  const [seatPassengers, setSeatPassengers] = useState(() =>
    Object.fromEntries(
      selectedSeats.map((s) => [s.seatCode, { passengerName: user?.name || "", passengerGender: "" }])
    )
  );
  const [validationError, setValidationError] = useState("");

  function stopLabel(stop) {
    return locale === "bn" ? stop.nameBn || stop.nameEn : stop.nameEn;
  }

  function handleSubmit(event) {
    event.preventDefault();
    setValidationError("");

    if (!boardingStopId || !droppingStopId) {
      setValidationError(t("tripDetail.boardingLabel"));
      return;
    }
    if (!contactName.trim() || contactName.trim().length < 2) {
      setValidationError(t("tripDetail.contactName"));
      return;
    }
    if (!contactPhoneNormalized) {
      setValidationError(t("phone.invalid"));
      return;
    }

    const passengers = selectedSeats.map((seat) => {
      const custom = seatPassengers[seat.seatCode] || {};
      return {
        seatCode: seat.seatCode,
        passengerName: (custom.passengerName || contactName).trim(),
        passengerGender: custom.passengerGender || null,
      };
    });

    onSubmitHold?.({
      seatCodes: selectedSeats.map((s) => s.seatCode),
      boardingStopId,
      droppingStopId,
      contactName: contactName.trim(),
      contactPhone: contactPhoneNormalized,
      passengers,
    });
  }

  const totalAmount = selectedSeats.reduce((sum, s) => sum + s.fareBdt, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("tripDetail.passengerDetailsTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {validationError || error ? (
            <Alert variant="danger">
              <AlertDescription>{validationError || error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hold-boarding">{t("tripDetail.boardingLabel")}</Label>
              <Select
                id="hold-boarding"
                value={boardingStopId}
                onChange={(e) => setBoardingStopId(e.target.value)}
                required
              >
                {boardingStops.map((stop) => (
                  <option key={stop.id} value={stop.id}>
                    {stopLabel(stop)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hold-dropping">{t("tripDetail.droppingLabel")}</Label>
              <Select
                id="hold-dropping"
                value={droppingStopId}
                onChange={(e) => setDroppingStopId(e.target.value)}
                required
              >
                {droppingStops.map((stop) => (
                  <option key={stop.id} value={stop.id}>
                    {stopLabel(stop)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hold-contact-name">{t("tripDetail.contactName")}</Label>
              <Input
                id="hold-contact-name"
                required
                minLength={2}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hold-contact-phone">{t("phone.label")}</Label>
              <BdPhoneInput
                id="hold-contact-phone"
                value={contactPhoneRaw}
                onValueChange={({ raw, normalized }) => {
                  setContactPhoneRaw(raw);
                  setContactPhoneNormalized(normalized);
                }}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-slate-50 p-3">
            <p className="text-xs text-[var(--text-secondary)]">
              {t("tripDetail.passengerNamesHint")}
            </p>
            <div className="space-y-2">
              {selectedSeats.map((seat) => {
                const entry = seatPassengers[seat.seatCode] || {
                  passengerName: "",
                  passengerGender: "",
                };
                return (
                  <div
                    key={seat.seatCode}
                    className="grid items-center gap-2 sm:grid-cols-[80px_1fr_140px]"
                  >
                    <span className="font-mono text-xs font-bold text-[var(--brand-primary)]">
                      {seat.seatCode} ({formatBdt(seat.fareBdt, locale)})
                    </span>
                    <Input
                      aria-label={`${t("tripDetail.customPassengerName")} ${seat.seatCode}`}
                      placeholder={contactName || t("tripDetail.contactName")}
                      value={entry.passengerName}
                      onChange={(e) =>
                        setSeatPassengers((prev) => ({
                          ...prev,
                          [seat.seatCode]: { ...entry, passengerName: e.target.value },
                        }))
                      }
                    />
                    <Select
                      aria-label={`${t("tripDetail.genderOptional")} ${seat.seatCode}`}
                      value={entry.passengerGender}
                      onChange={(e) =>
                        setSeatPassengers((prev) => ({
                          ...prev,
                          [seat.seatCode]: { ...entry, passengerGender: e.target.value },
                        }))
                      }
                    >
                      <option value="">{t("tripDetail.genderUnspecified")}</option>
                      <option value="MALE">{t("tripDetail.genderMale")}</option>
                      <option value="FEMALE">{t("tripDetail.genderFemale")}</option>
                      <option value="OTHER">{t("tripDetail.genderOther")}</option>
                    </Select>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={onBack} disabled={submitting}>
              {t("tripDetail.backToSeatMap")}
            </Button>

            <Button type="submit" disabled={submitting}>
              {submitting ? t("tripDetail.lockingSeats") : t("tripDetail.confirmHoldCta")} (
              {formatBdt(totalAmount, locale)})
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
