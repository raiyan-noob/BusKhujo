import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../src/i18n/LocaleProvider.jsx";
import { LoginForm } from "../src/components/auth/LoginForm.jsx";
import { RegisterForm } from "../src/components/auth/RegisterForm.jsx";
import { ApplyOperatorForm } from "../src/components/auth/ApplyOperatorForm.jsx";
import { AuthProvider } from "../src/components/domain/AuthProvider.jsx";
import { Navbar } from "../src/components/domain/Navbar.jsx";
import { authClient } from "../src/lib/authClient.js";
import { apiClient, ApiError, apiRequest } from "../src/lib/apiClient.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("TASK-007: Login, Register & Apply-Operator components (TC-045)", () => {
  it("TC-045: blocks external redirect URLs on LoginForm and preserves safe relative redirects", async () => {
    const user = userEvent.setup();
    vi.spyOn(authClient, "signInWithEmail").mockResolvedValue({ user: { id: "u1" } });

    const onRedirectEvil = vi.fn();
    render(
      <LocaleProvider initialLocale="en">
        <LoginForm
          rawRedirect="https://evil.example/phish"
          onSuccessRedirect={onRedirectEvil}
        />
      </LocaleProvider>
    );

    await user.type(screen.getByLabelText(/Email Address/i), "rahim@example.com");
    await user.type(screen.getByLabelText(/Password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(onRedirectEvil).toHaveBeenCalledWith("/");
    });

    cleanup();

    const onRedirectSafe = vi.fn();
    render(
      <LocaleProvider initialLocale="en">
        <LoginForm
          rawRedirect="/trips/abc123?seats=A1,A2"
          onSuccessRedirect={onRedirectSafe}
        />
      </LocaleProvider>
    );

    await user.type(screen.getByLabelText(/Email Address/i), "rahim@example.com");
    await user.type(screen.getByLabelText(/Password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(onRedirectSafe).toHaveBeenCalledWith("/trips/abc123?seats=A1,A2");
    });
  });

  it("normalizes BD phone on RegisterForm and blocks invalid BD phone submission", async () => {
    const user = userEvent.setup();
    const signUpSpy = vi.spyOn(authClient, "signUpWithEmail").mockResolvedValue({ user: { id: "u1" } });
    const onRedirect = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <RegisterForm rawRedirect="/trips/xyz" onSuccessRedirect={onRedirect} />
      </LocaleProvider>
    );

    await user.type(screen.getByLabelText(/Full Name/i), "Rahim Uddin");
    await user.type(screen.getByLabelText(/Email Address/i), "rahim@example.com");
    await user.type(screen.getByLabelText(/Bangladeshi Mobile Number/i), "01112345678");
    await user.type(screen.getByLabelText(/Password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    expect(signUpSpy).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);

    const phoneInput = screen.getByLabelText(/Bangladeshi Mobile Number/i);
    await user.clear(phoneInput);
    await user.type(phoneInput, "01712345678");
    await user.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => {
      expect(signUpSpy).toHaveBeenCalledWith({
        name: "Rahim Uddin",
        email: "rahim@example.com",
        password: "Password123!",
        phone: "+8801712345678",
        preferredLocale: "en",
      });
      expect(onRedirect).toHaveBeenCalledWith("/trips/xyz");
    });
  });

  it("gates ApplyOperatorForm for guests and submits application for signed-in users", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale="en">
        <ApplyOperatorForm user={null} isLoading={false} />
      </LocaleProvider>
    );

    const signInLink = screen.getByRole("link", { name: "Sign In to Apply" });
    expect(signInLink).toHaveAttribute("href", "/auth/login?redirect=%2Fauth%2Fapply-operator");

    cleanup();

    const applySpy = vi.spyOn(authClient, "applyAsOperator").mockResolvedValue({ ok: true });
    render(
      <LocaleProvider initialLocale="en">
        <ApplyOperatorForm
          user={{ id: "u1", phone: "+8801812345678" }}
          isLoading={false}
        />
      </LocaleProvider>
    );

    await user.type(screen.getByLabelText(/Company Name \(English\)/i), "Green Bangla Paribahan");
    await user.type(screen.getByLabelText(/Company Name \(Bangla, optional\)/i), "গ্রীন বাংলা");
    await user.click(screen.getByRole("button", { name: "Submit Application" }));

    await waitFor(() => {
      expect(applySpy).toHaveBeenCalledWith({
        nameEn: "Green Bangla Paribahan",
        nameBn: "গ্রীন বাংলা",
        contactPhone: "+8801812345678",
        tradeLicenseNo: undefined,
      });
      expect(screen.getByText(/Application Submitted \(Pending Review\)/i)).toBeInTheDocument();
    });
  });

  it("throws structured ApiError from apiRequest on non-2xx JSON responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          ok: false,
          error: { code: "SEAT_CONFLICT", message: "Seat B2 taken", requestId: "req-1" },
        }),
      })
    );

    await expect(apiRequest("/api/v1/bookings/hold", { method: "POST", body: {} })).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      code: "SEAT_CONFLICT",
      message: "Seat B2 taken",
      requestId: "req-1",
    });
    expect(new ApiError("msg", { status: 400 })).toBeInstanceOf(Error);
  });

  it("supports registering as a Bus Operator directly from RegisterForm and redirects to /operator", async () => {
    const user = userEvent.setup();
    const signUpSpy = vi
      .spyOn(authClient, "signUpWithEmail")
      .mockResolvedValue({ user: { id: "u-op" } });
    const applySpy = vi.spyOn(authClient, "applyAsOperator").mockResolvedValue({ ok: true });
    const onRedirect = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <RegisterForm rawRedirect="/" onSuccessRedirect={onRedirect} />
      </LocaleProvider>
    );

    await user.click(screen.getByRole("tab", { name: "Bus Operator" }));
    await user.type(screen.getByLabelText(/Full Name/i), "Karim Travels Owner");
    await user.type(screen.getByLabelText(/Email Address/i), "karim@bus.test");
    await user.type(screen.getByLabelText(/Bangladeshi Mobile Number/i), "01812345678");
    await user.type(screen.getByLabelText(/Password/i), "Password123!");
    await user.type(screen.getByLabelText(/Company Name \(English\)/i), "Karim Paribahan");
    await user.click(screen.getByRole("button", { name: "Create Operator Account" }));

    await waitFor(() => {
      expect(signUpSpy).toHaveBeenCalledWith(
        expect.objectContaining({ email: "karim@bus.test", phone: "+8801812345678" })
      );
      expect(applySpy).toHaveBeenCalledWith(
        expect.objectContaining({ nameEn: "Karim Paribahan", contactPhone: "+8801812345678" })
      );
      expect(onRedirect).toHaveBeenCalledWith("/operator");
    });
  });

  it("shows My Bookings in Navbar strictly to registered customer users and hides it for guests and operators", async () => {
    vi.spyOn(authClient, "getSession").mockResolvedValue({ user: null });
    vi.spyOn(apiClient, "get").mockResolvedValue({ operator: null });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <Navbar />
        </AuthProvider>
      </LocaleProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Search Buses" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("link", { name: "My Bookings" })).not.toBeInTheDocument();
    cleanup();

    vi.spyOn(authClient, "getSession").mockResolvedValue({
      user: { id: "u-pax", name: "Passenger One", role: "PASSENGER" },
    });
    vi.spyOn(apiClient, "get").mockResolvedValue({ operator: null });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <Navbar />
        </AuthProvider>
      </LocaleProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "My Bookings" })).toHaveAttribute(
        "href",
        "/dashboard"
      );
    });
    cleanup();

    vi.spyOn(authClient, "getSession").mockResolvedValue({
      user: { id: "u-op", name: "Operator One", role: "OPERATOR" },
    });
    vi.spyOn(apiClient, "get").mockResolvedValue({ operator: { approvalStatus: "APPROVED" } });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <Navbar />
        </AuthProvider>
      </LocaleProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Operator Portal" })).toHaveAttribute(
        "href",
        "/operator"
      );
    });
    expect(screen.queryByRole("link", { name: "My Bookings" })).not.toBeInTheDocument();
  });

  it("triggers BetterAuth Google sign-in from LoginForm and RegisterForm (routing operators to apply-operator)", async () => {
    const user = userEvent.setup();
    const googleSpy = vi
      .spyOn(authClient, "signInWithGoogle")
      .mockResolvedValue({ url: "https://accounts.google.com/o/oauth2/v2/auth", redirect: true });

    render(
      <LocaleProvider initialLocale="en">
        <LoginForm rawRedirect="/trips/abc" />
      </LocaleProvider>
    );

    await user.click(screen.getByRole("button", { name: /Continue with Google/i }));
    await waitFor(() => {
      expect(googleSpy).toHaveBeenCalledWith({
        callbackURL: "/trips/abc",
        errorCallbackURL: "/auth/login",
      });
    });

    cleanup();
    googleSpy.mockClear();

    render(
      <LocaleProvider initialLocale="en">
        <RegisterForm rawRedirect="/" />
      </LocaleProvider>
    );

    const passengerTab = screen.getByRole("tab", { name: "Customer (Passenger)" });
    const operatorTab = screen.getByRole("tab", { name: "Bus Operator" });
    expect(passengerTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(/Book intercity seats, lock holds/i)).toBeInTheDocument();

    await user.click(operatorTab);
    expect(operatorTab).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByRole("button", { name: /Continue with Google/i }));
    await waitFor(() => {
      expect(googleSpy).toHaveBeenCalledWith({
        callbackURL: "/auth/apply-operator",
        errorCallbackURL: "/auth/register",
      });
    });
  });

  it("redirects always to home page '/' when Sign Out is clicked", async () => {
    const user = userEvent.setup();
    const onSignOutRedirect = vi.fn();
    vi.spyOn(authClient, "getSession").mockResolvedValue({
      user: { id: "u-pax", name: "Passenger One", role: "PASSENGER" },
    });
    vi.spyOn(apiClient, "get").mockResolvedValue({ operator: null });
    const signOutSpy = vi.spyOn(authClient, "signOut").mockResolvedValue({ success: true });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider onSignOutRedirect={onSignOutRedirect}>
          <Navbar />
        </AuthProvider>
      </LocaleProvider>
    );

    const signOutBtn = await screen.findByRole("button", { name: "Sign Out" });
    await user.click(signOutBtn);

    await waitFor(() => {
      expect(signOutSpy).toHaveBeenCalledTimes(1);
      expect(onSignOutRedirect).toHaveBeenCalledWith("/");
    });
  });
});
