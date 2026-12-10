"use client";

import { useId, useState } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizeBdPhone } from "@/lib/validators";
import { cn } from "@/lib/utils";

/**
 * Bangladesh mobile number input with fixed +880 prefix badge and live normalization.
 */
export function BdPhoneInput({
  id,
  name = "phone",
  label,
  value = "",
  required = false,
  onValueChange,
  externalError = "",
  className,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const { t } = useLocale();
  const [touched, setTouched] = useState(false);

  const normalized = normalizeBdPhone(value);
  const showValidationError = touched && value.trim().length > 0 && normalized === null;
  const activeError = externalError || (showValidationError ? t("phone.invalid") : "");

  function handleChange(event) {
    const raw = event.target.value;
    const nextNormalized = normalizeBdPhone(raw);
    if (typeof onValueChange === "function") {
      onValueChange({
        raw,
        normalized: nextNormalized,
        isValid: nextNormalized !== null,
      });
    }
  }

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={inputId}>
        {label || t("phone.label")}
        {required ? <span className="ml-1 text-[var(--status-danger)]">*</span> : null}
      </Label>
      <div className="flex items-stretch">
        <span className="inline-flex items-center rounded-l-lg border border-r-0 border-[var(--border-subtle)] bg-slate-100 px-3 text-sm font-mono font-medium text-[var(--text-secondary)] dark:bg-slate-800">
          +880
        </span>
        <Input
          id={inputId}
          name={name}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder={t("phone.placeholder")}
          value={value}
          required={required}
          aria-invalid={Boolean(activeError)}
          aria-describedby={`${inputId}-hint`}
          onChange={handleChange}
          onBlur={() => setTouched(true)}
          className="rounded-l-none font-mono"
        />
      </div>
      {activeError ? (
        <p id={`${inputId}-hint`} role="alert" className="text-xs font-medium text-[var(--status-danger)]">
          {activeError}
        </p>
      ) : (
        <p id={`${inputId}-hint`} className="text-xs text-[var(--text-secondary)]">
          {t("phone.hint")}
        </p>
      )}
    </div>
  );
}
