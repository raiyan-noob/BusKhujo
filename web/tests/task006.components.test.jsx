import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { LocaleProvider, useLocale } from "../src/i18n/LocaleProvider.jsx";
import { LocaleSwitcher } from "../src/components/domain/LocaleSwitcher.jsx";
import { BdtPrice } from "../src/components/domain/BdtPrice.jsx";
import { BdPhoneInput } from "../src/components/domain/BdPhoneInput.jsx";
import { ThemeProvider } from "../src/components/domain/ThemeProvider.jsx";
import { ThemeToggle } from "../src/components/domain/ThemeToggle.jsx";
import GlobalLoading from "../src/app/loading.jsx";
import {
  PortalContentSkeleton,
  SearchResultsSkeleton,
  TripDetailsSkeleton,
} from "../src/components/ui/loading.jsx";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function DemoBilingualHarness() {
  const { t } = useLocale();
  const [rawPhone, setRawPhone] = useState("");
  return (
    <div>
      <LocaleSwitcher />
      <h1>{t("home.heroTitle")}</h1>
      <BdtPrice amount={1400} />
      <BdPhoneInput
        value={rawPhone}
        onValueChange={({ raw }) => setRawPhone(raw)}
      />
    </div>
  );
}

describe("TASK-006: LocaleSwitcher & BdPhoneInput component behavior", () => {
  it("toggles EN | বাং and updates UI copy and BDT numerals", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <DemoBilingualHarness />
      </LocaleProvider>
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Book Verified Intercity Bus Tickets Across Bangladesh"
    );
    expect(screen.getByText("৳1,400")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "বাং" }));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "বাংলাদেশের যাচাইকৃত আন্তঃজেলা বাসের টিকিট বুক করুন"
    );
    expect(screen.getByText("৳১,৪০০")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("bn");
  });

  it("validates Bangladeshi mobile numbers and shows localized errors on invalid input", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    function ControlledPhone() {
      const [val, setVal] = useState("");
      return (
        <LocaleProvider initialLocale="en">
          <LocaleSwitcher />
          <BdPhoneInput
            value={val}
            onValueChange={(info) => {
              setVal(info.raw);
              onValueChange(info);
            }}
          />
        </LocaleProvider>
      );
    }

    render(<ControlledPhone />);
    const input = screen.getByLabelText(/Bangladeshi Mobile Number/i);

    await user.type(input, "01712345678");
    expect(onValueChange).toHaveBeenLastCalledWith({
      raw: "01712345678",
      normalized: "+8801712345678",
      isValid: true,
    });

    await user.clear(input);
    await user.type(input, "01112345678");
    await user.tab();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please enter a valid Bangladeshi mobile number (+88013–019)."
    );

    await user.click(screen.getByRole("button", { name: "বাং" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "অনুগ্রহ করে একটি বৈধ বাংলাদেশি মোবাইল নম্বর লিখুন (+88013–019)।"
    );
  });

  it("toggles between light and dark mode cleanly and persists theme preference", async () => {
    const user = userEvent.setup();
    document.documentElement.classList.remove("dark");

    render(
      <ThemeProvider initialTheme="light">
        <LocaleProvider initialLocale="en">
          <ThemeToggle />
        </LocaleProvider>
      </ThemeProvider>
    );

    const toggleToDark = screen.getByRole("button", { name: "Switch to dark mode" });
    await user.click(toggleToDark);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("buskhujo_theme")).toBe("dark");

    const toggleToLight = screen.getByRole("button", { name: "Switch to light mode" });
    await user.click(toggleToLight);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(window.localStorage.getItem("buskhujo_theme")).toBe("light");
  });

  it("renders accessible GlobalLoading and skeleton variants across all loading states", () => {
    render(<GlobalLoading />);
    const statuses = screen.getAllByRole("status");
    expect(statuses.length).toBeGreaterThanOrEqual(1);
    expect(statuses[0]).toHaveAttribute("aria-busy", "true");
    cleanup();

    render(
      <div>
        <SearchResultsSkeleton count={2} label="Searching trips" />
        <TripDetailsSkeleton label="Loading seat map" />
        <PortalContentSkeleton variant="analytics" label="Loading analytics" />
        <PortalContentSkeleton variant="table" label="Loading table" />
        <PortalContentSkeleton variant="checkout" label="Loading checkout" />
      </div>
    );
    expect(screen.getAllByRole("status")).toHaveLength(5);
  });
});
